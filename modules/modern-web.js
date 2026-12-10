// Copyright (c) 2026 Connascent. MIT licence: see LICENSE.
// Modern Web card for the Advanced tab. The checks themselves run in the page (getModernWeb() inside
// analyzePageContent in analysis.js); this module only renders data.modernWeb.
import { escapeHtml } from './utils.js';

export const MODERN_WEB_GUIDE_URL = 'https://developer.chrome.com/docs/modern-web-guidance';

const SEVERITY_LABEL = { error: 'Error', warning: 'Warning', info: 'Info' };
const SEVERITY_ORDER = { error: 0, warning: 1, info: 2 };

// Sub-sections of the card, in display order. Findings without a known category (older cached results) go to Other.
const CATEGORIES = [
  ['performance', 'Performance'],
  ['accessibility', 'Accessibility'],
  ['legacy', 'Legacy code'],
  ['security', 'Security'],
  ['best-practices', 'Best practices'],
  ['other', 'Other'],
];
const KNOWN_CATEGORIES = new Set(CATEGORIES.map(([key]) => key));

// Only link to Chrome's documentation; anything else falls back to the landing page
function safeGuideUrl(url) {
  return typeof url === 'string' && url.startsWith('https://developer.chrome.com/docs/') ? url : MODERN_WEB_GUIDE_URL;
}

export function buildModernWebHtml(modernWeb) {
  let html = '<h3 class="section-title">Modern Web</h3>';

  if (!modernWeb || !Array.isArray(modernWeb.findings)) {
    return html + `
      <div class="result-item">
        <h4>Not Checked</h4>
        <p>This result was cached by an older version. Press Analyze Page to run the Modern Web checks.</p>
      </div>
    `;
  }

  const findings = modernWeb.findings.filter(f => f && SEVERITY_LABEL[f.severity]);
  const errors = findings.filter(f => f.severity === 'error').length;
  const warnings = findings.filter(f => f.severity === 'warning').length;
  const infos = findings.length - errors - warnings;

  if (findings.length === 0) {
    return html + `
      <div class="result-item success">
        <h4>No Issues Found</h4>
        <p>No legacy patterns detected by the Modern Web checks.
          <a class="mw-guide" href="${MODERN_WEB_GUIDE_URL}" target="_blank" rel="noopener noreferrer">Modern Web Guidance</a></p>
      </div>
    `;
  }

  const parts = [];
  if (errors) parts.push(`<span class="status-count-error">${errors} error${errors > 1 ? 's' : ''}</span>`);
  if (warnings) parts.push(`<span class="status-count-warning">${warnings} warning${warnings > 1 ? 's' : ''}</span>`);
  if (infos) parts.push(`<span class="mw-count-info">${infos} info</span>`);

  html += `
    <div class="mw-card">
      <div class="mw-summary"><span class="mw-summary-total">${findings.length} finding${findings.length > 1 ? 's' : ''}:</span> ${parts.join(' · ')}
        <a class="mw-guide" href="${MODERN_WEB_GUIDE_URL}" target="_blank" rel="noopener noreferrer">About these checks</a>
      </div>
  `;

  CATEGORIES.forEach(([key, label]) => {
    const group = findings
      .filter(f => (KNOWN_CATEGORIES.has(f.category) ? f.category : 'other') === key)
      .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
    if (group.length === 0) return;
    const worst = group[0].severity;
    html += `
      <section class="mw-group">
        <h4 class="mw-group-title"><span class="mw-group-dot ${worst}"></span>${label}<span class="mw-group-count">${group.length}</span></h4>
        <ul class="mw-list">
    `;
    group.forEach(f => { html += buildFindingHtml(f); });
    html += '</ul></section>';
  });

  html += '</div>';
  return html;
}

// One finding. Messages and samples come from the analysed page, so they are escaped.
function buildFindingHtml(f) {
  const count = Number.isFinite(f.count) ? f.count : 0;
  const samples = Array.isArray(f.samples) && f.samples.length > 0
    // escapeHtml() does not escape quotes, so the attribute copy also escapes them
    ? `<div class="mw-samples">${f.samples.map(s => {
      const safe = escapeHtml(String(s));
      return `<div class="mw-sample" title="${safe.replace(/"/g, '&quot;')}">${safe}</div>`;
    }).join('')}</div>`
    : '';
  return `
      <li class="mw-item ${f.severity}">
        <div class="mw-item-head">
          <span class="mw-sev ${f.severity}">${SEVERITY_LABEL[f.severity]}</span>
          <span class="mw-msg">${escapeHtml(String(f.message || ''))}</span>
          ${count > 1 ? `<span class="mw-count">${count}</span>` : ''}
          <a class="mw-guide" href="${escapeHtml(safeGuideUrl(f.guideUrl)).replace(/"/g, '&quot;')}" target="_blank" rel="noopener noreferrer">Guide</a>
        </div>
        ${samples}
      </li>
  `;
}
