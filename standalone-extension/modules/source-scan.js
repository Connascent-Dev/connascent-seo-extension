// Copyright (c) 2026 Connascent. MIT licence: see LICENSE.
// "Scan a local project folder" card for the Advanced tab. The browser cannot read the user's
// source files or start a process, so the scan runs in the local MCP bridge (POST /legacy-scan),
// which calls Google's Modern Web Guidance scanner (legacy-scan). When the bridge is offline the
// card shows the command to run by hand instead.
import { MCP_URL } from './constants.js';
import { escapeHtml } from './utils.js';
import { MODERN_WEB_GUIDE_URL } from './modern-web.js';
import { onMcpStatusChange } from './mcp.js';

const STORAGE_KEY = 'connascentSourceScanPath';
const SCANNER_PACKAGE = 'modern-web-guidance@latest'; // keep in step with SCANNER_PACKAGE in mcp-server/server.js
const SCAN_TIMEOUT_MS = 200000; // the bridge stops the scanner after 180 s
const MAX_FINDINGS_PER_GUIDE = 50;
const MAX_MESSAGE_CHARS = 180;

// Module state survives re-renders of the Advanced tab (displayAdvanced rebuilds it on every analysis)
const state = {
  path: '',
  bridge: 'unknown', // unknown | online | offline | outdated | disabled
  busy: false,
  error: '',
  scan: null, // last response from the bridge: { path, guide, scannedAt, durationMs, result, summary }
  restoreTried: false,
};

try {
  chrome.storage.local.get(STORAGE_KEY).then((stored) => {
    if (typeof stored?.[STORAGE_KEY] === 'string' && !state.path) {
      state.path = stored[STORAGE_KEY];
      const input = document.getElementById('ss-path');
      if (input && !input.value) input.value = state.path;
      renderOffline();
    }
  }).catch(() => {});
} catch { /* no chrome.storage (tests) */ }

function safeGuideUrl(url) {
  return typeof url === 'string' && url.startsWith('https://developer.chrome.com/docs/') ? url : MODERN_WEB_GUIDE_URL;
}

