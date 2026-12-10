// Copyright (c) 2026 Connascent. MIT licence: see LICENSE.
import { LANGUAGE_NAMES, icons } from './constants.js';

// Escapes text for both element content and quoted attribute values.
const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export function escapeHtml(text) {
  if (text == null || text === '') return '';
  return String(text).replace(/[&<>"']/g, (c) => HTML_ESCAPES[c]);
}
// True for local and private-network hosts. Their URLs are never sent to PageSpeed Insights.
export function isPrivateHost(url) {
  let host;
  try { host = new URL(url).hostname.toLowerCase().replace(/^\[|\]$/g, ''); } catch { return true; }
  if (host === 'localhost' || host.endsWith('.localhost') || !host.includes('.') && !host.includes(':')) return true;
  if (/\.(local|internal|lan|home|corp|intranet|test|example|invalid)$/.test(host)) return true;
  if (host === '::1' || /^f[cd][0-9a-f]{2}:/.test(host) || host.startsWith('fe80:')) return true;
  const m = host.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  }
  return false;
}
export function getTextStatus(text, min, max) {
  if (!text) return 'error';
  const length = text.length;
  if (length >= min && length <= max) return 'success';
  return 'warning';
}
export function getLanguageName(code) {
  return LANGUAGE_NAMES[code.toLowerCase()] || code;
}
// P2: sanitize CSV cell values to prevent formula injection in Excel/LibreOffice
export function safeCsvCell(v) {
  const s = String(v == null ? '' : v).replace(/"/g, '""');
  return /^[\s]*[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}
// T2: shared CSV content builder — each row is an array of raw cell values
export function buildCsvContent(headers, rows) {
  let csv = headers.map(h => `"${h}"`).join(',') + '\n';
  rows.forEach(row => {
    csv += row.map(cell => `"${safeCsvCell(cell)}"`).join(',') + '\n';
  });
  return csv;
}
export function getCheckIcon() {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="20 6 9 17 4 12"></polyline></svg>';
}
export function getXIcon() {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';
}
export function getWarningIcon() {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>';
}
export function getIcon(name) {
  return `<span class="svg-icon">${icons[name] || ''}</span>`;
}
// Fills <span data-icon="name"> placeholders in static HTML with the shared inline SVG icons.
export function hydrateIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach((el) => {
    el.innerHTML = icons[el.dataset.icon] || '';
    el.classList.add('svg-icon');
    el.setAttribute('aria-hidden', 'true');
  });
}

// WAI-ARIA tabs pattern: roving tabindex, Left/Right/Home/End move focus and select (automatic
// activation), aria-selected kept in sync. onSelect(tab) shows the matching panel.
export function initTabs(tablist, onSelect) {
  const tabs = [...tablist.querySelectorAll('[role="tab"]')];
  if (tabs.length === 0) return;
  const select = (tab, { focus = false } = {}) => {
    for (const t of tabs) {
      const on = t === tab;
      t.classList.toggle('active', on);
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
    }
    if (focus) tab.focus();
    onSelect(tab);
  };
  tablist.addEventListener('click', (e) => {
    const tab = e.target.closest('[role="tab"]');
    if (tab && tabs.includes(tab)) select(tab);
  });
  tablist.addEventListener('keydown', (e) => {
    const i = tabs.indexOf(document.activeElement);
    if (i < 0) return;
    const keys = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 };
    if (!(e.key in keys)) return;
    e.preventDefault();
    select(tabs[(keys[e.key] + tabs.length) % tabs.length], { focus: true });
  });
  select(tabs.find((t) => t.getAttribute('aria-selected') === 'true') || tabs[0]);
}

// Enter or Space on a focusable non-button element (role="button") acts as a click.
export function clickOnEnterOrSpace(container, selector) {
  container.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const el = e.target.closest(selector);
    if (!el || el !== e.target) return;
    e.preventDefault();
    el.click();
  });
}