## What this changes

<!-- A short description, and the issue it fixes if there is one (for example "Fixes #12"). -->

## How it was tested

<!-- Pages you analysed, browser version, MCP client if the bridge is affected. -->

## Checklist

- [ ] Tested by loading the repository root unpacked in Chrome
- [ ] Page-sourced values go through `escapeHtml()`; no inline event handlers or scripts
- [ ] No new dependencies (or agreed in an issue first)
- [ ] `standalone-extension/` synced for changed extension files (see `docs/RELEASING.md`), or noted below
- [ ] Docs updated where behaviour changed, and a line added under Unreleased in `CHANGELOG.md`
- [ ] Permissions unchanged, or the reason is explained below and `docs/PRIVACY.md` is updated

## Notes for the reviewer
