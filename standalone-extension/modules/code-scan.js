// Copyright (c) 2026 Connascent. MIT licence: see LICENSE.
// Frontend code scan card (Advanced tab): like PageSpeed Insights, but for legacy code. Collects the
// analysed page's inline <script>/<style> and the URLs of its external scripts and stylesheets, downloads
// those files from the side panel, and runs the regex rules in code-scan-rules.js inside a module Worker.
// Everything stays in the browser; the result is cached with the page entry and sent to the local MCP
// bridge as data.codeScan like the rest of the analysis.
import { escapeHtml, buildCsvContent } from './utils.js';
import { downloadCSV } from './export.js';
import { cacheKey } from './cache.js';
import { getActiveWebTab, requestSiteAccess } from './analysis.js';
import { postToMcpServer } from './mcp.js';
import { scanSource, aggregateFindings, CATEGORIES, GUIDE_BASE } from './code-scan-rules.js';

const MAX_FILES = 60;                  // external files fetched per scan
const MAX_FILE_BYTES = 2 * 1024 * 1024;
const MAX_TOTAL_BYTES = 8 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 15000;
const FETCH_CONCURRENCY = 6;
const MAX_INLINE_BLOCKS = 100;         // per kind (script, style)
const MAX_LISTED_UNREADABLE = 20;

// Analytics, ads, tag managers, consent and chat widgets: skipped unless "Include third-party files" is on
const TRACKER_DOMAINS = [
  'googletagmanager.com', 'google-analytics.com', 'analytics.google.com', 'doubleclick.net',
  'googlesyndication.com', 'googleadservices.com', 'adservice.google.com', 'facebook.net', 'facebook.com',
  'hotjar.com', 'hotjar.io', 'clarity.ms', 'segment.com', 'segment.io', 'mixpanel.com', 'amplitude.com',
  'fullstory.com', 'mouseflow.com', 'crazyegg.com', 'optimizely.com', 'newrelic.com', 'nr-data.net',
  'bat.bing.com', 'licdn.com', 'ads-twitter.com', 'analytics.tiktok.com', 'criteo.com', 'criteo.net',
  'taboola.com', 'outbrain.com', 'adnxs.com', 'amazon-adsystem.com', 'quantserve.com',
  'scorecardresearch.com', 'chartbeat.com', 'mc.yandex.ru', 'cookiebot.com', 'onetrust.com',
  'cookielaw.org', 'intercom.io', 'intercomcdn.com', 'hs-scripts.com', 'hs-analytics.net', 'hsforms.net',
  'hubspot.com', 'zdassets.com', 'tawk.to', 'pinimg.com', 'snapchat.com', 'sc-static.net', 'reddit.com',
  'redditstatic.com', 'matomo.cloud', 'plausible.io', 'heapanalytics.com', 'kissmetrics.com', 'vwo.com',
  'visualwebsiteoptimizer.com', 'trustpilot.com', 'smartlook.com', 'luckyorange.com', 'pendo.io',
];

const SEVERITY_LABEL = { error: 'Error', warning: 'Warning', info: 'Info' };
const SEVERITIES = ['error', 'warning', 'info'];

// UI state. The card is rebuilt by displayAdvanced(); a running scan survives that through this object.
const ui = { data: null, url: '', includeThirdParty: false, run: null, error: '', notice: '' };
let listenersInstalled = false;

// ---------- page side (injected, must stay self-contained) ----------

function collectPageSources(maxBlocks, maxChars) {
  const isJs = (type) => {
    const t = (type || '').trim().toLowerCase();
    return t === '' || t === 'module' || /^(?:text|application)\/(?:x-)?(?:javascript|ecmascript|jscript)$/.test(t);
  };
  const inline = [];
  const urls = [];
  let scripts = 0;
  let styles = 0;
  for (const s of document.querySelectorAll('script')) {
    if (!isJs(s.getAttribute('type'))) continue; // JSON, ld+json, importmap, speculationrules, templates
    if (s.src) urls.push({ url: s.src, lang: 'js' });
    else if (scripts < maxBlocks && (s.textContent || '').trim()) {
      scripts++;
      inline.push({ lang: 'js', n: scripts, text: s.textContent.slice(0, maxChars) });
    }
  }
  for (const st of document.querySelectorAll('style')) {
    if (styles < maxBlocks && (st.textContent || '').trim()) {
      styles++;
      inline.push({ lang: 'css', n: styles, text: st.textContent.slice(0, maxChars) });
    }
  }
  for (const l of document.querySelectorAll('link[rel~="stylesheet" i][href]')) {
    urls.push({ url: l.href, lang: 'css' });
  }
  return { pageUrl: location.href, inline, urls };
}

