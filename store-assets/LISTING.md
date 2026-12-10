# Chrome Web Store listing

Text and images for the Connascent SEO store listing. Paste the text into the Developer
Dashboard; upload the images from this folder. The privacy answers follow
[docs/PRIVACY.md](../docs/PRIVACY.md): if the code changes what leaves the browser, update
that file first and then this one.

## Images

| File | Size | Use |
| ---- | ---- | --- |
| `screenshot-1-overview.png` | 1280 x 800 | Screenshot 1: Overview tab, Lighthouse scores and Core Web Vitals |
| `screenshot-4-modern-web.png` | 1280 x 800 | Screenshot 2: Advanced tab, Modern Web card grouped by category |
| `screenshot-6-code-scan.png` | 1280 x 800 | Screenshot 3: Advanced tab, finished Frontend code scan |
| `screenshot-3-schema.png` | 1280 x 800 | Screenshot 4: Schema tab |
| `screenshot-5-mcp.png` | 1280 x 800 | Screenshot 5: Settings, Connect an AI agent (MCP) |
| `promo-small-440x280.png` | 440 x 280 | Small promo tile |
| `promo-marquee-1400x560.png` | 1400 x 560 | Marquee promo tile |

The store takes at most 5 screenshots; upload them in the order of the "Use" column. The file
numbers are not the upload order: the Links screenshot was dropped for the code scan one.

All are 24-bit PNG without alpha. The store icon is `store-icon-128.png` in the repository root.

The panel in the screenshots is the real extension analyzing <https://connascent.com>. The
Lighthouse scores come from a Lighthouse run of the same page (mobile), and the LCP and CLS
badges are that run's lab values, because the keyless PageSpeed Insights quota was used up
when the images were made.

## Short description (max 132 characters)

On-page SEO in a Chrome side panel: meta tags, headings, links, images, schema, Lighthouse scores and Modern Web checks.

## Detailed description

Connascent SEO shows the on-page SEO of the page you are looking at, in Chrome's side panel.
Click the toolbar icon, press Analyze Page, and the results stay open next to the page while
you read it.

What it checks:

- Overview: title and meta description with length checks, indexability (robots meta),
  canonical URL, language, publisher, word count, and links to the site's robots.txt and
  sitemap.xml.
- Lighthouse: performance, accessibility, SEO and best practices scores for mobile, Core Web
  Vitals (LCP, CLS, INP) where Google has field data, and the failed audits. These come from
  the Google PageSpeed Insights API. A free API key can be added in Settings.
- Headings: the full H1 to H6 outline, filtered by level. Click a heading to scroll to it on
  the page.
- Links: internal, external and nofollow links with their anchor text, CSV export, and an
  optional HTTP status check for internal links.
- Images: alt text coverage, with filters for images that have or are missing alt text, and
  CSV export.
- Schema: every JSON-LD block, its types, the formatted JSON, and warnings for schema types
  that Google has deprecated or restricted for rich results.
- Social: Open Graph and Twitter Card tags with preview cards.
- Modern Web: checks based on Google's Modern Web Guidance, grouped by category (such as
  performance, accessibility, security and best practices). Examples: images without width and
  height, below-the-fold images that are not lazy-loaded, a hero image without
  fetchpriority, render-blocking scripts, form fields without autocomplete, and a missing
  viewport, lang attribute or color scheme. Each finding links to Chrome's documentation.
- Frontend code scan: press Scan page code and the extension downloads the page's own CSS
  and JavaScript files (the ones your browser already loaded) and checks them for legacy
  CSS, legacy JavaScript, deprecated APIs and similar patterns. Each finding has a fix, a
  guide link, the file and line, and CSV export. The scan runs in your browser; third-party
  files are skipped unless you include them.
- Scan a local project folder: if you have the site's source code on your computer and run
  the optional Connascent MCP server, the extension can ask it to run Google's Modern Web
  Guidance scanner on that folder. The scan runs on your computer and nothing is uploaded.
