// Copyright (c) 2026 Connascent. MIT licence: see LICENSE.
import { PAGESPEED_API, PAGESPEED_TIMEOUT_MS } from './constants.js';

// Site access (1.2.0): "<all_urls>" is an optional host permission, asked the first time the user presses
// Analyze Page (or Check Internal Links). Without it, activeTab still covers the tab where the toolbar icon was clicked.
export const SITE_ACCESS = { origins: ['<all_urls>'] };
let siteAccessGranted = false;

// Fill the cache once and keep it current, so the click handlers can decide synchronously whether to prompt.
export async function refreshSiteAccess() {
  try { siteAccessGranted = await chrome.permissions.contains(SITE_ACCESS); } catch { siteAccessGranted = false; }
  return siteAccessGranted;
}
chrome.permissions.onAdded.addListener(() => { refreshSiteAccess(); });
chrome.permissions.onRemoved.addListener(() => { refreshSiteAccess(); });

export function hasSiteAccess() {
  return siteAccessGranted;
}

// Must be called synchronously from a click handler (before any await), or Chrome rejects it for lack of a
// user gesture. Resolves true when access is (or already was) granted; never prompts once granted.
export function requestSiteAccess() {
  if (siteAccessGranted) return Promise.resolve(true);
  let pending;
  try {
    pending = chrome.permissions.request(SITE_ACCESS);
  } catch {
    return Promise.resolve(false);
  }
  return pending
    .then(granted => { siteAccessGranted = !!granted; return siteAccessGranted; })
    .catch(() => false);
}

// The active tab even when its URL is hidden (no site access): lets the caller tell
// "no permission for this page" apart from "not a web page".
export async function getActiveTabAnyUrl() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab || null;
}

// C1: shared helper — returns the active tab only when it is a real web page.
// Without the "tabs" permission, tab.url is set only when the extension may access the tab
// (activeTab after a toolbar click, or the optional "<all_urls>" site access).
export async function getActiveWebTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.url) return null;
  const skip = ['chrome://', 'chrome-extension://', 'edge://', 'about:'];
  if (skip.some(p => tab.url.startsWith(p))) return null;
  return tab;
}

// C2: shared helper — run a function in the active web tab (T1: early-return avoids race when tab closed)
export async function scriptInActiveTab(func, args = []) {
  const tab = await getActiveWebTab();
  if (!tab) return;
  await chrome.scripting.executeScript({ target: { tabId: tab.id }, func, args });
}

