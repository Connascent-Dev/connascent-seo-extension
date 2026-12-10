// Copyright (c) 2026 Connascent. MIT licence: see LICENSE.
import {
  SCHEMA_DEPRECATED_TYPES, SCHEMA_RESTRICTED_TYPES, FEEDBACK_DURATION_MS, MAX_LINKS_TO_CHECK,
  LINK_CHECK_TIMEOUT_MS, PROGRESS_HIDE_DELAY_MS,
} from './constants.js';
import {
  escapeHtml, getTextStatus, getLanguageName, getCheckIcon, getXIcon, getWarningIcon, getIcon, clickOnEnterOrSpace,
} from './utils.js';
import { setupFilters } from './filters.js';
import { scrollToHeading, scrollToLink, scrollToImage } from './scroll.js';
import { exportLinksToCSV, exportImagesToCSV } from './export.js';
import { getActiveWebTab, requestSiteAccess, hasSiteAccess } from './analysis.js';
import { buildModernWebHtml } from './modern-web.js';
import { buildCodeScanHtml } from './code-scan.js';
import { buildSourceScanHtml } from './source-scan.js';

// Module-level render state — set by popup.js before each display call
let _state = { url: '', domain: '', settings: {}, analysisData: null };

export function setRenderState({ currentUrl, currentDomain, currentSettings, analysisData }) {
  _state.url = currentUrl;
  _state.domain = currentDomain;
  _state.settings = currentSettings;
  _state.analysisData = analysisData;
}

// Social preview images: resolves the URL against the page and returns it only when it is http(s), else ''
function httpImageUrl(value) {
  if (!value) return '';
  try {
    const url = new URL(value, _state.url || undefined);
    return (url.protocol === 'http:' || url.protocol === 'https:') ? url.href : '';
  } catch {
    return '';
  }
}

// nofollowHighlightedTabId lives here — only display functions use it
let nofollowHighlightedTabId = null;

// Called from popup.js beforeunload handler
export function cleanupNofollowHighlights() {
  if (nofollowHighlightedTabId !== null) removeNofollowHighlights(nofollowHighlightedTabId);
}

// Called from popup.js tabs.onUpdated listener
export function clearNofollowState(tabId) {
  if (nofollowHighlightedTabId !== null && tabId === nofollowHighlightedTabId) {
    nofollowHighlightedTabId = null;
  }
}

export function updateToolLinks() {
  const encodedUrl = encodeURIComponent(_state.url);
  const encodedDomain = encodeURIComponent(_state.domain);

  // SEO Tools
  document.getElementById('tool-archive').href = `https://web.archive.org/web/${_state.domain}`;
  document.getElementById('tool-pagespeed').href = `https://pagespeed.web.dev/report?url=${encodedUrl}`;
  document.getElementById('tool-richresults').href = `https://search.google.com/test/rich-results?url=${encodedUrl}`;
  document.getElementById('tool-securityheaders').href = `https://securityheaders.com/?q=${encodedUrl}`;
  document.getElementById('tool-w3validator').href = `https://validator.w3.org/nu/?doc=${encodedUrl}`;
  document.getElementById('tool-dnschecker').href = `https://dnschecker.org/#A/${_state.domain}`;
  document.getElementById('tool-whois').href = `https://who.is/whois/${_state.domain}`;

  // Search Tools
  document.getElementById('tool-google-site').href = `https://www.google.com/search?q=site:${encodedDomain}`;
  document.getElementById('tool-bing').href = `https://www.bing.com/search?q=site:${encodedDomain}`;

  // External sites opened in a new tab get no window.opener and no Referer with the analyzed URL
  document.querySelectorAll('a.tool-link[target="_blank"]').forEach((a) => { a.rel = 'noopener noreferrer'; });
}

export function setLoadingState() {
  const loadingHTML = '<div class="loading-state">Analyzing page...</div>';
  document.getElementById('overview').innerHTML = loadingHTML;
  document.getElementById('headings').innerHTML = loadingHTML;
  document.getElementById('links').innerHTML = loadingHTML;
  document.getElementById('images').innerHTML = loadingHTML;
  document.getElementById('schema').innerHTML = loadingHTML;
  document.getElementById('social').innerHTML = loadingHTML;
}

export function showError(message) {
  const errorHTML = `<div class="empty-state" role="alert"><div class="icon" aria-hidden="true">${getWarningIcon()}</div><p>${escapeHtml(message)}</p></div>`;
  document.getElementById('overview').innerHTML = errorHTML;
}

export function displayResults(data, { lighthouseLoading = false, fromCache = false } = {}) { // E5: sync — errors propagate to caller
  displayOverview(data, { lighthouseLoading, fromCache });
  displayHeadings(data.headings);
  displayLinks(data.links);
  displayImages(data.images);
  displaySchema(data.schema);
  displaySocial(data.social);
  displayAdvanced(data);
}

