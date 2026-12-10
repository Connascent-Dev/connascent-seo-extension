# Architecture

How the Connascent SEO extension is put together. The extension is plain HTML, CSS and
JavaScript (ES modules). There is no build step and no framework.

## Parts

| Part | Files | Runs in |
| ---- | ----- | ------- |
| Service worker | `background.js` | Extension background |
| Side panel | `popup.html`, `popup.css`, `popup.js`, `modules/*.js` | Side panel page (`chrome-extension://...`) |
| Page analysis | `analyzePageContent()` in `modules/analysis.js` | The analyzed web page, injected on demand |
| MCP bridge (optional) | `mcp-server/server.js` | Node.js on the user's machine |

There is no content script declared in `manifest.json`. Code only runs in a page when the
side panel injects it with `chrome.scripting.executeScript`.

## Analysis flow

```text
Toolbar icon click
  -> background.js opens the side panel (chrome.sidePanel)
  -> popup.js init(): restore scan counter, check site access, set tool links,
     load cached result for this URL, load settings, start MCP status polling

"Analyze Page" click
  -> requestSiteAccess()                  (inside the click, so Chrome can show the prompt)
  -> getActiveWebTab()                    (active tab, only if it is a normal web page)
  -> fetchPageSpeed(url, apiKey)          (started, not awaited)
  -> chrome.scripting.executeScript(analyzePageContent)
        runs in the page, returns one plain object (title, meta, headings, links,
        images, schema, social, lang, publisher, hreflang, nofollow links, modern web checks)
  -> displayResults(data, { lighthouseLoading: true })   (all tabs rendered)
  -> chrome.storage.local.set({ [cacheKey(url)]: { data, timestamp } })
  -> evictOldCacheEntries()

PageSpeed settles (success or failure)
  -> data.pageSpeed = result  (or data.pageSpeedFailed / data.pageSpeedError)
  -> updateLighthouseInDOM()              (fills the Lighthouse section in the Overview tab)
  -> cache entry rewritten with the complete data
  -> postToMcpServer(url, data)           (fire and forget, 2 s timeout)
```

The MCP post waits for PageSpeed on purpose, so the bridge receives one complete entry per
scan instead of a partial one.

### Frontend code scan flow

```text
"Scan page code" click (Advanced tab, modules/code-scan.js)
  -> requestSiteAccess()                  (inside the click, like Analyze Page)
  -> getActiveWebTab()                    (must still show the analysed URL)
  -> chrome.scripting.executeScript(collectPageSources)   (isolated world)
        returns inline <script> (JS types only) and <style> text, external script and stylesheet URLs
  -> classify each URL: first-party (same registrable domain) or third-party; third-party skipped unless
     "Include third-party files" is on (known analytics / ads / tag manager hosts counted separately)
  -> fetch() from the side panel, 6 at a time, 15 s each (AbortSignal.timeout + Cancel), max 60 files,
     2 MB per file, 8 MB in total, credentials omitted; same-origin files that fail are retried from the
     page (executeScript(fetchInPage)); the rest are listed as not readable
  -> new Worker(code-scan-worker.js, { type: 'module' }) runs scanSource() per file
     (falls back to the main thread, one file per task with scheduler.yield(), if the Worker cannot start)
  -> aggregateFindings() -> data.codeScan = { summary, findings }
  -> cache entry for the page updated (timestamp kept), postToMcpServer(url, data)
```

`popup.js` carries `data.codeScan` over when the same URL is analysed again, so a new analysis does not
drop the scan. The card keeps its state (running scan, third-party toggle) in the module and is re-rendered
from it, so re-renders of the Advanced tab do not interrupt a scan; analysing a different page cancels it.

## Message flow

The extension does not use `chrome.runtime` messaging. All communication is one of:

| From | To | How |
| ---- | -- | --- |
| Toolbar icon | Service worker | `chrome.action.onClicked` |
| Side panel | Web page | `chrome.scripting.executeScript` (the function's return value comes back to the panel) |
| Side panel | Google PageSpeed Insights | `fetch` to `https://www.googleapis.com/pagespeedonline/v5/runPagespeed` |
| Side panel | MCP bridge | `fetch` POST to `http://127.0.0.1:27608/seo-data`, GET `/status` |
| Side panel | Analyzed site | `fetch` HEAD requests, only when the user clicks "Check Internal Links" |
| MCP bridge | AI client (Claude Code etc.) | MCP over stdio |

The side panel also listens to `chrome.permissions.onAdded` / `onRemoved` (to track site
access) and `chrome.tabs.onUpdated` (to forget nofollow highlight state when a tab reloads).

## Modules

All modules live in `modules/` and are imported by `popup.js` (directly or through
`display.js`).

| Module | What it does |
| ------ | ------------ |
| `analysis.js` | Site access helpers (`refreshSiteAccess`, `hasSiteAccess`, `requestSiteAccess` for the optional `<all_urls>` permission). Tab helpers (`getActiveWebTab` skips `chrome://`, `chrome-extension://`, `edge://` and `about:` pages; `scriptInActiveTab`). `analyzePageContent()`, the function injected into the page. It must stay self-contained (no imports, no outer variables), because Chrome serializes it. `fetchPageSpeed()`, which calls the PageSpeed Insights API (mobile strategy, four categories, 120 s timeout) and reduces the response to scores, CrUX field data and failed audits. |
| `display.js` | Renders every tab from the analysis object: Overview (with Lighthouse and sources), Headings, Links, Images, Schema (with `getSchemaBlockIssues`), Social (preview cards), Advanced (tool links, hreflang, nofollow list and highlighting, link status check, Modern Web card). Also the progress bar, loading and error states. Holds a small render state (`setRenderState`) with the current URL, domain, settings and data. |
| `modern-web.js` | Builds the Modern Web card in the Advanced tab from `data.modernWeb`: a severity summary, then one sub-section per finding `category` (performance, accessibility, legacy, security, best-practices). The checks themselves run inside `analyzePageContent()` (`getModernWeb()`, each check in its own try/catch). Links only to `developer.chrome.com/docs/`. |
| `code-scan.js` | "Frontend code scan" card in the Advanced tab (`buildCodeScanHtml(data, url)`, one call in `displayAdvanced()`, delegated click/change listeners). Collects and downloads the page's CSS/JS, runs the rules in a module Worker, shows progress in a `role="status"` region with a native `<progress>`, Cancel via `AbortController`, results grouped by category and rule, CSV export. Stores the result in `data.codeScan`. |
| `code-scan-rules.js` | Code scan rule engine with no DOM or `chrome.*` use (runs in the panel, the Worker and Node). 56 rules (`{ id, category, severity, lang, confidence, test, message, fix, guideId }`), comment stripping that keeps offsets, line/column mapping, 120-character snippets, max 5 samples per rule, `aggregateFindings()`. Guide URLs point at `developer.chrome.com/docs/modern-web-guidance/guides/...`. |
| `code-scan-worker.js` | Module Worker: `scanSource()` for each file posted by `code-scan.js`, with progress messages. |
| `source-scan.js` | "Scan a local project folder" card in the Advanced tab (`buildSourceScanHtml()`, one call in `displayAdvanced()`). Sends `{ path }` to the bridge's `POST /legacy-scan`, shows the findings grouped by guide (file:line, rule, message) and remembers the last path in `chrome.storage.local` (`connascentSourceScanPath`). When the bridge is offline or older than 1.4.0 it shows the `npx` command to run by hand. State lives in the module, so a scan survives the tab being re-rendered. |
| `constants.js` | SVG icons, language names, deprecated and restricted schema type sets, cache duration (30 min), link check limit (20), MCP URL, PageSpeed endpoint. |
| `cache.js` | `cacheKey(url)` returns origin + path (query string and hash dropped). `evictOldCacheEntries()` runs after each analysis: it deletes entries older than 30 minutes, then, if storage use is still over 90 % of the quota, removes the oldest pages until it is under 75 %. |
| `mcp.js` | `postToMcpServer()` (fire and forget), `checkMcpStatus()` (GET `/status`, 1.5 s timeout), polling while the panel is open (every 15 s while offline, every 30 s while connected), and the header indicator. |
| `filters.js` | Filter buttons, clickable stat cards, empty state, and the show-all toggle for long lists. |
| `scroll.js` | Scrolls to a heading, link or image in the page by index and flashes a highlight. |
| `export.js` | CSV export of links and images. Respects the active filter. |
| `utils.js` | `escapeHtml`, CSV cell sanitizing (`safeCsvCell`, `buildCsvContent`), status icons, language name lookup. |

## Storage

| Area | Key | Value |
| ---- | --- | ----- |
| `chrome.storage.local` | `connascentSettings` | `{ hreflang, nofollow, statuscode, pagespeedKey }` |
| `chrome.storage.local` | `<origin><path>` of each analyzed page | `{ data, timestamp }`; `data.codeScan` holds the Frontend code scan when one was run. Used for 30 minutes. Expired entries are deleted after the next analysis; the oldest are also evicted near the quota. |
| `chrome.storage.local` | `connascentSourceScanPath` | Last folder path entered in the "Scan a local project folder" card |
| `chrome.storage.session` | `sessionScanCounter` | Number used for the scan IDs (#1, #2, ...). Cleared when the browser restarts. |

Nothing is stored outside the browser by the extension itself. The MCP bridge keeps the
last 5 scans in memory only, and loses them when it stops.

## MCP bridge

`mcp-server/server.js` is a Node.js process started by the AI client. It does two things:

1. An HTTP server on `127.0.0.1:27608` (loopback only):
   - `POST /seo-data` stores a scan. Requests without a `chrome-extension://` `Origin` or without
     `Content-Type: application/json` are rejected, and so are bodies over 5 MB.
   - Any request whose `Host` is not `127.0.0.1:<port>` or `localhost:<port>` is rejected (DNS rebinding).
     CORS headers are sent only to `chrome-extension://` origins.
   - `GET /status` tells the panel the bridge is up, which agent name to show, the server version and
     whether source scanning is on (`sourceScan`).
   - `POST /legacy-scan` (same origin, host and content-type checks) runs Google's Modern Web Guidance
     scanner on a local folder and returns its JSON; `GET /legacy-scan/last` returns the last result.
   It is published on npm as `connascent-seo-mcp`, so clients can start it with `npx -y connascent-seo-mcp`.
2. An MCP server over stdio with six tools: `list_analyzed_pages`, `get_seo_data`,
   `get_seo_summary`, `get_page_issues`, `scan_source_code` and `get_modern_web_guide`.

Source scan: the browser cannot read source files or start processes, so the scan runs in the bridge. It
spawns `npx -y modern-web-guidance@latest legacy-scan <path> --json --telemetry=false` without a shell
(on Windows through npm's `npx-cli.js` and the current Node binary, because `npx.cmd` needs a shell). The path
must be an absolute, existing local folder without quotes or control characters; network paths are refused.
One scan at a time (409 when busy), 180 s timeout (the process tree is killed), 20 MB output cap.
`CONNASCENT_DISABLE_SOURCE_SCAN=1` turns off the endpoint and both tools. The scanner version spec is the
`SCANNER_PACKAGE` constant in `server.js`.

The server exits when its stdin closes (the MCP client quit) or on SIGINT/SIGTERM, after stopping any
running scan, so port 27608 is freed.

Setup and the tool reference are in the main [README](../README.md#ai-integration-mcp-bridge)
and [AGENT-SETUP.md](../AGENT-SETUP.md).

## Security notes

- Page-sourced values are escaped with `escapeHtml()` before they go into panel HTML.
- No inline event handlers, so the default extension CSP applies unchanged.
- JSON-LD is parsed with a reviver that drops `__proto__`, `constructor` and `prototype` keys.
- Extracted strings are capped at 2048 characters and lists at 500 items, so a huge page
  cannot produce a huge result.
- CSV cells that start with a formula character (`=`, `+`, `-`, `@`, tab) are prefixed to stop formula injection.

## Two copies of the extension

The repository root is the working copy. `standalone-extension/` is a mirror of the
extension files used to build the Chrome Web Store zip. See [RELEASING.md](RELEASING.md).
