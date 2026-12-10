# Security policy

## Reporting a vulnerability

Please report security problems privately by email to
[hello@connascent.com](mailto:hello@connascent.com). Do not open a public GitHub issue for
them.

Include:

- what the problem is and what an attacker could do with it
- the version of the extension (shown in `chrome://extensions`) and of Chrome
- steps to reproduce, or a test page that shows it
- whether it affects the extension, the MCP bridge in `mcp-server/`, or both

We will confirm that we received the report, keep you informed while we work on it, and
credit you in the release notes if you want.

## Scope

In scope:

- the extension (side panel, injected analysis code, permissions)
- the MCP bridge server in `mcp-server/`

Examples: a page that can run script in the side panel, a website that can read or change
data the extension stores, a local web page that can inject data into the MCP bridge, or a
permission used for more than its stated purpose.

Out of scope: problems in Chrome itself, in the Google PageSpeed Insights API, or in AI
clients that read from the bridge. Please report those to their vendors.

## Supported versions

Only the latest version on the Chrome Web Store, and the current `main` branch here, get
security fixes.

Testing in your own browser or a fork is fine. Please do not publish a proof of concept or
open a public issue or pull request for a vulnerability until a fix has been released.