// Fallback for same-origin files the side panel could not read: fetch them from the page itself
function fetchInPage(urls, maxChars, timeoutMs) {
  return Promise.all(urls.map(async (url) => {
    try {
      const res = await fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(timeoutMs) });
      if (!res.ok) return { url, error: `HTTP ${res.status}` };
      if (/text\/html/i.test(res.headers.get('content-type') || '')) return { url, error: 'HTML instead of code' };
      const text = await res.text();
      return { url, text: text.slice(0, maxChars), truncated: text.length > maxChars };
    } catch (e) {
      return { url, error: e && e.name === 'TimeoutError' ? 'timed out' : 'blocked' };
    }
  }));
}

// ---------- helpers ----------

function hostOf(url) {
  try { return new URL(url).hostname.toLowerCase(); } catch { return ''; }
}

// Registrable domain, approximately (example.co.uk, example.com); good enough for first/third party
function siteOf(host) {
  const parts = host.split('.');
  if (parts.length <= 2 || /^\d+$/.test(parts[parts.length - 1])) return host;
  const tld = parts[parts.length - 1];
  const sld = parts[parts.length - 2];
  const twoLevel = tld.length === 2 && (sld.length <= 3 || ['co', 'com', 'net', 'org', 'gov', 'edu', 'ac'].includes(sld));
  return parts.slice(twoLevel ? -3 : -2).join('.');
}

function isTracker(host) {
  return TRACKER_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`));
}

function shortFile(file) {
  if (file.startsWith('inline ')) return file;
  try {
    const u = new URL(file);
    const last = u.pathname.split('/').filter(Boolean).pop() || u.hostname;
    return last.length > 48 ? `${last.slice(0, 45)}...` : last;
  } catch {
    return file;
  }
}

function attr(text) {
  return escapeHtml(text);
}

function relativeTime(ts) {
  const mins = Math.round((Date.now() - ts) / 60000);
  if (!Number.isFinite(mins) || mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  return `${hours} hour${hours > 1 ? 's' : ''} ago`;
}

function formatBytes(n) {
  if (n >= 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(n / 1024))} KB`;
}

function abortError() {
  return new DOMException('Scan cancelled', 'AbortError');
}

// Read a response body up to maxBytes; never buffers more than that
async function readLimited(res, maxBytes, signal) {
  const reader = res.body?.getReader();
  if (!reader) {
    const t = await res.text();
    return { text: t.slice(0, maxBytes), bytes: Math.min(t.length, maxBytes), truncated: t.length > maxBytes };
  }
  const decoder = new TextDecoder();
  let text = '';
  let bytes = 0;
  let truncated = false;
  for (;;) {
    if (signal.aborted) { reader.cancel().catch(() => {}); throw abortError(); }
    const { done, value } = await reader.read();
    if (done) break;
    if (bytes + value.byteLength > maxBytes) {
      text += decoder.decode(value.subarray(0, maxBytes - bytes), { stream: true });
      bytes = maxBytes;
      truncated = true;
      reader.cancel().catch(() => {});
      break;
    }
    bytes += value.byteLength;
    text += decoder.decode(value, { stream: true });
  }
  text += decoder.decode();
  return { text, bytes, truncated };
}