function shorten(text, max = MAX_MESSAGE_CHARS) {
  const s = String(text ?? '').trim();
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}...` : s;
}

// The command for running the scan by hand. A path with a double quote cannot be quoted safely,
// so it falls back to a placeholder.
function manualCommand(path) {
  const p = path && !/["\r\n]/.test(path) ? path : '<path to your project>';
  return `npx -y ${SCANNER_PACKAGE} legacy-scan "${p}" --json`;
}

// ---------------------------------------------------------------------------
// HTML
// ---------------------------------------------------------------------------
export function buildSourceScanHtml() {
  // Wire up the freshly inserted card once displayAdvanced() has set innerHTML (it is synchronous)
  queueMicrotask(hydrate);
  return `
    <h3 class="section-title">Scan a local project folder</h3>
    <div class="ss-card" id="source-scan">
      <p class="ss-intro">Uses Google's official legacy-scan via the local MCP bridge. For developers who have the
        site's source code on this computer: the Modern Web card checks the rendered page, while this scans your
        project's source files with Google's Modern Web Guidance scanner. The scan runs on your computer.</p>
      <label class="ss-label" for="ss-path">Project folder (absolute path)</label>
      <div class="ss-row">
        <input class="ss-input" id="ss-path" type="text" spellcheck="false" autocomplete="off"
          placeholder="C:\\Users\\you\\my-site or /home/you/my-site" value="${escapeHtml(state.path)}">
        <button class="ss-btn" id="ss-scan" type="button">Scan</button>
      </div>
      <div class="ss-status" id="ss-status" role="status" aria-live="polite"></div>
      <div class="ss-offline" id="ss-offline" hidden></div>
      <div class="ss-results" id="ss-results"></div>
    </div>
  `;
}

function buildResultsHtml(scan) {
  const r = scan?.result;
  if (!r || !Array.isArray(r.guides)) return '';
  const total = Number(r.totalFindings) || 0;
  const files = Number(r.scannedFileCount);
  const filesText = Number.isFinite(files) ? `${files} file${files === 1 ? '' : 's'} scanned` : '';
  const when = scan.scannedAt ? new Date(scan.scannedAt).toLocaleTimeString() : '';

  let html = `
    <div class="ss-summary">
      <span class="${total ? 'status-count-warning' : 'ss-ok'}">${total} finding${total === 1 ? '' : 's'}</span>
      ${filesText ? `<span>${escapeHtml(filesText)}</span>` : ''}
      ${when ? `<span class="ss-when">${escapeHtml(when)}</span>` : ''}
    </div>
    <div class="ss-path-used" title="${escapeHtml(scan.path)}">${escapeHtml(scan.path)}${scan.guide ? ` (guide ${escapeHtml(scan.guide)})` : ''}</div>
  `;

  if (total === 0 || r.guides.length === 0) {
    html += '<p class="ss-empty">No legacy patterns found by the deterministic rules.</p>';
  }

  r.guides.forEach((g) => {
    const guideId = String(g?.guideId ?? '');
    const findings = [];
    (Array.isArray(g?.rules) ? g.rules : []).forEach((rule) => {
      (Array.isArray(rule?.findings) ? rule.findings : []).forEach((f) => findings.push({ rule, f }));
    });
    const count = Number(g?.count) || findings.length;
    const shown = findings.slice(0, MAX_FINDINGS_PER_GUIDE);
    html += `
      <details class="ss-guide" open>
        <summary class="ss-guide-head">
          <span class="ss-guide-id">${escapeHtml(guideId)}</span>
          <span class="ss-guide-count">${count}</span>
          <a class="mw-guide" href="${escapeHtml(safeGuideUrl(g?.guideUrl))}" target="_blank" rel="noopener noreferrer"
            title="Modern Web Guidance. Full guide: npx modern-web-guidance retrieve ${escapeHtml(guideId)}">Guide</a>
        </summary>
        <ul class="ss-list">
          ${shown.map(({ rule, f }) => {
            const loc = `${f?.file ?? ''}${f?.line != null ? `:${f.line}` : ''}`;
            const ruleId = String(rule?.ruleId ?? '');
            return `
            <li class="ss-item">
              <div class="ss-item-head">
                <span class="ss-loc" title="${escapeHtml(loc)}">${escapeHtml(loc)}</span>
                ${ruleId && ruleId !== guideId ? `<span class="ss-rule">${escapeHtml(ruleId)}</span>` : ''}
              </div>
              <div class="ss-msg">${escapeHtml(shorten(f?.message))}</div>
              ${f?.lineContent ? `<code class="ss-code" title="${escapeHtml(f.lineContent)}">${escapeHtml(shorten(f.lineContent, 140))}</code>` : ''}
            </li>`;
          }).join('')}
        </ul>
        ${findings.length > shown.length ? `<p class="ss-more">and ${findings.length - shown.length} more. Ask your AI agent to run scan_source_code for the full list.</p>` : ''}
      </details>
    `;
  });

  if (r.note) html += `<p class="ss-note">${escapeHtml(shorten(r.note, 300))}</p>`;
  return html;
}

// ---------------------------------------------------------------------------
// Rendering into the live card (looked up fresh every time: the tab may have been rebuilt)
// ---------------------------------------------------------------------------
function setStatus(text, kind = '') {
  const el = document.getElementById('ss-status');
  if (!el) return;
  el.textContent = text;
  el.className = `ss-status${kind ? ` ${kind}` : ''}`;
}

function renderButton() {
  const btn = document.getElementById('ss-scan');
  if (!btn) return;
  btn.disabled = state.busy || state.bridge === 'disabled' || state.bridge === 'outdated';
  btn.textContent = state.busy ? 'Scanning...' : 'Scan';
  btn.setAttribute('aria-busy', String(state.busy));
}

function renderOffline() {
  const box = document.getElementById('ss-offline');
  if (!box) return;
  const show = state.bridge === 'offline' || state.bridge === 'disabled' || state.bridge === 'outdated';
  box.hidden = !show;
  if (!show) { box.replaceChildren(); return; }
  const input = document.getElementById('ss-path');
  const cmd = manualCommand(input?.value.trim() || state.path);
  const lead = state.bridge === 'disabled'
    ? 'Source scanning is turned off in the local bridge (CONNASCENT_DISABLE_SOURCE_SCAN=1). You can still run the scanner yourself in a terminal:'
    : state.bridge === 'outdated'
      ? 'The local bridge is running, but it is older than 1.4.0 and cannot scan source code. Update the MCP server, or run the scanner yourself in a terminal (needs Node.js 22 or later):'
      : 'The local bridge is not running, so the extension cannot start the scan. Run the scanner yourself in a terminal (needs Node.js 22 or later):';
  box.innerHTML = `
    <p class="ss-offline-lead">${escapeHtml(lead)}</p>
    <div class="ss-cmd-wrap">
      <pre class="ss-cmd" id="ss-cmd" tabindex="0">${escapeHtml(cmd)}</pre>
      <button class="ss-copy" id="ss-copy" type="button">Copy</button>
    </div>
    <p class="ss-offline-hint">To scan from here, ${state.bridge === 'outdated' ? 'update and restart' : 'start'} the bridge:
      <button class="ss-linkbtn" id="ss-open-settings" type="button">Settings &gt; Connect an AI agent</button>.
      No install at all? The Frontend code scan card above checks the page's own scripts and styles in the browser.</p>
  `;
}

function renderResults() {
  const box = document.getElementById('ss-results');
  if (!box) return;
  box.innerHTML = state.scan ? buildResultsHtml(state.scan) : '';
}

function renderAll() {
  renderButton();
  renderOffline();
  renderResults();
  if (state.busy) {
    setStatus('Scanning. The first scan downloads the scanner and can take a minute.', 'busy');
  } else if (state.error) {
    setStatus(state.error, 'error');
  } else if (state.scan) {
    const n = Number(state.scan.result?.totalFindings) || 0;
    setStatus(`Scan finished: ${n} finding${n === 1 ? '' : 's'}.`);
  } else {
    setStatus('');
  }
}

// ---------------------------------------------------------------------------
// Bridge calls
// ---------------------------------------------------------------------------
async function checkBridge() {
  try {
    const res = await fetch(`${MCP_URL}/status`, { signal: AbortSignal.timeout(1500) });
    if (!res.ok) throw new Error(String(res.status));
    const body = await res.json();
    // Bridges older than 1.4.0 do not report sourceScan and have no /legacy-scan endpoint
    state.bridge = body.sourceScan === true ? 'online' : body.sourceScan === false ? 'disabled' : 'outdated';
  } catch {
    state.bridge = 'offline';
  }
  renderButton();
  renderOffline();
  if (state.bridge === 'online') restoreLastScan();
}

// After the panel is reopened, show the bridge's last result (fails silently)
async function restoreLastScan() {
  if (state.restoreTried || state.scan || state.busy) return;
  state.restoreTried = true;
  try {
    const res = await fetch(`${MCP_URL}/legacy-scan/last`, { signal: AbortSignal.timeout(2000) });
    if (!res.ok) return;
    const body = await res.json();
    if (!state.scan && body?.result) {
      state.scan = body;
      renderAll();
    }
  } catch { /* nothing to restore */ }
}

async function runScan() {
  if (state.busy) return;
  const input = document.getElementById('ss-path');
  const path = (input?.value ?? '').trim();
  if (!path) {
    state.error = 'Enter the absolute path of your project folder.';
    renderAll();
    input?.focus();
    return;
  }
  state.path = path;
  try { chrome.storage.local.set({ [STORAGE_KEY]: path }); } catch { /* ignore */ }

  state.busy = true;
  state.error = '';
  renderAll();
  try {
    const res = await fetch(`${MCP_URL}/legacy-scan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path }),
      signal: AbortSignal.timeout(SCAN_TIMEOUT_MS),
    });
    let body = null;
    try { body = await res.json(); } catch { /* not JSON */ }
    if (res.ok && body?.result) {
      state.scan = body;
      state.bridge = 'online';
    } else if (res.status === 404) {
      state.bridge = 'outdated';
      state.error = 'This version of the bridge cannot scan source code. Update the MCP server to 1.4.0 or later.';
    } else if (body?.disabled) {
      state.bridge = 'disabled';
      state.error = String(body.error || 'Source scanning is turned off in the bridge.');
    } else {
      state.error = String(body?.error || `The bridge returned HTTP ${res.status}.`);
    }
  } catch (err) {
    if (err?.name === 'TimeoutError') {
      state.error = 'The scan took too long. Try a smaller folder.';
    } else {
      state.bridge = 'offline';
      state.error = 'Could not reach the local bridge.';
    }
  } finally {
    state.busy = false;
    renderAll();
  }
}

