// Copyright (c) 2026 Connascent. MIT licence: see LICENSE.
// Frontend code scan: rule engine. Pure functions, no DOM and no chrome.* APIs, so it runs in the side
// panel, in a module Worker (code-scan-worker.js) and in Node for the unit tests.
//
// A JavaScript port, in spirit, of the legacy-scan command of Google's Modern Web Guidance
// (npx modern-web-guidance legacy-scan). That tool parses source with a TypeScript AST; this engine uses
// regular expressions over the shipped (often minified) files, so every finding is a heuristic. Comments
// are blanked before matching; string literals are kept, so some noise remains (see rule.confidence).

export const GUIDE_BASE = 'https://developer.chrome.com/docs/modern-web-guidance';

// Guide id -> path under /docs/modern-web-guidance/guides/. Every path was checked against the guide
// index at https://developer.chrome.com/docs/modern-web-guidance/guides (December 2026). The same id
// works with: npx modern-web-guidance retrieve <id>
const GUIDE_PATHS = {
  'accessibility': 'accessibility/accessibility',
  'animate-to-intrinsic-sizes': 'css/animate-to-intrinsic-sizes',
  'calculate-event-differentials': 'js/calculate-event-differentials',
  'complex-shapes': 'visual-design/complex-shapes',
  'copy-button': 'ui-components/copy-button',
  'css': 'css/css',
  'css-layout': 'css/css-layout',
  'customize-scrollbar-color-and-thickness': 'visual-design/customize-scrollbar-color-and-thickness',
  'dark-mode': 'visual-design/dark-mode',
  'deliver-optimized-decorative-images': 'performance/deliver-optimized-decorative-images',
  'dialog': 'ui-components/dialog',
  'dynamic-sibling-animations': 'ui-behaviors/dynamic-sibling-animations',
  'equal-width-text-lines': 'visual-design/equal-width-text-lines',
  'flicker-free-client-side-ab-testing': 'performance/flicker-free-client-side-ab-testing',
  'form-fields-automatically-fit-contents': 'forms/form-fields-automatically-fit-contents',
  'full-session-analytics': 'performance/full-session-analytics',
  'icons': 'ui-atoms/icons',
  'ime-safe-enter-submit': 'forms/ime-safe-enter-submit',
  'improve-next-page-load-performance': 'performance/improve-next-page-load-performance',
  'improve-text-layout-and-legibility': 'visual-design/improve-text-layout-and-legibility',
  'js': 'js/js',
  'optimize-script-priority': 'performance/optimize-script-priority',
  'performance': 'performance/performance',
  'prevent-page-scroll-under-modal-dialog': 'ui-behaviors/prevent-page-scroll-under-modal-dialog',
  'privacy': 'privacy/privacy',
  'respect-os-text-scale': 'accessibility/respect-os-text-scale',
  'sanitize-untrusted-html': 'security/sanitize-untrusted-html',
  'scroll-entry-exit-effects': 'ui-behaviors/scroll-entry-exit-effects',
  'scroll-position-aware-elements': 'ui-atoms/scroll-position-aware-elements',
  'security': 'security/security',
  'styling-web-components': 'html/styling-web-components',
  'tooltip': 'ui-components/tooltip',
  'trusted-types': 'security/trusted-types',
  'validate-input-after-interaction': 'forms/validate-input-after-interaction',
  'visually-stable-font-fallbacks': 'visual-design/visually-stable-font-fallbacks',
};

export function guideUrlFor(guideId) {
  const path = GUIDE_PATHS[guideId];
  return path ? `${GUIDE_BASE}/guides/${path}` : GUIDE_BASE;
}

export const CATEGORIES = ['Legacy CSS', 'Legacy JS', 'Deprecated API', 'Accessibility', 'Performance', 'Security'];
export const SEVERITIES = ['error', 'warning', 'info'];

// ---- helpers used by function rules ----

// All match offsets of a global regex
function offsets(text, re) {
  const out = [];
  re.lastIndex = 0;
  let m;
  while ((m = re.exec(text)) !== null) {
    out.push(m.index);
    if (m[0].length === 0) re.lastIndex++;
  }
  return out;
}

function count(text, re) {
  return offsets(text, re).length;
}

// Offsets of `re` that have `near` within `before` chars before or `after` chars after the match
function offsetsNear(text, re, near, { before = 0, after = 0 } = {}) {
  return offsets(text, re).filter((i) => {
    const s = text.slice(Math.max(0, i - before), i + after);
    near.lastIndex = 0;
    return near.test(s);
  });
}

// ---- rules ----
// Each rule: { id, category, severity, lang, confidence, test, message, fix, guideId }
// test is a global RegExp (every match is a hit) or a function(text) returning an array of offsets.

