#!/usr/bin/env node
// Copyright (c) 2026 Connascent. MIT licence: see LICENSE.
// Lightweight quality gate, no dependencies. Run from anywhere:
//   node scripts/check.mjs            development: store sync and CHANGELOG release are warnings
//   node scripts/check.mjs --release  release: every check must pass
// Exit code 1 when an error is found.
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, relative, dirname, extname, sep } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const STORE = join(ROOT, 'standalone-extension');
const RELEASE = process.argv.includes('--release');
const SKIP_DIRS = new Set(['node_modules', 'dist', '.git', '.claude', '.vscode', '.idea', '.cursor', '.windsurf']);

const errors = [];
const warnings = [];
const rel = (p) => relative(ROOT, p).split(sep).join('/');
const read = (p) => readFileSync(p, 'utf8');

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}
const files = walk(ROOT);

// 1. Syntax: node --check on every JS file -------------------------------------------------------
const jsFiles = files.filter((f) => ['.js', '.mjs'].includes(extname(f)));
for (const f of jsFiles) {
  try {
    execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' });
  } catch (e) {
    errors.push(`syntax: ${rel(f)}\n    ${String(e.stderr || e.message).trim().split('\n').slice(0, 4).join('\n    ')}`);
  }
}

// 2. Root vs standalone-extension/ (the Chrome Web Store copy, see docs/RELEASING.md) ----------------
const syncIssues = [];
const storeFiles = ['manifest.json', 'background.js', 'popup.html', 'popup.css', 'popup.js',
  'icons/icon16.png', 'icons/icon32.png', 'icons/icon48.png', 'icons/icon128.png'];
for (const dir of ['modules', 'fonts']) {
  for (const name of readdirSync(join(ROOT, dir))) storeFiles.push(`${dir}/${name}`);
}
for (const f of storeFiles) {
  const copy = join(STORE, f);
  if (!existsSync(copy)) syncIssues.push(`only in root (needed in the store build): ${f}`);
  else if (!readFileSync(join(ROOT, f)).equals(readFileSync(copy))) syncIssues.push(`differs: ${f}`);
}
for (const name of readdirSync(join(STORE, 'modules'))) {
  if (!existsSync(join(ROOT, 'modules', name))) syncIssues.push(`only in standalone-extension (delete it): modules/${name}`);
}
// LICENSE is shipped as LICENSE.txt and is not compared here.
for (const msg of syncIssues) (RELEASE ? errors : warnings).push(`store sync: ${msg}`);

// 3. Versions: manifest == popup.html footer == newest released CHANGELOG section --------------------
const manifestVersion = JSON.parse(read(join(ROOT, 'manifest.json'))).version;
const footer = read(join(ROOT, 'popup.html')).match(/<footer>[\s\S]*?\bv(\d+\.\d+\.\d+)[\s\S]*?<\/footer>/);
if (!footer) errors.push('version: no "vX.Y.Z" in the popup.html footer');
else if (footer[1] !== manifestVersion) {
  errors.push(`version: manifest.json ${manifestVersion} but popup.html footer v${footer[1]}`);
}
const changelog = read(join(ROOT, 'CHANGELOG.md'));
const released = changelog.match(/^## \[?(\d+\.\d+\.\d+)\]?/m);
const hasUnreleased = /^## \[?Unreleased\]?/mi.test(changelog);
if (!released) {
  errors.push('version: CHANGELOG.md has no "## X.Y.Z" section');
} else if (released[1] !== manifestVersion) {
  const msg = `version: manifest.json ${manifestVersion} but the newest released CHANGELOG section is ${released[1]}`
    + (hasUnreleased ? ' (rename "## Unreleased" to the new version and date when releasing)' : '');
  (RELEASE || !hasUnreleased ? errors : warnings).push(msg);
}

// 4. Forbidden patterns ----------------------------------------------------------------------------
const sourceExt = new Set(['.js', '.mjs', '.html', '.css', '.json']);
const textExt = new Set([...sourceExt, '.md', '.txt', '.yml', '.yaml']);
// standalone-extension/ is not scanned: check 2 requires it to be a byte-for-byte copy of the root files.
const sourceFiles = files.filter((f) => sourceExt.has(extname(f)) && !f.endsWith('package-lock.json')
  && !rel(f).startsWith('standalone-extension/'));
const selfPath = fileURLToPath(import.meta.url);
const rules = [
  { name: 'inline event handler attribute (blocked by the extension CSP)', test: (f) => extname(f) === '.html',
    re: /<[a-z][^>]*\son[a-z]+\s*=/i },
  { name: 'inline event handler in generated HTML', test: (f) => /\.m?js$/.test(f),
    re: /<[a-z][^>`]*\son(?:click|error|load|change|input|submit|focus|blur|key\w+|mouse\w+)\s*=\s*["']/i },
  { name: 'eval()', test: (f) => /\.m?js$/.test(f), re: /(?<![\w.])eval\s*\(/ },
  { name: 'new Function()', test: (f) => /\.m?js$/.test(f), re: /\bnew\s+Function\s*\(/ },
  { name: 'document.write', test: (f) => /\.m?js$/.test(f), re: /\bdocument\.write(?:ln)?\s*\(/ },
  // Emoji: pictographs with emoji presentation, or text pictographs forced to emoji with VS16.
  { name: 'emoji', test: () => true, re: /\p{Emoji_Presentation}|\p{Extended_Pictographic}️/u },
];
for (const f of sourceFiles) {
  if (f === selfPath) continue;
  const lines = read(f).split('\n');
  lines.forEach((line, i) => {
    for (const r of rules) {
      if (!r.test(f) || !r.re.test(line)) continue;
      // Code that only mentions the pattern in a comment is fine
      if (r.name !== 'emoji' && /^\s*(\/\/|\*|\/\*)/.test(line)) continue;
      errors.push(`${r.name}: ${rel(f)}:${i + 1}: ${line.trim().slice(0, 100)}`);
    }
  });
}
const coAuthor = new RegExp(['Co', 'Authored', 'By'].join('-') + ':', 'i'); // built so this file does not match itself
for (const f of files.filter((p) => textExt.has(extname(p)))) {
  if (f === selfPath) continue;
  read(f).split('\n').forEach((line, i) => {
    if (coAuthor.test(line)) errors.push(`co-author trailer: ${rel(f)}:${i + 1}: ${line.trim().slice(0, 100)}`);
  });
}

// Report ---------------------------------------------------------------------------------------------
console.log(`check.mjs: ${jsFiles.length} JS files syntax-checked, ${sourceFiles.length} source files scanned`
  + `, manifest ${manifestVersion}${RELEASE ? ' (release mode)' : ''}`);
for (const w of warnings) console.log(`  WARN  ${w}`);
for (const e of errors) console.log(`  ERROR ${e}`);
console.log(errors.length ? `FAILED: ${errors.length} error(s), ${warnings.length} warning(s)`
  : `OK: 0 errors, ${warnings.length} warning(s)`);
process.exitCode = errors.length ? 1 : 0;
