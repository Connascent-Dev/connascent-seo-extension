# Changelog

## 1.3.1 (11/12/2026)

- Settings: **How to get a free key** next to the PageSpeed API key opens a step-by-step guide on the
  product page (https://products.connascent.com/browser-extensions/connascent-seo#pagespeed-api-key).
- README links the Chrome Web Store listing.

## 1.3.0 (10/12/2026)

Open source (MIT), Modern Web checks, an in-browser code scan, an installable MCP server (1.4.0) and an
accessibility and security pass.

- Analysis progress uses a native `<progress>` element; an empty-container reset uses `replaceChildren()`
  (both found by Google's `legacy-scan` on this repo, which now reports 0 findings).
- The MCP bridge replaces the history entry when the same scan is posted again (PageSpeed result, code scan)
  instead of adding a duplicate.
- Claude Code plugin icon (`.claude-plugin/icon.png`); `scripts/make-icons.js` runs under plain Node.
- Heading text keeps the space between block-level parts ("Digital Solutions Core", not "SolutionsCore").
- Canonical check treats `https://site.com` and `https://site.com/` as the same URL.
- No font-display warning for `local()`-only fallback faces; `nomodule` scripts are not render-blocking.
- "Scan a local project folder" says when the running bridge is older than 1.4.0 instead of "not running".

- Licence: MIT (open source). Forks, changes and pull requests are welcome; see `CONTRIBUTING.md`,
  `CODE_OF_CONDUCT.md` and `THIRD-PARTY-NOTICES.md` (claude-seo origin of `seo-references/`, Chillax font,
  npm dependencies). `LICENSE`, `standalone-extension/LICENSE.txt`, `mcp-server/LICENSE`, the `license` fields
  and the JS file headers all say MIT.
- New **Modern Web** card in the Advanced tab, inspired by Google's Modern Web Guidance: flags images without
  width/height, eager below-the-fold images, a lazy-loaded or low-priority hero (LCP) image, JPEG/PNG/GIF images,
  render-blocking head scripts, cross-origin files without SRI, missing or zoom-blocking viewport, missing
  color-scheme, quirks mode, missing `<html lang>`, form fields without autocomplete, and jQuery / Moment.js.
  Each finding links to the guidance and is sent to the MCP bridge as `modernWeb.findings`.
- Modern Web card now groups findings into Performance, Accessibility, Legacy code, Security and Best practices,
  with a summary line per severity. Each finding has a `category` (also in the MCP payload) and links to the
  matching Modern Web Guidance guide. New checks: obsolete HTML elements, presentational attributes, HTML4/XHTML
  doctype, X-UA-Compatible, IE conditional comments, inline event handlers, `javascript:` links, plugin
  `<embed>`/`<object>`, legacy libraries by URL (AngularJS 1.x, Modernizr, jQuery Migrate, jQuery UI, Prototype,
  MooTools, YUI, Underscore, full lodash, Bootstrap 3 or older), polyfill.io scripts (error), mixed content, forms
  posting to http, password fields on http pages, cross-origin `target="_blank"` without noopener, controls
  without an accessible name, unlabelled form fields, positive tabindex, `<div onclick>` without a role,
  duplicate ids, missing `<main>`, unmuted autoplay, eager below-the-fold iframes, oversized images without
  srcset, autoplay hero video without poster, more than 10 third-party script hosts, web fonts without
  font-display, more than 6 preconnects, missing theme-color, manifest or favicon, and text inputs that should be
  email/tel/url/number. Each check runs on its own, so one failure cannot break the others.
- New **Frontend code scan** card in the Advanced tab (like PageSpeed Insights, but for legacy code). Scan page
  code collects the page's inline scripts and styles and downloads its own CSS and JS files (max 60 files, 2 MB
  each, 8 MB total, 15 s per file, 6 at a time), then checks them in a module Worker against 56 rules: legacy
  CSS (max-height accordions, dark-mode media blocks without color-scheme, vendor prefixes, old flexbox, IE
  hacks, clearfix, aspect-ratio padding, !important density, -webkit-mask/-webkit-image-set/::-webkit-scrollbar,
  :host-context), legacy JS (scrollHeight auto-resize, substr, keyCode, prefixed APIs, Moment.js, jQuery ready/ajax,
  createEvent, JSON deep clone), deprecated APIs (mutation events, document.domain, sync XHR, attachEvent, unload,
  execCommand copy), accessibility (:invalid without :user-invalid, Enter without isComposing, px font sizes),
  performance (@import, @font-face without font-display, document.write, non-passive touch/wheel listeners) and
  security (string timers, innerHTML concatenation). Each rule links to its Modern Web Guidance guide. Progress
  bar with stage text in a status region, Cancel, results grouped by category and rule with file:line samples,
  CSV export, first-party and third-party counted separately (third-party, analytics and ad files skipped unless
  turned on), unreadable files listed without failing the scan. Cached with the page and sent to the MCP bridge
  as `codeScan`. No new permissions.
- MCP server is now an npm package, `connascent-seo-mcp` 1.3.0 (`mcp-server/`): `bin`, `files` (ships
  `LICENSE`), `engines` node >= 18, `zod` declared, `@modelcontextprotocol/sdk` ^1.32.2 (clears the npm audit
  advisories). Add it without cloning: `claude mcp add --scope user connascent-seo -- npx -y connascent-seo-mcp`,
  or the `npx -y connascent-seo-mcp` JSON config for Cursor, Windsurf, VS Code and Claude Desktop.
- Claude Code plugin marketplace in `.claude-plugin/`: `claude plugin marketplace add
  Connascent-Dev/connascent-seo-extension`, then `claude plugin install connascent-seo@connascent` (MCP server via
  npx plus the skills in `seo-references/skills/`).
- Settings panel: new **Connect an AI agent (MCP)** section with the live bridge status, a Check again button, and
  the command or config for Claude Code, Cursor, Windsurf, VS Code and other clients with a Copy button.
- The header status keeps checking the bridge while connected (every 30 s), so the dot turns grey when the server
  stops. The extension now calls `http://127.0.0.1:27608` (was `localhost`).
- Bridge hardening: `POST /seo-data` needs a `chrome-extension://` Origin and `Content-Type: application/json`;
  other `Host` headers are refused (DNS rebinding); CORS echoes extension origins only (was `*`); body limit counted
  in bytes, raised to 5 MB. Tool descriptions mark page content as untrusted. `/status` returns the server version.
- Bridge fixes: `get_seo_summary` now reports schema types (was always empty), the uncapped link total and
  `lang` as `{ html, meta }`; `get_page_issues` reports missing schema and catches uppercase `NOINDEX`; an
  unknown `scanId` or `url` returns an error listing the history instead of silently using the newest page.
- Optional `CONNASCENT_MCP_PORT` env var for testing (the extension still only connects to 27608).
- MCP server 1.4.0: new tools `scan_source_code` (scans a local project folder for legacy web patterns with
  Google's Modern Web Guidance scanner, `npx -y modern-web-guidance@latest legacy-scan <path> --json`) and
  `get_modern_web_guide` (full guide markdown for a guide id). New HTTP endpoints `POST /legacy-scan` and
  `GET /legacy-scan/last` (extension origin only); `/status` reports `sourceScan`. No shell is used: absolute,
  existing local folders only, no quotes, control characters or network paths; one scan at a time (409 when
  busy), 180 s timeout, 20 MB output cap, telemetry off. `CONNASCENT_DISABLE_SOURCE_SCAN=1` turns it all off.
- Advanced tab: new **Scan a local project folder** card. Enter your project's folder, press Scan and see the
  findings grouped by guide with file:line. Without the bridge it shows the `npx` command with a Copy button.
- MCP server shuts down cleanly when the MCP client exits (stdin closes) or on SIGINT/SIGTERM, stopping any
  running scan, so port 27608 is freed.
- Settings, Connect an AI agent: the client tabs now follow the ARIA tabs pattern (tabpanel, roving tabindex,
  arrow keys).
- New agent skill `seo-references/skills/modern-web/`: turns the Modern Web findings into a fix plan, using
  Google's Modern Web Guidance CLI when available.
- Privacy: localhost, private-network and `.local`/`.internal` URLs are no longer sent to PageSpeed Insights.
- Cache: entries older than 30 minutes are now deleted, not just ignored, so no long-term record of analysed URLs
  is kept.
- Security: `escapeHtml` now escapes quotes; page-controlled social tag names, hreflang values and PageSpeed errors
  are escaped; social preview images only load from http(s) URLs. CSV cells that start with a formula character
  are prefixed with `'`.
- Links: `mailto:`, `tel:` and `javascript:` hrefs are no longer counted or status-checked as internal links;
  protocol-relative links resolve correctly.
- Removed links to retired Google services (Mobile-Friendly Test, Google Cache). Footer shows the right version.
- Accessibility: the section tabs follow the WAI-ARIA tabs pattern (arrow keys, Home/End, one tab stop);
  Settings is a modal `<dialog>` (Escape closes it, focus stays inside and returns to the gear button); every
  setting has a label; headings, links and images rows, schema blocks and social tag lists work from the keyboard;
  visible focus rings on all controls; the progress bar and its status text are announced to screen readers.
- Contrast: text colours now meet WCAG AA (4.5:1). Green, orange and coral text uses darker shades, the Analyze
  Page and Save Settings buttons and orange badges use dark text, the light-blue links use the dark brand blue.
- Text sizes use `rem`, so the panel follows Chrome's font size setting. The panel declares `color-scheme: light`.
- Highlighting a heading, link or image on the page scrolls instantly when the page user prefers reduced motion.
- Check Internal Links gives up on a link after 10 s instead of waiting indefinitely.
- External links in the panel open with `rel="noopener noreferrer"`, so the analyzed URL is not sent as Referer.
- The tool links in the Advanced tab use the panel's SVG icons instead of emoji.
- New `scripts/check.mjs` quality gate (no dependencies): `node --check` on every JS file, root vs
  `standalone-extension/` comparison, version consistency, and forbidden patterns (inline handlers, `eval`,
  `new Function`, `document.write`, emoji, AI co-author trailers). See `docs/RELEASING.md`.

## 1.2.0 (18/11/2026)

Narrower permissions for the Chrome Web Store, and proper icons.

- Removed the `tabs` permission. The active tab's URL now comes from `activeTab` or from site access, so Chrome
  no longer shows "Read your browsing history" at install.
- `<all_urls>` moved from `host_permissions` to `optional_host_permissions`. Chrome asks for it the first time
  the user presses **Analyze Page** (or **Check Internal Links**), inside the click, and never again once granted.
  - Denied: the tab where the toolbar icon was clicked can still be analyzed (`activeTab`); other pages show a
    message explaining why site access is needed. Link status checks show `UNK` with "Site access not granted".
  - PageSpeed Insights and the MCP bridge on `localhost:27608` need no host permission (CORS).
- Added `minimum_chrome_version: 116` (side panel API) and an action title.
- New PNG icons 16, 32, 48 and 128 px with a transparent background, rendered from the Connascent vector logo
  (`scripts/make-icons.js`). The old manifest pointed "128" at a 96 x 96 image and "16" at an `.ico`.
- `store-icon-128.png` (repo root, not packaged): 96 x 96 artwork with 16 px padding for the store listing.
- Licence: this release used a closed freeware licence. It was replaced by the MIT licence in the next release
  (see Unreleased). `LICENSE` is shipped in the package as `LICENSE.txt` and each JS file has a one-line
  copyright header.