export const CODE_SCAN_RULES = [
  // ===== CSS =====
  {
    id: 'css-max-height-transition',
    category: 'Legacy CSS', severity: 'warning', lang: 'css', confidence: 'high',
    test: /max-height\s*:\s*(?:[1-9]\d{3,}(?:\.\d+)?px|[1-9]\d{2,}(?:\.\d+)?r?em)\b|transition(?:-property)?\s*:[^;{}]*\bmax-height\b/gi,
    message: 'Huge max-height value or a transition on max-height: the accordion hack that fakes animating to the content height.',
    fix: 'Animate height to auto with interpolate-size: allow-keywords (or calc-size()) and drop the magic max-height.',
    guideId: 'animate-to-intrinsic-sizes',
  },
  {
    id: 'css-dark-mode-media-only',
    category: 'Legacy CSS', severity: 'warning', lang: 'css', confidence: 'medium',
    test: (t) => (/(?<![\w-])color-scheme\s*:|light-dark\(/i.test(t)
      ? [] : offsets(t, /@media[^{;]*prefers-color-scheme\s*:\s*dark/gi)),
    message: 'Colours are overridden in @media (prefers-color-scheme: dark) blocks and the stylesheet never sets color-scheme.',
    fix: 'Declare color-scheme: light dark on :root and set each colour once with light-dark(), instead of duplicating rules in a dark media query.',
    guideId: 'dark-mode',
  },
  {
    id: 'css-invalid-without-user-invalid',
    category: 'Accessibility', severity: 'warning', lang: 'css', confidence: 'high',
    // Selectors already gated by a post-interaction class (.was-validated, .touched, .dirty, .submitted) are fine
    test: (t) => (/:user-invalid\b/i.test(t) ? [] : offsets(t, /:invalid\b/gi).filter((i) => {
      const sel = t.slice(Math.max(t.lastIndexOf('}', i), t.lastIndexOf(',', i), t.lastIndexOf('{', i)) + 1, i);
      return !/(?:was-)?validated|touched|dirty|submitted|interacted/i.test(sel);
    })),
    message: ':invalid styles show errors before the user has typed anything (on page load for required fields).',
    fix: 'Use :user-invalid (and :user-valid) so error styles appear only after the user interacts with the field.',
    guideId: 'validate-input-after-interaction',
  },
  {
    id: 'css-unneeded-vendor-prefix',
    category: 'Legacy CSS', severity: 'info', lang: 'css', confidence: 'high',
    test: /(?<![\w-])-(?:webkit|moz|ms|o)-(?:border-(?:top-|bottom-)?(?:left-|right-)?radius|box-shadow|transition(?:-[a-z]+)*|transform(?:-origin|-style)?|animation(?:-[a-z]+)*|keyframes|box-sizing|background-(?:size|origin)|opacity|perspective(?:-origin)?|columns?(?:-[a-z]+)*|(?:linear|radial)-gradient|calc|border-image|flex(?:-(?:direction|wrap|flow|grow|shrink|basis))?(?=\s*:)|align-(?:items|self|content)|justify-content|order|font-feature-settings)\b/gi,
    message: 'Vendor-prefixed properties or values that every supported browser handles unprefixed.',
    fix: 'Remove the prefixed copies and keep the standard property. Let a build step (Autoprefixer with a current browserslist) add any prefix still needed.',
    guideId: 'css',
  },
  {
    id: 'css-old-flexbox-syntax',
    category: 'Legacy CSS', severity: 'warning', lang: 'css', confidence: 'high',
    // display: -webkit-box stays legitimate when paired with -webkit-line-clamp
    test: (t) => [
      ...offsets(t, /display\s*:\s*-(?:moz-box|ms-flexbox|webkit-flex|ms-inline-flexbox|ms-grid)\b|-(?:webkit|moz)-box-(?:flex|pack|align|ordinal-group|flex-group|lines)\b|-ms-flex-(?:pack|align|positive|negative|preferred-size|order|line-pack|item-align)\b/gi),
      ...offsets(t, /display\s*:\s*-webkit-box\b/gi).filter((i) => !/line-clamp/i.test(t.slice(Math.max(0, i - 300), i + 300))),
    ],
    message: 'Old 2009/2012 flexbox syntax (display: -webkit-box, -ms-flexbox, box-pack, flex-pack) or the IE grid prefix.',
    fix: 'Use display: flex / grid with the standard properties. Keep display: -webkit-box only together with -webkit-line-clamp.',
    guideId: 'css-layout',
  },
  {
    id: 'css-ie-hacks',
    category: 'Legacy CSS', severity: 'warning', lang: 'css', confidence: 'high',
    test: /(?<=[{;]\s*)[*_](?:zoom|height|width|display|margin|padding|position|float|overflow|top|left|right|bottom|color|background|line-height|font-size)\s*:|filter\s*:\s*progid\s*:|-ms-filter\s*:|(?<![\w-])expression\s*\(|(?<=[{;]\s*)zoom\s*:\s*1\s*(?=[;}])|\\9\s*(?=[;}])|(?<![\w-])behavior\s*:\s*url\(/gi,
    message: 'Internet Explorer hacks: star or underscore property hacks, zoom: 1, filter: progid, expression(), behavior: url(), \\9.',
    fix: 'Delete them. No supported browser reads these declarations; they only add bytes and confusion.',
    guideId: 'css',
  },
  {
    id: 'css-clearfix',
    category: 'Legacy CSS', severity: 'info', lang: 'css', confidence: 'medium',
    test: /\.(?:clearfix|clear-fix|clearfloat|cf)(?=[\s,:{.])|content\s*:\s*(?:""|''|" "|' ')\s*;?\s*display\s*:\s*(?:table|block)\s*;?\s*clear\s*:\s*both/gi,
    message: 'Clearfix helpers for float-based layout.',
    fix: 'Lay out with flexbox or grid; where floats remain, give the container display: flow-root instead of a clearfix pseudo-element.',
    guideId: 'css-layout',
  },
  {
    id: 'css-import',
    category: 'Performance', severity: 'warning', lang: 'css', confidence: 'high',
    test: /@import\s+(?:url\(\s*)?['"]?[^\s;'")]+/gi,
    message: '@import inside CSS: the browser finds the imported stylesheet only after downloading this one, which chains render-blocking requests.',
    fix: 'Bundle the files, or load each stylesheet with its own <link rel="stylesheet"> in the HTML so they download in parallel.',
    guideId: 'performance',
  },
  {
    id: 'css-important-density',
    category: 'Legacy CSS', severity: 'info', lang: 'css', confidence: 'medium',
    test: (t) => {
      const hits = offsets(t, /!\s*important\b/gi);
      if (hits.length < 20) return [];
      const decls = count(t, /:[^;{}]+[;}]/g) || 1;
      return hits.length / decls >= 0.1 ? hits : [];
    },
    message: 'Heavy use of !important (10% or more of the declarations in this file): specificity wars.',
    fix: 'Order styles with @layer (cascade layers) and lower-specificity selectors such as :where() so overrides do not need !important.',
    guideId: 'css',
  },
  {
    id: 'css-scroll-lock-class',
    category: 'Legacy CSS', severity: 'info', lang: 'css', confidence: 'medium',
    test: /(?:body|html)(?:\.[\w-]+|\[[^\]]*\])+\s*\{[^}]*overflow(?:-y)?\s*:\s*hidden/gi,
    message: 'Scroll lock by toggling a class that sets overflow: hidden on body or html (modal open).',
    fix: 'Open the modal as a <dialog> with showModal() and use overscroll-behavior: contain on the dialog and its ::backdrop, so the page under it does not scroll.',
    guideId: 'prevent-page-scroll-under-modal-dialog',
  },
  {
    id: 'css-aspect-ratio-padding-hack',
    category: 'Legacy CSS', severity: 'info', lang: 'css', confidence: 'medium',
    test: /padding-(?:top|bottom)\s*:\s*(?:56\.25|75|62\.5|66\.66+7?|42\.857\d*|41\.66+7?|177\.77+8?|133\.33+)%/gi,
    message: 'Percentage padding-top/bottom box (56.25% and similar): the intrinsic ratio hack for video and image boxes.',
    fix: 'Set aspect-ratio (for example aspect-ratio: 16 / 9) on the element and remove the padding wrapper and absolute positioning.',
    guideId: 'css-layout',
  },
  {
    id: 'css-px-font-sizes',
    category: 'Accessibility', severity: 'info', lang: 'css', confidence: 'medium',
    test: (t) => {
      const px = offsets(t, /font-size\s*:\s*\d+(?:\.\d+)?px/gi);
      if (px.length < 10) return [];
      const all = count(t, /font-size\s*:/gi) || 1;
      return px.length / all >= 0.5 ? px : [];
    },
    message: 'Most font sizes in this file are set in px, which ignores the font size people choose in their browser settings.',
    fix: 'Use rem (or em) for font sizes, and consider <meta name="text-scale"> so the page follows the OS text scale.',
    guideId: 'respect-os-text-scale',
  },
  {
    id: 'css-font-face-no-font-display',
    category: 'Performance', severity: 'warning', lang: 'css', confidence: 'high',
    test: (t) => {
      const out = [];
      const re = /@font-face\s*\{([^}]*)\}/gi;
      let m;
      while ((m = re.exec(t)) !== null) {
        // Faces with only local() sources (size-adjusted fallbacks) download nothing, so font-display does not apply
        if (/url\(/i.test(m[1]) && !/font-display\s*:/i.test(m[1])) out.push(m.index);
      }
      return out;
    },
    message: '@font-face without font-display: text can stay invisible while the web font downloads.',
    fix: 'Add font-display: swap (or optional) and a size-adjusted fallback (size-adjust, ascent-override) to avoid layout shift.',
    guideId: 'visually-stable-font-fallbacks',
  },
  {
    id: 'css-webkit-mask-only',
    category: 'Legacy CSS', severity: 'warning', lang: 'css', confidence: 'medium',
    test: (t) => (/(?<![\w-])mask(?:-image)?\s*:/i.test(t) ? [] : offsets(t, /-webkit-mask(?:-image)?\s*:/gi)),
    message: '-webkit-mask is used without the standard mask property.',
    fix: 'Add the unprefixed mask / mask-image declarations (CSS Masking Level 1 is supported in all current browsers).',
    guideId: 'complex-shapes',
  },
  {
    id: 'css-webkit-image-set-only',
    category: 'Legacy CSS', severity: 'info', lang: 'css', confidence: 'medium',
    test: (t) => (/(?<![\w-])image-set\(/i.test(t) ? [] : offsets(t, /-webkit-image-set\(/gi)),
    message: '-webkit-image-set() without the standard image-set().',
    fix: 'Use image-set() with type() and resolution descriptors so browsers pick the best image format and density.',
    guideId: 'deliver-optimized-decorative-images',
  },
  {
    id: 'css-webkit-scrollbar',
    category: 'Legacy CSS', severity: 'info', lang: 'css', confidence: 'high',
    test: /::-webkit-scrollbar(?:-[a-z]+)?\b/gi,
    message: '::-webkit-scrollbar pseudo-elements style or hide scrollbars in Chromium and Safari only.',
    fix: 'Use the standard scrollbar-color and scrollbar-width properties (scrollbar-width: none to hide).',
    guideId: 'customize-scrollbar-color-and-thickness',
  },
  {
    id: 'css-host-context',
    category: 'Legacy CSS', severity: 'warning', lang: 'css', confidence: 'high',
    test: /:host-context\(/gi,
    message: ':host-context() is non-standard and not supported in Firefox or Safari.',
    fix: 'Theme web components with inherited custom properties or container style queries.',
    guideId: 'styling-web-components',
  },
  {
    id: 'css-async-hide-antiflicker',
    category: 'Performance', severity: 'warning', lang: 'css', confidence: 'high',
    test: /\.async-hide\b/gi,
    message: 'Anti-flicker snippet (.async-hide { opacity: 0 }) hides the whole page while an A/B testing script loads.',
    fix: 'Load the testing script with <script async blocking="render"> in <head> and remove the opacity hack.',
    guideId: 'flicker-free-client-side-ab-testing',
  },
  {
    id: 'css-icon-filter-recolor',
    category: 'Legacy CSS', severity: 'info', lang: 'css', confidence: 'high',
    test: /filter\s*:[^;{}]*invert\([^;{}]*(?:sepia|saturate|hue-rotate)\(/gi,
    message: 'Icons recoloured with a chain of invert(), sepia(), saturate() and hue-rotate() filters.',
    fix: 'Use mask: url(icon.svg) with background-color: currentColor, or inline SVG with fill="currentColor".',
    guideId: 'icons',
  },
  {
    id: 'css-nth-child-stagger',
    category: 'Legacy CSS', severity: 'info', lang: 'css', confidence: 'medium',
    test: (t) => {
      const hits = offsets(t, /:nth-(?:child|of-type)\(\s*\d+\s*\)[^{]*\{[^}]*(?:animation|transition)-delay/gi);
      return hits.length >= 3 ? hits : [];
    },
    message: 'Repeated :nth-child(N) rules that only stagger animation-delay or transition-delay.',
    fix: 'Write one rule with calc(sibling-index() * 100ms) instead of one rule per child.',
    guideId: 'dynamic-sibling-animations',
  },

  // ===== JavaScript =====
  {
    id: 'js-textarea-autoresize',
    category: 'Legacy JS', severity: 'warning', lang: 'js', confidence: 'high',
    test: /\.style\.height\s*=[^;\n]{0,80}?scrollHeight|(?<![\w$.])autosize\s*\(/g,
    message: 'Text fields resized from JavaScript with scrollHeight (or the autosize library).',
    fix: 'Use CSS field-sizing: content on the textarea or input and delete the resize script.',
    guideId: 'form-fields-automatically-fit-contents',
  },
  {
    id: 'js-enter-without-iscomposing',
    category: 'Accessibility', severity: 'warning', lang: 'js', confidence: 'medium',
    test: (t) => (/isComposing|\b229\b/.test(t) ? []
      : offsetsNear(t, /\.(?:key|code)\s*===?\s*['"]Enter['"]|['"]Enter['"]\s*===?\s*[\w$.]+\.(?:key|code)\b/g, /keydown/i, { before: 800, after: 0 })),
    message: 'A keydown handler acts on Enter without checking event.isComposing, which submits or sends while people type Chinese, Japanese or Korean with an IME.',
    fix: 'Return early when event.isComposing is true (or event.keyCode === 229) before handling Enter.',
    guideId: 'ime-safe-enter-submit',
  },
  {
    id: 'js-document-write',
    category: 'Performance', severity: 'warning', lang: 'js', confidence: 'high',
    test: /\bdocument\.write(?:ln)?\s*\(/g,
    message: 'document.write blocks the parser; Chrome blocks scripts it injects on slow connections.',
    fix: 'Insert elements with DOM methods (append, insertAdjacentElement) or load scripts with async / defer.',
    guideId: 'optimize-script-priority',
  },
  {
    id: 'js-sync-xhr',
    category: 'Deprecated API', severity: 'warning', lang: 'js', confidence: 'medium',
    test: /\.open\s*\(\s*['"](?:GET|POST|PUT|DELETE|HEAD|PATCH|OPTIONS)['"]\s*,[^,;()]{1,200},\s*(?:false|!1)\s*[,)]/gi,
    message: 'Synchronous XMLHttpRequest (open(method, url, false)) freezes the page until the response arrives; deprecated on the main thread.',
    fix: 'Use fetch() with await (or an asynchronous XMLHttpRequest).',
    guideId: 'js',
  },
  {
    id: 'js-attach-event',
    category: 'Deprecated API', severity: 'warning', lang: 'js', confidence: 'medium',
    test: /\.(?:attachEvent|detachEvent)\s*\(/g,
    message: 'attachEvent / detachEvent are Internet Explorer only APIs.',
    fix: 'Use addEventListener / removeEventListener and remove the IE branch.',
    guideId: 'js',
  },
  {
    id: 'js-unload-listener',
    category: 'Deprecated API', severity: 'warning', lang: 'js', confidence: 'high',
    test: /addEventListener\s*\(\s*['"]unload['"]|\bonunload\s*=(?!=)|\.on\(\s*['"]unload['"]/g,
    message: 'unload event listener: the event is being deprecated in Chrome, fires unreliably on mobile and blocks the back/forward cache.',
    fix: 'Listen for pagehide (or visibilitychange when hidden); send analytics with fetchLater() or navigator.sendBeacon().',
    guideId: 'full-session-analytics',
  },
  {
    id: 'js-beforeunload-listener',
    category: 'Performance', severity: 'info', lang: 'js', confidence: 'high',
    test: /addEventListener\s*\(\s*['"]beforeunload['"]|\bonbeforeunload\s*=(?!=)/g,
    message: 'beforeunload listener: fine for warning about unsaved changes, but registered permanently it can keep pages out of the back/forward cache.',
    fix: 'Add the listener only while there are unsaved changes and remove it afterwards; use pagehide for clean-up work.',
    guideId: 'full-session-analytics',
  },
  {
    id: 'js-mutation-events',
    category: 'Deprecated API', severity: 'error', lang: 'js', confidence: 'high',
    test: /\bDOM(?:NodeInserted(?:IntoDocument)?|NodeRemoved(?:FromDocument)?|SubtreeModified|AttrModified|CharacterDataModified)\b/g,
    message: 'Mutation events (DOMNodeInserted, DOMSubtreeModified and similar) were removed from Chrome in version 127.',
    fix: 'Use MutationObserver.',
    guideId: 'js',
  },
  {
    id: 'js-user-agent-sniffing',
    category: 'Legacy JS', severity: 'info', lang: 'js', confidence: 'medium',
    test: /\bnavigator\.(?:userAgent|appVersion|appName|vendor|platform)\b/g,
    message: 'User-agent sniffing with navigator.userAgent / appVersion / platform; the strings are frozen and reduced.',
    fix: 'Feature-detect instead ("x" in window, CSS @supports); where you need device data, use User-Agent Client Hints (navigator.userAgentData).',
    guideId: 'privacy',
  },
  {
    id: 'js-document-domain',
    category: 'Deprecated API', severity: 'error', lang: 'js', confidence: 'high',
    test: /\bdocument\.domain\s*=(?!=)/g,
    message: 'Setting document.domain to relax the same-origin policy is disabled by default in Chrome.',
    fix: 'Communicate across origins with postMessage() or the Channel Messaging API.',
    guideId: 'security',
  },
  {
    id: 'js-escape-unescape',
    category: 'Deprecated API', severity: 'info', lang: 'js', confidence: 'medium',
    test: /(?<![\w$.])(?:escape|unescape)\s*\(/g,
    message: 'escape() / unescape() are legacy functions that mangle non-ASCII text.',
    fix: 'Use encodeURIComponent() / decodeURIComponent(), or TextEncoder / TextDecoder for bytes.',
    guideId: 'js',
  },
  {
    id: 'js-substr',
    category: 'Legacy JS', severity: 'info', lang: 'js', confidence: 'medium',
    test: /\.substr\s*\(/g,
    message: 'String.prototype.substr() is a legacy (Annex B) method.',
    fix: 'Use slice() or substring().',
    guideId: 'js',
  },
  {
    id: 'js-arguments-callee',
    category: 'Legacy JS', severity: 'warning', lang: 'js', confidence: 'high',
    test: /\barguments\.callee\b/g,
    message: 'arguments.callee throws in strict mode and modules.',
    fix: 'Give the function a name and refer to it by name.',
    guideId: 'js',
  },
  {
    id: 'js-with-statement',
    category: 'Legacy JS', severity: 'warning', lang: 'js', confidence: 'low',
    test: /(?<![\w$.])with\s*\(\s*[\w$.]+\s*\)\s*\{/g,
    message: 'with statement: forbidden in strict mode and modules, and it defeats engine optimisations.',
    fix: 'Reference the object explicitly or destructure the properties you need.',
    guideId: 'js',
  },
  {
    id: 'js-keycode-which',
    category: 'Legacy JS', severity: 'info', lang: 'js', confidence: 'medium',
    test: /\.(?:keyCode|charCode)\b|\b(?:e|ev|evt|event)\.which\b/g,
    message: 'KeyboardEvent.keyCode / charCode / which are deprecated and layout-dependent.',
    fix: 'Use event.key (the character or key name) or event.code (the physical key).',
    guideId: 'js',
  },
  {
    id: 'js-event-return-value',
    category: 'Deprecated API', severity: 'info', lang: 'js', confidence: 'medium',
    test: /\b(?:e|ev|evt|event|window\.event)\.returnValue\s*=(?!=)|\b(?:e|ev|evt|event|window\.event)\.cancelBubble\s*=(?!=)/g,
    message: 'event.returnValue / cancelBubble are legacy IE event properties.',
    fix: 'Call event.preventDefault() / event.stopPropagation().',
    guideId: 'js',
  },
  {
    id: 'js-prefixed-apis',
    category: 'Legacy JS', severity: 'info', lang: 'js', confidence: 'medium',
    test: /\b(?:webkit|moz|ms|o)(?:RequestAnimationFrame|CancelAnimationFrame|CancelRequestAnimationFrame|URL|IndexedDB|AudioContext|OfflineAudioContext|RTCPeerConnection|MutationObserver|RequestFullScreen|RequestFullscreen|ExitFullscreen|CancelFullScreen|FullscreenElement|Hidden|VisibilityState|MatchesSelector|GetUserMedia|BlobBuilder|IDBTransaction|IDBKeyRange|Performance)\b/g,
    message: 'Vendor-prefixed JavaScript APIs (webkitRequestAnimationFrame, webkitURL, mozIndexedDB and similar).',
    fix: 'Use the standard names (requestAnimationFrame, URL, indexedDB, AudioContext, requestFullscreen, matches) and drop the fallbacks.',
    guideId: 'js',
  },
  {
    id: 'js-date-gettime',
    category: 'Legacy JS', severity: 'info', lang: 'js', confidence: 'high',
    test: /\(?\s*new\s+Date(?:\s*\(\s*\))?\s*\)?\s*\.getTime\s*\(\s*\)|(?<![\w$)\]])\+\s*new\s+Date(?:\s*\(\s*\))?(?=\s*[;,)}\n-])/g,
    message: 'new Date().getTime() or +new Date() to read the current time.',
    fix: 'Use Date.now() (or performance.now() for measuring durations).',
    guideId: 'js',
  },
  {
    id: 'js-moment',
    category: 'Legacy JS', severity: 'info', lang: 'js', confidence: 'medium',
    test: /(?<![\w$.])moment\s*\(|(?<![\w$.])moment\.(?:duration|utc|tz|locale|unix)\s*\(|require\(\s*['"]moment['"]\s*\)/g,
    message: 'Moment.js date handling: a large library in maintenance mode.',
    fix: 'Use Intl.DateTimeFormat, Intl.RelativeTimeFormat and Intl.DurationFormat, and Temporal where it is available.',
    guideId: 'calculate-event-differentials',
  },
  {
    id: 'js-jquery-ready-ajax',
    category: 'Legacy JS', severity: 'info', lang: 'js', confidence: 'medium',
    test: /(?:\$|jQuery)\s*\(\s*document\s*\)\s*\.ready\s*\(|(?:\$|jQuery)\.(?:ajax|getJSON|post)\s*\(/g,
    message: 'jQuery $(document).ready() or $.ajax() / $.getJSON() / $.post() for tasks the platform now covers.',
    fix: 'Use type="module" or defer scripts (they run after parsing) or DOMContentLoaded, and fetch() for requests.',
    guideId: 'js',
  },
  {
    id: 'js-string-timer',
    category: 'Security', severity: 'warning', lang: 'js', confidence: 'high',
    test: /(?<![\w$])set(?:Timeout|Interval)\s*\(\s*['"`]/g,
    message: 'setTimeout / setInterval called with a string: the string is evaluated like eval and is blocked by Trusted Types and strict CSP.',
    fix: 'Pass a function: setTimeout(() => doThing(), 100).',
    guideId: 'trusted-types',
  },
  {
    id: 'js-innerhtml-concat',
    category: 'Security', severity: 'info', lang: 'js', confidence: 'low',
    test: /\.(?:innerHTML|outerHTML)\s*(?:\+=|=(?!=)[^;\n]{0,160}?(?:['"`]\s*\+|\+\s*['"`]))|\.insertAdjacentHTML\s*\([^;\n]{0,160}?(?:['"`]\s*\+|\+\s*['"`])/g,
    message: 'HTML built by string concatenation and written to innerHTML / insertAdjacentHTML: an XSS risk if any part comes from user input or the URL.',
    fix: 'Build nodes with createElement / textContent, or sanitise with setHTML() (Sanitizer API) and enforce Trusted Types.',
    guideId: 'sanitize-untrusted-html',
  },
  {
    id: 'js-innerhtml-empty',
    category: 'Legacy JS', severity: 'info', lang: 'js', confidence: 'high',
    test: /\.innerHTML\s*=\s*(?:""|''|``)(?=\s*[;,)\n}])/g,
    message: 'el.innerHTML = "" to remove all children (an HTML parse, and blocked under Trusted Types).',
    fix: 'Use el.replaceChildren().',
    guideId: 'js',
  },
  {
    id: 'js-dompurify-innerhtml',
    category: 'Security', severity: 'info', lang: 'js', confidence: 'high',
    test: /\.(?:innerHTML|outerHTML)\s*=\s*DOMPurify\.sanitize\s*\(/g,
    message: 'innerHTML = DOMPurify.sanitize(...): sanitising in a library before the sink.',
    fix: 'Use the built-in el.setHTML(html) (Sanitizer API) where supported, keeping DOMPurify as the fallback.',
    guideId: 'sanitize-untrusted-html',
  },
  {
    id: 'js-non-passive-touch-wheel',
    category: 'Performance', severity: 'info', lang: 'js', confidence: 'medium',
    test: (t) => offsets(t, /addEventListener\s*\(\s*['"](?:touchstart|touchmove|wheel|mousewheel)['"]/g)
      .filter((i) => !/passive/.test(t.slice(i, i + 400))),
    message: 'touchstart / touchmove / wheel listener without { passive: true }: scrolling may wait for the handler.',
    fix: 'Pass { passive: true } unless the handler must call preventDefault(); prefer CSS touch-action for gesture control.',
    guideId: 'performance',
  },
  {
    id: 'js-scroll-position-polling',
    category: 'Performance', severity: 'info', lang: 'js', confidence: 'medium',
    test: (t) => offsets(t, /addEventListener\s*\(\s*['"]scroll['"]|\.on\(\s*['"]scroll['"]|\bonscroll\s*=(?!=)/g)
      .filter((i) => /getBoundingClientRect|offsetTop|offsetHeight/.test(t.slice(i, i + 800))),
    message: 'Scroll listener that reads layout (getBoundingClientRect / offsetTop) on every scroll event.',
    fix: 'Use IntersectionObserver for visibility, or CSS scroll-driven animations (animation-timeline: view()) for scroll effects.',
    guideId: 'scroll-position-aware-elements',
  },
  {
    id: 'js-custom-modal-escape',
    category: 'Accessibility', severity: 'info', lang: 'js', confidence: 'low',
    test: (t) => {
      if (!/classList\.(?:add|remove|toggle)\(\s*['"](?:open|is-open|show|is-visible|visible|active|is-active|modal-open|no-scroll)['"]/.test(t)) return [];
      if (!/modal|dialog|popup|overlay|lightbox/i.test(t)) return [];
      return offsets(t, /\.key\s*===?\s*['"]Esc(?:ape)?['"]|\.keyCode\s*===?\s*27\b|\b27\s*===?\s*[\w$.]+\.keyCode\b/g);
    },
    message: 'Custom modal opened and closed with classList and an Escape key handler.',
    fix: 'Use <dialog> with showModal() (focus trap, Escape and inert page for free), or the popover attribute with commandfor / command buttons.',
    guideId: 'dialog',
  },
  {
    id: 'js-exec-command-copy',
    category: 'Deprecated API', severity: 'warning', lang: 'js', confidence: 'high',
    test: /\bexecCommand\s*\(\s*['"](?:copy|cut|paste)['"]/g,
    message: 'Clipboard access through document.execCommand(), which is deprecated.',
    fix: 'Use navigator.clipboard.writeText() / readText() (async Clipboard API).',
    guideId: 'copy-button',
  },
  {
    id: 'js-body-scroll-lock',
    category: 'Legacy JS', severity: 'info', lang: 'js', confidence: 'medium',
    test: /\b(?:document\.body|document\.documentElement|body)\.style\.overflow(?:Y)?\s*=\s*['"]hidden['"]/g,
    message: 'Scroll lock by setting body.style.overflow = "hidden" from JavaScript.',
    fix: 'Use <dialog> with showModal() and overscroll-behavior: contain on the dialog and ::backdrop.',
    guideId: 'prevent-page-scroll-under-modal-dialog',
  },
  {
    id: 'js-create-event',
    category: 'Legacy JS', severity: 'info', lang: 'js', confidence: 'high',
    test: /\bdocument\.createEvent\s*\(|\.init(?:Custom|Mouse|Keyboard|UI)?Event\s*\(/g,
    message: 'document.createEvent() with init*Event(): the legacy way to create events.',
    fix: 'Use the constructors: new Event(), new CustomEvent(type, { detail }), new MouseEvent(), new KeyboardEvent().',
    guideId: 'js',
  },
  {
    id: 'js-json-deep-clone',
    category: 'Legacy JS', severity: 'info', lang: 'js', confidence: 'high',
    test: /JSON\.parse\s*\(\s*JSON\.stringify\s*\(/g,
    message: 'JSON.parse(JSON.stringify(x)) used as a deep copy (loses Dates, Maps, undefined and cycles).',
    fix: 'Use structuredClone(x).',
    guideId: 'js',
  },
  {
    id: 'js-abort-timeout-scaffold',
    category: 'Legacy JS', severity: 'info', lang: 'js', confidence: 'medium',
    test: (t) => offsets(t, /new\s+AbortController\s*\(\s*\)/g)
      .filter((i) => /setTimeout\s*\([^;]{0,120}\.abort\s*\(/.test(t.slice(i, i + 400))),
    message: 'Manual AbortController + setTimeout(() => controller.abort()) to time out a request.',
    fix: 'Pass signal: AbortSignal.timeout(ms) (combine with AbortSignal.any() for user cancellation).',
    guideId: 'js',
  },
  {
    id: 'js-scroll-reveal-library',
    category: 'Performance', severity: 'info', lang: 'js', confidence: 'high',
    test: /\bAOS\.init\s*\(|\bScrollReveal\s*\(\s*\)|new\s+WOW\s*\(|\bsal\s*\(\s*\{/g,
    message: 'Scroll-reveal library (AOS, ScrollReveal, WOW, sal.js) animating elements from JavaScript.',
    fix: 'Use CSS scroll-driven animations: animation-timeline: view() with animation-range: entry / exit.',
    guideId: 'scroll-entry-exit-effects',
  },
  {
    id: 'js-tooltip-library',
    category: 'Legacy JS', severity: 'info', lang: 'js', confidence: 'medium',
    test: /(?<![\w$.])tippy\s*\(/g,
    message: 'Hover tooltips created with tippy().',
    fix: 'Use popover="hint" with interestfor and CSS anchor positioning.',
    guideId: 'tooltip',
  },
  {
    id: 'js-prefetch-library',
    category: 'Performance', severity: 'info', lang: 'js', confidence: 'medium',
    test: /\bquicklink\.(?:listen|prefetch)\s*\(|instant\.page|flying-pages/g,
    message: 'Link prefetching library (quicklink, instant.page, flying-pages).',
    fix: 'Use the declarative Speculation Rules API (<script type="speculationrules">) to prefetch or prerender likely next pages.',
    guideId: 'improve-next-page-load-performance',
  },
  {
    id: 'js-text-fit-balance-library',
    category: 'Legacy JS', severity: 'info', lang: 'js', confidence: 'medium',
    test: /(?<![\w$.])(?:fitty|fitText|balanceText)\s*\(|\$\.fn\.fitText\b/g,
    message: 'Text fitting or balancing done in JavaScript (fitty, FitText, balance-text).',
    fix: 'Use CSS text-wrap: balance / pretty for balanced lines; fit text to its container with CSS (text-fit) where supported.',
    guideId: 'improve-text-layout-and-legibility',
  },
];

export const RULES_BY_ID = Object.fromEntries(CODE_SCAN_RULES.map((r) => [r.id, r]));

// ---- source preparation ----

// Blank CSS comments (keep length and newlines so offsets still map to the original text)
export function stripCssComments(text) {
  return text.replace(/\/\*[\s\S]*?(?:\*\/|$)/g, (c) => c.replace(/[^\n]/g, ' '));
}

// Blank JS comments outside string, template and regex literals. Lightweight scanner, no tokenizer:
// a "/" starts a regex literal when the previous significant character cannot end an expression.
// Template literal ${...} nesting is not tracked, so code inside a template expression is treated as text.
const REGEX_PREV = new Set('(,=:[!&|?{};+-*%<>~^'.split(''));
const REGEX_KEYWORDS = /(?:^|[^\w$])(?:return|typeof|instanceof|in|of|new|delete|void|throw|case|do|else|yield|await)$/;

export function stripJsComments(text) {
  const n = text.length;
  let out = null; // created lazily: most minified files have few comments
  let i = 0;
  let prev = ''; // last significant char outside comments
  let prevIdx = -1;
  const blank = (from, to) => {
    if (!out) out = text.split('');
    for (let k = from; k < to; k++) if (out[k] !== '\n' && out[k] !== '\r') out[k] = ' ';
  };
  while (i < n) {
    const c = text[i];
    if (c === '/' && text[i + 1] === '/') {
      let j = text.indexOf('\n', i);
      if (j < 0) j = n;
      blank(i, j);
      i = j;
      continue;
    }
    if (c === '/' && text[i + 1] === '*') {
      let j = text.indexOf('*/', i + 2);
      j = j < 0 ? n : j + 2;
      blank(i, j);
      i = j;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') {
      let j = i + 1;
      while (j < n && text[j] !== c) {
        if (text[j] === '\\') j++;
        else if (c !== '`' && text[j] === '\n') break; // unterminated string: stop at line end
        j++;
      }
      i = j + 1;
      prev = c;
      prevIdx = j;
      continue;
    }
    if (c === '/') {
      const isRegex = prev === '' || REGEX_PREV.has(prev) ||
        (/[\w$]/.test(prev) && REGEX_KEYWORDS.test(text.slice(Math.max(0, prevIdx - 11), prevIdx + 1)));
      if (isRegex) {
        let j = i + 1;
        let inClass = false;
        while (j < n && text[j] !== '\n') {
          const d = text[j];
          if (d === '\\') { j += 2; continue; }
          if (d === '[') inClass = true;
          else if (d === ']') inClass = false;
          else if (d === '/' && !inClass) break;
          j++;
        }
        i = j + 1;
        prev = '/';
        prevIdx = j;
        continue;
      }
    }
    if (c !== ' ' && c !== '\t' && c !== '\n' && c !== '\r') {
      prev = c;
      prevIdx = i;
    }
    i++;
  }
  return out ? out.join('') : text;
}

// ---- scanning ----

const MAX_SAMPLES = 5;
const SNIPPET = 120;

function lineIndex(text) {
  const starts = [0];
  for (let i = text.indexOf('\n'); i !== -1; i = text.indexOf('\n', i + 1)) starts.push(i + 1);
  return starts;
}

function locate(starts, offset) {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid] <= offset) lo = mid; else hi = mid - 1;
  }
  return { line: lo + 1, col: offset - starts[lo] + 1, lineStart: starts[lo] };
}

// 120-character snippet around the match; long (minified) lines are windowed, short lines shown whole
function snippetAt(text, starts, loc, offset) {
  let end = loc.line < starts.length ? starts[loc.line] - 1 : text.length;
  const lineLen = end - loc.lineStart;
  let from = loc.lineStart;
  if (lineLen > SNIPPET) {
    from = Math.max(loc.lineStart, offset - 40);
    end = Math.min(end, from + SNIPPET);
  }
  return text.slice(from, end).replace(/\s+/g, ' ').trim().slice(0, SNIPPET);
}

// Scan one source. Returns [{ ruleId, count, samples: [{ line, col, snippet }] }] for rules that hit.
// `rules` defaults to every rule for the file's language.
export function scanSource(text, lang, rules = CODE_SCAN_RULES) {
  if (typeof text !== 'string' || !text) return [];
  const prepared = lang === 'css' ? stripCssComments(text) : stripJsComments(text);
  let starts = null;
  const results = [];
  for (const rule of rules) {
    if (rule.lang !== lang) continue;
    let hits;
    if (typeof rule.test === 'function') {
      hits = rule.test(prepared);
    } else {
      hits = offsets(prepared, rule.test);
    }
    if (!hits || hits.length === 0) continue;
    hits = [...new Set(hits)].sort((a, b) => a - b);
    if (!starts) starts = lineIndex(text);
    const samples = hits.slice(0, MAX_SAMPLES).map((off) => {
      const loc = locate(starts, off);
      return { line: loc.line, col: loc.col, snippet: snippetAt(text, starts, loc, off) };
    });
    results.push({ ruleId: rule.id, count: hits.length, samples });
  }
  return results;
}

const SEVERITY_ORDER = { error: 0, warning: 1, info: 2 };

// Merge per-file results into findings, one per rule.
// files: [{ file, party: 'first' | 'third', results: scanSource() output }]
export function aggregateFindings(files) {
  const byRule = new Map();
  for (const f of files) {
    for (const r of f.results || []) {
      const rule = RULES_BY_ID[r.ruleId];
      if (!rule) continue;
      let agg = byRule.get(r.ruleId);
      if (!agg) {
        agg = {
          ruleId: rule.id, category: rule.category, severity: rule.severity, confidence: rule.confidence,
          message: rule.message, fix: rule.fix, guideId: rule.guideId, guideUrl: guideUrlFor(rule.guideId),
          count: 0, firstPartyCount: 0, thirdPartyCount: 0, fileCount: 0, samples: [],
        };
        byRule.set(r.ruleId, agg);
      }
      agg.count += r.count;
      if (f.party === 'third') agg.thirdPartyCount += r.count; else agg.firstPartyCount += r.count;
      agg.fileCount++;
      for (const s of r.samples) {
        if (agg.samples.length >= MAX_SAMPLES) break;
        agg.samples.push({ file: f.file, line: s.line, col: s.col, snippet: s.snippet });
      }
    }
  }
  // First-party findings first, then by severity, then by count
  return [...byRule.values()].sort((a, b) =>
    (b.firstPartyCount > 0) - (a.firstPartyCount > 0) ||
    SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
    b.count - a.count);
}
