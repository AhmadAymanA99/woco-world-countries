// Runs after `vite build`. Writes real HTML for the public pages and all country pages, so
// search engines and link previews (WhatsApp, X, Facebook, Slack…) get the right title,
// description, canonical URL, image and a readable summary without running JavaScript.
// The React app still boots on top of each page as usual.
//
//   build/index.html               generic app shell, used for every other URL (no canonical)
//   build/home.html                the home page (vercel.json routes "/" here)
//   build/countries/<slug>/index.html, build/<page>/index.html
const fs = require('fs');
const path = require('path');
const { allCountries } = require('../seed');
const { localizeCountry } = require('../utils/localizeCountry');
const { slugify } = require('../utils/slug');
const en = require('../src/locales/en/translation.json');

const SITE = (process.env.SITE_URL || process.env.VITE_APP_URL || 'https://woco-world-countries.vercel.app').replace(/\/$/, '');
const BUILD = path.join(__dirname, '..', 'build');
const template = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');

const t = (key, vars = {}) => (en[key] || key).replace(/{{(\w+)}}/g, (_, k) => vars[k] ?? '');
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const num = (n) => new Intl.NumberFormat('en-US').format(n);
const abbr = (n) => {
  if (n >= 1e12) return `${(n / 1e12).toFixed(1)} trillion`;
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)} billion`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)} million`;
  return num(n);
};

/** Fills the shell's <head> for one page and optionally puts static content in #root. */
function render({ urlPath, title, description, image = `${SITE}/og-image.png`, type = 'website', jsonLd = [], body = '' }) {
  const url = `${SITE}${urlPath}`;
  let html = template;
  const setMeta = (attr, key, value) => {
    const re = new RegExp(`<meta ${attr}="${key.replace(/[:]/g, '\\:')}" content="[^"]*"\\s*/?>`);
    const tag = `<meta ${attr}="${key}" content="${esc(value)}" />`;
    html = re.test(html) ? html.replace(re, tag) : html.replace('</head>', `    ${tag}\n  </head>`);
  };
  html = html.replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`);
  setMeta('name', 'description', description);
  setMeta('property', 'og:type', type);
  setMeta('property', 'og:url', url);
  setMeta('property', 'og:title', title);
  setMeta('property', 'og:description', description);
  setMeta('property', 'og:image', image);
  setMeta('name', 'twitter:url', url);
  setMeta('name', 'twitter:title', title);
  setMeta('name', 'twitter:description', description);
  setMeta('name', 'twitter:image', image);
  html = html.replace(/\s*<link rel="canonical"[^>]*>/, '');
  html = html.replace('</head>', `    <link rel="canonical" href="${url}" />\n  </head>`);
  if (!/og-image\.png$/.test(image)) {
    // Flag images are not the 512×512 logo: drop the fixed dimensions.
    html = html.replace(/\s*<meta property="og:image:(width|height)" content="\d+"\s*\/?>/g, '');
  }
  html = html.replace(/\s*<script type="application\/ld\+json">[\s\S]*?<\/script>/g, '');
  const ld = jsonLd.map((o) => `    <script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`).join('\n');
  if (ld) html = html.replace('</head>', `${ld}\n  </head>`);
  if (body) html = html.replace('<div id="root"></div>', `<div id="root">${body}</div>`);
  return html;
}

function write(urlPath, html) {
  const file = urlPath === '/' ? path.join(BUILD, 'home.html') : path.join(BUILD, urlPath, 'index.html');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
}

const breadcrumb = (items) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${SITE}${p}` })),
});

// Static summary shown before the app loads (and to crawlers that don't run JavaScript).
const shell = (inner) => `<main class="container mx-auto px-4 py-12">${inner}</main>`;

const countries = allCountries
  .map((c) => ({ raw: c, view: localizeCountry({ ...c }, 'en'), slug: slugify(c.name) }))
  .sort((a, b) => a.view.name.localeCompare(b.view.name));

