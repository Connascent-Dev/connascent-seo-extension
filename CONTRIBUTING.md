# Contributing to Connascent SEO

Thanks for helping. Connascent SEO is open source under the [MIT licence](LICENSE). Bug
reports, ideas, documentation fixes and code changes are all welcome.

By taking part you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md). Security
problems go by email, not in a public issue or pull request: see [SECURITY.md](SECURITY.md).

## Run it locally

### The extension

1. Fork and clone the repository.
2. Open `chrome://extensions/` in Chrome 116 or later and turn on **Developer mode**.
3. Click **Load unpacked** and pick the repository root (the folder with `manifest.json`).
   Do not load `standalone-extension/`: that is the release copy.
4. Open the side panel from the toolbar icon and click **Analyze Page**.
5. After editing a file, click the reload icon on the extension's card in
   `chrome://extensions/`, then reopen the side panel.

There is no build step. Side panel errors show in the panel's DevTools (right-click inside
the panel > Inspect > Console). Service worker errors show under "Inspect views" on the
extension's card.

### The MCP bridge (optional)

Needs Node.js 18 or later.

```bash
cd mcp-server
npm install
npm start
```

The bridge listens on `127.0.0.1:27608`. With it running, the extension header shows a green
dot after you analyze a page. [mcp-server/README.md](mcp-server/README.md) explains how to
connect an AI client to it.

## Code style

- Plain JavaScript as ES modules, plain HTML and CSS. No frameworks, no bundler, no
  TypeScript, no build step.
- No new dependencies, in the extension or in `mcp-server/`, without discussing it in an
  issue first. The extension has none today and the bridge has two.
- Pass every value that comes from the analysed page (titles, URLs, attributes, schema,
  headers and so on) through `escapeHtml()` before it goes into HTML.
- No inline event handlers (`onclick=`, `onerror=`) and no inline scripts: the extension's
  Content Security Policy blocks them. Use `addEventListener`.
- Do not widen permissions in `manifest.json` without explaining why in the pull request.
  `docs/PRIVACY.md` must stay accurate.
- No emojis in code, UI text, docs or commit messages.
- Match the surrounding code: 2-space indentation, single quotes, semicolons. Keep the
  one-line copyright header at the top of each JS file
  (`// Copyright (c) 2026 Connascent. MIT licence: see LICENSE.`).
- Keep the existing line endings of a file when you edit it.

## Keep standalone-extension/ in sync

`standalone-extension/` is the copy that goes into the Chrome Web Store zip. It must hold the
same extension files as the root. If your change touches `manifest.json`, `background.js`,
`popup.*`, `modules/`, `icons/` or `fonts/`, copy the changed files into
`standalone-extension/` as well and run the check in
[docs/RELEASING.md](docs/RELEASING.md) (section 3). If you are not sure, say so in the pull
request and a maintainer will sync it.

## Commit messages

- One logical change per commit.
- A short summary line in the imperative, about 72 characters or less, for example
  `Escape hreflang values in the Advanced tab`. An optional prefix such as `fix:`, `feat:`
  or `docs:` is fine.
- A blank line, then a body that says what changed and why, if it is not obvious.
- No AI or bot attribution lines (no `Co-Authored-By` trailers for AI tools, no
  "generated with" lines).

A Developer Certificate of Origin (DCO) sign-off is not required.

## Pull requests

1. For anything larger than a small fix, open an issue first so we can agree on the approach.
2. Branch from `main` in your fork.
3. Make the change, test it in Chrome (and with the MCP bridge, if it is affected), and update
   the docs that describe the behaviour you changed.
4. Add a line under **Unreleased** in [CHANGELOG.md](CHANGELOG.md).
5. Open the pull request against `main` and fill in the template.
6. A maintainer will review it. Please keep follow-up changes in the same branch.

Do not bump version numbers in a pull request; that happens at release time.

## Licence of contributions

By submitting a contribution you agree that it is licensed under the
[MIT licence](LICENSE), the same as the rest of the project. Material copied or adapted from
another project must have a compatible licence and be listed in
[THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

## Questions

Open an issue or email [hello@connascent.com](mailto:hello@connascent.com).