export function buildLighthouseHtml(data, psUrl, loading) {
  if (data.pageSpeed) {
    const s = data.pageSpeed.scores;
    const c = data.pageSpeed.cwv;
    const scoreClass = v => v >= 90 ? 'good' : v >= 50 ? 'ok' : 'poor';
    const cwvMs = (ms) => ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${ms}ms`;
    const cwvBadges = [
      c.lcp !== null ? `<span class="cwv-badge ${c.lcpRating}">LCP ${cwvMs(c.lcp)}</span>` : '',
      c.cls !== null ? `<span class="cwv-badge ${c.clsRating}">CLS ${(c.cls / 100).toFixed(2)}</span>` : '',
      c.inp !== null ? `<span class="cwv-badge ${c.inpRating}">INP ${c.inp}ms</span>` : '',
    ].filter(Boolean).join('');

    const ai = data.pageSpeed.auditIssues;
    const allIssues = [
      ...(ai?.accessibility || []).map(a => ({ ...a, cat: 'Accessibility', catClass: 'cat-a11y' })),
      ...(ai?.seo || []).map(a => ({ ...a, cat: 'SEO', catClass: 'cat-seo' })),
      ...(ai?.bestPractices || []).map(a => ({ ...a, cat: 'Best Practices', catClass: 'cat-bp' })),
    ];
    const LH_ISSUES_VISIBLE = 5;
    const auditRow = a => `
      <div class="lh-audit-row">
        <span class="lh-audit-cat ${a.catClass}">${a.cat}</span>
        <span class="lh-audit-title">${escapeHtml(a.title)}</span>
        ${a.value ? `<span class="lh-audit-value">${escapeHtml(a.value)}</span>` : ''}
      </div>`;
    const visibleIssues = allIssues.slice(0, LH_ISSUES_VISIBLE);
    const hiddenIssues  = allIssues.slice(LH_ISSUES_VISIBLE);
    const auditIssuesHtml = allIssues.length > 0 ? `
      <div class="lh-audit-issues">
        <div class="lh-audit-issues-title">Audit Issues (${allIssues.length})</div>
        ${visibleIssues.map(auditRow).join('')}
        ${hiddenIssues.length > 0 ? `
          <details class="lh-audit-more">
            <summary>${hiddenIssues.length} more issue${hiddenIssues.length > 1 ? 's' : ''}</summary>
            ${hiddenIssues.map(auditRow).join('')}
          </details>` : ''}
      </div>` : '';

    return `
      <div class="lighthouse-section" id="overview-lighthouse">
        <div class="lighthouse-header">
          <div class="section-title">Lighthouse (mobile)</div>
          <a href="${escapeHtml(psUrl)}" target="_blank" rel="noopener noreferrer" class="pagespeed-link">Open in PageSpeed</a>
        </div>
        <div class="scores-grid">
          <div class="score-card">
            <div class="score-value ${scoreClass(s.performance)}">${s.performance}</div>
            <div class="score-label">Performance</div>
          </div>
          <div class="score-card">
            <div class="score-value ${scoreClass(s.accessibility)}">${s.accessibility}</div>
            <div class="score-label">Accessibility</div>
          </div>
          <div class="score-card">
            <div class="score-value ${scoreClass(s.seo)}">${s.seo}</div>
            <div class="score-label">SEO</div>
          </div>
          <div class="score-card">
            <div class="score-value ${scoreClass(s.bestPractices)}">${s.bestPractices}</div>
            <div class="score-label">Best Practices</div>
          </div>
        </div>
        ${cwvBadges ? `<div class="cwv-row">${cwvBadges}</div>` : ''}
        ${auditIssuesHtml}
      </div>`;
  }
  if (loading) {
    return `
      <div class="lighthouse-section" id="overview-lighthouse">
        <div class="lighthouse-header">
          <div class="section-title">Lighthouse (mobile)</div>
        </div>
        <div class="lighthouse-loading-msg">Fetching scores...</div>
      </div>`;
  }
  return `
    <div class="lighthouse-section" id="overview-lighthouse">
      <div class="lighthouse-header">
        <div class="section-title">Lighthouse</div>
        <a href="${escapeHtml(psUrl)}" target="_blank" rel="noopener noreferrer" class="pagespeed-link">Open in PageSpeed</a>
      </div>
      <div class="lighthouse-unavailable">
        ${escapeHtml(data.pageSpeedError) || 'Scores unavailable — add a free API key in Settings or use the link above.'}
      </div>
    </div>`;
}

export function buildSourcesHtml(data, loading, fromCache = false) {
  const lhState = data.pageSpeed ? 'ok' : (loading ? 'loading' : 'na');
  const lhIcon = data.pageSpeed ? getCheckIcon() : (loading ? '' : getWarningIcon());
  const lhLabel = (loading && !data.pageSpeed) ? 'Lighthouse...' : 'Lighthouse';
  // E3: dim the scan badge when loaded from cache — the MCP server may not have this scan in memory
  const scanBadge = data.scanId
    ? `<button class="scan-id-badge${fromCache ? ' scan-id-badge--cached' : ''}" id="scan-id-copy-btn" data-scanid="${data.scanId}" title="${fromCache ? 'Cached result — MCP server may not have this scan' : 'Copy scan ID'}">#${data.scanId}</button>`
    : '';
  return `
    <div class="sources-row" id="overview-sources-row">
      <span class="source-badge ok">
        ${getCheckIcon()} SEO scan
      </span>
      <span class="source-badge ${lhState}">
        ${lhIcon} ${lhLabel}
      </span>
      ${scanBadge}
    </div>`;
}

export function updateLighthouseInDOM(data, forUrl) {
  if (forUrl !== _state.url) return;
  const psUrl = `https://pagespeed.web.dev/?url=${encodeURIComponent(_state.url)}`;
  const lhEl = document.getElementById('overview-lighthouse');
  const srcEl = document.getElementById('overview-sources-row');
  if (lhEl) lhEl.outerHTML = buildLighthouseHtml(data, psUrl, false);
  if (srcEl) srcEl.outerHTML = buildSourcesHtml(data, false);
  attachScanIdCopyHandler();
}

export function attachScanIdCopyHandler() {
  const btn = document.getElementById('scan-id-copy-btn');
  if (!btn) return;
  btn.addEventListener('click', () => {
    const id = btn.dataset.scanid;
    navigator.clipboard.writeText(`#${id}`).then(() => {
      btn.textContent = 'Copied!';
      setTimeout(() => { btn.textContent = `#${id}`; }, 1500);
    }).catch(() => {
      btn.textContent = 'Copy failed';
      setTimeout(() => { btn.textContent = `#${id}`; }, 1500);
    });
  });
}

export function displayOverview(data, { lighthouseLoading = false, fromCache = false } = {}) {
  const container = document.getElementById('overview');

  // Title analysis
  const titleLength = data.title ? data.title.length : 0;
  const titleStatus = getTextStatus(data.title, 30, 60);
  const titleBadge = getTitleBadge(titleLength, titleStatus);

  // Description analysis
  const descLength = data.metaDescription ? data.metaDescription.length : 0;
  const descStatus = getTextStatus(data.metaDescription, 120, 160);
  const descBadge = getDescriptionBadge(descLength, descStatus);

  // Indexable analysis
  const robotsContent = data.robots ? data.robots.toLowerCase() : '';
  const isNoIndex = robotsContent.includes('noindex');
  const indexableBadge = isNoIndex
    ? `<span class="status-badge error">${getXIcon()} Not Indexable</span>`
    : `<span class="status-badge success">${getCheckIcon()} Indexable</span>`;

  // Canonical analysis
  const hasCanonical = !!data.canonical;
  // Compare resolved URLs, so https://example.com and https://example.com/ (or a relative canonical) still match
  const sameUrl = (a, b) => {
    try {
      const x = new URL(a, b), y = new URL(b);
      x.hash = ''; y.hash = '';
      return x.href === y.href;
    } catch { return a === b; }
  };
  const isSelfReferencing = hasCanonical && sameUrl(data.canonical, _state.url);
  const canonicalBadge = !hasCanonical
    ? `<span class="status-badge warning">${getWarningIcon()} No Canonical</span>`
    : isSelfReferencing
      ? `<span class="status-badge success">${getCheckIcon()} Self-referencing</span>`
      : `<span class="status-badge warning">${getWarningIcon()} Different URL</span>`;

  // Lighthouse and sources row — updated live when PageSpeed resolves
  const psUrl = `https://pagespeed.web.dev/?url=${encodeURIComponent(_state.url)}`;
  const lighthouseHtml = buildLighthouseHtml(data, psUrl, lighthouseLoading);
  const sourcesHtml = buildSourcesHtml(data, lighthouseLoading, fromCache);

  container.innerHTML = `
    ${sourcesHtml}
    ${lighthouseHtml}
    <div class="stats-grid">
      <div class="stat-card">
        <div class="value">${data.wordCount}</div>
        <div class="label">Words</div>
      </div>
      <div class="stat-card">
        <div class="value">${data.headings.total}</div>
        <div class="label">Headings</div>
      </div>
      <div class="stat-card">
        <div class="value">${data.links.total}</div>
        <div class="label">Links</div>
      </div>
      <div class="stat-card">
        <div class="value">${data.images.total}</div>
        <div class="label">Images</div>
      </div>
    </div>

    <div class="overview-item">
      <div class="overview-item-header">
        <span class="overview-item-title">${getIcon('title')} Title</span>
        ${titleBadge}
      </div>
      <div class="overview-item-content">${escapeHtml(data.title) || 'Not found'}</div>
    </div>

    <div class="overview-item">
      <div class="overview-item-header">
        <span class="overview-item-title">${getIcon('description')} Description</span>
        ${descBadge}
      </div>
      <div class="overview-item-content">${escapeHtml(data.metaDescription) || 'Not found'}</div>
    </div>

    <div class="overview-item">
      <div class="overview-item-header">
        <span class="overview-item-title">${getIcon('url')} URL</span>
        ${indexableBadge}
      </div>
      <div class="overview-item-content">${escapeHtml(_state.url) || 'Unknown'}</div>
    </div>

    <div class="overview-item">
      <div class="overview-item-header">
        <span class="overview-item-title">${getIcon('canonical')} Canonical</span>
        ${canonicalBadge}
      </div>
      <div class="overview-item-content">${escapeHtml(data.canonical) || 'Not set'}</div>
    </div>

    <div class="overview-item">
      <div class="overview-item-header">
        <span class="overview-item-title">${getIcon('robots')} Robots</span>
        ${!data.robots
          ? `<span class="status-badge success">${getCheckIcon()} Default</span>`
          : isNoIndex
            ? `<span class="status-badge error">${getXIcon()} noindex</span>`
            : `<span class="status-badge success">${getCheckIcon()} index</span>`
        }
      </div>
      <div class="overview-item-content">${escapeHtml(data.robots) || 'Not set - using default: index, follow'}</div>
    </div>

    <div class="overview-item">
      <div class="overview-item-header">
        <span class="overview-item-title">${getIcon('language')} Language</span>
        ${data.lang && data.lang.html
          ? `<span class="status-badge success">${getCheckIcon()} ${escapeHtml(data.lang.html)}</span>`
          : `<span class="status-badge warning">${getWarningIcon()} Not set</span>`
        }
      </div>
      <div class="overview-item-content">${data.lang && data.lang.html ? escapeHtml(data.lang.html) : 'No lang attribute on &lt;html&gt; tag'}</div>
    </div>

    <div class="overview-item">
      <div class="overview-item-header">
        <span class="overview-item-title">${getIcon('publisher')} Publisher</span>
        ${data.publisher && (data.publisher.siteName || data.publisher.author || data.publisher.publisher)
          ? `<span class="status-badge success">${getCheckIcon()} Found</span>`
          : `<span class="status-badge warning">${getWarningIcon()} Not set</span>`
        }
      </div>
      <div class="overview-item-content">${
        data.publisher && data.publisher.siteName
          ? escapeHtml(data.publisher.siteName)
          : data.publisher && data.publisher.author
            ? escapeHtml(data.publisher.author)
            : data.publisher && data.publisher.publisher
              ? escapeHtml(data.publisher.publisher)
              : 'No publisher/author info found'
      }</div>
    </div>

    <h3 class="section-title">Site Files</h3>
    <div class="site-files-grid">
      <a class="site-file-link" href="https://${escapeHtml(_state.domain)}/robots.txt" target="_blank" rel="noopener noreferrer">
        ${getIcon('robots')}
        <span class="site-file-info">
          <span class="site-file-name">robots.txt</span>
          <span class="site-file-url">${escapeHtml(_state.domain)}/robots.txt</span>
        </span>
      </a>
      <a class="site-file-link" href="https://${escapeHtml(_state.domain)}/sitemap.xml" target="_blank" rel="noopener noreferrer">
        ${getIcon('sitemap')}
        <span class="site-file-info">
          <span class="site-file-name">sitemap.xml</span>
          <span class="site-file-url">${escapeHtml(_state.domain)}/sitemap.xml</span>
        </span>
      </a>
    </div>
  `;
  attachScanIdCopyHandler();
}

export function getTitleBadge(length, status) {
  if (length === 0) {
    return `<span class="status-badge error">${getXIcon()} Missing</span>`;
  }
  if (status === 'success') {
    return `<span class="status-badge success">${getCheckIcon()} ${length} characters</span>`;
  }
  if (length < 30) {
    return `<span class="status-badge warning">${getWarningIcon()} Too short (${length})</span>`;
  }
  return `<span class="status-badge warning">${getWarningIcon()} Too long (${length})</span>`;
}

export function getDescriptionBadge(length, status) {
  if (length === 0) {
    return `<span class="status-badge error">${getXIcon()} Missing</span>`;
  }
  if (status === 'success') {
    return `<span class="status-badge success">${getCheckIcon()} ${length} characters</span>`;
  }
  if (length < 120) {
    return `<span class="status-badge warning">${getWarningIcon()} Too short (${length})</span>`;
  }
  return `<span class="status-badge warning">${getWarningIcon()} Too long (${length})</span>`;
}

export function displayHeadings(headings) {
  const container = document.getElementById('headings');

  if (!headings.list || headings.list.length === 0) {
    container.innerHTML = `<div class="empty-state">${getIcon('heading')}<p>No headings found</p></div>`;
    return;
  }

  let html = `
    <div class="filter-row">
      <div class="filter-buttons" id="heading-filters">
        <button class="filter-btn active" data-filter="all">All <span class="count">${headings.total}</span></button>
        <button class="filter-btn" data-filter="h1">H1 <span class="count">${headings.h1Count}</span></button>
        <button class="filter-btn" data-filter="h2">H2 <span class="count">${headings.h2Count}</span></button>
        <button class="filter-btn" data-filter="h3">H3 <span class="count">${headings.h3Count}</span></button>
        <button class="filter-btn" data-filter="h456">H4-H6 <span class="count">${headings.h4Count + headings.h5Count + headings.h6Count}</span></button>
      </div>
      <button class="copy-btn" id="copy-headings-btn" title="Copy visible headings">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
        </svg>
        <span>Copy</span>
      </button>
    </div>
  `;

  // Warning for multiple H1s
  if (headings.h1Count > 1) {
    html += `<div class="result-item warning"><h4>Warning</h4><p>Multiple H1 tags found (${headings.h1Count}). Consider using only one H1 per page.</p></div>`;
  } else if (headings.h1Count === 0) {
    html += `<div class="result-item error"><h4>Error</h4><p>No H1 tag found. Every page should have exactly one H1.</p></div>`;
  }

  html += '<div class="list-container heading-list" id="headings-list">';

  headings.list.forEach((h, index) => {
    const indent = Math.max(0, (parseInt(h.level.charAt(1)) - 1) * 16) || 0;
    const filterClass = h.level === 'h4' || h.level === 'h5' || h.level === 'h6' ? 'h456' : h.level;
    html += `
      <div class="heading-row" role="button" tabindex="0" title="Show on page" data-type="${filterClass}" data-index="${index}" style="padding-left: ${indent}px">
        <span class="heading-tag ${h.level}">${h.level.toUpperCase()}</span>
        <span class="heading-text">${escapeHtml(h.text)}</span>
      </div>
    `;
  });

  html += '</div>';
  container.innerHTML = html;

  // Add filter event listeners
  setupFilters('heading-filters', 'headings-list');

  // Add copy button event listener
  const copyBtn = document.getElementById('copy-headings-btn');
  if (copyBtn) {
    copyBtn.addEventListener('click', () => {
      copyVisibleHeadings();
    });
  }

  // Add click to scroll functionality for heading rows
  clickOnEnterOrSpace(container, '.heading-row');
  const headingRows = container.querySelectorAll('.heading-row');
  headingRows.forEach(row => {
    row.addEventListener('click', async () => {
      const index = parseInt(row.dataset.index);
      if (Number.isInteger(index)) await scrollToHeading(index);
    });
  });
}

export function copyVisibleHeadings() {
  const listContainer = document.getElementById('headings-list');
  if (!listContainer) return;
  const visibleItems = listContainer.querySelectorAll('.heading-row:not(.hidden)');

  let textToCopy = '';
  visibleItems.forEach(item => {
    const tag = item.querySelector('.heading-tag').textContent;
    const text = item.querySelector('.heading-text').textContent;
    textToCopy += `${tag}: ${text}\n`;
  });

  navigator.clipboard.writeText(textToCopy.trim()).then(() => {
    const copyBtn = document.getElementById('copy-headings-btn');
    const originalHTML = copyBtn.innerHTML;
    copyBtn.innerHTML = `
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <polyline points="20 6 9 17 4 12"></polyline>
      </svg>
      <span>Copied!</span>
    `;
    copyBtn.classList.add('copied');

    setTimeout(() => {
      copyBtn.innerHTML = originalHTML;
      copyBtn.classList.remove('copied');
    }, FEEDBACK_DURATION_MS);
  }).catch(() => {
    const copyBtn = document.getElementById('copy-headings-btn');
    if (copyBtn) {
      const originalHTML = copyBtn.innerHTML;
      copyBtn.innerHTML = `<span>Copy failed</span>`;
      setTimeout(() => { copyBtn.innerHTML = originalHTML; }, FEEDBACK_DURATION_MS);
    }
  });
}

export function displayLinks(links) {
  const container = document.getElementById('links');

  // Links with href="#" or href="javascript:..." are in the list (and counted in total)
  // but intentionally excluded from internal/external counts — they aren't real navigational links.
  const uncategorised = links.total - links.internal - links.external;

  let html = `
    <div class="filter-row">
      <div class="filter-buttons" id="link-filters">
        <button class="filter-btn active" data-filter="all">All <span class="count">${links.total}</span></button>
        <button class="filter-btn" data-filter="internal">Internal <span class="count">${links.internal}</span></button>
        <button class="filter-btn" data-filter="external">External <span class="count">${links.external}</span></button>
        <button class="filter-btn" data-filter="nofollow">Nofollow <span class="count">${links.nofollow}</span></button>
      </div>
      <button class="copy-btn export-btn" id="export-links-btn" title="Export to CSV">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
          <polyline points="7 10 12 15 17 10"></polyline>
          <line x1="12" y1="15" x2="12" y2="3"></line>
        </svg>
        <span>Export CSV</span>
      </button>
    </div>
    ${uncategorised > 0 ? `<p class="note-small">${uncategorised} anchor/utility link${uncategorised > 1 ? 's' : ''} (#, javascript:) counted in All but excluded from type filters.</p>` : ''}
  `;

  if (links.list && links.list.length > 0) {
    html += '<div class="list-container links-list" id="links-list">';

    links.list.forEach((link, index) => {
      const isNofollow = link.rel && link.rel.includes('nofollow');
      let typeClass = link.isExternal ? 'external' : 'internal';
      if (isNofollow) typeClass += ' nofollow';

      const tagClass = link.isExternal ? 'external' : '';
      html += `
        <div class="list-item link-row ${link.isExternal ? 'warning' : ''}" role="button" tabindex="0" title="Show on page" data-type="${typeClass}" data-index="${index}">
          <span class="tag ${tagClass}">${link.isExternal ? 'EXT' : 'INT'}</span>
          ${isNofollow ? '<span class="tag nofollow">NF</span>' : ''}
          <span class="text">${escapeHtml(link.text || 'No text')}</span>
          <div class="meta">${escapeHtml(link.href)}</div>
        </div>
      `;
    });

    html += '</div>';
  }

  container.innerHTML = html;

  // Add filter event listeners
  setupFilters('link-filters', 'links-list');

  // Add click to scroll functionality for link rows
  clickOnEnterOrSpace(container, '.link-row');
  const linkRows = container.querySelectorAll('.link-row');
  linkRows.forEach(row => {
    row.addEventListener('click', async () => {
      const index = parseInt(row.dataset.index);
      if (Number.isInteger(index)) await scrollToLink(index);
    });
  });

  // Add export button event listener
  const exportBtn = document.getElementById('export-links-btn');
  if (exportBtn) {
    exportBtn.addEventListener('click', () => {
      exportLinksToCSV(_state.analysisData);
    });
  }
}

export function displayImages(images) {
  const container = document.getElementById('images');

  const coverage = images.total > 0 ? Math.round((images.withAlt / images.total) * 100) : 0;
  const coverageClass = coverage === 100 ? 'excellent' : (coverage >= 80 ? 'good' : (coverage >= 50 ? 'warning' : 'poor'));

  let html = `
    <div class="images-summary">
      <div class="coverage-bar">
        <div class="coverage-fill ${coverageClass}" style="width: ${coverage}%"></div>
      </div>
      <div class="coverage-text">
        <span class="coverage-percent">${coverage}%</span> alt coverage
        <span class="coverage-detail">(${images.withAlt}/${images.total} images)</span>
      </div>
    </div>

    <div class="filter-row">
      <div class="filter-buttons" id="image-filters">
        <button class="filter-btn active" data-filter="all">All <span class="count">${images.total}</span></button>
        <button class="filter-btn" data-filter="withalt">Has Alt <span class="count">${images.withAlt}</span></button>
        <button class="filter-btn" data-filter="noalt">Missing <span class="count">${images.missingAlt}</span></button>
      </div>
      <button class="copy-btn export-btn" id="export-images-btn" title="Export to CSV">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
          <polyline points="7 10 12 15 17 10"></polyline>
          <line x1="12" y1="15" x2="12" y2="3"></line>
        </svg>
        <span>CSV</span>
      </button>
    </div>
  `;

  if (images.list && images.list.length > 0) {
    html += '<div class="images-list" id="images-list">';

    images.list.forEach((img, index) => {
      const hasAlt = img.alt && img.alt.trim() !== '';
      const typeClass = hasAlt ? 'withalt' : 'noalt';
      html += `
        <div class="image-row ${hasAlt ? 'has-alt' : 'no-alt'}" role="button" tabindex="0" title="Show on page" data-type="${typeClass}" data-index="${index}">
          <div class="image-status ${hasAlt ? 'ok' : 'missing'}" aria-hidden="true">
            ${hasAlt ? '✓' : '✕'}
          </div>
          <div class="image-info">
            <div class="image-alt">${escapeHtml(img.alt || 'No alt text')}</div>
            <div class="image-src">${escapeHtml(img.src)}</div>
          </div>
        </div>
      `;
    });

    html += '</div>';
  } else {
    html += '<div class="empty-state"><p>No images found on this page</p></div>';
  }

  container.innerHTML = html;

  // Add filter event listeners
  setupFilters('image-filters', 'images-list');

  // Add click to scroll functionality for image rows
  clickOnEnterOrSpace(container, '.image-row');
  const imageRows = container.querySelectorAll('.image-row');
  imageRows.forEach(row => {
    row.addEventListener('click', async () => {
      const index = parseInt(row.dataset.index);
      if (Number.isInteger(index)) await scrollToImage(index);
    });
  });

  // Add export button event listener
  const exportBtn = document.getElementById('export-images-btn');
  if (exportBtn) {
    exportBtn.addEventListener('click', () => {
      exportImagesToCSV(_state.analysisData);
    });
  }
}

export function getSchemaBlockIssues(block) {
  const issues = [];

  // Check @context
  const ctx = block['@context'];
  if (!ctx) {
    issues.push({ level: 'error', msg: 'Missing @context — required for Google to process this block' });
  } else if (typeof ctx === 'string' && ctx.toLowerCase().startsWith('http://')) {
    issues.push({ level: 'warning', msg: '@context uses http:// — should be https://schema.org' });
  }

  // Check @type (top-level)
  const rawType = block['@type'];
  if (rawType) {
    const types = Array.isArray(rawType) ? rawType : [rawType];
    types.forEach(t => {
      if (SCHEMA_DEPRECATED_TYPES.has(t)) {
        issues.push({ level: 'error', msg: `${escapeHtml(t)} is deprecated — no longer generates rich results` });
      } else if (SCHEMA_RESTRICTED_TYPES.has(t)) {
        issues.push({ level: 'warning', msg: `${escapeHtml(t)} is restricted to government and healthcare sites (since August 2023)` });
      }
    });
  }

  // Check @graph items
  if (Array.isArray(block['@graph'])) {
    block['@graph'].forEach(item => {
      if (!item['@type']) return;
      const types = Array.isArray(item['@type']) ? item['@type'] : [item['@type']];
      types.forEach(t => {
        if (SCHEMA_DEPRECATED_TYPES.has(t)) {
          issues.push({ level: 'error', msg: `@graph: ${escapeHtml(t)} is deprecated — no longer generates rich results` });
        } else if (SCHEMA_RESTRICTED_TYPES.has(t)) {
          issues.push({ level: 'warning', msg: `@graph: ${escapeHtml(t)} is restricted to government and healthcare sites (since August 2023)` });
        }
      });
    });
  }

  return issues;
}

export function displaySchema(schema) {
  const container = document.getElementById('schema');

  if (!schema.found || schema.data.length === 0) {
    container.innerHTML = `
      <div class="schema-status missing">
        <span class="schema-status-icon" aria-hidden="true">✕</span>
        <span class="schema-status-text">No structured data found</span>
      </div>
      <p class="schema-hint">Consider adding JSON-LD structured data to improve search appearance and enable rich results.</p>
    `;
    return;
  }

  // Pre-compute validation issues for all blocks
  const blockIssues = schema.data.map(block => getSchemaBlockIssues(block));
  const totalErrors = blockIssues.reduce((sum, issues) => sum + issues.filter(i => i.level === 'error').length, 0);
  const totalWarnings = blockIssues.reduce((sum, issues) => sum + issues.filter(i => i.level === 'warning').length, 0);

  let statusExtra = '';
  if (totalErrors > 0 || totalWarnings > 0) {
    const parts = [];
    if (totalErrors > 0) parts.push(`<span class="status-count-error">${totalErrors} error${totalErrors > 1 ? 's' : ''}</span>`);
    if (totalWarnings > 0) parts.push(`<span class="status-count-warning">${totalWarnings} warning${totalWarnings > 1 ? 's' : ''}</span>`);
    statusExtra = ` · ${parts.join(' · ')}`;
  }

  let html = `
    <div class="schema-status found">
      <span class="schema-status-icon" aria-hidden="true">✓</span>
      <span class="schema-status-text">${schema.data.length} schema block${schema.data.length > 1 ? 's' : ''} found${statusExtra}</span>
    </div>
  `;

  // Schema type tags — color-coded by validation status
  if (schema.types.length > 0) {
    html += '<div class="schema-type-tags">';
    schema.types.forEach(type => {
      const safeType = escapeHtml(String(type));
      const tagClass = SCHEMA_DEPRECATED_TYPES.has(type)
        ? 'schema-type-tag deprecated'
        : SCHEMA_RESTRICTED_TYPES.has(type)
          ? 'schema-type-tag restricted'
          : 'schema-type-tag';
      const titleAttr = SCHEMA_DEPRECATED_TYPES.has(type)
        ? ' title="Deprecated — no longer generates rich results"'
        : SCHEMA_RESTRICTED_TYPES.has(type)
          ? ' title="Restricted — government and healthcare sites only"'
          : '';
      html += `<span class="${tagClass}"${titleAttr}>${safeType}</span>`;
    });
    html += '</div>';
  }

  // Schema blocks
  schema.data.forEach((block, index) => {
    const blockType = block['@type'] || 'Schema';
    const blockTypes = Array.isArray(blockType) ? blockType.join(', ') : String(blockType);
    const safeBlockTypes = escapeHtml(blockTypes);
    const issues = blockIssues[index];

    let issuesBadge = '';
    if (issues.length > 0) {
      const errorCount = issues.filter(i => i.level === 'error').length;
      const warnCount = issues.filter(i => i.level === 'warning').length;
      if (errorCount > 0) {
        issuesBadge = `<span class="schema-issue-badge error">${errorCount} issue${errorCount > 1 ? 's' : ''}</span>`;
      } else if (warnCount > 0) {
        issuesBadge = `<span class="schema-issue-badge warning">${warnCount} warning${warnCount > 1 ? 's' : ''}</span>`;
      }
    }

    const issuesList = issues.length > 0
      ? `<div class="schema-item-issues">${issues.map(i => `<div class="schema-issue ${i.level}">${i.msg}</div>`).join('')}</div>`
      : '';

    html += `
      <div class="schema-item">
        <div class="schema-item-header" data-index="${index}">
          <div class="schema-item-title">
            <span class="schema-item-type">${safeBlockTypes}</span>
            ${issuesBadge}
          </div>
          <div class="schema-item-actions">
            <button type="button" class="schema-copy-btn" data-index="${index}" title="Copy JSON" aria-label="Copy JSON for ${safeBlockTypes}">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
              </svg>
            </button>
            <button type="button" class="schema-toggle-btn" aria-expanded="false" aria-controls="schema-content-${index}" aria-label="Show JSON for ${safeBlockTypes}">
              <svg class="schema-item-toggle" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <polyline points="6 9 12 15 18 9"></polyline>
              </svg>
            </button>
          </div>
        </div>
        ${issuesList}
        <div class="schema-item-content" id="schema-content-${index}">
          <pre class="schema-code" tabindex="0">${escapeHtml(JSON.stringify(block, null, 2))}</pre>
        </div>
      </div>
    `;
  });

  container.innerHTML = html;

  // Add toggle functionality
  container.querySelectorAll('.schema-item-header').forEach(header => {
    header.addEventListener('click', (e) => {
      // Don't toggle if clicking the copy button
      if (e.target.closest('.schema-copy-btn')) return;

      const index = header.dataset.index;
      const content = document.getElementById(`schema-content-${index}`);
      const toggle = header.querySelector('.schema-item-toggle');

      const expanded = content ? content.classList.toggle('expanded') : false;
      if (toggle) toggle.classList.toggle('expanded', expanded);
      header.querySelector('.schema-toggle-btn')?.setAttribute('aria-expanded', String(expanded));
    });
  });

  // Add copy functionality
  container.querySelectorAll('.schema-copy-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const index = parseInt(btn.dataset.index);
      const jsonStr = JSON.stringify(schema.data[index], null, 2);

      const copySvg = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>`;
      navigator.clipboard.writeText(jsonStr).then(() => {
        btn.innerHTML = `
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <polyline points="20 6 9 17 4 12"></polyline>
          </svg>
        `;
        btn.classList.add('copied');
        setTimeout(() => {
          btn.innerHTML = copySvg;
          btn.classList.remove('copied');
        }, 1500);
      }).catch(() => {
        btn.innerHTML = `<span style="font-size:10px">Failed</span>`;
        setTimeout(() => { btn.innerHTML = copySvg; }, 1500);
      });
    });
  });
}