async function copyCommand(btn) {
  const pre = document.getElementById('ss-cmd');
  if (!pre) return;
  let ok = true;
  try {
    await navigator.clipboard.writeText(pre.textContent);
  } catch {
    ok = false;
    const range = document.createRange();
    range.selectNodeContents(pre);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  }
  btn.textContent = ok ? 'Copied' : 'Press Ctrl+C';
  btn.classList.toggle('copied', ok);
  setTimeout(() => {
    btn.textContent = 'Copy';
    btn.classList.remove('copied');
  }, 1800);
}

// ---------------------------------------------------------------------------
// Events: listeners on the card element; a rebuilt tab gets a new element and new listeners
// ---------------------------------------------------------------------------
let statusSubscribed = false;

function hydrate() {
  const card = document.getElementById('source-scan');
  if (!card || card.dataset.ready) return;
  card.dataset.ready = '1';

  card.addEventListener('click', (e) => {
    const target = e.target instanceof Element ? e.target : null;
    if (!target) return;
    if (target.closest('#ss-scan')) runScan();
    else if (target.closest('#ss-copy')) copyCommand(target.closest('#ss-copy'));
    else if (target.closest('#ss-open-settings')) document.getElementById('settings-btn')?.click();
  });
  card.addEventListener('keydown', (e) => {
    // isComposing: Enter that confirms an IME composition must not start a scan
    if (e.key === 'Enter' && !e.isComposing && e.target instanceof Element && e.target.id === 'ss-path') {
      e.preventDefault();
      runScan();
    }
  });
  card.addEventListener('input', (e) => {
    if (e.target instanceof Element && e.target.id === 'ss-path') {
      const pre = document.getElementById('ss-cmd');
      if (pre) pre.textContent = manualCommand(e.target.value.trim());
    }
  });

  if (!statusSubscribed) {
    statusSubscribed = true;
    // The header indicator polls the bridge; follow it so the card switches between online and offline
    onMcpStatusChange((s) => {
      const wasOnline = state.bridge === 'online';
      if (!s.connected) {
        if (state.bridge !== 'offline') { state.bridge = 'offline'; renderButton(); renderOffline(); }
      } else if (!wasOnline) {
        checkBridge();
      }
    });
  }

  renderAll();
  checkBridge();
}
