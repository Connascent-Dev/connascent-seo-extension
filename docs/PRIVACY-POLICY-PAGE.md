# Privacy policy and terms of use (website copy)

Text for <https://products.connascent.com/browser-extensions/connascent-seo/privacy>.
It replaces the 1.2.0 version of that page. Keep it in step with
[PRIVACY.md](PRIVACY.md) and with the Chrome Web Store privacy answers in
[../store-assets/LISTING.md](../store-assets/LISTING.md). The text to publish starts below the line.

---

## Connascent SEO: privacy policy and terms of use

Effective date: 10/12/2026. Applies to version 1.3.0 and later.

### Short version

- Connascent SEO runs in your browser. Connascent has no server for this extension and receives
  none of your data.
- There is no analytics, advertising or tracking, and no account.
- When you analyse a page, its address is sent to Google PageSpeed Insights to get Lighthouse
  scores. Local and private-network addresses are never sent.
- Everything else happens on your own computer.
- Connascent SEO is open source under the MIT licence.

### 1. When the extension does anything

The extension does nothing in the background. It only reads a page when you press
**Analyze Page**, and only the page open in the current tab. The other features (link status
check, Frontend code scan, local project scan) only run when you press their buttons.

### 2. What it reads from the page

When you press Analyze Page it reads: the title, meta description, canonical, robots meta,
language, hreflang tags, headings (H1 to H6), links (address, anchor text, rel), images
(address, alt text), JSON-LD structured data, Open Graph and Twitter tags, the word count, and
a set of modern web checks on the page's HTML (for example image sizes, script loading,
form autocomplete and accessibility attributes).

It does not read what you type into forms, passwords, cookies or the site's local storage, and
it does not record clicks, scrolling or keystrokes. It does not change the page, except for the
scroll and highlight actions you start from the panel.

### 3. Network requests

The extension makes only these requests:

| To | What is sent | When |
| -- | ------------ | ---- |
| Google PageSpeed Insights (`www.googleapis.com`) | The address of the analysed page, and your API key if you saved one in Settings | Each analysis. Not for localhost, private IP ranges, `.local`, `.internal` and similar addresses. |
| The analysed website | HEAD requests to up to 20 of its internal links | Only if Status Code Display is on and you press **Check Internal Links** |
| The analysed website | Ordinary requests, without cookies, for the CSS and JavaScript files the page itself loads (up to 60 files) | Only when you press **Scan page code** |
| Third-party hosts of the page's scripts and stylesheets | The same kind of request for those files | Only when you press **Scan page code** with **Include third-party files** turned on |
| Image hosts in the page's `og:image` and `twitter:image` tags | An ordinary image request | When the Social tab shows its previews |
| Your own computer (`127.0.0.1`, port 27608) | The analysis result, and a folder path if you use the local project scan | Only if you run the optional AI bridge |

Google handles the PageSpeed request under its own terms and privacy policy. Google loads the
page from its own servers to measure it.

Frontend code scan: the CSS and JavaScript files are the same files your browser already
loaded for the page. They are checked inside the extension and then discarded. They are never
run and never uploaded. Only the findings (rule, file address, line and a short snippet) are
kept.

The Advanced tab also has links to outside tools (for example PageSpeed Insights, Rich Results
Test, Security Headers, W3C Validator, Wayback Machine, DNS Checker, Whois, Google and Bing
search). They include the page address, and only open if you click them.

### 4. The optional AI bridge

The AI bridge is a small program you can run on your own computer so AI tools such as Claude
Code, Cursor or Windsurf can read your analyses. It only listens on your own computer
(`127.0.0.1`), keeps the last 5 analyses in memory and forgets them when it stops. Nothing it
holds reaches Connascent. What your AI tool does with the data is up to that tool and its
provider.

If you use **Scan a local project folder**, or your AI tool asks for a source scan, the bridge
runs Google's Modern Web Guidance scanner on the folder you name, on your computer. Your source
files are read locally and not uploaded. To do this the bridge downloads the scanner from the
npm registry, with the scanner's telemetry turned off.

### 5. What is stored

Settings (including your optional PageSpeed API key) and analysis results are kept in Chrome's
storage for this extension, on your device. Analysis results are used for 30 minutes and then
deleted. Removing the extension removes all of it.

### 6. Permissions

- **Side panel:** the extension's interface is a Chrome side panel.
- **Active tab:** temporary access to the tab where you clicked the toolbar icon.
- **Scripting:** runs the analysis in the page, and the scroll and highlight actions you choose.
- **Storage:** saves your settings and recent results on your device.
- **Access to all sites (optional):** not granted at install. Chrome asks the first time you
  press Analyze Page. It lets the panel analyse the page in view after you change tabs, check
  link status codes and download the page's own files for the code scan. You can remove it at
  any time in Chrome's extension settings.

### 7. Children

The extension is a tool for website owners and developers and is not aimed at children. It
collects no personal information from anyone.

### 8. Changes

If a new version changes what the extension sends or stores, this page is updated before that
version is released, with a new effective date.

### 9. Terms of use and licence

Connascent SEO, including the AI bridge, is open source under the MIT licence. You may use,
copy, modify, merge, publish, distribute, sublicense and sell copies of it, as long as the
copyright notice and the licence text are included. The full licence and the source code are at
<https://github.com/Connascent-Dev/connascent-seo-extension>.

The software is provided "as is", without warranty of any kind, as stated in the MIT licence.

Some parts have their own licences. The Chillax font is licensed by Indian Type Foundry under
the ITF Free Font License, and some SEO reference files are adapted from the MIT-licensed
claude-seo project. See THIRD-PARTY-NOTICES.md in the repository.

The Connascent name and logo are trademarks of Connascent. The MIT licence does not give
permission to use them to suggest that Connascent endorses a modified version.

### 10. Contact

Questions about privacy or these terms: <hello@connascent.com>.
