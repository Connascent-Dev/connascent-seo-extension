# Releasing

Checklist for publishing a new version of the extension to the Chrome Web Store.

## 1. Finish the change in the root folder

The repository root is the working copy. Load it unpacked in Chrome
(`chrome://extensions` > Load unpacked > repository root) and test:

- Analyze Page on a normal site, with and without site access granted.
- Reopen the panel on the same page (cached result loads).
- Lighthouse section fills in, or shows the error and the PageSpeed link.
- Headings, links and images scroll and highlight on click. CSV export works.
- Settings save; hreflang, nofollow highlight and Check Internal Links work when enabled.
- With the MCP bridge running, the header shows the green dot and the bridge receives the scan.

## 2. Bump the version

1. `manifest.json`: set `"version"` (for example `1.2.0` to `1.3.0`). The store rejects an
   upload whose version is not higher than the live one.
2. `popup.html`: update the version in the footer (`v1.x.y`), so the panel shows the same number.
3. `CHANGELOG.md`: add a section for the new version, newest first, with the date.
4. If the MCP bridge changed, bump `mcp-server/package.json` separately. The bridge is not
   part of the store package.

## 3. Sync root to standalone-extension/

`standalone-extension/` must hold the same extension files as the root. Copy these from the
root, overwriting:

- `manifest.json`, `background.js`, `popup.html`, `popup.css`, `popup.js`
- `modules/` (all files, including new ones)
- `icons/icon16.png`, `icon32.png`, `icon48.png`, `icon128.png`
- `fonts/`
- `LICENSE` copied as `LICENSE.txt`

Do not copy `mcp-server/`, `seo-references/`, `docs/`, `scripts/`, `.mcp.json`, markdown files
or anything else.

Check that they match. From Git Bash in the repository root:

```bash
for f in manifest.json background.js popup.html popup.css popup.js modules/*.js icons/icon*.png fonts/*; do
  cmp -s "$f" "standalone-extension/$f" || echo "DIFFERS: $f"
done
cmp -s LICENSE standalone-extension/LICENSE.txt || echo "DIFFERS: LICENSE.txt"
ls standalone-extension/modules
```

No output from the loop means the copies match. The last line shows whether
`standalone-extension/modules/` has a file the root no longer has; delete it if so.

### Quality gate

`scripts/check.mjs` (Node 18+, no dependencies) runs the checks in one go:

```bash
node scripts/check.mjs            # while developing
node scripts/check.mjs --release  # before building the zip: must print "OK: 0 errors"
```

It runs `node --check` on every `.js`/`.mjs` file; compares the store files listed above with
`standalone-extension/` (and lists files only in the root, or modules only in the copy); checks
that the `manifest.json` version, the `popup.html` footer and the newest released `CHANGELOG.md`
section agree; and fails on inline `on*=` handlers, `eval(`, `new Function(`, `document.write`,
emoji in source files and AI co-author trailers. `LICENSE.txt` is not compared. Without
`--release`, an out-of-date `standalone-extension/` and a pending `## Unreleased` section are
warnings; with it they are errors.

## 4. Build the zip

Zip the contents of `standalone-extension/`, not the folder itself, so `manifest.json` is at
the root of the zip. Leave out:

- dot-files and `*.map` files
- `connascent-seo-extension-logo.png`
- the unused icons: `icons/favicon.ico`, `icons/icon1.png`, `icons/web-app-manifest-*.png`

Save it as `dist/connascent-seo-extension-<version>.zip`. `dist/` and `*.zip` are gitignored,
so the zip is never committed.

Example from Git Bash, with `zip` installed:

```bash
VERSION=1.3.0
mkdir -p dist
cd standalone-extension
zip -r "../dist/connascent-seo-extension-$VERSION.zip" . \
  -x '.*' '*.map' 'connascent-seo-extension-logo.png' \
     'icons/favicon.ico' 'icons/icon1.png' 'icons/web-app-manifest-*'
cd ..
unzip -l "dist/connascent-seo-extension-$VERSION.zip"
```

On Windows without `zip`, copy the files to ship into a temporary folder and zip them with
.NET `ZipArchive`, writing entry names with forward slashes. Do not use `Compress-Archive` in
Windows PowerShell 5.1: it stores paths with backslashes (`modules\utils.js`), which the Chrome
Web Store can reject.

Before uploading, load the unzipped package unpacked in Chrome once more and run a quick
Analyze Page.

## 5. Submit to the Chrome Web Store

1. Open the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole).
2. Open the Connascent SEO item (or **New item** for the first upload) and upload the zip.
3. Store listing: description, screenshots, store icon `store-icon-128.png` (repo root).
   Screenshots, promo tiles and listing text are in `store-assets/` (see `store-assets/LISTING.md`).
4. Privacy tab: single purpose, permission justifications and data usage. See
   [PRIVACY.md](PRIVACY.md).
   Before submitting, make sure the public privacy page on products.connascent.com matches
   [PRIVACY-POLICY-PAGE.md](PRIVACY-POLICY-PAGE.md). If this release changes what the extension
   sends or stores, update that file and the website first.
5. Submit for review. Permission changes usually make the review take longer.

## 6. Commit and tag

- Commit the version bump, the synced `standalone-extension/` and `CHANGELOG.md` together.
- Commits are authored by the repository's configured user, **Connascent-Dev**.
- No AI or bot attribution anywhere: no `Co-Authored-By` trailers for AI tools, no
  "generated with" lines, in commits, tags, release notes or pull requests.
- Tag the release, for example `git tag v1.3.0`, and push the tag.

## Icons

Icons are built from the Connascent vector logo with `scripts/make-icons.js`. It needs
`sharp`, which this repository does not install; see the comment at the top of the script.
After rebuilding, copy `icons/icon{16,32,48,128}.png` into `standalone-extension/icons/`.