export function displaySocial(social) {
  const container = document.getElementById('social');

  // Q9: guard against null/undefined social fields (e.g. if getSocialTags threw)
  if (!social || typeof social.og !== 'object' || social.og === null ||
      typeof social.twitter !== 'object' || social.twitter === null) {
    container.innerHTML = `<div class="empty-state">${getIcon('social')}<p>Could not load social tags</p></div>`;
    return;
  }

  const ogCount = Object.keys(social.og).length;
  const twitterCount = Object.keys(social.twitter).length;

  if (ogCount === 0 && twitterCount === 0) {
    container.innerHTML = `
      <div class="empty-state">
        ${getIcon('social')}
        <p>No social meta tags found</p>
        <p class="empty-hint">Add Open Graph and Twitter Card tags for better social sharing</p>
      </div>
    `;
    return;
  }

  let html = '';

  // Facebook/Open Graph Preview Card
  const ogStatus = ogCount >= 4 ? 'complete' : ogCount > 0 ? 'partial' : 'missing';
  const ogStatusText = ogCount >= 4 ? 'Complete' : ogCount > 0 ? `${ogCount} tags` : 'Missing';
  const ogTitle = social.og.title || 'No title set';
  const ogDesc = social.og.description || 'No description set';
  const ogImage = social.og.image || '';
  const ogSiteName = social.og.site_name || _state.domain;

  html += `
    <div class="social-preview-card" id="og-preview">
      <div class="social-preview-header">
        <div class="social-preview-platform">
          <span class="platform-icon facebook">f</span>
          <span>Facebook Preview</span>
        </div>
        <span class="social-preview-status ${ogStatus}">${ogStatusText}</span>
      </div>
      <div class="social-preview-image ${ogImage ? '' : 'no-image'}">
        ${httpImageUrl(ogImage)
          // P13: only http(s) image URLs are previewed (data:, blob:, javascript: etc. render no image);
          // escapeHtml escapes quotes, so the URL cannot break out of the src attribute
          ? `<img src="${escapeHtml(httpImageUrl(ogImage))}" alt="OG Image" id="og-preview-img">`
          : (ogImage ? 'Image URL is not http(s)' : 'No image set')}
      </div>
      <div class="social-preview-content">
        <div class="social-preview-site">${escapeHtml(ogSiteName)}</div>
        <div class="social-preview-title">${escapeHtml(ogTitle)}</div>
        <div class="social-preview-desc">${escapeHtml(ogDesc)}</div>
        ${ogCount > 0 ? `
          <details class="social-tags-details">
            <summary class="social-tags-toggle">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <polyline points="6 9 12 15 18 9"></polyline>
              </svg>
              <span class="when-closed">View all ${ogCount} tags</span><span class="when-open">Hide tags</span>
            </summary>
            <div class="social-tags-list" id="og-tags">
              ${Object.entries(social.og).map(([key, value]) => `
                <div class="social-tag-item">
                  <span class="social-tag-name">og:${escapeHtml(key)}</span>
                  <span class="social-tag-value">${escapeHtml(value)}</span>
                </div>
              `).join('')}
            </div>
          </details>
        ` : ''}
      </div>
    </div>
  `;

  // Twitter Preview Card
  const twStatus = twitterCount >= 3 ? 'complete' : twitterCount > 0 ? 'partial' : 'missing';
  const twStatusText = twitterCount >= 3 ? 'Complete' : twitterCount > 0 ? `${twitterCount} tags` : 'Missing';
  const twTitle = social.twitter.title || social.og.title || 'No title set';
  const twDesc = social.twitter.description || social.og.description || 'No description set';
  const twImage = social.twitter.image || social.og.image || '';

  html += `
    <div class="social-preview-card" id="twitter-preview">
      <div class="social-preview-header">
        <div class="social-preview-platform">
          <span class="platform-icon twitter">𝕏</span>
          <span>Twitter/X Preview</span>
        </div>
        <span class="social-preview-status ${twStatus}">${twStatusText}</span>
      </div>
      <div class="social-preview-image ${twImage ? '' : 'no-image'}">
        ${httpImageUrl(twImage) ? `<img src="${escapeHtml(httpImageUrl(twImage))}" alt="Twitter Image" id="tw-preview-img">` : (twImage ? 'Image URL is not http(s)' : 'No image set')}
      </div>
      <div class="social-preview-content">
        <div class="social-preview-site">${escapeHtml(_state.domain)}</div>
        <div class="social-preview-title">${escapeHtml(twTitle)}</div>
        <div class="social-preview-desc">${escapeHtml(twDesc)}</div>
        ${twitterCount > 0 ? `
          <details class="social-tags-details">
            <summary class="social-tags-toggle">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <polyline points="6 9 12 15 18 9"></polyline>
              </svg>
              <span class="when-closed">View all ${twitterCount} tags</span><span class="when-open">Hide tags</span>
            </summary>
            <div class="social-tags-list" id="twitter-tags">
              ${Object.entries(social.twitter).map(([key, value]) => `
                <div class="social-tag-item">
                  <span class="social-tag-name">twitter:${escapeHtml(key)}</span>
                  <span class="social-tag-value">${escapeHtml(value)}</span>
                </div>
              `).join('')}
            </div>
          </details>
        ` : ''}
      </div>
    </div>
  `;

  container.innerHTML = html;

  // Wire up image error handlers (inline onerror violates MV3 CSP)
  const ogImg = document.getElementById('og-preview-img');
  if (ogImg) {
    ogImg.addEventListener('error', () => {
      ogImg.parentElement.classList.add('no-image');
      ogImg.remove();
    });
  }
  const twImg = document.getElementById('tw-preview-img');
  if (twImg) {
    twImg.addEventListener('error', () => {
      twImg.parentElement.classList.add('no-image');
      twImg.remove();
    });
  }

  // Tag lists open and close natively (<details>); no click handler needed
}

