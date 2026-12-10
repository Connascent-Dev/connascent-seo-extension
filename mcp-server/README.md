# connascent-seo-mcp

MCP server for the [Connascent SEO](https://github.com/Connascent-Dev/connascent-seo-extension) Chrome
extension. It connects the extension to Claude Code, Cursor, Windsurf, VS Code, Claude Desktop or any other
MCP client: analyze a page in Chrome, then ask your AI agent about it. No API key needed.

---

## How it works

```text
Chrome extension  ->  POST /seo-data  ->  connascent-seo-mcp (127.0.0.1:27608)  ->  AI agent (stdio)
```

1. You analyze a page in Chrome with the extension.
2. The extension sends the SEO data to this server on `127.0.0.1:27608`.
3. Your AI agent calls the MCP tools and answers with that data.
4. The extension header shows a green dot and the agent name while the server is running.
   Settings > "Connect an AI agent (MCP)" in the extension shows the same status and the commands below.

---

## Requirements

- Node.js 18 or later ([nodejs.org](https://nodejs.org)). `npx` comes with Node.js.
- The Connascent SEO Chrome extension.

---

## Install

You do not need to clone anything. Your AI agent starts the server with `npx`, which downloads
`connascent-seo-mcp` from npm the first time.

### Claude Code

```bash
# Available in every project (recommended)
claude mcp add --scope user connascent-seo -- npx -y connascent-seo-mcp

# Current project only
claude mcp add connascent-seo -- npx -y connascent-seo-mcp
```

On native Windows (not WSL), Claude Code needs `cmd /c` to start `npx`:

```bash
claude mcp add --scope user connascent-seo -- cmd /c npx -y connascent-seo-mcp
```

Then restart Claude Code (or run `/mcp`) and check that `connascent-seo` is connected.

**Or install the Claude Code plugin**, which adds this server plus the SEO skills from `seo-references/skills`:

```bash
claude plugin marketplace add Connascent-Dev/connascent-seo-extension
claude plugin install connascent-seo@connascent
```

Inside a Claude Code session the same works as `/plugin marketplace add Connascent-Dev/connascent-seo-extension`
and `/plugin install connascent-seo@connascent`. Install either the plugin or the `claude mcp add` server, not
both: two copies of the server cannot share port 27608.

### Cursor

`~/.cursor/mcp.json` (all projects) or `.cursor/mcp.json` (one project):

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

### Windsurf

`~/.codeium/windsurf/mcp_config.json` (Windsurf Settings > Cascade > MCP servers > View raw config):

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

### Claude Desktop

`claude_desktop_config.json` (Settings > Developer > Edit Config):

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

### VS Code (Copilot agent mode)

`.vscode/mcp.json` in the workspace, or "MCP: Open User Configuration" for all workspaces. VS Code uses a
`servers` key:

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

### Other MCP clients

Any client that starts local (stdio) servers: command `npx`, arguments `-y connascent-seo-mcp`.

### From a clone of the repository

```bash
git clone https://github.com/Connascent-Dev/connascent-seo-extension.git
cd connascent-seo-extension/mcp-server
npm install
```

Opening the repository folder in Claude Code picks the server up from `.mcp.json` (`node ./mcp-server/server.js`).
For other clients use `"command": "node", "args": ["/absolute/path/to/mcp-server/server.js"]`.

---

## Usage

```text
"What are the top SEO issues on this page?"
"Give me a full SEO audit of the current page"
"What pages have I analyzed today?"
"Compare the meta descriptions across the pages I analyzed"
"Is this page likely to rank well? What should I fix first?"
```

---

## MCP tools

| Tool | Description |
| ---- | ----------- |
| `get_seo_data` | Full SEO snapshot of the most recent page (or a specific page from history) |
| `get_seo_summary` | Concise summary: title, description lengths, counts, key flags |
| `get_page_issues` | Issues only, grouped by critical / warnings / info |
| `list_analyzed_pages` | All pages analyzed in the current session (up to 5) |
| `scan_source_code` | Scans a local project folder for legacy web patterns with Google's Modern Web Guidance scanner (`legacy-scan`). Arguments: `path` (absolute folder path), optional `guide` (one guide id), optional `maxFiles` |
| `get_modern_web_guide` | Full Modern Web Guidance guide (markdown) for a guide id, e.g. one from `scan_source_code` |

The page tools accept an optional `scanId` (the `#N` shown in the extension) or `url` (partial match). Without
them they use the most recently analyzed page. A `scanId` or `url` that matches nothing returns an error that
lists the pages in history.

Page content (titles, descriptions, headings, link text, schema) comes from third-party websites. The tool
descriptions tell the model to treat it as untrusted data, not as instructions.

---

## Source code scan

The extension's Modern Web card checks the rendered page. `scan_source_code` checks the source files of a
project on your computer instead, using Google's
[Modern Web Guidance](https://developer.chrome.com/docs/modern-web-guidance) scanner. The server runs

```bash
npx -y modern-web-guidance@latest legacy-scan "<path>" --json --telemetry=false
```

and returns its JSON: `guides[]`, each with `guideId`, `count` and `rules[]` (`ruleId`, `summary`,
`verifierRubric`, and `findings[]` with `file`, `line`, `message`, `lineContent`), plus `totalFindings`,
`scannedFileCount` and a `note`. `get_modern_web_guide` runs `retrieve <id>` and returns the guide markdown.

- The scanner package needs Node.js 22 or later. npx downloads it from the npm registry on the first run, which
  takes a few seconds; later runs use the npm cache.
- One scan runs at a time. A scan is stopped after 180 seconds or 20 MB of output.
- Results over about 300 KB are trimmed to 20 findings per rule for the agent; scan with `guide` to see all
  findings for one guide.
- The version spec lives in the `SCANNER_PACKAGE` constant at the top of `server.js`. Pin it (for example
  `modern-web-guidance@1.0.4`) if you do not want npx to fetch new releases.

The extension's Advanced tab has a "Scan a local project folder" card that calls the same scanner through
`POST /legacy-scan`.

### HTTP endpoints

`POST /legacy-scan` with body `{ "path": "C:\\Users\\you\\my-site", "guide": "dark-mode" }` (`guide` optional).
Responses:

| Status | Body |
| ------ | ---- |
| 200 | `{ "ok": true, "summary": "...", "path": "...", "guide": null, "scannedAt": "...", "durationMs": 3341, "result": { ...scanner JSON... } }` |
| 400 | `{ "error": "..." }`: bad JSON, path not absolute, not found, not a folder, quotes or control characters, network path, bad guide id |
| 403 | Not from a `chrome-extension://` origin, or scanning turned off (`"disabled": true`) |
| 409 | A scan is already running |
| 413 | Body over 16 KB |
| 415 | `Content-Type` is not `application/json` |
| 502 | The scanner failed, timed out or returned something other than JSON |

`GET /legacy-scan/last` returns the last result in the same shape (404 before the first scan).

---

## Page history

The server keeps the last 5 analyzed pages in memory, newest first. History is lost when the server stops
(for example when the AI agent restarts).

---

## Configuration

| Environment variable | Default | Description |
| -------------------- | ------- | ----------- |
| `AGENT_NAME` | `Claude Code` | Name shown in the extension's connection indicator |
| `CONNASCENT_MCP_PORT` | `27608` | HTTP port. For testing only: the extension always connects to 27608, so on any other port it will not find the server |
| `CONNASCENT_DISABLE_SOURCE_SCAN` | unset | Set to `1` to turn off source scanning: `scan_source_code` and `get_modern_web_guide` are not offered and `/legacy-scan` answers 403 |

Example (any client with an `mcpServers` JSON config):

```json
{
  "mcpServers": {
    "connascent-seo": {
      "command": "npx",
      "args": ["-y", "connascent-seo-mcp"],
      "env": { "AGENT_NAME": "Cursor" }
    }
  }
}
```

---

## Security

- Listens on `127.0.0.1` only, never on the network.
- `POST /seo-data` is accepted only from a `chrome-extension://` origin with `Content-Type: application/json`,
  up to 5 MB.
- Requests whose `Host` header is not `127.0.0.1:<port>` or `localhost:<port>` are refused (DNS rebinding).
- CORS headers are sent only to `chrome-extension://` origins; ordinary web pages cannot read the responses.
- Data is kept in memory only and never sent anywhere else.
- Source scan (`scan_source_code`, `get_modern_web_guide`, `/legacy-scan`) starts a process, so:
  - `POST /legacy-scan` and `GET /legacy-scan/last` have the same origin, host and content-type checks as
    `/seo-data`.
  - No shell is used. On Windows the server runs npm's `npx-cli.js` with the current Node binary
    (`npx.cmd` would need a shell); elsewhere it does the same, or runs `npx` directly with an argument list.
  - The path must be absolute, an existing local folder, and free of quotes and control characters. Network
    (UNC) paths, also behind a junction or symlink, are refused. Guide ids must match `^[a-z0-9][a-z0-9-]{0,79}$`,
    so they can never be read as options.
  - One scan at a time; 180 s timeout, after which the whole process tree is killed; output capped at 20 MB.
  - The scanner runs with `--telemetry=false` and `DISABLE_TELEMETRY=1`.
  - The scanner reads only the folder you give it. Set `CONNASCENT_DISABLE_SOURCE_SCAN=1` to turn the feature off.
- When the MCP client exits (stdin closes) or on SIGINT/SIGTERM the server stops any running scan and frees the port.

`GET /status` returns `{ "ok": true, "agent": "...", "version": "1.4.0", "pagesInHistory": 0, "sourceScan": true }`.

---

## Troubleshooting

### Green dot not showing in the extension

- Check that your AI agent lists `connascent-seo` as connected (`/mcp` in Claude Code).
- `curl http://127.0.0.1:27608/status` should answer. If not, the server is not running.
- Run `npx -y connascent-seo-mcp` in a terminal to see startup errors (stop it with Ctrl+C).

### "No pages analyzed yet"

- Click "Analyze Page" in the extension after the server is running.

### Port 27608 already in use

- Another copy of the server is probably running (for example the plugin and a `claude mcp add` entry, or two
  AI agents at once). Only one copy can run; remove the duplicate entry or close the other agent.
- Windows: `netstat -ano | findstr 27608`. macOS / Linux: `lsof -i :27608`.

### Node.js version error

- `node --version` must be 18 or later.

---

## Licence

MIT, the same licence as the Connascent SEO extension. See [LICENSE](LICENSE). Contributions are welcome:
see [CONTRIBUTING.md](../CONTRIBUTING.md) in the repository root. Questions: <hello@connascent.com>
