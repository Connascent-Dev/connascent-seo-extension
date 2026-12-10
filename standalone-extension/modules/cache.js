// Copyright (c) 2026 Connascent. MIT licence: see LICENSE.
// P8: normalise cache key — strip query string so ?utm_source=x and ?utm_source=y share one entry
export function cacheKey(url) {
  try {
    const u = new URL(url);
    return u.origin + u.pathname;
  } catch {
    return url;
  }
}

import { CACHE_DURATION_MS } from './constants.js';

// Delete expired page entries so no long-term record of analysed URLs is kept,
// then evict oldest entries if storage is still near the 10 MB quota.
export async function evictOldCacheEntries() {
  try {
    const now = Date.now();
    const all = await chrome.storage.local.get(null);
    const expired = Object.entries(all)
      .filter(([key, val]) => key !== 'connascentSettings' && val?.timestamp &&
        (now - val.timestamp >= CACHE_DURATION_MS || now < val.timestamp))
      .map(([key]) => key);
    if (expired.length) await chrome.storage.local.remove(expired);

    const QUOTA = chrome.storage.local.QUOTA_BYTES; // 10 485 760 bytes
    const bytesInUse = await chrome.storage.local.getBytesInUse();
    if (bytesInUse < QUOTA * 0.9) return; // under 90% — nothing to do

    const urlEntries = Object.entries(all)
      .filter(([key, val]) => key !== 'connascentSettings' && val?.timestamp)
      .sort((a, b) => a[1].timestamp - b[1].timestamp); // oldest first

    for (const [key] of urlEntries) {
      await chrome.storage.local.remove(key);
      const remaining = await chrome.storage.local.getBytesInUse();
      if (remaining < QUOTA * 0.75) break; // stop once under 75%
    }
  } catch (e) {
    console.error('Cache eviction failed:', e.message);
  }
}