async function fetchFromPanel(url, maxBytes, signal) {
  try {
    const res = await fetch(url, {
      credentials: 'omit',
      signal: AbortSignal.any([AbortSignal.timeout(FETCH_TIMEOUT_MS), signal]),
    });
    if (!res.ok) return { error: `HTTP ${res.status}` };
    if (/text\/html/i.test(res.headers.get('content-type') || '')) return { error: 'HTML instead of code' };
    return await readLimited(res, maxBytes, signal);
  } catch (e) {
    if (signal.aborted) throw abortError();
    return { error: e?.name === 'TimeoutError' ? 'timed out' : 'blocked (CORS or network)' };
  }
}

async function runPool(items, limit, fn) {
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      await fn(items[i], i);
    }
  });
  await Promise.all(workers);
}

const yieldToMain = () => (globalThis.scheduler?.yield
  ? globalThis.scheduler.yield()
  : new Promise((resolve) => setTimeout(resolve, 0)));

// Main-thread fallback when a module Worker cannot start: one file per task, yielding in between
async function scanOnMainThread(files, signal, onProgress) {
  const out = [];
  for (let i = 0; i < files.length; i++) {
    if (signal.aborted) throw abortError();
    out.push({ index: i, results: scanSource(files[i].text, files[i].lang) });
    onProgress(i + 1, files.length);
    await yieldToMain();
  }
  return out;
}

function scanInWorker(files, signal, onProgress) {
  return new Promise((resolve, reject) => {
    let worker;
    try {
      worker = new Worker(new URL('./code-scan-worker.js', import.meta.url), { type: 'module' });
    } catch (e) {
      reject(e);
      return;
    }
    const finish = () => {
      signal.removeEventListener('abort', onAbort);
      worker.terminate();
    };
    const onAbort = () => { finish(); reject(abortError()); };
    signal.addEventListener('abort', onAbort, { once: true });
    worker.addEventListener('message', (e) => {
      if (e.data?.type === 'progress') onProgress(e.data.done, e.data.total);
      else if (e.data?.type === 'done') { finish(); resolve(e.data.results); }
    });
    worker.addEventListener('error', (e) => { e.preventDefault?.(); finish(); reject(new Error('worker failed')); });
    worker.postMessage({ files: files.map((f, index) => ({ index, lang: f.lang, text: f.text })) });
  });
}

// ---------- the scan ----------

function setStage(percent, label) {
  if (!ui.run) return;
  ui.run.percent = percent;
  ui.run.label = label;
  const card = document.getElementById('code-scan-card');
  if (!card) return;
  const bar = card.querySelector('.cs-progress');
  const status = card.querySelector('.cs-status');
  if (bar) bar.value = percent;
  if (status) status.textContent = label;
}

class ScanError extends Error {}