export function displayAdvanced(data) { // P14: sync — uses module-level _state.settings cache
  const container = document.getElementById('advanced');
  const settings = _state.settings;

  // Start with the existing tools HTML
  let html = `
    <h3 class="section-title">SEO Tools</h3>
    <div class="tools-grid" id="seo-tools">
      <a class="tool-link" id="tool-archive" href="https://web.archive.org/web/${_state.domain}" target="_blank">
        ${getIcon('archive')}
        <span>Archive.org</span>
      </a>
      <a class="tool-link" id="tool-pagespeed" href="https://pagespeed.web.dev/report?url=${encodeURIComponent(_state.url)}" target="_blank">
        ${getIcon('speed')}
        <span>PageSpeed</span>
      </a>
      <a class="tool-link" id="tool-richresults" href="https://search.google.com/test/rich-results?url=${encodeURIComponent(_state.url)}" target="_blank">
        ${getIcon('richresults')}
        <span>Rich Results</span>
      </a>
      <a class="tool-link" id="tool-securityheaders" href="https://securityheaders.com/?q=${encodeURIComponent(_state.url)}" target="_blank">
        ${getIcon('security')}
        <span>Security Headers</span>
      </a>
      <a class="tool-link" id="tool-w3validator" href="https://validator.w3.org/nu/?doc=${encodeURIComponent(_state.url)}" target="_blank">
        ${getIcon('validator')}
        <span>W3C Validator</span>
      </a>
      <a class="tool-link" id="tool-dnschecker" href="https://dnschecker.org/#A/${_state.domain}" target="_blank">
        ${getIcon('dns')}
        <span>DNS Checker</span>
      </a>
      <a class="tool-link" id="tool-whois" href="https://who.is/whois/${_state.domain}" target="_blank">
        ${getIcon('whois')}
        <span>Whois</span>
      </a>
    </div>

    <h3 class="section-title">Search Tools</h3>
    <div class="tools-grid" id="search-tools">
      <a class="tool-link" id="tool-google-site" href="https://www.google.com/search?q=site:${encodeURIComponent(_state.domain)}" target="_blank">
        ${getIcon('search')}
        <span>site: Search</span>
      </a>
      <a class="tool-link" id="tool-bing" href="https://www.bing.com/search?q=site:${encodeURIComponent(_state.domain)}" target="_blank">
        ${getIcon('bing')}
        <span>Bing Index</span>
      </a>
    </div>
  `;

  // Modern Web checks (always shown)
  html += buildModernWebHtml(data.modernWeb);

  // Frontend code scan: the page's own CSS and JS files, checked in the browser (modules/code-scan.js)
  html += buildCodeScanHtml(data, _state.url);

  // Scan a local project folder through the MCP bridge (modules/source-scan.js)
  html += buildSourceScanHtml();

  // Hreflang Analysis (if enabled)
  if (settings.hreflang && data.hreflang) {
    html += '<h3 class="section-title">Hreflang Tags</h3>';

    if (data.hreflang.found && data.hreflang.list.length > 0) {
      html += `
        <div class="result-item success">
          <h4>International Targeting</h4>
          <p>${data.hreflang.count} hreflang tag(s) found</p>
        </div>
        <div class="list-container" id="hreflang-list">
      `;

      data.hreflang.list.forEach(tag => {
        const langName = getLanguageName(tag.hreflang);
        html += `
          <div class="list-item">
            <span class="tag">${escapeHtml(tag.hreflang.toUpperCase())}</span>
            <span class="text">${escapeHtml(langName)}</span>
            <div class="meta">${escapeHtml(tag.href)}</div>
          </div>
        `;
      });

      html += '</div>';
    } else {
      html += `
        <div class="result-item warning">
          <h4>No Hreflang Tags</h4>
          <p>No international targeting tags found. Consider adding hreflang tags if your site targets multiple languages or regions.</p>
        </div>
      `;
    }
  }

  // Nofollow Links section (if enabled)
  if (settings.nofollow && data.nofollowLinks) {
    html += '<h3 class="section-title">Nofollow Links</h3>';

    if (data.nofollowLinks.count > 0) {
      html += `
        <div class="result-item">
          <h4>Nofollow Count</h4>
          <p>${data.nofollowLinks.count} link(s) with rel="nofollow"</p>
        </div>
        <div class="filter-row">
          <button class="copy-btn" id="highlight-nofollow-btn" title="Highlight nofollow links on page">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
            </svg>
            <span>Highlight on Page</span>
          </button>
        </div>
        <div class="list-container" id="nofollow-list">
      `;

      data.nofollowLinks.list.forEach(link => {
        html += `
          <div class="list-item warning">
            <span class="tag nofollow">NF</span>
            <span class="text">${escapeHtml(link.text || 'No text')}</span>
            <div class="meta">${escapeHtml(link.href)}</div>
          </div>
        `;
      });

      html += '</div>';
    } else {
      html += `
        <div class="result-item success">
          <h4>No Nofollow Links</h4>
          <p>No links with rel="nofollow" found on this page.</p>
        </div>
      `;
    }
  }

  // Status Code section (if enabled)
  if (settings.statuscode && data.links) {
    html += `
      <h3 class="section-title">Link Status Checker</h3>
      <div class="result-item">
        <h4>Check Link Status</h4>
        <p>Check HTTP status codes for internal links on this page.</p>
      </div>
      <div class="filter-row">
        <button class="copy-btn" id="check-status-btn" title="Check link status codes">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
            <polyline points="22 4 12 14.01 9 11.01"></polyline>
          </svg>
          <span>Check Internal Links</span>
        </button>
      </div>
      <div id="status-results"></div>
      <p class="status-note">
        Note: External links cannot be checked due to browser security restrictions (CORS).
      </p>
    `;
  }

  container.innerHTML = html;
  updateToolLinks(); // P4: overwrite inline hrefs with correctly-encoded values from the single source of truth

  // Add highlight button event listener
  const highlightBtn = document.getElementById('highlight-nofollow-btn');
  if (highlightBtn) {
    highlightBtn.addEventListener('click', async () => {
      await highlightNofollowLinks();
      highlightBtn.innerHTML = `
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <polyline points="20 6 9 17 4 12"></polyline>
        </svg>
        <span>Highlighted!</span>
      `;
      highlightBtn.classList.add('copied');
      setTimeout(() => {
        highlightBtn.innerHTML = `
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
          </svg>
          <span>Highlight on Page</span>
        `;
        highlightBtn.classList.remove('copied');
      }, FEEDBACK_DURATION_MS);
    });
  }

  // Add status check button event listener
  const statusBtn = document.getElementById('check-status-btn');
  if (statusBtn) {
    statusBtn.addEventListener('click', async () => {
      // HEAD checks need site access for sites without CORS headers. Ask in the click (user gesture),
      // before any await; without it the checks still run and show "UNK" where CORS blocks them.
      const siteAccess = requestSiteAccess();
      statusBtn.disabled = true;
      statusBtn.innerHTML = `
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="spinning">
          <circle cx="12" cy="12" r="10"></circle>
          <path d="M12 6v6l4 2"></path>
        </svg>
        <span>Checking...</span>
      `;
      await siteAccess;
      await checkLinkStatuses(data.links);
      statusBtn.disabled = false;
      statusBtn.innerHTML = `
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
          <polyline points="22 4 12 14.01 9 11.01"></polyline>
        </svg>
        <span>Check Again</span>
      `;
    });
  }
}

