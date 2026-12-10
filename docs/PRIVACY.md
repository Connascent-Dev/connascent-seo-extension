# Privacy and permissions

What data the Connascent SEO extension handles, where it goes, and why each permission is
needed. Written against version 1.3.0 of the code. The public privacy policy is at
<https://products.connascent.com/browser-extensions/connascent-seo/privacy>; its text is kept in
[PRIVACY-POLICY-PAGE.md](PRIVACY-POLICY-PAGE.md).

## Summary

- Connascent runs no server for this extension. No data is sent to Connascent.
- No analytics, no tracking, no ads, no accounts, no remote code.
- Analysis only runs when you click **Analyze Page**.
- Each analysis sends the page URL to the Google PageSpeed Insights API, except for local and
  private-network addresses (localhost, private IP ranges, `.local`, `.internal` and similar), which are never sent.
- If you run the optional MCP bridge, the analysis is also posted to `localhost` on your
  own computer (`127.0.0.1`).

## Where data goes

| Destination | What is sent | When |
| ----------- | ------------ | ---- |
| Google PageSpeed Insights API (`www.googleapis.com`) | The URL of the analyzed page, and your API key if you saved one in Settings | Every time you click Analyze Page, except on local and private-network addresses |
| MCP bridge on `http://127.0.0.1:27608` (your own machine) | The full analysis result for the page | After each analysis, only if the bridge is running. If it is not, the request fails silently. |
| MCP bridge on `http://127.0.0.1:27608` (your own machine) | A folder path you type in the "Scan a local project folder" card | Only when you press Scan in that card |
| npm registry (`registry.npmjs.org`), from the MCP bridge | An ordinary package download of `modern-web-guidance` by npx. No paths, file contents or page data | The first time the bridge runs a source scan or fetches a guide, and when npx checks for a newer version |
| The analyzed website | HEAD requests to up to 20 of its internal links | Only when you turn on Status Code Display and click **Check Internal Links** |
| The analyzed website (and, if you turn it on, the third-party hosts its scripts and stylesheets come from) | Ordinary GET requests, without cookies, for the CSS and JavaScript files the page itself loads (up to 60 files, 8 MB) | Only when you press **Scan page code** in the Frontend code scan card |
| Image hosts named in the page's `og:image` / `twitter:image` tags | An ordinary image request from your browser | When the Social tab shows its preview cards |
| Outside SEO tools linked in the Advanced tab (for example Wayback Machine, PageSpeed, Rich Results Test, Security Headers, W3C Validator, DNS Checker, Whois, Google and Bing site search) | The page URL or domain, in the link you open | Only when you click one of the links in the Advanced tab |

Google handles the PageSpeed request under its own terms and privacy policy. PageSpeed
fetches the page from Google's servers, so pages behind a login or on a private network
cannot be measured there; the rest of the analysis still works.

The MCP bridge only listens on `127.0.0.1`. It keeps the last 5 scans in memory and forgets
them when it stops. What your AI client does with the data it reads from the bridge is up
to that client and its provider.

Source scan: when you press Scan in the "Scan a local project folder" card, or your AI agent
calls `scan_source_code`, the bridge runs Google's Modern Web Guidance scanner on your
computer against the folder you named. The scan itself is local: your source files are read
on your machine and are not uploaded. npx downloads the scanner package from the npm
registry. The bridge runs it with telemetry turned off (`--telemetry=false`,
`DISABLE_TELEMETRY=1`). The findings (file names, line numbers and the matching source
lines) are kept in the bridge's memory until it stops, and your AI agent can read them if it
called the tool. Set `CONNASCENT_DISABLE_SOURCE_SCAN=1` in the bridge's environment to turn
the feature off.

Frontend code scan: when you press **Scan page code**, the extension reads the page's inline
`<script>` and `<style>` text and the addresses of its external scripts and stylesheets, then
downloads those files from the site (the same files your browser already loaded for the page)
and checks them inside the extension. Nothing is uploaded and nothing is sent anywhere: the
files are scanned in memory and discarded. Only the findings (rule, file address, line and a
short code snippet) are kept, in the cached page entry, and posted to the MCP bridge on your own
machine if it is running. Third-party files (CDNs, analytics, ads, tag managers) are not
downloaded unless you turn on **Include third-party files**. Same-origin files the panel cannot
read are fetched once more from inside the page, without cookies.

## What is stored in the browser

| Storage | Content | Lifetime |
| ------- | ------- | -------- |
| `chrome.storage.local` | Settings, including the optional PageSpeed API key (stored as plain text in your Chrome profile) | Until you change them or remove the extension |
| `chrome.storage.local` | Analysis results, one entry per page (origin and path), including Frontend code scan findings | Used for 30 minutes. Expired entries are deleted the next time you analyze a page. Removed with the extension. |
| `chrome.storage.session` | The scan counter (#1, #2, ...) | Until the browser restarts |

## What is read from the page

When you click Analyze Page, a function runs once in the page and reads: the title, meta
description, canonical, robots meta, word count, `lang`, publisher and author meta, headings,
links (text, URL, rel), images (alt, src), JSON-LD blocks, Open Graph and Twitter tags,
hreflang tags, nofollow links and a set of modern web platform checks. It does not read form
fields, cookies, local storage or anything outside the page's DOM. It does not change the
page, except for the scroll and highlight actions you trigger from the panel.

## Permissions

| Permission | Why it is needed |
| ---------- | ---------------- |
| `sidePanel` | The extension's interface is a Chrome side panel. |
| `activeTab` | Gives temporary access to the tab where you clicked the toolbar icon: its URL, and running the analysis in it. |
| `scripting` | Runs the analysis function in the page, scrolls to and highlights headings, links and images you click in the panel, and adds or removes nofollow highlights. |
| `storage` | Saves settings and caches results locally so reopening the panel is instant. |
| `<all_urls>` (optional host permission) | Not granted at install. Chrome asks the first time you click Analyze Page or Check Internal Links. It lets the open panel analyze the page in view after you switch tabs or follow links, and lets the link status check read real HTTP status codes. You can remove it at any time in `chrome://extensions` > Connascent SEO > Details > Site access. Without it, the extension still works on the tab where you clicked the toolbar icon. |

There is no `tabs`, `history`, `cookies`, `webRequest` or `downloads` permission. CSV export
uses a normal download link created in the panel.

## Notes for the Chrome Web Store privacy tab

These are suggested answers based on the code. Check them against the current form before
submitting.

- **Single purpose:** Show an on-page SEO analysis of the current web page in the side panel.
- **Permission justifications:** use the table above.
- **Remote code:** No. All JavaScript ships in the package. The only network calls fetch
  data (PageSpeed JSON, link status, the local bridge), never code. The Frontend code scan
  downloads the page's JavaScript as text and matches it against patterns; it is never executed.
- **Data usage:** The extension does not sell data, does not use it for anything other than
  the analysis shown to the user, and does not use it for creditworthiness or lending.
  The page URL is sent to Google PageSpeed Insights to provide the Lighthouse and Core Web
  Vitals feature. Decide whether to declare this under "Web history" or "Website content";
  declaring it is the cautious choice, because a URL leaves the device on every analysis.