async function runScan(accessPromise) {
  if (ui.run || !ui.data) return;
  const controller = new AbortController();
  const signal = controller.signal;
  const pageUrl = ui.url;
  const key = cacheKey(pageUrl);
  const includeThirdParty = ui.includeThirdParty;
  ui.run = { key, controller, percent: 0, label: '' };
  ui.error = '';
  ui.notice = '';
  rerender();
  document.querySelector('#code-scan-card [data-cs-action="cancel"]')?.focus();
  setStage(3, 'Collecting files');
  const started = performance.now();
  let finalStatus = '';

  try {
    await accessPromise;
    if (signal.aborted) throw abortError();
    const tab = await getActiveWebTab();
    if (!tab || cacheKey(tab.url) !== key) {
      throw new ScanError('The active tab no longer shows the analysed page. Press Analyze Page, then scan again.');
    }
    let collected;
    try {
      const [inj] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: collectPageSources,
        args: [MAX_INLINE_BLOCKS, MAX_FILE_BYTES],
      });
      collected = inj?.result;
    } catch {
      collected = null;
    }
    if (!collected) throw new ScanError('Could not read this page. Reload it and press Analyze Page again.');
    if (signal.aborted) throw abortError();

    const pageHost = hostOf(collected.pageUrl);
    const pageSite = siteOf(pageHost);
    const pageOrigin = (() => { try { return new URL(collected.pageUrl).origin; } catch { return ''; } })();

    // Sources to scan: inline blocks first (they are already in hand), then external files
    const files = [];
    let totalBytes = 0;
    for (const b of collected.inline) {
      if (totalBytes + b.text.length > MAX_TOTAL_BYTES) break;
      totalBytes += b.text.length;
      files.push({ file: `inline ${b.lang === 'js' ? '<script>' : '<style>'} #${b.n}`, lang: b.lang, party: 'first', text: b.text, inline: true });
    }

    const seen = new Set();
    const queue = [];
    const skipped = { trackers: 0, thirdParty: 0, overLimit: 0, overBudget: 0 };
    for (const u of collected.urls) {
      if (!/^https?:/i.test(u.url) || seen.has(u.url)) continue;
      seen.add(u.url);
      const host = hostOf(u.url);
      const party = siteOf(host) === pageSite ? 'first' : 'third';
      const tracker = party === 'third' && isTracker(host);
      if (party === 'third' && !includeThirdParty) {
        if (tracker) skipped.trackers++; else skipped.thirdParty++;
        continue;
      }
      if (queue.length >= MAX_FILES) { skipped.overLimit++; continue; }
      queue.push({ file: u.url, lang: u.lang, party, tracker });
    }

    // Download (side panel first; same-origin failures retried from the page)
    const unreadable = [];
    const failedSameOrigin = [];
    let downloaded = 0;
    setStage(10, queue.length ? `Downloading 0 of ${queue.length}` : 'Scanning');
    await runPool(queue, FETCH_CONCURRENCY, async (item) => {
      if (signal.aborted) return;
      const budget = MAX_TOTAL_BYTES - totalBytes;
      if (budget <= 0) {
        skipped.overBudget++;
      } else {
        const r = await fetchFromPanel(item.file, Math.min(MAX_FILE_BYTES, budget), signal);
        if (r.error) {
          let sameOrigin = false;
          try { sameOrigin = new URL(item.file).origin === pageOrigin; } catch { sameOrigin = false; }
          if (sameOrigin) failedSameOrigin.push({ item, error: r.error });
          else unreadable.push({ file: item.file, reason: r.error });
        } else {
          totalBytes += r.bytes;
          files.push({ ...item, text: r.text, truncated: r.truncated });
        }
      }
      downloaded++;
      setStage(10 + Math.round((downloaded / queue.length) * 60), `Downloading ${downloaded} of ${queue.length}`);
    });
    if (signal.aborted) throw abortError();

    if (failedSameOrigin.length) {
      let results = [];
      try {
        const [inj] = await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: fetchInPage,
          args: [failedSameOrigin.map((f) => f.item.file), MAX_FILE_BYTES, FETCH_TIMEOUT_MS],
        });
        results = inj?.result || [];
      } catch {
        results = [];
      }
      if (signal.aborted) throw abortError();
      for (const { item, error } of failedSameOrigin) {
        const r = results.find((x) => x.url === item.file);
        if (r && typeof r.text === 'string' && totalBytes + r.text.length <= MAX_TOTAL_BYTES) {
          totalBytes += r.text.length;
          files.push({ ...item, text: r.text, truncated: r.truncated });
        } else {
          unreadable.push({ file: item.file, reason: r?.error || error });
        }
      }
    }

    // Scan
    setStage(72, files.length ? `Scanning 0 of ${files.length}` : 'Scanning');
    const onProgress = (done, total) => setStage(72 + Math.round((done / total) * 26), `Scanning ${done} of ${total}`);
    let engine = 'worker';
    let scanned;
    try {
      scanned = await scanInWorker(files, signal, onProgress);
    } catch (e) {
      if (signal.aborted) throw abortError();
      engine = 'main thread';
      scanned = await scanOnMainThread(files, signal, onProgress);
    }
    const perFile = scanned.map((s) => ({ file: files[s.index].file, party: files[s.index].party, results: s.results }));
    const findings = aggregateFindings(perFile);

    const bySeverity = { error: 0, warning: 0, info: 0 };
    const byCategory = {};
    for (const f of findings) {
      bySeverity[f.severity] += f.count;
      byCategory[f.category] = (byCategory[f.category] || 0) + f.count;
    }
    const external = files.filter((f) => !f.inline);
    const codeScan = {
      summary: {
        scannedAt: Date.now(),
        pageUrl,
        includeThirdParty,
        engine,
        durationMs: Math.round(performance.now() - started),
        filesScanned: files.length,
        inlineBlocks: files.length - external.length,
        externalFiles: external.length,
        firstPartyFiles: files.filter((f) => f.party === 'first').length,
        thirdPartyFiles: files.filter((f) => f.party === 'third').length,
        truncatedFiles: files.filter((f) => f.truncated).length,
        bytesScanned: totalBytes,
        unreadable: unreadable.length,
        unreadableFiles: unreadable.slice(0, MAX_LISTED_UNREADABLE),
        skippedThirdParty: skipped.thirdParty,
        skippedTrackers: skipped.trackers,
        skippedOverLimit: skipped.overLimit + skipped.overBudget,
        rulesMatched: findings.length,
        findingsTotal: bySeverity.error + bySeverity.warning + bySeverity.info,
        bySeverity,
        byCategory,
        note: 'Heuristic regex scan of the shipped files. Verify on source with: npx modern-web-guidance@latest legacy-scan <dir>',
      },
      findings,
    };

    setStage(100, 'Done');
    await saveResult(key, pageUrl, codeScan);
    const total = codeScan.summary.findingsTotal;
    finalStatus = `Done: ${total} finding${total === 1 ? '' : 's'} in ${files.length} file${files.length === 1 ? '' : 's'}.`;
  } catch (err) {
    if (err?.name === 'AbortError') ui.notice = 'Scan cancelled.';
    else ui.error = err instanceof ScanError ? err.message : `Scan failed: ${err?.message || err}`;
    finalStatus = ui.notice || ui.error;
  } finally {
    ui.run = null;
    rerender();
    document.querySelector('#code-scan-card [data-cs-action="scan"]')?.focus();
    // Change the live region after the re-render, so screen readers announce the outcome
    setTimeout(() => {
      const status = document.querySelector('#code-scan-card .cs-status');
      if (status && !ui.run) status.textContent = finalStatus;
    }, 100);
  }
}

