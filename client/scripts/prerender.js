// Runs after `vite build`. Writes real HTML for the public pages and all country pages, so
// search engines and link previews (WhatsApp, X, Facebook, Slack…) get the right title,
// description, canonical URL, image and a readable summary without running JavaScript.
// The React app still boots on top of each page as usual.
//
//   build/index.html               generic app shell, used for every other URL (no canonical)
//   build/home.html                the home page (vercel.json routes "/" here)
//   build/countries/<slug>/index.html, build/<page>/index.html
//   build/ar/…                     the same pages in Arabic (/ar, /ar/countries/<slug> …)
const fs = require('fs');
const path = require('path');
const { allCountries } = require('../seed');
const { localizeCountry } = require('../utils/localizeCountry');
const { slugify } = require('../utils/slug');
const locales = {
  en: require('../src/locales/en/translation.json'),
  ar: require('../src/locales/ar/translation.json'),
};
const { pathFor } = require('../utils/langPath');
const LANGS = ['en', 'ar'];

const { SITE, esc, renderPage, breadcrumb, shell } = require('../utils/pageHtml');

const BUILD = path.join(__dirname, '..', 'build');
const template = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
const render = (page) => renderPage(template, page);

/** A translation for one language, with {{name}} placeholders filled. */
const translate = (lang) => (key, vars = {}) =>
  (locales[lang][key] ?? locales.en[key] ?? key).replace(/{{(\w+)}}/g, (_, k) => vars[k] ?? '');

const numberFormat = { en: new Intl.NumberFormat('en-US'), ar: new Intl.NumberFormat('ar-EG') };
const num = (n, lang = 'en') => numberFormat[lang].format(n);
const abbr = (n, lang = 'en') => {
  const words = lang === 'ar' ? ['تريليون', 'مليار', 'مليون'] : ['trillion', 'billion', 'million'];
  const one = (v) => (lang === 'ar' ? new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 1 }).format(v) : v.toFixed(1));
  if (n >= 1e12) return `${one(n / 1e12)} ${words[0]}`;
  if (n >= 1e9) return `${one(n / 1e9)} ${words[1]}`;
  if (n >= 1e6) return `${one(n / 1e6)} ${words[2]}`;
  return num(n, lang);
};

const LABELS = {
  en: {
    allCountries: 'All countries', flagOf: 'Flag of {{name}}', topAttractions: 'Top attractions in {{name}}',
    capital: 'Capital', continent: 'Continent', population: 'Population', area: 'Area', km2: 'km²', gdp: 'GDP',
    gdpPerCapita: 'GDP per capita', currency: 'Currency', languages: 'Languages', government: 'Government', timezone: 'Time zone',
  },
  ar: {
    allCountries: 'كل الدول', flagOf: 'علم {{name}}', topAttractions: 'أبرز المعالم في {{name}}',
    capital: 'العاصمة', continent: 'القارة', population: 'عدد السكان', area: 'المساحة', km2: 'كم²', gdp: 'الناتج المحلي',
    gdpPerCapita: 'نصيب الفرد من الناتج المحلي', currency: 'العملة', languages: 'اللغات', government: 'نظام الحكم', timezone: 'المنطقة الزمنية',
  },
};
const label = (lang, key, vars = {}) => LABELS[lang][key].replace(/{{(\w+)}}/g, (_, k) => vars[k] ?? '');

/** Writes one page: build/home.html for "/", otherwise build/<path>/index.html (so /ar → build/ar/index.html). */
function write(lang, urlPath, html) {
  const address = pathFor(lang, urlPath);
  const file = address === '/' ? path.join(BUILD, 'home.html') : path.join(BUILD, address, 'index.html');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
}

const countries = allCountries
  .map((c) => ({ raw: c, slug: slugify(c.name), view: { en: localizeCountry({ ...c }, 'en'), ar: localizeCountry({ ...c }, 'ar') } }))
  .sort((a, b) => a.view.en.name.localeCompare(b.view.en.name));

