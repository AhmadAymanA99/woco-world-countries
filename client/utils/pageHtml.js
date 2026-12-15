// Fills the app's HTML shell for one page: title, description, canonical URL, link-preview
// tags (Open Graph, Twitter), structured data and optional static content in #root.
// Used at build time by scripts/prerender.js and at request time by routes/pages.js.

const { pathFor } = require('./langPath');

const SITE = (process.env.SITE_URL || process.env.VITE_APP_URL || 'https://woco-world-countries.vercel.app').replace(/\/$/, '');
const DEFAULT_IMAGE = `${SITE}/og-image.png`;

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Shortens text for a description: whole words, at most `max` characters. */
const clip = (text, max = 160) => {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  return `${s.slice(0, max - 1).replace(/\s+\S*$/, '')}…`;
};

/**
 * @param {string} template the built index.html
 * @param {object} page
 *   urlPath (the page's address without a language prefix), lang ('en' | 'ar'), title,
 *   description, image, type ('website' | 'article' | 'profile'), jsonLd (array),
 *   body (HTML for #root), noindex (keeps the page out of search results; no canonical,
 *   og:url or language alternates are written then)
 */
function renderPage(template, { urlPath, lang = 'en', title, description, image = DEFAULT_IMAGE, type = 'website', jsonLd = [], body = '', noindex = false }) {
  const url = `${SITE}${pathFor(lang, urlPath)}`;
  let html = template;
  html = html.replace(/<html[^>]*>/, lang === 'ar' ? '<html lang="ar" dir="rtl">' : '<html lang="en">');
  const setMeta = (attr, key, value) => {
    const re = new RegExp(`<meta ${attr}="${key.replace(/[:]/g, '\\:')}" content="[^"]*"\\s*/?>`);
    const tag = `<meta ${attr}="${key}" content="${esc(value)}" />`;
    html = re.test(html) ? html.replace(re, tag) : html.replace('</head>', `    ${tag}\n  </head>`);
  };
  const dropMeta = (attr, key) => {
    html = html.replace(new RegExp(`\\s*<meta ${attr}="${key.replace(/[:]/g, '\\:')}" content="[^"]*"\\s*/?>`), '');
  };

  // Arabic pages preload the Arabic messages file (see arabicMessagesHint in vite.config.mjs).
  html = html.replace(/\s*<meta name="woco-ar-messages" content="([^"]*)"\s*\/?>/, (_, href) =>
    lang === 'ar' ? `\n    <link rel="modulepreload" crossorigin href="${href}" />` : '');
  html = html.replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`);
  setMeta('name', 'description', description);
  setMeta('property', 'og:type', type);
  setMeta('property', 'og:title', title);
  setMeta('property', 'og:description', description);
  setMeta('property', 'og:image', image);
  setMeta('name', 'twitter:title', title);
  setMeta('name', 'twitter:description', description);
  setMeta('name', 'twitter:image', image);
  setMeta('property', 'og:locale', lang === 'ar' ? 'ar_AR' : 'en_US');
  html = html.replace(/\s*<link rel="canonical"[^>]*>/, '');
  if (noindex) {
    dropMeta('property', 'og:url');
    dropMeta('name', 'twitter:url');
    setMeta('name', 'robots', 'noindex');
  } else {
    setMeta('property', 'og:url', url);
    setMeta('name', 'twitter:url', url);
    const alternates = [['en', 'en'], ['ar', 'ar'], ['x-default', 'en']]
      .map(([hreflang, l]) => `    <link rel="alternate" hreflang="${hreflang}" href="${SITE}${pathFor(l, urlPath)}" />`)
      .join('\n');
    html = html.replace('</head>', `    <link rel="canonical" href="${url}" />\n${alternates}\n  </head>`);
  }
  if (image !== DEFAULT_IMAGE) {
    // Other images are not the 512×512 logo: drop the fixed dimensions.
    html = html.replace(/\s*<meta property="og:image:(width|height)" content="\d+"\s*\/?>/g, '');
  }
  html = html.replace(/\s*<script type="application\/ld\+json">[\s\S]*?<\/script>/g, '');
  const ld = jsonLd.map((o) => `    <script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`).join('\n');
  if (ld) html = html.replace('</head>', `${ld}\n  </head>`);
  if (body) html = html.replace('<div id="root"></div>', `<div id="root">${body}</div>`);
  return html;
}

const breadcrumb = (items, lang = 'en') => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${SITE}${pathFor(lang, p)}` })),
});

/** Static summary shown before the app loads, and to crawlers that don't run JavaScript. */
const shell = (inner) => `<main class="container mx-auto px-4 py-12">${inner}</main>`;

module.exports = { SITE, DEFAULT_IMAGE, esc, clip, renderPage, breadcrumb, shell };
