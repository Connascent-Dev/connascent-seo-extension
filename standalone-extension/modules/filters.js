// Copyright (c) 2026 Connascent. MIT licence: see LICENSE.
export function setupFilters(filterContainerId, listContainerId) {
  const filterContainer = document.getElementById(filterContainerId);
  const listContainer = document.getElementById(listContainerId);

  if (!filterContainer || !listContainer) return;

  // Filter buttons are toggle buttons: expose the active one to assistive technology
  filterContainer.querySelectorAll('.filter-btn').forEach(b => {
    b.setAttribute('aria-pressed', String(b.classList.contains('active')));
  });

  filterContainer.addEventListener('click', (e) => {
    const btn = e.target.closest('.filter-btn');
    if (!btn) return;

    // Update active state
    filterContainer.querySelectorAll('.filter-btn').forEach(b => {
      b.classList.toggle('active', b === btn);
      b.setAttribute('aria-pressed', String(b === btn));
    });

    const filter = btn.dataset.filter;
    const items = listContainer.querySelectorAll('.list-item, .heading-row, .image-row');

    let visibleCount = 0;
    items.forEach(item => {
      if (filter === 'all') {
        item.classList.remove('hidden');
        visibleCount++;
      } else {
        const types = item.dataset.type.split(' ');
        if (types.includes(filter)) {
          item.classList.remove('hidden');
          visibleCount++;
        } else {
          item.classList.add('hidden');
        }
      }
    });

    // Q6: show empty-state when no items match the active filter
    let emptyState = listContainer.querySelector('.filter-empty-state');
    if (visibleCount === 0) {
      if (!emptyState) {
        emptyState = document.createElement('div');
        emptyState.className = 'filter-empty-state empty-state';
        emptyState.append(Object.assign(document.createElement('p'), { textContent: 'No items match the current filter' }));
        listContainer.appendChild(emptyState);
      }
    } else if (emptyState) {
      emptyState.remove();
    }
  });

  // Also make stat cards clickable
  const statsGrid = filterContainer.previousElementSibling;
  if (statsGrid && statsGrid.classList.contains('stats-grid')) {
    statsGrid.addEventListener('click', (e) => {
      const card = e.target.closest('.stat-card');
      if (!card || !card.dataset.filter) return;

      // Find and click the corresponding filter button
      const filterBtn = filterContainer.querySelector(`[data-filter="${card.dataset.filter}"]`);
      if (filterBtn) filterBtn.click();

      // Update stat card active state
      statsGrid.querySelectorAll('.stat-card').forEach(c => c.classList.remove('active'));
      card.classList.add('active');
    });
  }
}

export function setupShowAllButton(container) {
  const showAllBtn = container.querySelector('.show-all-btn');
  if (!showAllBtn) return;

  showAllBtn.addEventListener('click', () => {
    const targetId = showAllBtn.dataset.target;
    const listContainer = document.getElementById(targetId);

    if (!listContainer) return; // P3: guard against missing target element

    if (listContainer.classList.contains('expanded')) {
      listContainer.classList.remove('expanded');
      showAllBtn.textContent = `Show All ${showAllBtn.dataset.total} Items`;
      showAllBtn.classList.remove('expanded');
    } else {
      listContainer.classList.add('expanded');
      showAllBtn.textContent = 'Show Less';
      showAllBtn.classList.add('expanded');
    }
  });
}