let written = 0;
for (const lang of LANGS) {
  const t = translate(lang);
  const link = (p) => pathFor(lang, p);

  // --- Country pages -------------------------------------------------------
  for (const { raw, slug, view } of countries) {
    const c = view[lang];
    const urlPath = `/countries/${slug}`;
    const description = t('seo.countryDetailDescription', {
      name: c.name,
      continent: c.continent,
      populationPart: c.population?.total ? t('seo.populationPart', { population: abbr(c.population.total, lang) }) : '',
      capitalPart: c.capital ? t('seo.capitalPart', { capital: c.capital }) : '',
    });
    const flagLarge = (c.flag || '').replace('/w320/', '/w640/');
    const languages = Array.isArray(c.languages) ? c.languages : [];
    const facts = [
      ['capital', c.capital],
      ['continent', c.continent],
      ['population', c.population?.total && num(c.population.total, lang)],
      ['area', c.geographicLocation?.area && `${num(c.geographicLocation.area, lang)} ${label(lang, 'km2')}`],
      ['gdp', c.gdp?.total && `$${abbr(c.gdp.total, lang)}`],
      ['gdpPerCapita', c.gdp?.perCapita && `$${num(c.gdp.perCapita, lang)}`],
      ['currency', c.currency],
      ['languages', languages.length && languages.join(lang === 'ar' ? '، ' : ', ')],
      ['government', c.government],
      ['timezone', c.timezone],
    ].filter(([, v]) => v);
    const attractions = (c.touristAttractions || []).slice(0, 6).map((a) => a.name).filter(Boolean);
    const body = shell(`
    <p class="text-sm text-gray-500"><a href="${link('/countries')}" class="text-primary-600">${esc(label(lang, 'allCountries'))}</a> › ${esc(c.continent)}</p>
    <img src="${esc(c.flag)}" alt="${esc(label(lang, 'flagOf', { name: c.name }))}" width="160" height="107" class="mt-6 rounded-lg shadow-soft" />
    <h1 class="mt-6 text-5xl text-gray-900">${esc(c.name)}</h1>
    <p class="mt-4 max-w-2xl text-lg text-gray-600">${esc(description)}</p>
    <dl class="mt-8 grid max-w-2xl grid-cols-2 gap-x-8 gap-y-3 text-sm">${facts.map(([k, v]) => `<dt class="text-gray-500">${esc(label(lang, k))}</dt><dd class="font-medium text-gray-900">${esc(v)}</dd>`).join('')}</dl>
    ${attractions.length ? `<h2 class="mt-10 text-2xl text-gray-900">${esc(label(lang, 'topAttractions', { name: c.name }))}</h2><ul class="mt-3 list-disc ps-5 text-gray-700">${attractions.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>` : ''}
  `);
    const country = {
      '@context': 'https://schema.org',
      '@type': 'Country',
      name: c.name,
      url: `${SITE}${link(urlPath)}`,
      image: flagLarge,
      description,
      inLanguage: lang,
      identifier: raw.code,
      ...(c.geographicLocation?.coordinates?.latitude != null && {
        geo: { '@type': 'GeoCoordinates', latitude: c.geographicLocation.coordinates.latitude, longitude: c.geographicLocation.coordinates.longitude },
      }),
      containedInPlace: { '@type': 'Continent', name: c.continent },
    };
    const places = (c.touristAttractions || []).filter((a) => a.name).map((a) => ({
      '@type': 'TouristAttraction',
      name: a.name,
      ...(a.description && { description: a.description }),
      ...(a.images?.[0]?.url && { image: a.images[0].url }),
      ...(a.coordinates?.latitude != null && {
        geo: { '@type': 'GeoCoordinates', latitude: a.coordinates.latitude, longitude: a.coordinates.longitude },
      }),
    }));
    if (places.length) country.containsPlace = places;
    write(lang, urlPath, render({
      urlPath,
      lang,
      title: t('seo.countryDetailTitle', { name: c.name }),
      description,
      image: flagLarge,
      type: 'article',
      jsonLd: [country, breadcrumb([[t('nav.home'), '/'], [t('nav.countries'), '/countries'], [c.name, urlPath]], lang)],
      body,
    }));
    written++;
  }

  // --- Public pages --------------------------------------------------------
  const byName = (a, b) => a.view[lang].name.localeCompare(b.view[lang].name, lang);
  const continents = [...new Set(countries.map((c) => c.view[lang].continent))].sort((a, b) => a.localeCompare(b, lang));
  const countryList = continents.map((cont) => `
    <h2 class="mt-10 text-2xl text-gray-900">${esc(cont)}</h2>
    <ul class="mt-3 grid grid-cols-2 gap-1 text-sm sm:grid-cols-4">${countries.filter((c) => c.view[lang].continent === cont).sort(byName).map((c) => `<li><a href="${link(`/countries/${c.slug}`)}" class="text-gray-700 hover:text-primary-600">${esc(c.view[lang].name)}</a></li>`).join('')}</ul>`).join('');
  const headline = t('home.heroHeadline').replace(/<\/?\d>/g, '');

  const pages = [
    {
      urlPath: '/',
      title: t('seo.homeTitle'),
      description: t('seo.homeDescription'),
      jsonLd: [{
        '@context': 'https://schema.org', '@type': 'WebSite', name: 'WoCo - World Countries', url: `${SITE}${link('/')}`,
        inLanguage: lang,
        potentialAction: { '@type': 'SearchAction', target: `${SITE}${link('/countries')}?q={search_term_string}`, 'query-input': 'required name=search_term_string' },
      }],
      body: shell(`<h1 class="text-6xl text-gray-900">${esc(headline)}</h1><p class="mt-6 max-w-xl text-lg text-gray-600">${esc(t('home.heroLead'))}</p><p class="mt-8"><a href="${link('/countries')}" class="btn-dark">${esc(t('home.heroExploreBtn'))}</a></p>`),
    },
    {
      urlPath: '/countries',
      title: t('seo.countriesTitle'),
      description: t('countries.seoDescription') || t('seo.defaultDescription'),
      jsonLd: [breadcrumb([[t('nav.home'), '/'], [t('nav.countries'), '/countries']], lang)],
      body: shell(`<h1 class="text-5xl text-gray-900">${esc(t('countries.title'))}</h1><p class="mt-3 max-w-2xl text-lg text-gray-600">${esc(t('countries.description'))}</p>${countryList}`),
    },
    { urlPath: '/compare', title: t('seo.compareTitle'), description: t('compare.description') || t('seo.defaultDescription') },
    { urlPath: '/quiz', title: t('seo.quizTitle'), description: t('seo.quizDescription') },
    { urlPath: '/stories', title: t('seo.storiesTitle'), description: t('stories.description') },
    { urlPath: '/collections', title: t('seo.collectionsTitle'), description: t('collections.description') },
    { urlPath: '/community', title: `${t('community.title')} | ${lang === 'ar' ? 'ووكو' : 'WoCo'}`, description: t('community.description') },
    { urlPath: '/login', title: t('seo.loginTitle'), description: t('seo.defaultDescription') },
    { urlPath: '/register', title: t('seo.registerTitle'), description: t('seo.defaultDescription') },
  ];
  for (const page of pages) {
    write(lang, page.urlPath, render({ ...page, lang }));
    written++;
  }
}

// --- Generic shell for every other URL --------------------------------------
// Stories, profiles, collections and private pages set their own tags in the browser.
// Without a canonical here, the server no longer claims they are copies of the home page.
let shellHtml = template.replace(/\s*<link rel="canonical"[^>]*>/, '');
shellHtml = shellHtml.replace(/\s*<meta property="og:url" content="[^"]*"\s*\/?>/, '').replace(/\s*<meta name="twitter:url" content="[^"]*"\s*\/?>/, '');
shellHtml = shellHtml.replace(/\s*<script type="application\/ld\+json">[\s\S]*?<\/script>/g, '');
fs.writeFileSync(path.join(BUILD, 'index.html'), shellHtml);

console.log(`prerendered ${written} pages in ${LANGS.length} languages (${countries.length} countries each)`);
