// Copyright (c) 2026 Connascent. MIT licence: see LICENSE.
import { buildCsvContent } from './utils.js';
import { FEEDBACK_DURATION_MS } from './constants.js';

export function exportLinksToCSV(analysisData) {
  if (!analysisData || !analysisData.links || !analysisData.links.list) return;

  // Get current filter
  const activeFilter = document.querySelector('#link-filters .filter-btn.active');
  const filter = activeFilter ? activeFilter.dataset.filter : 'all';

  // Filter the original data based on current filter
  let filteredLinks = analysisData.links.list;
  if (filter !== 'all') {
    filteredLinks = analysisData.links.list.filter(link => {
      const isNofollow = link.rel && link.rel.includes('nofollow');
      if (filter === 'internal') return !link.isExternal;
      if (filter === 'external') return link.isExternal;
      if (filter === 'nofollow') return isNofollow;
      return true;
    });
  }

  // T2: build CSV via shared helper
  const rows = filteredLinks.map(link => [
    link.isExternal ? 'External' : 'Internal',
    link.text || 'No text',
    link.href || '',
    link.rel || ''
  ]);
  const csvContent = buildCsvContent(['Type', 'Anchor Text', 'Full URL', 'Rel'], rows);
  downloadCSV(csvContent, 'links-export.csv', 'export-links-btn');
}

export function exportImagesToCSV(analysisData) {
  if (!analysisData || !analysisData.images || !analysisData.images.list) return;

  // Get current filter
  const activeFilter = document.querySelector('#image-filters .filter-btn.active');
  const filter = activeFilter ? activeFilter.dataset.filter : 'all';

  // Filter the original data based on current filter
  let filteredImages = analysisData.images.list;
  if (filter !== 'all') {
    filteredImages = analysisData.images.list.filter(img => {
      const hasAlt = img.alt && img.alt.trim() !== '';
      if (filter === 'withalt') return hasAlt;
      if (filter === 'noalt') return !hasAlt;
      return true;
    });
  }

  // T2: build CSV via shared helper
  const rows = filteredImages.map(img => {
    const hasAlt = img.alt && img.alt.trim() !== '';
    return [hasAlt ? 'OK' : 'Missing Alt', img.alt || '', img.src || ''];
  });
  const csvContent = buildCsvContent(['Status', 'Alt Text', 'Full Source URL'], rows);
  downloadCSV(csvContent, 'images-export.csv', 'export-images-btn');
}

export function downloadCSV(csvContent, filename, buttonId) {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  // Show feedback
  const exportBtn = document.getElementById(buttonId);
  if (exportBtn) {
    const originalHTML = exportBtn.innerHTML;
    exportBtn.innerHTML = `
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <polyline points="20 6 9 17 4 12"></polyline>
      </svg>
      <span>Exported!</span>
    `;
    exportBtn.classList.add('copied');

    setTimeout(() => {
      exportBtn.innerHTML = originalHTML;
      exportBtn.classList.remove('copied');
    }, FEEDBACK_DURATION_MS);
  }
}