// Attach the result to the page's analysis data, the cache entry and the MCP bridge
async function saveResult(key, pageUrl, codeScan) {
  const target = cacheKey(ui.url) === key ? ui.data : null;
  if (target) target.codeScan = codeScan;
  try {
    const stored = await chrome.storage.local.get(key);
    const entry = stored[key];
    if (entry?.data) {
      entry.data.codeScan = codeScan;
      await chrome.storage.local.set({ [key]: entry });
    } else if (target) {
      await chrome.storage.local.set({ [key]: { data: target, timestamp: Date.now() } });
    }
  } catch (e) {
    console.error('Cache write failed (codeScan):', e.message);
  }
  if (target) postToMcpServer(pageUrl, target);
}

// ---------- rendering ----------

function validScan(cs) {
  return cs && cs.summary && Array.isArray(cs.findings) ? cs : null;
}

function renderProgress() {
  const run = ui.run;
  return `
    <div class="cs-progress-wrap"${run ? '' : ' hidden'}>
      <progress class="cs-progress" max="100" value="${run ? run.percent : 0}" aria-label="Code scan progress"></progress>
    </div>
    <p class="cs-status" role="status" aria-live="polite">${run ? escapeHtml(run.label) : ''}</p>`;
}

function renderSummary(s, findings) {
  const sev = SEVERITIES.filter((k) => s.bySeverity?.[k])
    .map((k) => `<span class="cs-sev ${k}">${s.bySeverity[k]} ${SEVERITY_LABEL[k].toLowerCase()}${k !== 'info' && s.bySeverity[k] > 1 ? 's' : ''}</span>`)
    .join(' ');
  const cats = CATEGORIES.filter((c) => s.byCategory?.[c])
    .map((c) => `<span class="cs-cat-chip">${escapeHtml(c)} ${s.byCategory[c]}</span>`).join(' ');
  const parts = [
    `${s.filesScanned} file${s.filesScanned === 1 ? '' : 's'} scanned (${s.firstPartyFiles} first-party, ${s.thirdPartyFiles} third-party)`,
  ];
  if (s.bytesScanned) parts.push(formatBytes(s.bytesScanned));
  if (s.unreadable) parts.push(`${s.unreadable} not readable`);
  const skippedThird = (s.skippedThirdParty || 0) + (s.skippedTrackers || 0);
  if (skippedThird) parts.push(`${skippedThird} third-party skipped${s.skippedTrackers ? ` (${s.skippedTrackers} analytics, ads or tag managers)` : ''}`);
  if (s.skippedOverLimit) parts.push(`${s.skippedOverLimit} over the size or file limit`);
  if (s.truncatedFiles) parts.push(`${s.truncatedFiles} cut at 2 MB`);

  const unreadable = Array.isArray(s.unreadableFiles) && s.unreadableFiles.length
    ? `<details class="cs-details"><summary>Files not readable (${s.unreadable})</summary><ul class="cs-file-list">${
      s.unreadableFiles.map((u) => `<li><span class="cs-file" title="${attr(u.file)}">${escapeHtml(shortFile(String(u.file)))}</span> <span class="cs-reason">${escapeHtml(u.reason)}</span></li>`).join('')
    }</ul></details>`
    : '';

  return `
    <div class="cs-summary">
      <p class="cs-meta">Scanned ${escapeHtml(relativeTime(s.scannedAt))}. ${escapeHtml(parts.join(' · '))}.</p>
      ${findings.length ? `<p class="cs-sev-row">${sev}</p><p class="cs-cat-row">${cats}</p>` : ''}
      ${unreadable}
    </div>`;
}