// --- Country pages ---------------------------------------------------------
for (const { raw, view: c, slug } of countries) {
  const urlPath = `/countries/${slug}`;
  const description = t('seo.countryDetailDescription', {
    name: c.name,
    continent: c.continent,
    populationPart: c.population?.total ? t('seo.populationPart', { population: abbr(c.population.total) }) : '',
    capitalPart: c.capital ? t('seo.capitalPart', { capital: c.capital }) : '',
  });
  const flagLarge = (c.flag || '').replace('/w320/', '/w640/');
  const facts = [
    ['Capital', c.capital],
    ['Continent', c.continent],
    ['Population', c.population?.total && num(c.population.total)],
    ['Area', c.geographicLocation?.area && `${num(c.geographicLocation.area)} km²`],
    ['GDP', c.gdp?.total && `$${abbr(c.gdp.total)}`],
    ['GDP per capita', c.gdp?.perCapita && `$${num(c.gdp.perCapita)}`],
    ['Currency', c.currency],
    ['Languages', c.languages?.length && c.languages.join(', ')],
    ['Government', c.government],
    ['Time zone', c.timezone],
  ].filter(([, v]) => v);
  const attractions = (c.touristAttractions || []).slice(0, 6).map((a) => a.name).filter(Boolean);
  const body = shell(`
    <p class="text-sm text-gray-500"><a href="/countries" class="text-primary-600">All countries</a> › ${esc(c.continent)}</p>
    <img src="${esc(c.flag)}" alt="Flag of ${esc(c.name)}" width="160" height="107" class="mt-6 rounded-lg shadow-soft" />
    <h1 class="mt-6 text-5xl text-gray-900">${esc(c.name)}</h1>
    <p class="mt-4 max-w-2xl text-lg text-gray-600">${esc(description)}</p>
    <dl class="mt-8 grid max-w-2xl grid-cols-2 gap-x-8 gap-y-3 text-sm">${facts.map(([k, v]) => `<dt class="text-gray-500">${esc(k)}</dt><dd class="font-medium text-gray-900">${esc(v)}</dd>`).join('')}</dl>
    ${attractions.length ? `<h2 class="mt-10 text-2xl text-gray-900">Top attractions in ${esc(c.name)}</h2><ul class="mt-3 list-disc ps-5 text-gray-700">${attractions.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>` : ''}
  `);
  const country = {
    '@context': 'https://schema.org',
    '@type': 'Country',
    name: c.name,
    url: `${SITE}${urlPath}`,
    image: flagLarge,
    description,
    identifier: raw.code,
    ...(c.geographicLocation?.coordinates?.latitude != null && {
      geo: { '@type': 'GeoCoordinates', latitude: c.geographicLocation.coordinates.latitude, longitude: c.geographicLocation.coordinates.longitude },
    }),
    containedInPlace: { '@type': 'Continent', name: c.continent },
  };
  write(urlPath, render({
    urlPath,
    title: t('seo.countryDetailTitle', { name: c.name }),
    description,
    image: flagLarge,
    type: 'article',
    jsonLd: [country, breadcrumb([['Home', '/'], ['Countries', '/countries'], [c.name, urlPath]])],
    body,
  }));
}

// --- Public pages ----------------------------------------------------------
const continents = [...new Set(countries.map((c) => c.view.continent))].sort();
const countryList = continents.map((cont) => `
    <h2 class="mt-10 text-2xl text-gray-900">${esc(cont)}</h2>
    <ul class="mt-3 grid grid-cols-2 gap-1 text-sm sm:grid-cols-4">${countries.filter((c) => c.view.continent === cont).map((c) => `<li><a href="/countries/${c.slug}" class="text-gray-700 hover:text-primary-600">${esc(c.view.name)}</a></li>`).join('')}</ul>`).join('');

const pages = [
  {
    urlPath: '/',
    title: t('seo.homeTitle'),
    description: t('seo.homeDescription'),
    jsonLd: [{
      '@context': 'https://schema.org', '@type': 'WebSite', name: 'WoCo - World Countries', url: `${SITE}/`,
      inLanguage: ['en', 'ar'],
      potentialAction: { '@type': 'SearchAction', target: `${SITE}/countries?q={search_term_string}`, 'query-input': 'required name=search_term_string' },
    }],
    body: shell(`<h1 class="text-6xl text-gray-900">${esc(t('home.heroHeadline').replace(/<\/?\d>/g, ''))}</h1><p class="mt-6 max-w-xl text-lg text-gray-600">${esc(t('home.heroLead'))}</p><p class="mt-8"><a href="/countries" class="btn-dark">${esc(t('home.heroExploreBtn'))}</a></p>`),
  },
  {
    urlPath: '/countries',
    title: t('seo.countriesTitle'),
    description: t('countries.seoDescription') || t('seo.defaultDescription'),
    jsonLd: [breadcrumb([['Home', '/'], ['Countries', '/countries']])],
    body: shell(`<h1 class="text-5xl text-gray-900">${esc(t('countries.title'))}</h1><p class="mt-3 max-w-2xl text-lg text-gray-600">${esc(t('countries.description'))}</p>${countryList}`),
  },
  { urlPath: '/compare', title: t('seo.compareTitle'), description: t('compare.description') || t('seo.defaultDescription') },
  { urlPath: '/stories', title: t('seo.storiesTitle'), description: t('stories.description') },
  { urlPath: '/collections', title: t('seo.collectionsTitle'), description: t('collections.description') },
  { urlPath: '/community', title: t('community.title') + ' | WoCo', description: t('community.description') },
  { urlPath: '/login', title: t('seo.loginTitle'), description: t('seo.defaultDescription') },
  { urlPath: '/register', title: t('seo.registerTitle'), description: t('seo.defaultDescription') },
];
for (const page of pages) write(page.urlPath, render(page));

// --- Generic shell for every other URL --------------------------------------
// Stories, profiles, collections and private pages set their own tags in the browser.
// Without a canonical here, the server no longer claims they are copies of the home page.
let shellHtml = template.replace(/\s*<link rel="canonical"[^>]*>/, '');
shellHtml = shellHtml.replace(/\s*<meta property="og:url" content="[^"]*"\s*\/?>/, '').replace(/\s*<meta name="twitter:url" content="[^"]*"\s*\/?>/, '');
shellHtml = shellHtml.replace(/\s*<script type="application\/ld\+json">[\s\S]*?<\/script>/g, '');
fs.writeFileSync(path.join(BUILD, 'index.html'), shellHtml);

console.log(`prerendered ${countries.length} countries and ${pages.length} pages`);
