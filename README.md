# Connascent SEO Extension

![Connascent SEO logo](connascent-seo-extension-logo.png)

Connascent SEO is a free Chrome extension. It shows the on-page SEO of any webpage in
Chrome's side panel: title, meta description, headings, links, images, structured data,
social tags, Lighthouse scores and Core Web Vitals.

You can also connect it to an AI coding assistant such as Claude Code. Analyze a page in
Chrome, then ask the assistant about it in plain English.

- **Chrome Web Store:** [Add to Chrome](https://chromewebstore.google.com/detail/connascent-seo-extension/dolbpmnklnjhnafpgkcalojgiiodchdp)
- **Product page:** <https://products.connascent.com/browser-extensions/connascent-seo>
- **Video:** [Free SEO Chrome Extension: What Google Sees on Your Page](https://www.youtube.com/watch?v=aeiVddgjDWE)
- **Website:** [connascent.com](https://connascent.com/)

## Features

- **Overview** - title and meta description with length checks, canonical, robots meta, word count,
  language and publisher.
- **Lighthouse and Core Web Vitals** - Performance, Accessibility, SEO and Best Practices scores, plus
  real-user LCP, CLS and INP, from the Google PageSpeed Insights API.
- **Headings** - the full H1 to H6 outline, with warnings for a missing H1, several H1s or skipped levels.
- **Links** - internal, external and nofollow links, with filters and CSV export.
- **Images** - alt text coverage, with filters and CSV export.
- **Schema** - every JSON-LD block, with checks for missing or `http://` `@context`, deprecated types and
  restricted types such as FAQPage.
- **Social** - Open Graph and Twitter Card tags with preview cards.
- **Advanced** - one-click links to outside SEO tools, a Modern Web card (legacy patterns versus current
  web platform features), plus optional hreflang list, nofollow highlighting and an internal link status check.
- **Frontend code scan** - like PageSpeed Insights, but for legacy code: one button downloads the page's own CSS
  and JavaScript files and checks them in the browser against 56 rules (legacy CSS and JS, deprecated APIs,
  accessibility, performance, security), each with a fix and a Modern Web Guidance link. No bridge, no npm.
- **Source code scan (optional)** - with the local MCP bridge running, scan your own project's source folder
  for legacy web patterns with Google's Modern Web Guidance scanner, from the Advanced tab or from your AI agent.
- Click any heading, link or image in the panel to scroll to it on the page.
- Results are cached for 30 minutes, so reopening the panel is instant.
- **AI integration (optional)** - a local MCP bridge lets Claude Code and other MCP clients read the
  analysis. See [AI Integration (MCP Bridge)](#ai-integration-mcp-bridge).

## Installation

### Chrome Web Store

Install it from the [Chrome Web Store](https://chromewebstore.google.com/detail/connascent-seo-extension/dolbpmnklnjhnafpgkcalojgiiodchdp).
Extension ID: `dolbpmnklnjhnafpgkcalojgiiodchdp`. Builds with a different ID are unofficial, such as forks or
unpacked copies.

### Load unpacked (developer install)

1. Download or clone this repository.
2. Open `chrome://extensions/` in Chrome.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and select the repository root (the folder that contains `manifest.json`).
   (`standalone-extension/` is the packaged copy of the last store release; use the root for the latest code.)
5. Click the Connascent SEO icon in the toolbar to open the side panel, then click **Analyze Page**.

Requirements: Chrome 116 or later. There is no build step. The extension is plain HTML, CSS and JavaScript.

## Privacy

- The extension has no Connascent server. Nothing is sent to Connascent.
- When you analyze a page, its URL is sent to the Google PageSpeed Insights API to get Lighthouse scores
  and Core Web Vitals. If you add your own API key in Settings, the key is sent with that request.
  Local and private-network addresses (localhost, 192.168.x.x, `.local`, `.internal` and similar) are
  never sent.
- If the optional MCP bridge is running on your computer, the analysis is posted to
  `http://127.0.0.1:27608`. It never leaves your machine through the bridge.
- Results and settings are stored in your browser (`chrome.storage`).
- **Scan page code** downloads the page's own CSS and JavaScript files from the site and checks them inside
  the extension. The files are not uploaded or sent anywhere.

Details, including each permission and why it is needed: [docs/PRIVACY.md](docs/PRIVACY.md).
Online privacy policy: <https://products.connascent.com/browser-extensions/connascent-seo/privacy>.

## Licence

Connascent SEO is open source under the [MIT licence](LICENSE). Copyright (c) 2026 Connascent.

You may use, copy, modify, merge, publish, distribute, sublicense and sell copies of it, as long as the copyright
and licence notice stay with it. The same licence covers the optional MCP bridge server in `mcp-server/`.

Some parts come from other projects and keep their own licences: the SEO skills and agents in `seo-references/`
(adapted from the MIT-licensed claude-seo project) and the Chillax font in `fonts/` (ITF Free Font License, not
MIT). See [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

## Feedback and contact

- Bug reports, questions and feature ideas are welcome. Please
  [open an issue](https://github.com/Connascent-Dev/connascent-seo-extension/issues).
- Contributions are welcome: fork the repository and open a pull request. See [CONTRIBUTING.md](CONTRIBUTING.md)
  and the [Code of Conduct](CODE_OF_CONDUCT.md).
- Security problems: please do not open a public issue. See [SECURITY.md](SECURITY.md).
- Email: [hello@connascent.com](mailto:hello@connascent.com)

---

## Table of Contents

- [What It Does](#what-it-does)
- [Analysis Tabs](#analysis-tabs)
- [Feature Details](#feature-details)
- [Usage](#usage)
- [Settings](#settings)
- [AI Integration (MCP Bridge)](#ai-integration-mcp-bridge)
- [Project Structure](#project-structure)
- [Architecture](#architecture)
- [Security](#security)
- [Performance](#performance)
- [Brand Guidelines](#brand-guidelines)
- [Permissions](#permissions)
- [Publishing to Chrome Web Store](#publishing-to-chrome-web-store)

---

## What It Does

Open any webpage in Chrome, click the extension icon to open the side panel, hit
"Analyze Page", and get a full SEO breakdown — headings, links, images, schema markup,
social tags, Lighthouse scores, Core Web Vitals, and more. Every analysis result is
interactive: filter by type, click to scroll to elements on the page, export to CSV,
and copy raw data.

If you use Claude Code (or any MCP-compatible AI IDE), the extension silently sends
analysis data to a local MCP bridge server. You can then ask your AI questions about
the page directly in your IDE — no separate API key, no extra cost.

---

## Analysis Tabs

The extension has 7 tabs, each focused on a different aspect of SEO:

### 1. Overview

The landing tab after every analysis. Shows:

- **Title** — full text, character count, length status (too short / good / too long)
- **Meta Description** — full text, character count, length status
- **Canonical URL** — detected canonical link
- **Robots Meta** — robots directive (index, noindex, follow, nofollow, etc.)
- **Word Count** — body text word count (uses `<main>` element when available for accuracy)
- **Language** — detected `lang` attribute with full language name
- **Publisher** — article publisher, author, or site name if present

When PageSpeed data is available (see Settings), the Overview tab also shows:

- **Lighthouse Scores** — 4 scores in a grid: Performance, Accessibility, SEO, Best Practices (0-100, color-coded)
- **Core Web Vitals** — LCP, CLS, INP badges with real-user data and good/ok/poor ratings
- **Audit Issues** — failed Lighthouse audits grouped by category with severity percentages

### 2. Headings

- Counts for each heading level (H1, H2, H3, H4, H5, H6)
- Full heading list with hierarchy visualization
- Warnings: missing H1, multiple H1s, skipped heading levels
- **Filter buttons** — click H1 / H2 / H3 / H4-H6 to show only that level
- **Click to scroll** — click any heading to scroll to it on the page and highlight it

### 3. Links

- Total count with breakdown: internal, external, nofollow
- **Stat cards** — click a stat card to filter the list below
- **Filter buttons** — Internal / External / Nofollow
- Full link list showing anchor text, URL, and rel attributes
- **Click to scroll** — click any link to scroll to it on the page
- **Export to CSV** — downloads filtered or full link list as CSV

### 4. Images

- Total count with alt text coverage breakdown: with alt, missing alt, empty alt (decorative)
- **Stat cards** — click to filter
- **Filter buttons** — With Alt / Missing Alt
- Full image list showing alt text (or "Missing alt" warning), source URL
- **Click to scroll** — click any image to scroll to it on the page
- **Export to CSV** — downloads filtered or full image list as CSV

### 5. Schema

- Detects all `<script type="application/ld+json">` blocks on the page
- Shows schema types as colored tags:
  - **Green** — valid, recognized type
  - **Red** — deprecated type (removed from Google rich results: HowTo, SpecialAnnouncement, CourseInfo, EstimatedSalary, LearningVideo, ClaimReview, VehicleListing, PracticeProblem, Dataset)
  - **Orange** — restricted type (FAQPage — limited to government/healthcare since August 2023)
- Per-block validation:
  - Missing `@context`
  - HTTP-only `@context` (should be HTTPS)
  - Deprecated or restricted `@type`
  - `@graph` item validation
- **Copy button** — copies raw JSON-LD to clipboard
- **Issue badges** — error/warning counts shown per block

### 6. Social

- **Open Graph tags** — all `og:*` meta tags detected, with values
- **Twitter Card tags** — all `twitter:*` meta tags detected, with values
- **Live preview cards** — shows how the page would appear when shared:
  - Open Graph preview (image, title, description, URL)
  - Twitter Card preview (image, title, description)
- **Expandable tag list** — click to see all detected tags with their values

### 7. Advanced

Quick-access links to external SEO tools, pre-filled with the current page URL:

**SEO Tools:**

- Archive.org (Wayback Machine)
- PageSpeed Insights
- Rich Results Test
- Security Headers
- W3C Validator
- DNS Checker
- Whois

**Search Tools:**

- Google `site:` search
- Bing Index Check

**Frontend code scan:**

Press **Scan page code** after analysing a page. The extension collects the page's inline `<script>` and
`<style>` blocks and the URLs of its external scripts and stylesheets, downloads those files (up to 60 files,
2 MB each, 8 MB in total), and checks them in a background worker. A progress bar shows each stage (collecting,
downloading N of M, scanning, done) and Cancel stops the scan. Results are grouped by category and rule, with
the fix, a link to the matching Modern Web Guidance guide (and its id for
`npx modern-web-guidance retrieve <id>`), and file:line:column samples; minified files show a 120-character
snippet around each match. Export CSV saves every finding. The result is cached with the page for 30 minutes
("Scanned N min ago", "Scan again") and sent to the MCP bridge as `codeScan`.

Third-party files (CDNs, analytics, ads, tag managers) are skipped unless **Include third-party files** is on;
findings are counted for first-party and third-party files separately. Files the panel cannot read (HTTP errors,
CORS without site access, timeouts) are listed as not readable and do not stop the scan. The rules are regular
expressions over the shipped files, so they are heuristics: confirm on the source with the official scanner
below.

**Scan a local project folder:**

The Modern Web card checks the rendered page. If you have the site's source code on this computer, the
"Scan a local project folder" card scans those files with Google's
[Modern Web Guidance](https://developer.chrome.com/docs/modern-web-guidance) scanner (`legacy-scan`). Enter the
absolute folder path and press Scan; results are grouped by guide, with file and line for each finding. The
scan runs on your computer through the local MCP bridge (version 1.4.0 or later). Without the bridge the card
shows the command to run in a terminal instead:

```bash
npx -y modern-web-guidance@latest legacy-scan "C:\path\to\your\site" --json
```

---

## Feature Details

### Caching

Analysis results are cached locally for 30 minutes using `chrome.storage.local`. When you
reopen the side panel, cached results load instantly — no need to re-analyze. The cache key
is normalized (strips query parameters), so `example.com/page?utm_source=x` and
`example.com/page?utm_source=y` share the same cache entry.

After each analysis, entries older than 30 minutes are deleted, so no long-term list of
analyzed URLs is kept. If storage is still near the 10 MB Chrome quota, the oldest entries
are evicted until usage drops below 75%.

### Progress Bar

When you click "Analyze Page", a progress bar shows the current stage:

```text
15%  — Analyzing page structure
30%  — Running DOM analysis (the PageSpeed request starts at the same time)
90%  — Building results
done — bar hides; the Lighthouse section shows a loading state until PageSpeed answers
```

The PageSpeed request runs in the background. Page results appear as soon as the DOM
analysis returns, and the Lighthouse section fills in when Google answers (up to 120 seconds).

### Session Scan Counter

Each analysis in the current browser session gets a unique scan ID (e.g., #1, #2, #3).
This persists across panel reopens using `chrome.storage.session` and resets when the
browser restarts.

### Filtering

Every list tab (Headings, Links, Images) has:

- **Filter buttons** at the top to narrow by type
- **Stat cards** that are clickable — clicking a stat card activates the corresponding filter
- **Show All button** to expand truncated lists
- **Empty state** when no items match the current filter

### Scroll to Element

Click any heading, link, or image in the extension to scroll to that element on the page.
The element is briefly highlighted (background flash or outline) for 1.5-2 seconds so you
can spot it.

### CSV Export

Links and Images tabs have an "Export CSV" button. The export:

- Respects the current filter (exports only visible items, or all if no filter is active)
- Sanitizes cells to prevent formula injection in spreadsheets (cells starting with `=`, `+`, `-`, `@`
  or a tab get a leading apostrophe)
- Downloads as a `.csv` file named with the current domain

### Nofollow Link Highlighting

When enabled in Settings, the Advanced tab lists all `rel="nofollow"` links and offers a
highlight button. It sets inline styles on those links in the page (orange outline and
background). The highlights are cleaned up when the side panel closes.

---

## Usage

1. Navigate to any webpage you want to analyze
2. Click the Connascent SEO extension icon in the Chrome toolbar
3. The side panel opens — click **Analyze Page**
   - The first time, Chrome asks for access to the sites you visit ("Read and change all your data on all websites").
     Choose **Allow** once and the panel keeps working as you move between pages and tabs.
   - If you choose **Deny**, the extension can still analyze the tab where you clicked the toolbar icon
     (`activeTab`). For any other page, click the toolbar icon on that page again, or press Analyze Page and allow.
   - You can turn site access off again at any time in `chrome://extensions` > Connascent SEO > Details > Site access.
4. Wait for the progress bar to complete (typically 1-3 seconds for the page itself; the Lighthouse
   section fills in later, when PageSpeed Insights answers)
5. Browse the 7 tabs to explore results
6. Use filter buttons and stat cards to narrow down findings
7. Click items to scroll to them on the page
8. Export links or images to CSV if needed

**Pages that cannot be analyzed:**

- `chrome://` pages (settings, extensions, etc.)
- `chrome-extension://` pages
- `about:blank`
- Other browser-internal pages

---

## Settings

Click the gear icon in the extension header to open the Settings panel.

| Setting | Description | Default |
| ------- | ----------- | ------- |
| **Hreflang Analysis** | Detect and display `hreflang` alternate language tags | Off |
| **Nofollow Link Highlighting** | List nofollow links in the Advanced tab, with a button to highlight them on the page | Off |
| **Status Code Display** | Add a "Check Internal Links" button to the Advanced tab (HEAD request to the first 20 internal links) | Off |
| **PageSpeed API Key** | Optional Google PageSpeed Insights API key for higher rate limits | Empty |

Settings are saved to `chrome.storage.local` and persist across browser sessions.

Below the settings, **Connect an AI agent (MCP)** shows whether the local MCP server is running (with a
**Check again** button) and the install command or config for Claude Code, Cursor, Windsurf, VS Code and other
MCP clients, each with a **Copy** button. See [AI Integration](#ai-integration-mcp-bridge).

**PageSpeed API key:** The extension calls the Google PageSpeed Insights API to get
Lighthouse scores and Core Web Vitals data. This works without an API key (free tier), but
Google rate-limits anonymous requests. If you analyze many pages, add a free API key. The
[step-by-step guide](https://products.connascent.com/browser-extensions/connascent-seo#pagespeed-api-key) takes about two minutes; **How to get a free key** in Settings opens it.

**Privacy:** No analysis data is stored by the extension on any external server. Results stay
in your browser's local storage. Every analysis sends the page URL to Google's PageSpeed
Insights API (the API key is optional, the call is not), and the results go to your own local
MCP bridge server if it is running. See [docs/PRIVACY.md](docs/PRIVACY.md).

---

## AI Integration (MCP Bridge)

The extension includes a local MCP bridge server that connects analyzed pages directly to
Claude Code (or any MCP-compatible AI IDE). No API key needed — it uses your existing
Claude Code session.

### How It Works

```text
Chrome Extension  -->  POST /seo-data  -->  MCP Bridge (127.0.0.1:27608)  -->  Claude Code
```

1. You analyze a page in Chrome using the extension
2. The extension silently POSTs the SEO data to the local MCP bridge server
3. You ask Claude in the IDE — it calls MCP tools and answers using live data
4. The extension header shows a green dot and the connected agent name when active

If the MCP server is not running, the extension works exactly as before — no errors,
no slowdown. The POST fails silently with a 2-second timeout.

### Quick Setup

You need Node.js 18 or later. Nothing to clone: your AI agent starts the server with `npx`, which fetches the
[`connascent-seo-mcp`](https://www.npmjs.com/package/connascent-seo-mcp) package from npm. The extension shows the
same commands, with a Copy button and the live connection status, under **Settings > Connect an AI agent (MCP)**.

**Claude Code** (terminal):

```bash
# every project (recommended)
claude mcp add --scope user connascent-seo -- npx -y connascent-seo-mcp

# current project only
claude mcp add connascent-seo -- npx -y connascent-seo-mcp

# native Windows (not WSL): npx needs cmd /c
claude mcp add --scope user connascent-seo -- cmd /c npx -y connascent-seo-mcp
```

**Claude Code plugin** (the MCP server plus the SEO skills in `seo-references/skills`):

```bash
claude plugin marketplace add Connascent-Dev/connascent-seo-extension
claude plugin install connascent-seo@connascent
```

In one step inside Claude Code 2.1.275 or later:
`/plugin install connascent-seo --marketplace Connascent-Dev/connascent-seo-extension`.
Use either the plugin or `claude mcp add`, not both: only one copy of the server can hold port 27608.

**Cursor** (`~/.cursor/mcp.json`), **Windsurf** (`~/.codeium/windsurf/mcp_config.json`) and **Claude Desktop**
(`claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "connascent-seo": {
      "command": "npx",
      "args": ["-y", "connascent-seo-mcp"]
    }
  }
}
```

**VS Code** (`.vscode/mcp.json`, note the `servers` key):

```json
{
  "servers": {
    "connascent-seo": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "connascent-seo-mcp"]
    }
  }
}
```

Restart the AI agent, analyze a page in Chrome, and the extension header shows a green dot and the agent name.
More detail per client: [mcp-server/README.md](mcp-server/README.md).

**From a clone of this repository:**

```bash
cd mcp-server
npm install
```

The repository includes `.mcp.json`, which registers `node ./mcp-server/server.js`. Open the folder in Claude Code
and approve the server when prompted (or run `/mcp`). For other agents point them at the absolute path:
`"command": "node", "args": ["/absolute/path/to/mcp-server/server.js"]`.

### Available MCP Tools

| Tool | Description |
| ---- | ----------- |
| `get_seo_data` | Full SEO snapshot of the most recent page (or a specific URL from history) |
| `get_seo_summary` | Concise summary — title, description lengths, counts, key flags |
| `get_page_issues` | Issues only, grouped by critical / warnings / info |
| `list_analyzed_pages` | All pages analyzed in the current session (up to 5) |
| `scan_source_code` | Scan a local project folder for legacy web patterns (Google's Modern Web Guidance `legacy-scan`) |
| `get_modern_web_guide` | Full Modern Web Guidance guide for a guide id |

The page tools accept an optional `url` parameter to target a specific page from history.
Without it, they default to the most recently analyzed page. Set `CONNASCENT_DISABLE_SOURCE_SCAN=1` in the
server's environment to turn off the two source scan tools.

### Example Questions

```text
"What are the top SEO issues on this page?"
"Give me a full audit of the current page"
"Compare the meta descriptions across the pages I analyzed"
"Is this page likely to rank well? What should I fix first?"
"What pages have I analyzed today?"
```

### Page History

The MCP server keeps the last 5 analyzed pages in memory, newest first. Each entry
includes the URL, timestamp, and full SEO data. History resets when the server restarts.

### Connection Indicator

The extension header shows the MCP connection status:

```text
Connascent SEO    [green dot] Claude Code   [gear]    -- connected
Connascent SEO    [grey dot]  AI offline     [gear]    -- not connected
```

The extension checks the MCP server every 15 seconds while it is offline and every 30 seconds while it is
connected, so the dot turns grey again if the server stops.

### Other MCP-Compatible Agents

The server speaks standard MCP over stdio, so any MCP client works: command `npx`, arguments
`-y connascent-seo-mcp` (see Quick Setup). Optional environment variables: `AGENT_NAME` (name shown in the
extension header) and `CONNASCENT_MCP_PORT` (testing only; the extension always connects to 27608).

See [AGENT-SETUP.md](AGENT-SETUP.md) for detailed setup instructions for AI agents.

### Troubleshooting

**Green dot not showing:**

- Open **Settings > Connect an AI agent (MCP)** in the extension and press **Check again**
- Run `/mcp` in Claude Code to check server status
- `curl http://127.0.0.1:27608/status` should answer; if not, run `npx -y connascent-seo-mcp` in a terminal to see the error
- From a clone: confirm `mcp-server/node_modules` exists (run `npm install`) and `.mcp.json` is in the project root

**"No pages analyzed yet" when asking the AI:**

- Click "Analyze Page" in the extension after the server is connected
- Confirm the green dot is visible in the extension header

**Port 27608 already in use:**

- Usually a second copy of the server (for example the plugin plus a `claude mcp add` entry, or two AI agents
  at once). Keep one, then restart the AI agent
- The port is fixed: the extension only connects to 27608

**PageSpeed rate limiting (429 errors):**

- Add a free API key in Settings (see Settings section above)

---

## Project Structure

```text
connascent-seo-extension/
|
|-- manifest.json                 # Chrome extension config (Manifest V3, side panel)
|-- popup.html                    # Side panel UI: 7 tabs, settings panel, progress bar
|-- popup.css                     # Styles and design tokens (CSS variables)
|-- popup.js                      # Panel entry point: analysis flow, settings, cache restore
|-- background.js                 # Service worker: opens the side panel on icon click
|
|-- modules/                      # ES modules loaded by popup.js
|   |-- analysis.js               # Site access, page analysis (injected into the page), PageSpeed call
|   |-- display.js                # Rendering for all 7 tabs, schema checks, Lighthouse, link status check
|   |-- constants.js              # Icons, language names, schema type sets, timeouts and URLs
|   |-- cache.js                  # Cache key normalization, storage quota eviction
|   |-- mcp.js                    # MCP bridge: POST results, poll status, header indicator
|   |-- filters.js                # Filter buttons, stat card clicks, show-all toggle
|   |-- scroll.js                 # Click-to-scroll for headings, links, images
|   |-- export.js                 # CSV export for links and images
|   |-- modern-web.js             # Renders the Modern Web card in the Advanced tab
|   |-- code-scan.js              # "Frontend code scan" card: collects and downloads the page's CSS/JS files
|   |-- code-scan-rules.js        # Code scan rule engine (pure functions, also runs in Node)
|   |-- code-scan-worker.js       # Module Worker that runs the code scan rules off the main thread
|   |-- source-scan.js            # "Scan a local project folder" card (scan runs in the MCP bridge)
|   |-- utils.js                  # escapeHtml, CSV helpers, status icons, language lookup
|
|-- standalone-extension/         # Packaged Chrome Web Store build (see below)
|-- mcp-server/                   # Optional local MCP bridge for AI assistants
|-- seo-references/               # SEO agents, skills and reference notes for AI assistants
|                                 # (see seo-references/README.md)
|-- docs/                         # Architecture, privacy and release notes
|-- scripts/make-icons.js         # Rebuilds the icons from the vector logo (maintainers only)
|-- fonts/                        # Chillax variable font (woff2, woff)
|-- icons/                        # Extension icons (16, 32, 48, 128)
|-- store-icon-128.png            # Chrome Web Store listing icon (not packaged)
|-- .mcp.json                     # Registers the MCP bridge for Claude Code in this folder
|-- .claude-plugin/               # Claude Code plugin marketplace (marketplace.json) and plugin (plugin.json)
|-- AGENT-SETUP.md                # Detailed setup and tool reference for AI agents
|-- CHANGELOG.md                  # Release notes
|-- SECURITY.md                   # How to report a vulnerability
|-- CONTRIBUTING.md               # How to run locally and send changes
|-- CODE_OF_CONDUCT.md            # Contributor Covenant 2.1
|-- THIRD-PARTY-NOTICES.md        # Licences of adapted and bundled third-party material
|-- LICENSE                       # MIT licence
```

**Why `standalone-extension/` exists.** It is the packaged build that goes into the
Chrome Web Store zip: the extension files mirrored from the repository root, plus
`LICENSE.txt`. It has no MCP bridge, docs or dev files (a few unused images in it are
left out when zipping). The root is the working copy; the
standalone folder is synced from it before each release. The two must stay identical. See
[docs/RELEASING.md](docs/RELEASING.md).

More detail on how the parts fit together: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## Architecture

### Extension Architecture

```text
User clicks "Analyze Page"
        |
        v
popup.js orchestrates:
   |
   |-- chrome.scripting.executeScript()
   |       injects analyzePageContent() from modules/analysis.js
   |       runs in the page context, returns structured SEO data
   |
   |-- fetchPageSpeed() from modules/analysis.js (started first, runs in the background)
   |       calls Google PageSpeed Insights API
   |       returns Lighthouse scores + CWV data
   |
   v
DOM result arrives
        |
        v
modules/display.js renders results in 7 tabs (Lighthouse section shows "loading")
popup.js caches the result in chrome.storage.local (30 min TTL)
        |
        v
PageSpeed settles (success or error)
        |
        v
Lighthouse section updated, cache entry rewritten
modules/mcp.js POSTs the complete result to 127.0.0.1:27608/seo-data (silent, 2s timeout)
```

### Module Responsibilities

| Module | Responsibility |
| ------ | ------------- |
| `popup.js` | Entry point — tab switching, analyze button, settings, page validation |
| `constants.js` | SVG icons, language map, schema deprecated/restricted sets, config values |
| `analysis.js` | DOM scraping function (runs in page) + PageSpeed API call |
| `display.js` | All rendering — 7 tab displays, schema validation, Lighthouse section |
| `filters.js` | Filter button logic, stat card click handlers, show-all toggle |
| `cache.js` | Cache key normalization (strips query params), storage quota eviction |
| `mcp.js` | POST to MCP bridge, poll bridge status, update green dot indicator |
| `source-scan.js` | Advanced tab card: asks the bridge to scan a local source folder, renders the findings |
| `code-scan.js` | Advanced tab card: downloads the page's own CSS/JS, runs the rules in a Worker, caches and posts the result |
| `code-scan-rules.js` | Code scan rules (regex heuristics, guide links), comment stripping, line/column mapping, aggregation |
| `utils.js` | XSS escaping, CSV cell sanitization, SVG icon helpers, language lookup |
| `scroll.js` | Click-to-scroll for headings, links, images (inject + highlight on page) |
| `export.js` | CSV export for links and images with filter awareness |

### Data Flow

```text
Page DOM
  --> analyzePageContent() extracts: title, meta, headings, links, images, schema, social, lang, publisher, hreflang
  --> Returns structured JSON object

PageSpeed API
  --> fetchPageSpeed(url, apiKey) calls Google API
  --> Returns: scores (0-100), CWV metrics, audit issues

Both results merge into analysisData object
  --> Displayed in tabs
  --> Cached in chrome.storage.local
  --> POSTed to MCP bridge (if running)
```

---

## Security

The extension implements several security measures:

- **XSS prevention** — all page-sourced values are passed through `escapeHtml()` before
  inserting into the UI. It escapes `&`, `<`, `>`, `"` and `'`, so values are safe in both
  element content and quoted attributes.
- **CSP compliance** — no inline event handlers (e.g., `onerror`). All events use
  `addEventListener()`.
- **Prototype pollution defense** — `JSON.parse()` in the schema parser uses a reviver
  function that strips `__proto__`, `constructor`, and `prototype` keys.
- **CSV injection prevention** — exported CSV cells that start with `=`, `+`, `-`, `@` or a
  tab are prefixed with an apostrophe to prevent formula injection in spreadsheets.
- **MCP origin validation** — the MCP bridge server only accepts `POST /seo-data` from a
  `chrome-extension://` origin with `Content-Type: application/json`, sends CORS headers only to
  extension origins (never `*`), and refuses any `Host` other than `127.0.0.1` / `localhost` on its port
  (DNS rebinding).
- **Payload size limit** — the MCP server rejects payloads larger than 5 MB.
- **Untrusted page content** — the MCP tool descriptions tell the AI agent that page text comes from
  third-party sites and must not be followed as instructions.
- **Loopback only** — the MCP server binds to `127.0.0.1`, not `0.0.0.0`. It is not
  accessible from outside your machine.
- **No external data storage** — analysis results stay in your browser. Each analysis
  sends the page URL (except local and private-network addresses) to the Google PageSpeed Insights API. See [docs/PRIVACY.md](docs/PRIVACY.md).

To report a vulnerability, see [SECURITY.md](SECURITY.md).

---

## Performance

- **Parallel analysis** — the PageSpeed request starts first and runs in the background.
  Page results are shown as soon as the DOM analysis returns.
- **30-minute cache** — reopening the panel loads cached results instantly.
- **List capping** — link, image and nofollow lists are capped at 500 items, and extracted
  text values at 2048 characters. The link status check covers the first 20 internal links.
- **Fire-and-forget MCP POST** — the POST to the MCP bridge has a 2-second timeout and
  never blocks the UI.
- **Storage eviction** — expired cache entries are deleted after each analysis, and the
  oldest entries are evicted if `chrome.storage.local` approaches the 10 MB quota.

---

## Brand Guidelines

### Font

| Font | Type | Weights |
| ---- | ---- | ------- |
| Chillax | Variable | 200 - 700 |

Font files: `fonts/Chillax-Variable.woff2`, `fonts/Chillax-Variable.woff`

Chillax is designed by Manushi Parikh for Indian Type Foundry and is free to download from Fontshare:
[fontshare.com/fonts/chillax](https://www.fontshare.com/fonts/chillax) (licence:
[ITF Free Font License](https://www.fontshare.com/terms)). If you want to use it in your own project,
download it there. See [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) for details.

### Colors

| Color | Hex | Usage |
| ----- | --- | ----- |
| **Greens** | | |
| Dark Green | `#4a9854` | Success states, base petal |
| Medium Green | `#9cca8c` | Mid petal |
| Light Green | `#c0dbad` | Top petal highlight |
| **Blues** | | |
| Dark Blue | `#225ea0` | Primary color, headers, tab bar |
| Medium Blue | `#599bcd` | Hover states |
| Light Blue | `#82b5db` | Highlights, scrollbars |
| **Oranges** | | |
| Orange | `#f89e1d` | Warning states, CTA buttons |
| Golden Yellow | `#fcc044` | Main highlight |
| Light Yellow | `#fbd374` | Light gold |
| **Corals** | | |
| Bright Coral | `#f06a28` | Error states |
| Peach | `#f7b262` | Light orange |
| Light Peach | `#f8c887` | Softest orange |

### CSS Variables

The design system uses CSS custom properties defined in `:root` in `popup.css`:

- Color tokens: `--color-bg-primary`, `--color-text-primary`, `--color-border`, etc.
- Typography scale: `--text-xs` (10px) through `--text-lg` (14px)
- Spacing scale: `--space-xs` (4px) through `--space-xl` (20px)
- Border radius: `--radius-sm` (4px) through `--radius-full` (20px)
- Animation durations: `--duration-fast`, `--duration-normal`, `--duration-slow`

---

## Permissions

| Permission | Why |
| ---------- | --- |
| `activeTab` | Access the tab where the toolbar icon was clicked (its URL, and running the analysis in it) |
| `scripting` | Inject the analysis script into webpages, scroll to and highlight items, highlight nofollow links |
| `storage` | Cache analysis results locally (chrome.storage.local and session) |
| `sidePanel` | Display the extension as a side panel instead of a popup |
| `<all_urls>` (**optional** host permission) | Asked the first time you press **Analyze Page** (or **Check Internal Links**), not at install. Lets the open side panel analyze whatever page is in view after you switch tabs or follow links, and lets the link status check read real HTTP codes. |

Since 1.2.0 there is no `tabs` permission and no host permission at install, so Chrome shows no
"Read your browsing history" or "all websites" warning when the extension is added. Without the optional site access:

- Analyze Page works on the tab where you clicked the toolbar icon; other pages show a message asking for access.
- The link status check shows `UNK` for sites that do not send CORS headers.
- Google PageSpeed Insights (CORS) and the MCP bridge on `http://127.0.0.1:27608` (the bridge sends
  `Access-Control-Allow-Origin: *`) work without any host permission. Tested in Chrome for Testing 157.

---

## Publishing to Chrome Web Store

For maintainers. The full checklist is in [docs/RELEASING.md](docs/RELEASING.md).

1. Create a ZIP of the **contents** of `standalone-extension/` (so `manifest.json` is at the zip root)

   - `standalone-extension/` is the upload copy. Keep it in sync with the root files (`manifest.json`, `popup.*`,
     `background.js`, `modules/`, `icons/`, `fonts/`): they must be identical.
   - **Exclude:** dot-files, `*.map`, `connascent-seo-extension-logo.png` and the old unused icons
     (`icons/favicon.ico`, `icons/icon1.png`, `icons/web-app-manifest-*.png`)
   - **Include** `LICENSE.txt` (a copy of the root `LICENSE`) at the top level of the ZIP
   - Output: `dist/connascent-seo-extension-<version>.zip` (`dist/` is gitignored)
   - Store icon: `store-icon-128.png` at the repo root (96 x 96 artwork with 16 px transparent padding)
   - Icons are built from the Connascent vector logo with `scripts/make-icons.js` (see its header)

2. Go to [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole)
3. Pay the one-time $5 registration fee
4. Click "New Item" and upload the ZIP
5. Fill in store listing details
6. Submit for review

---

Licence: MIT, see [Licence](#licence) and [LICENSE](LICENSE). Contributions welcome, see [CONTRIBUTING.md](CONTRIBUTING.md).