function renderFinding(f) {
  const sevClass = SEVERITY_LABEL[f.severity] ? f.severity : 'info';
  const guideUrl = typeof f.guideUrl === 'string' && f.guideUrl.startsWith(`${GUIDE_BASE}`) ? f.guideUrl : GUIDE_BASE;
  const third = f.thirdPartyCount ? ` <span class="cs-third">${f.thirdPartyCount === f.count ? 'third-party only' : `${f.thirdPartyCount} in third-party files`}</span>` : '';
  const heuristic = f.confidence === 'low' ? ' <span class="cs-third">low confidence</span>' : '';
  const samples = Array.isArray(f.samples) ? f.samples : [];
  return `
    <li class="cs-item ${sevClass}">
      <div class="cs-item-head">
        <span class="mw-sev ${sevClass}">${SEVERITY_LABEL[sevClass]}</span>
        <span class="cs-msg">${escapeHtml(f.message)}${third}${heuristic}</span>
        <span class="cs-count" title="Matches">${Number(f.count) || 0}</span>
      </div>
      <p class="cs-fix"><strong>Fix:</strong> ${escapeHtml(f.fix)}
        <a class="mw-guide" href="${attr(guideUrl)}" target="_blank" rel="noopener noreferrer">Guide</a>
        <code class="cs-guide-id" title="npx modern-web-guidance retrieve ${attr(f.guideId)}">${escapeHtml(f.guideId)}</code></p>
      ${samples.length ? `<details class="cs-details"><summary>${samples.length === 1 ? 'Show location' : `Show ${samples.length} locations`}${f.count > samples.length ? ` of ${f.count}` : ''}</summary>
        <ul class="cs-samples">${samples.map((s) => `
          <li><span class="cs-file" title="${attr(s.file)}">${escapeHtml(shortFile(String(s.file)))}:${Number(s.line) || 0}:${Number(s.col) || 0}</span>
            <code class="cs-snippet">${escapeHtml(s.snippet)}</code></li>`).join('')}
        </ul></details>` : ''}
    </li>`;
}

function renderResults(cs) {
  const findings = cs.findings.filter((f) => f && f.ruleId);
  let html = renderSummary(cs.summary, findings);
  if (findings.length === 0) {
    return `${html}
      <div class="result-item success"><h4>No legacy patterns found</h4>
        <p>None of the scan rules matched the ${cs.summary.filesScanned} file(s) that could be read.</p></div>`;
  }
  html += `<div class="cs-actions"><button type="button" class="copy-btn export-btn" id="code-scan-export-btn" data-cs-action="export"><span>Export CSV</span></button></div>`;
  for (const cat of CATEGORIES) {
    const group = findings.filter((f) => f.category === cat);
    if (!group.length) continue;
    const total = group.reduce((n, f) => n + (Number(f.count) || 0), 0);
    html += `
      <section class="cs-group">
        <h4 class="cs-group-title">${escapeHtml(cat)} <span class="cs-group-count">${total}</span></h4>
        <ul class="cs-list">${group.map(renderFinding).join('')}</ul>
      </section>`;
  }
  return html;
}

