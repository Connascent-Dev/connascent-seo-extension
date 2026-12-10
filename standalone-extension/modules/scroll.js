// Copyright (c) 2026 Connascent. MIT licence: see LICENSE.
import { scriptInActiveTab } from './analysis.js';
import { HIGHLIGHT_DURATION_MS } from './constants.js';

// Injected into the page, so it must stay self-contained. Scrolls the index-th match of selector into view
// (instantly when the page user prefers reduced motion) and applies styles for durationMs.
function revealInPage(selector, index, styles, durationMs) {
  const el = document.querySelectorAll(selector)[index];
  if (!el) return;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
  const saved = Object.keys(styles).map((prop) => [prop, el.style.getPropertyValue(prop)]);
  for (const [prop, value] of Object.entries(styles)) el.style.setProperty(prop, value);
  setTimeout(() => {
    for (const [prop, value] of saved) {
      if (prop !== 'transition') el.style.setProperty(prop, value); // keep the transition so the fade-out animates
    }
  }, durationMs);
}

const BG_HIGHLIGHT = { transition: 'background-color 0.3s', 'background-color': 'rgba(34, 94, 160, 0.3)' };
const OUTLINE_HIGHLIGHT = { outline: '3px solid #225ea0', 'outline-offset': '2px' };

async function reveal(label, selector, index, styles) {
  try {
    await scriptInActiveTab(revealInPage, [selector, index, styles, HIGHLIGHT_DURATION_MS]);
  } catch (e) {
    console.error(`Could not scroll to ${label}:`, e);
  }
}

export const scrollToHeading = (index) => reveal('heading', 'h1, h2, h3, h4, h5, h6', index, BG_HIGHLIGHT);
export const scrollToImage = (index) => reveal('image', 'img', index, OUTLINE_HIGHLIGHT);
export const scrollToLink = (index) => reveal('link', 'a[href]', index, BG_HIGHLIGHT);
