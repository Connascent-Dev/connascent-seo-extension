// Copyright (c) 2026 Connascent. MIT licence: see LICENSE.
// Module Worker for the Frontend code scan: runs the regex rules off the side panel's main thread.
// In: { files: [{ index, lang, text }] }. Out: { type: 'progress', done, total } per file, then
// { type: 'done', results: [{ index, results }] }. The panel terminates the worker to cancel.
import { scanSource } from './code-scan-rules.js';

self.addEventListener('message', (e) => {
  const files = Array.isArray(e.data?.files) ? e.data.files : [];
  const out = [];
  files.forEach((f, i) => {
    let results = [];
    try { results = scanSource(f.text, f.lang); } catch { results = []; }
    out.push({ index: f.index, results });
    self.postMessage({ type: 'progress', done: i + 1, total: files.length });
  });
  self.postMessage({ type: 'done', results: out });
});