- Advanced: optional hreflang analysis and nofollow highlighting, plus links that open the
  page in tools such as the Rich Results Test, W3C Validator and Wayback Machine.

Optional AI agent connection: the free Connascent MCP server runs on your own computer and
lets an MCP client such as Claude Code, Cursor, Windsurf or VS Code read the pages you
analyze and their code scan findings. It also runs the local project folder scan. Settings
shows the setup command for each client. The server listens on 127.0.0.1 only, and the extension works the same without it.

Privacy: the analysis runs in your browser when you press Analyze Page. No account, no
analytics, no ads. Connascent runs no server for this extension and receives no data. The
page URL is sent to Google PageSpeed Insights for the Lighthouse scores (never for localhost
or private-network addresses). The Frontend code scan only downloads files from the site you
are on, without cookies. Full details:
https://products.connascent.com/browser-extensions/connascent-seo/privacy

Open source: https://github.com/Connascent-Dev/connascent-seo-extension

## Category

Productivity > Developer Tools

## Language

English

## Single purpose

Show an on-page SEO analysis of the current web page in Chrome's side panel.

## Permission justifications

**activeTab:** When the user clicks the toolbar icon, the extension gets temporary access to
that tab so it can read the page URL and run the SEO analysis in it. Nothing runs until the
user presses Analyze Page.

**scripting:** Runs the analysis function in the page when the user presses Analyze Page. It
reads the page's title, meta tags, headings, links, images, structured data and social tags.
It is also used to scroll to and highlight a heading, link or image the user clicks in the
panel, and to add or remove nofollow link highlights. When the user presses Scan page code,
it reads the page's inline scripts and styles and the addresses of its script and stylesheet
files.

**storage:** Saves the user's settings (feature toggles and an optional PageSpeed API key)
and caches each page's analysis for 30 minutes so reopening the panel does not re-run it.
Everything stays in the browser.

**sidePanel:** The extension's whole interface is a Chrome side panel, so the results stay
visible next to the page being analyzed.

**Optional host permission `<all_urls>`:** Not granted at install. Chrome asks the first time
the user presses Analyze Page or Check Internal Links. It lets the open side panel analyze the
page in view after the user switches tabs or follows a link (activeTab only covers the tab
where the icon was clicked), and lets the optional link status check read the HTTP status of
the page's internal links, and lets the Frontend code scan download the page's own CSS and
JavaScript files to check them. The user can remove it at any time; the extension then works on
the tab where the toolbar icon was clicked.

## Remote code

No, I am not using remote code. All JavaScript is in the package. Network requests only fetch
data: PageSpeed Insights JSON, link status codes, and the optional MCP server on 127.0.0.1.
The Frontend code scan downloads the page's JavaScript as text and matches it against
patterns; it is never executed.

## Data usage (privacy tab)

What the extension handles:

| Data type in the form | Declare? | Why |
| --------------------- | -------- | --- |
| Web history | Yes (cautious choice) | The URL of the analyzed page is sent to the Google PageSpeed Insights API on each analysis, except for local and private-network addresses. |
| Website content | Optional | The page's text, links and tags are read to build the analysis. They stay in the browser; the full result only goes to the user's own MCP server on 127.0.0.1 if the user runs it. Declare it if you want to be cautious. |
| Personally identifiable information, health, financial and payment, authentication, personal communications, location, user activity | No | Not read or sent. The analysis does not read form fields, cookies or local storage. |

Certifications (all three apply):

- I do not sell or transfer user data to third parties, outside of the approved use cases.
  (The page URL goes to Google PageSpeed Insights only to provide the Lighthouse feature the
  user asked for.)
- I do not use or transfer user data for purposes that are unrelated to my item's single
  purpose.
- I do not use or transfer user data to determine creditworthiness or for lending purposes.

Privacy policy URL: <https://products.connascent.com/browser-extensions/connascent-seo/privacy>