// Analysis function injected into the page — must remain self-contained (no module imports)
export function analyzePageContent() {
  // Q5: cap extracted string values so large pages don't blow up the scripting result
  const MAX_META = 2048;
  const trunc = (s, max = MAX_META) => (s && s.length > max) ? s.substring(0, max) : (s || '');

  function getTitle() {
    return trunc(document.title || '');
  }

  function getMetaDescription() {
    const meta = document.querySelector('meta[name="description"]');
    return trunc(meta ? meta.getAttribute('content') : '');
  }

  function getCanonical() {
    const link = document.querySelector('link[rel="canonical"]');
    return trunc(link ? link.getAttribute('href') : '');
  }

  function getRobots() {
    const meta = document.querySelector('meta[name="robots"]');
    return trunc(meta ? meta.getAttribute('content') : '');
  }

  function getWordCount() {
    if (!document.body) return 0;
    // Prefer the live <main> element — innerText on an attached node respects CSS
    // visibility, so hidden menus, off-screen carousels and duplicate mobile/desktop
    // content are automatically excluded (P10)
    const main = document.querySelector('main, [role="main"]');
    if (main) {
      return (main.innerText || '').trim().split(/\s+/).filter(w => w.length > 0).length;
    }
    // Fallback: clone body and strip structural + non-renderable elements.
    // Use textContent (not innerText) because innerText on a detached node has no
    // layout context and ignores CSS visibility, inflating the count.
    const clone = document.body.cloneNode(true);
    clone.querySelectorAll(
      'nav, header, footer, aside, script, style, noscript, template, ' +
      '[role="navigation"], [role="banner"], [role="contentinfo"], [role="complementary"]'
    ).forEach(el => el.remove());
    return (clone.textContent || '').trim().split(/\s+/).filter(w => w.length > 0).length;
  }

  function getHeadings() {
    // P12: querySelectorAll does not pierce shadow roots — headings inside web components are not counted
    const headings = document.querySelectorAll('h1, h2, h3, h4, h5, h6');
    const list = [];
    let h1Count = 0, h2Count = 0, h3Count = 0, h4Count = 0, h5Count = 0, h6Count = 0;

    // Heading text with a space wherever block-level children (or <br>) would break the line,
    // so "<span style=display:block>Digital</span><span>Core</span>" reads "Digital Core".
    // textContent alone glues them together; innerText would apply CSS text-transform.
    const headingText = (h) => {
      const blockOf = new Map();
      const blockAncestor = (node) => {
        let el = node.parentElement;
        while (el && el !== h) {
          if (!blockOf.has(el)) {
            const d = getComputedStyle(el).display;
            blockOf.set(el, !(d.startsWith('inline') || d === 'contents'));
          }
          if (blockOf.get(el)) return el;
          el = el.parentElement;
        }
        return h;
      };
      let out = '';
      let prevBlock = null;
      const walker = document.createTreeWalker(h, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if (n.nodeType === Node.ELEMENT_NODE) {
          if (n.tagName === 'BR') out += ' ';
          continue;
        }
        const block = blockAncestor(n);
        if (prevBlock && block !== prevBlock) out += ' ';
        out += n.nodeValue;
        prevBlock = block;
      }
      return out.replace(/\s+/g, ' ').trim();
    };

    headings.forEach(h => {
      const level = h.tagName.toLowerCase();
      let text;
      try { text = headingText(h); } catch { text = h.textContent.replace(/\s+/g, ' ').trim(); }
      list.push({ level, text });

      switch (level) {
        case 'h1': h1Count++; break;
        case 'h2': h2Count++; break;
        case 'h3': h3Count++; break;
        case 'h4': h4Count++; break;
        case 'h5': h5Count++; break;
        case 'h6': h6Count++; break;
      }
    });

    return { total: headings.length, h1Count, h2Count, h3Count, h4Count, h5Count, h6Count, list };
  }

  function getLinks() {
    // P12: querySelectorAll does not pierce shadow roots — links inside web components are not counted
    const links = document.querySelectorAll('a[href]');
    const currentHost = window.location.hostname;
    const list = [];
    let internal = 0, external = 0, nofollow = 0;

    links.forEach(link => {
      const href = link.getAttribute('href') || '';
      // Q7: innerText respects CSS visibility — excludes display:none children unlike textContent
      const text = (link.innerText || link.textContent).trim();
      const rel = link.getAttribute('rel') || '';

      // Resolve every href against the document base (relative, root-relative and //host forms);
      // only http(s) links are classified — mailto:, tel:, javascript: etc. are neither internal nor external
      let isExternal = false;
      let isWeb = false;
      try {
        const linkUrl = new URL(href, document.baseURI);
        isWeb = linkUrl.protocol === 'http:' || linkUrl.protocol === 'https:';
        isExternal = isWeb && linkUrl.hostname !== currentHost;
      } catch (e) {
        console.warn('Invalid URL:', href);
      }

      if (isExternal) {
        external++;
      } else if (isWeb && href && href !== '#') {
        internal++;
      }

      if (rel.includes('nofollow')) {
        nofollow++;
      }

      list.push({ href, text: text.substring(0, 100), isExternal, isWeb, rel });
    });

    return { total: links.length, internal, external, nofollow, list: list.slice(0, 500) }; // P11
  }

  function getImages() {
    // P12: querySelectorAll does not pierce shadow roots — images inside web components are not counted
    const list = [];
    let withAlt = 0, missingAlt = 0;

    // Standard <img> elements
    document.querySelectorAll('img').forEach(img => {
      const src = img.getAttribute('src') || img.getAttribute('data-src') || '';
      const alt = img.getAttribute('alt');
      if (alt && alt.trim() !== '') { withAlt++; } else { missingAlt++; }
      list.push({ src, alt: alt || '', kind: 'img' });
    });

    // <picture> elements whose <source srcset> has no sibling <img> (standalone picture sources)
    document.querySelectorAll('picture').forEach(picture => {
      if (picture.querySelector('img')) return; // already counted above
      const source = picture.querySelector('source[srcset]');
      if (!source) return;
      const srcset = source.getAttribute('srcset') || '';
      const src = srcset.split(',')[0].trim().split(/\s+/)[0];
      // <picture> without <img> has no alt — always counts as missing
      missingAlt++;
      list.push({ src, alt: '', kind: 'picture' });
    });

    // SVG <image> elements (icon systems, data visualisations)
    document.querySelectorAll('svg image').forEach(svgImg => {
      const src = svgImg.getAttribute('href') || svgImg.getAttribute('xlink:href') || svgImg.getAttribute('src') || '';
      const alt = svgImg.getAttribute('aria-label') || '';
      if (alt) { withAlt++; } else { missingAlt++; }
      list.push({ src, alt, kind: 'svg-image' });
    });

    const total = list.length;
    return { total, withAlt, missingAlt, list: list.slice(0, 500) }; // P11
  }

  function getSchema() {
    const scripts = document.querySelectorAll('script[type="application/ld+json"]');
    const data = [];
    const types = [];

    scripts.forEach(script => {
      try {
        if (script.textContent.length > 100000) return; // P11: skip oversized schema blocks
        // Q4: reviver strips __proto__ / constructor / prototype keys to prevent accidental
        // prototype pollution forwarding — modern V8 JSON.parse is safe, but strip defensively
        const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
        const json = JSON.parse(script.textContent, (key, value) =>
          FORBIDDEN_KEYS.has(key) ? undefined : value
        );
        data.push(json);

        if (Array.isArray(json)) {
          json.forEach(item => {
            if (item['@type']) {
              const t = item['@type'];
              if (Array.isArray(t)) { t.forEach(i => types.push(i)); }
              else { types.push(t); }
            }
          });
        } else if (json['@type']) {
          const t = json['@type'];
          if (Array.isArray(t)) { t.forEach(item => types.push(item)); }
          else { types.push(t); }
        } else if (Array.isArray(json['@graph'])) {
          json['@graph'].forEach(item => {
            if (item['@type']) {
              const t = item['@type'];
              if (Array.isArray(t)) { t.forEach(i => types.push(i)); }
              else { types.push(t); }
            }
          });
        }
      } catch (e) {
        console.warn('Failed to parse JSON-LD schema:', e.message);
      }
    });

    return { found: data.length > 0, data, types: [...new Set(types)] };
  }

  function getSocialTags() {
    const og = {};
    const twitter = {};

    document.querySelectorAll('meta[property^="og:"]').forEach(meta => {
      const property = meta.getAttribute('property').replace('og:', '');
      const content = meta.getAttribute('content');
      if (content) og[property] = trunc(content); // Q5
    });

    document.querySelectorAll('meta[name^="twitter:"]').forEach(meta => {
      const name = meta.getAttribute('name').replace('twitter:', '');
      const content = meta.getAttribute('content');
      if (content) twitter[name] = trunc(content); // Q5
    });

    return { og, twitter };
  }

  function getLang() {
    const htmlLang = document.documentElement.getAttribute('lang');
    const metaLang = document.querySelector('meta[http-equiv="content-language"]');
    return {
      html: htmlLang || '',
      meta: metaLang ? metaLang.getAttribute('content') : ''
    };
  }

  function getPublisher() {
    // Check for article:publisher (Facebook)
    const articlePublisher = document.querySelector('meta[property="article:publisher"]');
    // Check for publisher in schema
    const authorMeta = document.querySelector('meta[name="author"]');
    // Check for site name
    const siteName = document.querySelector('meta[property="og:site_name"]');

    return {
      publisher: articlePublisher ? articlePublisher.getAttribute('content') : '',
      author: authorMeta ? authorMeta.getAttribute('content') : '',
      siteName: siteName ? siteName.getAttribute('content') : ''
    };
  }

  function getHreflang() {
    const hreflangTags = document.querySelectorAll('link[rel="alternate"][hreflang]');
    const list = [];

    hreflangTags.forEach(tag => {
      const hreflang = tag.getAttribute('hreflang') || '';
      const href = tag.getAttribute('href') || '';
      list.push({ hreflang, href });
    });

    return {
      found: list.length > 0,
      count: list.length,
      list
    };
  }

  function getNofollowLinks() {
    const nofollowLinks = document.querySelectorAll('a[rel*="nofollow"]');
    const list = [];

    nofollowLinks.forEach(link => {
      const href = link.getAttribute('href') || '';
      // Q7: innerText respects CSS visibility — excludes display:none children unlike textContent
      const text = (link.innerText || link.textContent).trim().substring(0, 100);
      list.push({ href, text });
    });

    return {
      count: list.length,
      list: list.slice(0, 500) // P11
    };
  }

  // Modern Web checks (Unreleased): DOM-detectable signals inspired by Google's Modern Web Guidance.
  // Runs in the isolated world, so page globals (window.jQuery) are not visible: libraries are detected by
  // script URL only, and only inline on* attributes (not addEventListener) are visible. Things that cannot be
  // detected after load (document.write) are not checked. Each check runs in its own try/catch, and every
  // query is capped, so one failure or a 10k-element page cannot break the rest.
  function getModernWeb() {
    const GUIDE = 'https://developer.chrome.com/docs/modern-web-guidance';
    const G = {
      landing: GUIDE,
      html: GUIDE + '/guides/html/html',
      js: GUIDE + '/guides/js/js',
      a11y: GUIDE + '/guides/accessibility/accessibility',
      icons: GUIDE + '/guides/ui-atoms/icons',
      forms: GUIDE + '/guides/forms/forms',
      perf: GUIDE + '/guides/performance/performance',
      media: GUIDE + '/guides/performance/lazy-load-video-and-audio',
      security: GUIDE + '/guides/security/security',
      subresources: GUIDE + '/guides/security/secure-external-subresources',
      theming: GUIDE + '/guides/visual-design/browser-ui-theming',
      pwa: GUIDE + '/guides/pwa/install-web-app',
    };
    const MAX_SAMPLES = 3;
    const MAX_ELEMENTS = 30000; // full-document passes stop here
    const findings = [];
    const errors = [];
    const add = (id, category, severity, message, count, samples = [], guideUrl = G.landing) => {
      if (count > 0) {
        findings.push({ id, category, severity, message, count, guideUrl, samples: samples.slice(0, MAX_SAMPLES).map(s => trunc(String(s), 200)) });
      }
    };
    const run = (name, fn) => { try { fn(); } catch (e) { errors.push(name + ': ' + String(e && e.message || e)); } };
    const pageOrigin = window.location.origin;
    const isHttpsPage = window.location.protocol === 'https:';
    const absUrl = (u) => { try { return new URL(u, window.location.href); } catch { return null; } };
    const isCrossOrigin = (u) => { const url = absUrl(u); return !!url && /^https?:$/.test(url.protocol) && url.origin !== pageOrigin; };
    const isRendered = (el) => el.getClientRects().length > 0; // false for display:none (self or ancestor)
    const viewportH = window.innerHeight || document.documentElement.clientHeight || 0;
    const scrollY = window.scrollY || 0;
    const qsa = (sel, max = 5000) => { const list = document.querySelectorAll(sel); return list.length > max ? [...list].slice(0, max) : [...list]; };
    const textOf = (el) => (el.textContent || '').replace(/\s+/g, ' ').trim();
    const attr = (el, name) => (el.getAttribute(name) || '').trim();
    const tagSample = (el) => trunc(el.outerHTML.replace(/\s+/g, ' '), 120);
    const scriptSrcs = qsa('script[src]').map(s => s.getAttribute('src') || '');
    const styleHrefs = qsa('link[rel~="stylesheet" i][href]').map(l => l.getAttribute('href') || '');

    // --- Page-level checks
    run('quirks-mode', () => {
      if (document.compatMode === 'BackCompat') {
        add('quirks-mode', 'legacy', 'error', 'Page renders in quirks mode: missing or invalid <!DOCTYPE html>', 1, [], G.html);
      }
    });
    run('legacy-doctype', () => {
      const dt = document.doctype;
      if (dt && document.compatMode !== 'BackCompat' && (dt.publicId || (dt.systemId && dt.systemId !== 'about:legacy-compat'))) {
        add('legacy-doctype', 'legacy', 'info', 'HTML4 or XHTML doctype: use the short <!DOCTYPE html>', 1, [dt.publicId || dt.systemId], G.html);
      }
    });
    run('html-lang', () => {
      if (!attr(document.documentElement, 'lang')) {
        add('html-lang', 'accessibility', 'error', '<html> has no lang attribute (screen readers and translation rely on it)', 1, [], G.a11y);
      }
    });
    run('viewport', () => {
      const viewport = document.querySelector('meta[name="viewport" i]');
      if (!viewport) {
        add('viewport-missing', 'best-practices', 'error', 'No <meta name="viewport"> tag: the page will not render responsively on mobile', 1);
      } else {
        const vp = (viewport.getAttribute('content') || '').toLowerCase().replace(/\s+/g, '');
        const maxScale = vp.match(/maximum-scale=([\d.]+)/);
        if (/user-scalable=(no|0)(,|;|$)/.test(vp) || (maxScale && parseFloat(maxScale[1]) < 2)) {
          add('viewport-zoom', 'accessibility', 'warning', 'Viewport blocks pinch-zoom (user-scalable=no or maximum-scale below 2)', 1, [vp], G.a11y);
        }
      }
    });
    run('color-scheme', () => {
      let colorScheme = 'normal';
      try { colorScheme = getComputedStyle(document.documentElement).colorScheme || 'normal'; } catch { /* older engines */ }
      if (!document.querySelector('meta[name="color-scheme" i]') && colorScheme === 'normal') {
        add('color-scheme', 'best-practices', 'info', 'No color-scheme declared (<meta name="color-scheme"> or CSS color-scheme): form controls and scrollbars ignore dark mode', 1, [], G.theming);
      }
    });
    run('theme-color', () => {
      if (!document.querySelector('meta[name="theme-color" i]')) {
        add('theme-color-missing', 'best-practices', 'info', 'No <meta name="theme-color">: mobile browser UI uses its default colour', 1);
      }
    });
    run('manifest', () => {
      if (!document.querySelector('link[rel~="manifest" i]')) {
        add('manifest-missing', 'best-practices', 'info', 'No web app manifest (<link rel="manifest">): the site cannot be installed as an app', 1, [], G.pwa);
      }
    });
    run('favicon', () => {
      if (!document.querySelector('link[rel~="icon" i]')) {
        add('favicon-missing', 'best-practices', 'info', 'No <link rel="icon">: browsers fall back to /favicon.ico, which may not exist', 1);
      }
    });

    // --- Images
    const imgs = [];
    run('images', () => imgs.push(...qsa('img').filter(isRendered)));
    const imgSrc = (img) => img.currentSrc || img.getAttribute('src') || '';
    run('images-core', () => {
      const noDims = [], eagerBelowFold = [], legacyFormat = [];
      let lcp = null, lcpArea = 0;
      imgs.forEach(img => {
        const rect = img.getBoundingClientRect();
        const tiny = rect.width <= 1 && rect.height <= 1 && img.complete; // tracking pixels
        if (tiny) return;
        const src = imgSrc(img);

        let aspect = 'auto';
        try { aspect = getComputedStyle(img).aspectRatio || 'auto'; } catch { /* ignore */ }
        if ((!img.hasAttribute('width') || !img.hasAttribute('height')) && !aspect.includes('/')) {
          noDims.push(src);
        }

        const docTop = rect.top + scrollY;
        const lazy = (img.getAttribute('loading') || '').toLowerCase() === 'lazy';
        if (docTop >= viewportH) {
          if (!lazy) eagerBelowFold.push(src);
        } else if (rect.bottom + scrollY > 0) {
          const area = rect.width * rect.height;
          if (area > lcpArea) { lcpArea = area; lcp = img; }
        }

        if (src && !/^(data|blob):/i.test(src)) {
          const url = absUrl(src);
          const path = url ? url.pathname.toLowerCase() : '';
          const modernHint = /avif|webp|jxl|f_auto|format=auto|auto=format/i.test(src);
          const picture = img.parentElement && img.parentElement.tagName === 'PICTURE' ? img.parentElement : null;
          const modernSource = picture && picture.querySelector('source[type="image/avif"], source[type="image/webp"]');
          if (/\.(jpe?g|png|gif|bmp)$/.test(path) && !modernHint && !modernSource) legacyFormat.push(src);
        }
      });

      add('img-dimensions', 'performance', 'warning', 'Images without width and height attributes (layout shift / CLS risk)', noDims.length, noDims, G.perf);
      add('img-lazy-below-fold', 'performance', 'warning', 'Below-the-fold images without loading="lazy"', eagerBelowFold.length, eagerBelowFold, G.perf);

      // Likely LCP image: largest rendered image in the initial viewport (at least 200 x 200 px of area)
      if (lcp && lcpArea >= 40000) {
        const src = imgSrc(lcp);
        if ((lcp.getAttribute('loading') || '').toLowerCase() === 'lazy') {
          add('lcp-lazy', 'performance', 'error', 'Likely LCP (hero) image is lazy-loaded: remove loading="lazy"', 1, [src], G.perf);
        }
        const fp = (lcp.getAttribute('fetchpriority') || '').toLowerCase();
        const preloaded = [...document.querySelectorAll('link[rel~="preload" i][as="image" i]')]
          .some(l => (l.getAttribute('fetchpriority') || '').toLowerCase() === 'high' && absUrl(l.getAttribute('href') || '')?.href === absUrl(src)?.href);
        if (fp !== 'high' && !preloaded) {
          add('lcp-fetchpriority', 'performance', 'warning', 'Likely LCP (hero) image has no fetchpriority="high"', 1, [src], G.perf);
        }
      }
      add('img-legacy-format', 'performance', 'info', 'Images served as JPEG/PNG/GIF by URL (consider AVIF or WebP; CDNs may already convert)', legacyFormat.length, legacyFormat, G.perf);
    });
    run('img-oversized', () => {
      // Only loaded raster images without srcset: the file is more than twice as wide as its rendered box
      const oversized = imgs.filter(img => {
        if (!img.complete || img.hasAttribute('srcset')) return false;
        const picture = img.parentElement && img.parentElement.tagName === 'PICTURE' ? img.parentElement : null;
        if (picture && picture.querySelector('source[srcset]')) return false;
        if (/\.svg(\?|#|$)|^data:image\/svg/i.test(imgSrc(img))) return false;
        const w = img.getBoundingClientRect().width;
        return w >= 16 && img.naturalWidth >= 600 && img.naturalWidth > 2 * w;
      });
      add('img-oversized', 'performance', 'warning', 'Images more than twice as wide as displayed, without srcset/sizes',
        oversized.length, oversized.map(img => `${Math.round(img.getBoundingClientRect().width)}px shown, ${img.naturalWidth}px file: ${imgSrc(img)}`), G.perf);
    });

    // --- Media and embeds
    run('iframe-lazy', () => {
      const eager = qsa('iframe[src]', 1000).filter(f => {
        if (!isRendered(f) || /^\s*(about:|javascript:)/i.test(f.getAttribute('src') || '')) return false;
        const rect = f.getBoundingClientRect();
        if (rect.width <= 1 && rect.height <= 1) return false;
        return rect.top + scrollY >= viewportH && (f.getAttribute('loading') || '').toLowerCase() !== 'lazy';
      });
      add('iframe-lazy-below-fold', 'performance', 'warning', 'Below-the-fold iframes without loading="lazy"', eager.length, eager.map(f => f.getAttribute('src')), G.perf);
    });
    run('video-poster', () => {
      const heroes = qsa('video', 500).filter(v => {
        if (!(v.autoplay || v.hasAttribute('autoplay')) || v.hasAttribute('poster') || !isRendered(v)) return false;
        const rect = v.getBoundingClientRect();
        return rect.top + scrollY < viewportH && rect.width * rect.height >= 40000;
      });
      add('video-poster', 'performance', 'info', 'Autoplaying video in the first viewport without a poster image (nothing paints until video data arrives)',
        heroes.length, heroes.slice(0, MAX_SAMPLES).map(v => v.currentSrc || v.getAttribute('src') || tagSample(v)), G.media);
    });
    run('autoplay-unmuted', () => {
      const loud = qsa('video, audio', 500).filter(m => (m.autoplay || m.hasAttribute('autoplay')) && !m.muted && !m.hasAttribute('muted'));
      add('autoplay-unmuted', 'accessibility', 'warning', 'Autoplaying video or audio that is not muted',
        loud.length, loud.slice(0, MAX_SAMPLES).map(m => m.currentSrc || m.getAttribute('src') || tagSample(m)), G.a11y);
    });
    run('plugins', () => {
      // Flash, Java and Silverlight no longer run. Images, PDFs, HTML and media in <object>/<embed> still work.
      const OK_TYPE = /^(image\/|video\/|audio\/|text\/html|application\/pdf)/i;
      const OK_URL = /\.(svg|pdf|html?|png|jpe?g|gif|webp|avif|mp4|webm|mp3)(\?|#|$)/i;
      const plugins = qsa('embed, object', 500).filter(el => {
        const type = attr(el, 'type');
        const url = attr(el, 'src') || attr(el, 'data');
        return !OK_TYPE.test(type) && !OK_URL.test(url);
      });
      add('plugin-content', 'legacy', 'warning', '<embed>/<object> plugin content (Flash, Java, Silverlight no longer run in browsers)',
        plugins.length, plugins.slice(0, MAX_SAMPLES).map(el => attr(el, 'src') || attr(el, 'data') || attr(el, 'type') || tagSample(el)), G.html);
    });

    // --- Legacy markup
    run('legacy-elements', () => {
      const els = qsa('center, font, marquee, blink, frameset, frame, applet, big, tt, strike, basefont, acronym, dir');
      const byTag = {};
      els.forEach(el => { const t = el.tagName.toLowerCase(); byTag[t] = (byTag[t] || 0) + 1; });
      add('legacy-elements', 'legacy', 'warning', 'Obsolete HTML elements (use CSS and semantic elements instead)',
        els.length, Object.entries(byTag).sort((a, b) => b[1] - a[1]).map(([t, n]) => `<${t}> x ${n}`), G.html);
    });
    run('presentational-attrs', () => {
      const els = qsa('[bgcolor], img[border], p[align], div[align], h1[align], h2[align], h3[align], h4[align], h5[align], h6[align], table[align], hr[align]');
      const byAttr = {};
      els.forEach(el => {
        const t = el.tagName.toLowerCase();
        const a = el.hasAttribute('bgcolor') ? 'bgcolor' : el.hasAttribute('align') ? 'align' : 'border';
        const key = `${a} on <${t}>`;
        byAttr[key] = (byAttr[key] || 0) + 1;
      });
      add('presentational-attrs', 'legacy', 'info', 'Presentational HTML attributes (bgcolor, align, border): move styling to CSS',
        els.length, Object.entries(byAttr).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} x ${n}`), G.html);
    });
    run('x-ua-compatible', () => {
      const meta = document.querySelector('meta[http-equiv="x-ua-compatible" i]');
      if (meta) add('x-ua-compatible', 'legacy', 'info', '<meta http-equiv="X-UA-Compatible"> is only read by Internet Explorer: remove it', 1, [attr(meta, 'content')], G.html);
    });
    run('ie-conditional-comments', () => {
      const walker = document.createTreeWalker(document, NodeFilter.SHOW_COMMENT);
      const found = [];
      let seen = 0;
      while (walker.nextNode() && seen++ < 5000) {
        const text = walker.currentNode.nodeValue || '';
        if (/\[if\s+[^\]]*IE/i.test(text)) found.push(text.replace(/\s+/g, ' ').trim());
      }
      add('ie-conditional-comments', 'legacy', 'info', 'Internet Explorer conditional comments ([if IE]): dead code in every current browser',
        found.length, found, G.html);
    });
    run('javascript-href', () => {
      const links = qsa('a[href]', 10000).filter(a => /^\s*javascript:/i.test(a.getAttribute('href') || ''));
      add('javascript-href', 'legacy', 'info', 'Links with javascript: URLs: use a <button> for actions, or a real URL for navigation',
        links.length, links.map(a => a.getAttribute('href')), G.html);
    });

    // One pass over the document for inline handlers and duplicate ids
    run('document-pass', () => {
      const all = document.getElementsByTagName('*');
      const limit = Math.min(all.length, MAX_ELEMENTS);
      const handlerSamples = [];
      const ids = new Map();
      let handlers = 0;
      for (let i = 0; i < limit; i++) {
        const el = all[i];
        const attrs = el.attributes;
        for (let j = 0; j < attrs.length; j++) {
          const name = attrs[j].name;
          if (name.length > 3 && name.charCodeAt(0) === 111 && name.charCodeAt(1) === 110 && /^on[a-z]+$/.test(name)) {
            handlers++;
            if (handlerSamples.length < MAX_SAMPLES) handlerSamples.push(`${name} on <${el.tagName.toLowerCase()}>`);
          }
        }
        const id = el.getAttribute('id');
        if (id) ids.set(id, (ids.get(id) || 0) + 1);
      }
      add('inline-event-handlers', 'legacy', 'info', 'Inline event handler attributes (onclick and similar): use addEventListener(), which also allows a strict CSP',
        handlers, handlerSamples, G.html);
      const dupes = [...ids.entries()].filter(([, n]) => n > 1);
      add('duplicate-ids', 'accessibility', 'warning', 'Duplicate id values (labels and ARIA references point at the wrong element)',
        dupes.length, dupes.sort((a, b) => b[1] - a[1]).map(([id, n]) => `#${id} x ${n}`), G.a11y);
    });

    // --- Accessibility
    const hidden = (el) => !!el.closest('[aria-hidden="true"], [inert]');
    const namedBy = (el) => {
      if (attr(el, 'aria-label') || attr(el, 'title')) return true;
      const ref = attr(el, 'aria-labelledby');
      return !!ref && ref.split(/\s+/).some(id => { const r = document.getElementById(id); return r && textOf(r); });
    };
    run('control-no-name', () => {
      const controls = qsa('button, a[href], [role="button"], [role="link"], input[type="button" i], input[type="image" i]', 5000).filter(el => {
        if (!isRendered(el) || hidden(el) || namedBy(el)) return false;
        const tag = el.tagName;
        if (tag === 'INPUT') return el.type === 'image' ? !attr(el, 'alt') : !attr(el, 'value');
        if (textOf(el)) return false;
        return ![...el.querySelectorAll('img[alt], [aria-label]')].some(c => attr(c, 'alt') || attr(c, 'aria-label'));
      });
      add('control-no-name', 'accessibility', 'warning', 'Buttons or links with no accessible name (no text, aria-label, title or image alt)',
        controls.length, controls.slice(0, MAX_SAMPLES).map(tagSample), G.icons);
    });
    run('input-no-label', () => {
      const fields = qsa('input:not([type="hidden" i]):not([type="submit" i]):not([type="reset" i]):not([type="button" i]):not([type="image" i]), select, textarea', 3000)
        .filter(el => isRendered(el) && !hidden(el) && !(el.labels && el.labels.length > 0) && !namedBy(el));
      add('input-no-label', 'accessibility', 'warning', 'Form fields without a label (a placeholder is not a label)',
        fields.length, fields.map(el => `${el.tagName.toLowerCase()}${el.type ? ' ' + el.type : ''}: ${el.getAttribute('name') || el.id || '(unnamed)'}`), G.forms);
    });
    run('positive-tabindex', () => {
      const els = qsa('[tabindex]').filter(el => parseInt(el.getAttribute('tabindex'), 10) > 0);
      add('positive-tabindex', 'accessibility', 'warning', 'Positive tabindex values break the natural tab order: use 0 or -1',
        els.length, els.slice(0, MAX_SAMPLES).map(tagSample), G.a11y);
    });
    run('click-no-role', () => {
      const els = qsa('div[onclick]:not([role]), span[onclick]:not([role])');
      add('click-no-role', 'accessibility', 'warning', '<div>/<span> with onclick but no role: not reachable by keyboard or screen readers (use <button>)',
        els.length, els.slice(0, MAX_SAMPLES).map(tagSample), G.a11y);
    });
    run('main-landmark', () => {
      if (!document.querySelector('main, [role="main"]')) {
        add('main-landmark', 'accessibility', 'warning', 'No <main> landmark: screen-reader users cannot jump to the content', 1, [], G.a11y);
      }
    });

    // --- Performance: scripts, origins, fonts, hints
    const isClassicJs = (s) => {
      const type = (s.getAttribute('type') || '').trim().toLowerCase();
      return type === '' || /javascript|ecmascript|jscript|livescript/.test(type);
    };
    run('render-blocking-script', () => {
      const blocking = document.head
        // nomodule scripts are skipped by every browser that supports modules, so they do not block rendering
        ? [...document.head.querySelectorAll('script[src]')].filter(s => isClassicJs(s) && !s.noModule && !s.async && !s.defer && !s.hasAttribute('async') && !s.hasAttribute('defer'))
        : [];
      add('render-blocking-script', 'performance', 'warning', 'Render-blocking <script src> in <head> without async, defer or type="module"',
        blocking.length, blocking.map(s => s.getAttribute('src')), G.perf);
    });
    run('third-party-origins', () => {
      // Site approximated as the last two host labels (three for co.uk-style suffixes)
      const siteOf = (host) => {
        const p = host.split('.');
        if (p.length <= 2 || /^\d+$/.test(p[p.length - 1])) return host;
        const n = p[p.length - 1].length === 2 && p[p.length - 2].length <= 3 ? 3 : 2;
        return p.slice(-n).join('.');
      };
      const pageSite = siteOf(window.location.hostname);
      const hosts = new Set();
      scriptSrcs.forEach(u => {
        const url = absUrl(u);
        if (url && /^https?:$/.test(url.protocol) && siteOf(url.hostname) !== pageSite) hosts.add(url.hostname);
      });
      if (hosts.size > 10) {
        add('third-party-origins', 'performance', 'warning', `Scripts from ${hosts.size} third-party hosts: each adds a connection and main-thread work`,
          hosts.size, [...hosts], G.perf);
      }
    });
    run('font-display', () => {
      const missing = new Set();
      let rules = 0;
      const walk = (list, depth) => {
        for (const rule of list) {
          if (++rules > 20000 || depth > 5) return;
          if (rule.type === 5) { // CSSRule.FONT_FACE_RULE
            // A face whose src is only local() (such as a size-adjusted "X Fallback") downloads nothing
            const remote = /url\(/i.test(rule.style.getPropertyValue('src') || '');
            if (remote && !rule.style.getPropertyValue('font-display')) {
              missing.add((rule.style.getPropertyValue('font-family') || '(unnamed)').replace(/["']/g, '').trim());
            }
          } else if (rule.type === 3) { // @import
            if (rule.href && /fonts\.googleapis\.com\/css/i.test(rule.href) && !/[?&]display=/i.test(rule.href)) missing.add('Google Fonts @import without display=');
            try { if (rule.styleSheet) walk(rule.styleSheet.cssRules, depth + 1); } catch { /* cross-origin */ }
          } else if (rule.cssRules) {
            walk(rule.cssRules, depth + 1);
          }
        }
      };
      for (const sheet of [...document.styleSheets].slice(0, 200)) {
        let list = null;
        try { list = sheet.cssRules; } catch { /* cross-origin sheet: unreadable, skipped */ }
        if (list) walk(list, 0);
      }
      styleHrefs.forEach(h => {
        if (/fonts\.googleapis\.com\/css/i.test(h) && !/[?&]display=/i.test(h)) missing.add('Google Fonts link without &display=swap');
      });
      add('font-display-missing', 'performance', 'warning', 'Web fonts without font-display: text stays invisible while the font loads',
        missing.size, [...missing], G.perf);
    });
    run('preconnect-count', () => {
      const pre = new Set(qsa('link[rel~="preconnect" i][href]').map(l => l.getAttribute('href')));
      if (pre.size > 6) {
        add('preconnect-excess', 'performance', 'warning', `${pre.size} preconnect hints: more than about 6 compete with critical requests; keep the essential ones and use dns-prefetch for the rest`,
          pre.size, [...pre], G.perf);
      }
    });

    // --- Security
    run('sri-missing', () => {
      const noSri = [
        ...qsa('script[src]:not([integrity])'),
        ...qsa('link[rel~="stylesheet" i][href]:not([integrity])'),
      ].map(el => el.getAttribute('src') || el.getAttribute('href')).filter(u => u && isCrossOrigin(u));
      add('sri-missing', 'security', 'info', 'Cross-origin scripts/stylesheets without integrity (SRI); not possible for files that change, such as analytics tags',
        noSri.length, noSri, G.subresources);
    });
    run('polyfill-io', () => {
      const bad = scriptSrcs.filter(u => { const url = absUrl(u); return url && /(^|\.)polyfill\.io$/i.test(url.hostname); });
      add('polyfill-io', 'security', 'error', 'Script from polyfill.io: the domain was compromised in 2024 and served malware. Remove it',
        bad.length, bad, G.subresources);
    });
    run('mixed-content', () => {
      if (!isHttpsPage) return;
      const HTTP = /^\s*http:\/\//i;
      const found = [];
      qsa('script[src], img[src], iframe[src], video[src], audio[src], source[src], track[src], embed[src], object[data], img[srcset], source[srcset], link[href]', 10000).forEach(el => {
        if (el.tagName === 'LINK' && !/(^|\s)(stylesheet|icon|preload|modulepreload|manifest|prefetch)(\s|$)/i.test(el.getAttribute('rel') || '')) return;
        const vals = [el.getAttribute('src'), el.getAttribute('href'), el.getAttribute('data')].filter(Boolean);
        const srcset = el.getAttribute('srcset') || '';
        const hit = vals.find(v => HTTP.test(v)) || (/(^|,)\s*http:\/\//i.test(srcset) ? srcset : null);
        if (hit) found.push(`<${el.tagName.toLowerCase()}> ${hit.trim()}`);
      });
      add('mixed-content', 'security', 'error', 'Mixed content: http:// resources on an https page (blocked or auto-upgraded by the browser)',
        found.length, found, G.security);
    });
    run('form-http', () => {
      const forms = qsa('form[action], [formaction]', 2000).filter(el => /^\s*http:\/\//i.test(el.getAttribute('action') || el.getAttribute('formaction') || ''));
      add('form-http', 'security', isHttpsPage ? 'error' : 'warning', 'Forms that submit to an http:// URL (data is sent unencrypted)',
        forms.length, forms.map(el => el.getAttribute('action') || el.getAttribute('formaction')), G.security);
    });
    run('password-http', () => {
      if (window.location.protocol !== 'http:') return;
      const pw = qsa('input[type="password" i]', 100);
      add('password-http', 'security', 'error', 'Password field on a page served over http://', pw.length, pw.map(i => i.getAttribute('name') || i.id || '(unnamed)'), G.security);
    });
    run('target-blank', () => {
      const links = qsa('a[target="_blank" i][href]', 5000).filter(a => {
        const rel = (a.getAttribute('rel') || '').toLowerCase();
        return !/\bnoopener\b|\bnoreferrer\b/.test(rel) && isCrossOrigin(a.getAttribute('href'));
      });
      add('target-blank-noopener', 'security', 'info', 'Cross-origin target="_blank" links without rel="noopener" (current browsers imply it; older ones do not)',
        links.length, links.map(a => a.getAttribute('href')), G.security);
    });

    // --- Best practices: forms
    run('autocomplete-missing', () => {
      const NAME_LIKE = /(^|[_\-\s.[])(first|last|full|given|family|user)?[_-]?name$|^name$|name\]$|e-?mail|phone|^tel|mobile|zip|postal|postcode|address|street|city|country/i;
      const noAutocomplete = qsa('input').filter(input => {
        if (!isRendered(input) || input.hasAttribute('autocomplete')) return false;
        if (input.form && input.form.hasAttribute('autocomplete') && input.form.getAttribute('autocomplete') !== 'on') return false;
        const type = (input.getAttribute('type') || 'text').toLowerCase();
        if (['email', 'tel', 'password'].includes(type)) return true;
        if (type !== 'text') return false;
        return NAME_LIKE.test(input.getAttribute('name') || '') || NAME_LIKE.test(input.id || '');
      });
      add('autocomplete-missing', 'best-practices', 'warning', 'Email, phone, password or name fields without an autocomplete token',
        noAutocomplete.length, noAutocomplete.map(i => `${i.getAttribute('type') || 'text'}: ${i.getAttribute('name') || i.id || '(unnamed)'}`), G.forms);
    });
    run('input-type', () => {
      const SEP = '(^|[_\\-.\\[\\s])';
      const END = '($|[_\\-.\\]\\s])';
      const RULES = [
        ['email', /e-?mail/i, /^email$/],
        ['tel', /phone|mobile|telephone|(^|[_\-.[\s])tel($|[_\-.\]\s])/i, /^tel(-|$)/],
        ['url', new RegExp(SEP + '(url|website|homepage)' + END, 'i'), /^url$/],
        ['number', new RegExp(SEP + '(qty|quantity)' + END, 'i'), null],
      ];
      const wrong = [];
      qsa('input', 3000).forEach(input => {
        const type = (input.getAttribute('type') || 'text').toLowerCase();
        if (type !== 'text' || input.hasAttribute('inputmode') || !isRendered(input)) return;
        const ac = (input.getAttribute('autocomplete') || '').toLowerCase().split(/\s+/).pop();
        const key = `${input.getAttribute('name') || ''} ${input.id || ''}`;
        const rule = RULES.find(([, re, acRe]) => (acRe && acRe.test(ac)) || re.test(key));
        if (rule) wrong.push(`${input.getAttribute('name') || input.id || '(unnamed)'}: use type="${rule[0]}"`);
      });
      add('input-type-text', 'best-practices', 'info', 'Text inputs that look like email, phone, URL or quantity fields: the right type gives the right mobile keyboard and validation',
        wrong.length, wrong, G.forms);
    });

    // --- Legacy libraries, detected by script (and stylesheet) URL
    run('legacy-libraries', () => {
      const jquery = scriptSrcs.filter(u => /(^|\/)jquery([.-]?\d+(\.\d+)*)?(\.slim)?(\.min)?\.js(\?|#|$)/i.test(u)
        || /\/jquery\/\d+\.\d+(\.\d+)?\/jquery/i.test(u));
      if (jquery.length > 0) {
        const v = jquery[0].match(/jquery[\/-]?(\d+\.\d+(?:\.\d+)?)/i) || jquery[0].match(/[?&]ver=(\d+\.\d+(?:\.\d+)?)/i);
        add('legacy-jquery', 'legacy', 'info', `jQuery${v ? ' ' + v[1] : ''} loaded: most uses now have native Baseline equivalents`, jquery.length, jquery, G.js);
      }
      const moment = scriptSrcs.filter(u => /(^|\/)moment(-with-locales)?(\.min)?\.js(\?|#|$)/i.test(u) || /\/moment@[\d.]+/i.test(u));
      add('legacy-moment', 'legacy', 'info', 'Moment.js loaded: consider Intl.DateTimeFormat / Intl.RelativeTimeFormat', moment.length, moment, G.js);

      const LIBS = [
        ['legacy-angularjs', 'warning', 'AngularJS 1.x loaded: end of life since January 2022, no security fixes',
          u => /(^|\/)angular(\.min)?\.js(\?|#|$)/i.test(u) || /angular(js)?[\/@]1\.\d+/i.test(u)],
        ['legacy-modernizr', 'info', 'Modernizr loaded: use CSS @supports and native feature checks', u => /modernizr/i.test(u)],
        ['legacy-jquery-migrate', 'info', 'jQuery Migrate loaded: the page relies on removed jQuery APIs', u => /jquery[.-]migrate/i.test(u)],
        ['legacy-jquery-ui', 'info', 'jQuery UI loaded: <dialog>, popover, <input type="date"> and CSS cover most widgets', u => /jquery[.-]ui|jqueryui|\/jquery-ui/i.test(u)],
        ['legacy-prototype', 'info', 'Prototype.js loaded: unmaintained, extends built-in prototypes', u => /(^|\/)prototype(\.min)?\.js(\?|#|$)|\/prototype\/\d[\d.]*\/prototype/i.test(u)],
        ['legacy-mootools', 'info', 'MooTools loaded: unmaintained, extends built-in prototypes', u => /mootools/i.test(u)],
        ['legacy-yui', 'info', 'YUI loaded: discontinued by Yahoo in 2014', u => /(^|\/)yui(-min)?\.js|\/yui\/\d|yui-(min|debug)\.js|yahooapis\.com\/.*yui/i.test(u)],
        ['legacy-underscore', 'info', 'Underscore.js loaded: most helpers are native Array and Object methods now', u => /(^|\/)underscore([.-]\d[\d.]*)?(-min|\.min)?\.js(\?|#|$)|\/underscore@[\d.]+/i.test(u)],
        ['legacy-lodash', 'info', 'Full lodash build loaded: use native methods (structuredClone, Object.groupBy, toSorted) or import single functions',
          u => /(^|\/)lodash(\.min)?\.js(\?|#|$)|\/lodash@[\d.]+\/?(\?|#|$)/i.test(u)],
      ];
      LIBS.forEach(([id, severity, message, test]) => {
        const hits = scriptSrcs.filter(test);
        add(id, 'legacy', severity, message, hits.length, hits, G.js);
      });

      // Bootstrap 3 or older, only when the version is visible in the URL
      const oldBootstrap = [...scriptSrcs, ...styleHrefs].filter(u => {
        if (!/bootstrap/i.test(u)) return false;
        // ?ver= is not used: WordPress puts its own or the theme's version there
        const m = u.match(/bootstrap[\/@-]v?(\d+)\.\d+/i)
          || u.match(/\/(\d+)\.\d+(?:\.\d+)?\/(?:js|css)\/bootstrap(\.bundle)?(\.min)?\.(js|css)/i);
        return !!m && parseInt(m[1], 10) <= 3;
      });
      add('legacy-bootstrap', 'legacy', 'info', 'Bootstrap 3 or older loaded: end of life, and CSS grid / flexbox now cover the layout parts',
        oldBootstrap.length, oldBootstrap, G.js);
    });

    const CATEGORY_ORDER = { performance: 0, accessibility: 1, legacy: 2, security: 3, 'best-practices': 4 };
    const SEVERITY_ORDER = { error: 0, warning: 1, info: 2 };
    findings.sort((a, b) => (CATEGORY_ORDER[a.category] - CATEGORY_ORDER[b.category]) || (SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]));
    return errors.length > 0 ? { findings, checkErrors: errors.slice(0, 10) } : { findings };
  }

  // A failure in the extra checks must not break the core SEO analysis
  let modernWeb;
  try { modernWeb = getModernWeb(); } catch (e) { modernWeb = { findings: [], error: String(e && e.message || e) }; }

  return {
    title: getTitle(),
    metaDescription: getMetaDescription(),
    canonical: getCanonical(),
    robots: getRobots(),
    wordCount: getWordCount(),
    headings: getHeadings(),
    links: getLinks(),
    images: getImages(),
    schema: getSchema(),
    social: getSocialTags(),
    lang: getLang(),
    publisher: getPublisher(),
    hreflang: getHreflang(),
    nofollowLinks: getNofollowLinks(),
    modernWeb
  };
}

// ---------------------------------------------------------------------------
// PageSpeed Insights API — Google handles performance, we handle SEO/content
// ---------------------------------------------------------------------------

export async function fetchPageSpeed(url, apiKey) {
  const endpoint = new URL(PAGESPEED_API);
  endpoint.searchParams.set('url', url);
  endpoint.searchParams.set('strategy', 'mobile');
  endpoint.searchParams.append('category', 'performance');
  endpoint.searchParams.append('category', 'accessibility');
  endpoint.searchParams.append('category', 'seo');
  endpoint.searchParams.append('category', 'best-practices');
  if (apiKey) endpoint.searchParams.set('key', apiKey);

  const res = await fetch(endpoint, { signal: AbortSignal.timeout(PAGESPEED_TIMEOUT_MS) });
  if (!res.ok) {
    const reasons = {
      400: 'Invalid URL — this page could not be analyzed',
      403: 'Invalid API key — check your key in Settings',
      429: 'Rate limit reached — wait a moment or add an API key in Settings',
    };
    throw new Error(reasons[res.status] || `PageSpeed error (${res.status})`);
  }
  const json = await res.json();

  const lhr = json.lighthouseResult;
  const crux = json.loadingExperience?.metrics || {};

  // Helper — map CrUX category string to our short rating
  const rating = (cat) => {
    if (!cat) return 'na';
    if (cat === 'FAST' || cat === 'GOOD') return 'good';
    if (cat === 'AVERAGE' || cat === 'NEEDS_IMPROVEMENT') return 'ok';
    return 'poor';
  };

  return {
    scores: {
      performance:   Math.round((lhr.categories.performance?.score   ?? 0) * 100),
      accessibility: Math.round((lhr.categories.accessibility?.score ?? 0) * 100),
      seo:           Math.round((lhr.categories.seo?.score           ?? 0) * 100),
      bestPractices: Math.round((lhr.categories['best-practices']?.score ?? 0) * 100),
    },
    cwv: {
      lcp:       crux.LARGEST_CONTENTFUL_PAINT_MS?.percentile  ?? null,
      cls:       crux.CUMULATIVE_LAYOUT_SHIFT_SCORE?.percentile ?? null,
      inp:       crux.INTERACTION_TO_NEXT_PAINT?.percentile     ?? null,
      lcpRating: rating(crux.LARGEST_CONTENTFUL_PAINT_MS?.category),
      clsRating: rating(crux.CUMULATIVE_LAYOUT_SHIFT_SCORE?.category),
      inpRating: rating(crux.INTERACTION_TO_NEXT_PAINT?.category),
    },
    auditIssues: (() => {
      const skipModes = new Set(['informative', 'not-applicable', 'manual', 'error']);
      const failedAudits = (catKey) => (lhr.categories[catKey]?.auditRefs || [])
        .map(ref => lhr.audits[ref.id])
        .filter(a => a && a.score !== null && a.score < 1 && !skipModes.has(a.scoreDisplayMode))
        .map(a => ({ title: a.title, value: a.displayValue || '' }));
      return {
        accessibility: failedAudits('accessibility'),
        seo: failedAudits('seo'),
        bestPractices: failedAudits('best-practices'),
      };
    })(),
    strategy: 'mobile',
  };
}