function renderInner() {
  const running = !!ui.run;
  const cs = validScan(ui.data?.codeScan);
  const label = running ? 'Scanning...' : cs ? 'Scan again' : 'Scan page code';
  return `
    <p class="cs-intro">Like PageSpeed Insights, but for legacy code: downloads this page's own CSS and JavaScript
      and checks them for outdated patterns. Runs in your browser; nothing is uploaded.
      <a class="mw-guide" href="${GUIDE_BASE}/modernization-workflow" target="_blank" rel="noopener noreferrer">About</a></p>
    <div class="cs-controls">
      <button type="button" class="cs-scan-btn" data-cs-action="scan"${running ? ' disabled' : ''}>${label}</button>
      ${running ? '<button type="button" class="copy-btn" data-cs-action="cancel">Cancel</button>' : ''}
      <label class="cs-toggle"><input type="checkbox" data-cs-option="third-party"${ui.includeThirdParty ? ' checked' : ''}${running ? ' disabled' : ''}>
        Include third-party files</label>
    </div>
    ${renderProgress()}
    ${ui.error ? `<div class="result-item error"><p>${escapeHtml(ui.error)}</p></div>` : ''}
    ${ui.notice ? `<p class="cs-notice">${escapeHtml(ui.notice)}</p>` : ''}
    ${cs ? renderResults(cs) : ''}`;
}

function rerender() {
  const card = document.getElementById('code-scan-card');
  if (card) card.innerHTML = renderInner();
}

function exportCsv() {
  const cs = validScan(ui.data?.codeScan);
  if (!cs) return;
  const rows = [];
  for (const f of cs.findings) {
    const samples = Array.isArray(f.samples) && f.samples.length ? f.samples : [{}];
    for (const s of samples) {
      rows.push([f.category, f.severity, f.ruleId, f.message, f.fix, f.guideUrl, f.count,
        s.file || '', s.line || '', s.col || '', s.snippet || '']);
    }
  }
  const csv = buildCsvContent(
    ['Category', 'Severity', 'Rule', 'Message', 'Fix', 'Guide', 'Total matches', 'File', 'Line', 'Column', 'Snippet'],
    rows,
  );
  downloadCSV(csv, 'code-scan-export.csv', 'code-scan-export-btn');
}

function installListeners() {
  if (listenersInstalled) return;
  listenersInstalled = true;
  // Not async: chrome.permissions.request (inside requestSiteAccess) needs the click's user gesture
  document.addEventListener('click', (e) => {
    const el = e.target.closest?.('#code-scan-card [data-cs-action]');
    if (!el) return;
    const action = el.dataset.csAction;
    if (action === 'scan' && !ui.run) runScan(requestSiteAccess());
    else if (action === 'cancel') ui.run?.controller.abort();
    else if (action === 'export') exportCsv();
  });
  document.addEventListener('change', (e) => {
    if (e.target.matches?.('#code-scan-card [data-cs-option="third-party"]')) ui.includeThirdParty = e.target.checked;
  });
}

// Called from displayAdvanced(); returns the card's HTML. Handlers are delegated, so the card can be
// re-rendered at any time, also while a scan is running.
export function buildCodeScanHtml(data, url) {
  installListeners();
  if (ui.run && ui.run.key !== cacheKey(url || '')) ui.run.controller.abort(); // another page was analysed
  if (cacheKey(url || '') !== cacheKey(ui.url || '')) { ui.error = ''; ui.notice = ''; }
  ui.data = data || null;
  ui.url = url || '';
  return `
    <h3 class="section-title">Frontend code scan</h3>
    <div class="cs-card" id="code-scan-card">${renderInner()}</div>`;
}
