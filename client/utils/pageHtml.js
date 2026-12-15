// Fills the app's HTML shell for one page: title, description, canonical URL, link-preview
// tags (Open Graph, Twitter), structured data and optional static content in #root.
// Used at build time by scripts/prerender.js and at request time by routes/pages.js.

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
 *   urlPath, title, description, image, type ('website' | 'article' | 'profile'),
 *   jsonLd (array), body (HTML for #root), noindex (keeps the page out of search results;
 *   no canonical or og:url is written then)
 */
function renderPage(template, { urlPath, title, description, image = DEFAULT_IMAGE, type = 'website', jsonLd = [], body = '', noindex = false }) {
  const url = `${SITE}${urlPath}`;
  let html = template;
  const setMeta = (attr, key, value) => {
    const re = new RegExp(`<meta ${attr}="${key.replace(/[:]/g, '\\:')}" content="[^"]*"\\s*/?>`);
    const tag = `<meta ${attr}="${key}" content="${esc(value)}" />`;
    html = re.test(html) ? html.replace(re, tag) : html.replace('</head>', `    ${tag}\n  </head>`);
  };
  const dropMeta = (attr, key) => {
    html = html.replace(new RegExp(`\\s*<meta ${attr}="${key.replace(/[:]/g, '\\:')}" content="[^"]*"\\s*/?>`), '');
  };

  html = html.replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`);
  setMeta('name', 'description', description);
  setMeta('property', 'og:type', type);
  setMeta('property', 'og:title', title);
  setMeta('property', 'og:description', description);
  setMeta('property', 'og:image', image);
  setMeta('name', 'twitter:title', title);
  setMeta('name', 'twitter:description', description);
  setMeta('name', 'twitter:image', image);
  html = html.replace(/\s*<link rel="canonical"[^>]*>/, '');
  if (noindex) {
    dropMeta('property', 'og:url');
    dropMeta('name', 'twitter:url');
    setMeta('name', 'robots', 'noindex');
  } else {
    setMeta('property', 'og:url', url);
    setMeta('name', 'twitter:url', url);
    html = html.replace('</head>', `    <link rel="canonical" href="${url}" />\n  </head>`);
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

const breadcrumb = (items) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${SITE}${p}` })),
});

/** Static summary shown before the app loads, and to crawlers that don't run JavaScript. */
const shell = (inner) => `<main class="container mx-auto px-4 py-12">${inner}</main>`;

module.exports = { SITE, DEFAULT_IMAGE, esc, clip, renderPage, breadcrumb, shell };