export async function checkLinkStatuses(links) {
  const resultsContainer = document.getElementById('status-results');
  if (!resultsContainer) return;

  // Get only internal links with valid URLs
  const internalLinks = links.list.filter(link => {
    if (link.isExternal) return false;
    if (link.isWeb === false) return false; // mailto:, tel:, javascript: (isWeb is absent in older cached results)
    if (!link.href || link.href === '#' || link.href.startsWith('javascript:')) return false;
    return true;
  });

  if (internalLinks.length === 0) {
    resultsContainer.innerHTML = `
      <div class="result-item warning">
        <h4>No Internal Links</h4>
        <p>No internal links to check on this page.</p>
      </div>
    `;
    return;
  }

  // Limit links to check to avoid overwhelming the browser
  const linksToCheck = internalLinks.slice(0, MAX_LINKS_TO_CHECK);
  const results = { ok: 0, redirect: 0, error: 0, checked: 0 };

  resultsContainer.innerHTML = `
    <div class="result-item">
      <h4>Checking...</h4>
      <p>Checking ${linksToCheck.length} internal links...</p>
    </div>
  `;

  // Check a single link — resolves with { statusClass, statusLabel }
  async function checkSingleLink(link) {
    let absoluteUrl;
    try {
      // Resolves relative, root-relative and protocol-relative (//host/x) hrefs against the page URL
      const resolved = new URL(link.href, _state.url);
      if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
        return { statusClass: 'error', statusLabel: 'ERR', note: 'Not an http(s) URL' };
      }
      absoluteUrl = resolved.toString();
    } catch {
      return { statusClass: 'error', statusLabel: 'ERR', note: 'Invalid URL' };
    }

    try {
      const response = await fetch(absoluteUrl, {
        method: 'HEAD', mode: 'cors', cache: 'no-cache', signal: AbortSignal.timeout(LINK_CHECK_TIMEOUT_MS),
      });
      if (response.status >= 300 && response.status < 400) return { statusClass: 'warning', statusLabel: String(response.status) };
      if (response.status >= 400)                          return { statusClass: 'error',   statusLabel: String(response.status) };
      return { statusClass: 'success', statusLabel: String(response.status) };
    } catch {
      // E6: CORS rejection does not mean broken — retry with no-cors
      try {
        await fetch(absoluteUrl, {
          method: 'HEAD', mode: 'no-cors', cache: 'no-cache', signal: AbortSignal.timeout(LINK_CHECK_TIMEOUT_MS),
        });
        return {
          statusClass: 'warning',
          statusLabel: 'UNK',
          note: hasSiteAccess() ? 'CORS blocked (link may be OK)' : 'Site access not granted (link may be OK)',
        };
      } catch {
        return { statusClass: 'error', statusLabel: 'ERR', note: 'Failed to fetch' };
      }
    }
  }

  // Run all checks in parallel rather than sequentially
  const settled = await Promise.allSettled(linksToCheck.map(link => checkSingleLink(link)));

  let html = '<div class="list-container" id="status-list">';

  settled.forEach((outcome, i) => {
    const link = linksToCheck[i];
    // checkSingleLink always resolves, never rejects — but guard anyway
    const { statusClass, statusLabel, note } = outcome.status === 'fulfilled'
      ? outcome.value
      : { statusClass: 'error', statusLabel: 'ERR', note: 'Unexpected error' };

    if (statusClass === 'success') results.ok++;
    else if (statusClass === 'warning') results.redirect++;
    else results.error++;
    results.checked++;

    const metaSuffix = note ? ` - ${note}` : '';
    html += `
      <div class="list-item ${statusClass === 'error' ? 'error' : statusClass === 'warning' ? 'warning' : ''}">
        <span class="tag ${statusClass === 'error' ? 'noalt' : statusClass === 'warning' ? 'external' : ''}">${statusLabel}</span>
        <span class="text">${escapeHtml(link.text || 'No text')}</span>
        <div class="meta">${escapeHtml(link.href)}${escapeHtml(metaSuffix)}</div>
      </div>
    `;
  });

  html += '</div>';

  // Summary
  let summaryHtml = `
    <div class="stats-grid stats-grid--mb">
      <div class="stat-card">
        <div class="value stat-value--ok">${results.ok}</div>
        <div class="label">OK (2xx)</div>
      </div>
      <div class="stat-card">
        <div class="value stat-value--redirect">${results.redirect}</div>
        <div class="label">Redirects (3xx)</div>
      </div>
      <div class="stat-card">
        <div class="value stat-value--error">${results.error}</div>
        <div class="label">Errors (4xx/5xx)</div>
      </div>
      <div class="stat-card">
        <div class="value">${results.checked}</div>
        <div class="label">Checked</div>
      </div>
    </div>
  `;

  if (internalLinks.length > MAX_LINKS_TO_CHECK) {
    summaryHtml += `<p class="note-small">Showing first ${MAX_LINKS_TO_CHECK} of ${internalLinks.length} internal links.</p>`;
  }
  if (!hasSiteAccess()) {
    summaryHtml += '<p class="note-small">Site access is off, so most sites hide their status codes from the extension. '
      + 'Press Check Again and choose Allow to see real codes.</p>';
  }

  resultsContainer.innerHTML = summaryHtml + html;
}

// E8: remove nofollow highlight styles from a specific tab
export function removeNofollowHighlights(tabId) {
  chrome.scripting.executeScript({
    target: { tabId },
    func: () => {
      document.querySelectorAll('.connascent-nofollow-highlight').forEach(el => {
        el.classList.remove('connascent-nofollow-highlight');
        el.style.removeProperty('outline');
        el.style.removeProperty('outline-offset');
        el.style.removeProperty('background-color');
      });
    }
  }).catch(() => {});
}

export async function highlightNofollowLinks() {
  try {
    // E8: get tab directly so we can track its id for later cleanup
    const tab = await getActiveWebTab();
    if (!tab) return;
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        document.querySelectorAll('.connascent-nofollow-highlight').forEach(el => {
          el.classList.remove('connascent-nofollow-highlight');
          el.style.removeProperty('outline');
          el.style.removeProperty('outline-offset');
          el.style.removeProperty('background-color');
        });
        const nofollowLinks = document.querySelectorAll('a[rel*="nofollow"]');
        nofollowLinks.forEach(link => {
          link.classList.add('connascent-nofollow-highlight');
          link.style.outline = '3px solid #f06a28';
          link.style.outlineOffset = '2px';
          link.style.backgroundColor = 'rgba(240, 106, 40, 0.2)';
        });
      }
    });
    nofollowHighlightedTabId = tab.id;
  } catch (e) {
    console.error('Could not highlight links:', e);
  }
}

export function showProgress(percent, label) {
  const progressEl = document.getElementById('analysis-progress');
  const progressBar = document.getElementById('progress-track');
  const progressLabel = document.getElementById('progress-label');
  if (!progressEl || !progressBar || !progressLabel) return;
  progressEl.classList.remove('hidden');
  progressBar.value = percent;
  progressLabel.textContent = label;
}

export function hideProgress() {
  const progressEl = document.getElementById('analysis-progress');
  const progressBar = document.getElementById('progress-track');
  if (!progressEl || !progressBar) return;
  progressBar.value = 100;
  setTimeout(() => {
    progressEl.classList.add('hidden');
    progressBar.value = 0;
  }, PROGRESS_HIDE_DELAY_MS);
}