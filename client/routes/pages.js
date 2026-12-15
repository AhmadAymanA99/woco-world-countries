// HTML for app pages that aren't prerendered (vercel.json sends them here):
//   - stories, profiles and collections get their own title, description and preview image,
//     so shared links show a proper card and search engines read real content;
//   - signed-in-only pages get the plain app shell, kept out of search results;
//   - anything that doesn't exist answers 404 (the app then shows its "not found" page);
//   - old country links by database ID redirect to the slug address.
// Arabic addresses (/ar/…) get the same treatment in Arabic. The React app boots on top of
// every page as usual.
const fs = require('fs');
const path = require('path');
const express = require('express');
const mongoose = require('mongoose');
const { SITE, esc, clip, renderPage, breadcrumb, shell } = require('../utils/pageHtml');
const { slugify } = require('../utils/slug');
const { urlLanguage, stripLanguage, pathFor } = require('../utils/langPath');
const { localizeCountry } = require('../utils/localizeCountry');

const router = express.Router();

/** Pages that only make sense signed in: served as the bare shell, never indexed. */
const PRIVATE_PAGES = [
  /^\/(my-world|timeline|analytics|trips|profile|admin\/attractions|stories\/create)$/,
  /^\/trips\/[^/]+$/,
  /^\/stories\/[^/]+\/edit$/,
];

// --- The app shell -------------------------------------------------------------
// build/index.html, written by `npm run build`. On Vercel the function may not have the
// build folder, so it is then fetched once from the site's own static files.
let templatePromise = null;
function getTemplate(req) {
  if (!templatePromise) {
    const file = path.join(__dirname, '..', 'build', 'index.html');
    templatePromise = fs.promises.readFile(file, 'utf8').catch(async () => {
      const origin = `${req.headers['x-forwarded-proto'] || 'https'}://${req.headers.host}`;
      const res = await fetch(`${origin}/index.html`);
      if (!res.ok) throw new Error(`Could not load the app shell: HTTP ${res.status}`);
      return res.text();
    });
    templatePromise.catch(() => {
      templatePromise = null; // try again on the next request
    });
  }
  return templatePromise;
}

/** For tests: use this HTML as the shell. */
router.setTemplate = (html) => {
  templatePromise = Promise.resolve(html);
};

// --- Words ---------------------------------------------------------------------
// The few phrases these pages need, in both languages. Everything else is the user's own text.
const WORDS = {
  en: {
    site: 'WoCo - World Countries',
    defaultDescription:
      'Discover detailed information about every country in the world. Track your travels, explore cultures, learn about population, GDP, landmarks, and traditions.',
    storyTitle: '{{title}} | WoCo travel stories',
    storyFrom: 'A travel story from {{place}} on WoCo.',
    stories: 'Travel stories',
    by: 'by',
    home: 'Home',
    profileTitle: '{{name}} (@{{username}}) | WoCo',
    privateProfileTitle: '@{{username}} | WoCo',
    visited_one: '{{name}} has visited {{count}} country{{place}}. See their travels on WoCo.',
    visited_other: '{{name}} has visited {{count}} countries{{place}}. See their travels on WoCo.',
    livesIn: ' and lives in {{location}}',
    collectionTitle: '{{name}} | WoCo collections',
    collections: 'Collections',
    countries_one: '{{count}} country: {{list}}.',
    countries_other: '{{count}} countries: {{list}}.',
    andMore: '{{list}} and {{count}} more',
    emptyCollection: 'A country collection on WoCo.',
    notFoundTitle: 'Page not found | WoCo',
    notFoundDescription: "This page doesn't exist. Explore all 196 countries of the world on WoCo.",
    listJoin: ', ',
  },
  ar: {
    site: 'ووكو - دول العالم',
    defaultDescription:
      'اكتشف معلومات مفصلة عن كل دولة في العالم. تتبع رحلاتك، استكشف الثقافات، تعرف على السكان والناتج المحلي والمعالم والتقاليد.',
    storyTitle: '{{title}} | قصص السفر على ووكو',
    storyFrom: 'قصة سفر من {{place}} على ووكو.',
    stories: 'قصص السفر',
    by: 'بقلم',
    home: 'الرئيسية',
    profileTitle: '{{name}} (@{{username}}) | ووكو',
    privateProfileTitle: '@{{username}} | ووكو',
    visited_one: '{{name}}{{place}} على ووكو: دولة واحدة تمت زيارتها.',
    visited_other: '{{name}}{{place}} على ووكو: {{count}} دولة تمت زيارتها.',
    livesIn: '، من {{location}}',
    collectionTitle: '{{name}} | مجموعات ووكو',
    collections: 'المجموعات',
    countries_one: 'دولة واحدة: {{list}}.',
    countries_other: '{{count}} دولة: {{list}}.',
    andMore: '{{list}} و{{count}} دول أخرى',
    emptyCollection: 'مجموعة دول على ووكو.',
    notFoundTitle: 'الصفحة غير موجودة | ووكو',
    notFoundDescription: 'هذه الصفحة غير موجودة. استكشف دول العالم الـ196 على ووكو.',
    listJoin: '، ',
  },
};
const say = (lang, key, vars = {}) => {
  const words = WORDS[lang] || WORDS.en;
  const plural = vars.count !== undefined ? `${key}_${vars.count === 1 ? 'one' : 'other'}` : key;
  const text = words[plural] ?? words[key] ?? WORDS.en[plural] ?? WORDS.en[key];
  return text.replace(/{{(\w+)}}/g, (_, k) => vars[k] ?? '');
};
const countryName = (country, lang) => (lang === 'ar' ? localizeCountry({ name: country.name }, 'ar').name : country.name);

// --- Page data -----------------------------------------------------------------
const flagLarge = (flag) => (flag || '').replace('/w320/', '/w640/');
const fullName = (u) => [u.firstName, u.lastName].filter(Boolean).join(' ') || u.username;

/** A bare page: the app shell with the site's own title, out of search results. */
const plainPage = (urlPath, lang) => ({ urlPath, lang, title: say(lang, 'site'), description: say(lang, 'defaultDescription'), noindex: true });

async function storyPage(id, lang) {
  if (!mongoose.isValidObjectId(id)) return null;
  const Story = require('../models/Story');
  const story = await Story.findOne({ _id: id, visibility: 'public', isPublished: true })
    .select('title excerpt coverImage author country createdAt updatedAt')
    .populate('author', 'username firstName lastName')
    .populate('country', 'name flag')
    .lean();
  if (!story) return null;

  const urlPath = `/stories/${story._id}`;
  const link = (p) => pathFor(lang, p);
  const author = story.author ? fullName(story.author) : '';
  const place = story.country ? countryName(story.country, lang) : '';
  const description = clip(story.excerpt) || (place ? say(lang, 'storyFrom', { place }) : say(lang, 'defaultDescription'));
  const image = story.coverImage || flagLarge(story.country?.flag) || undefined;
  return {
    urlPath,
    lang,
    title: say(lang, 'storyTitle', { title: story.title }),
    description,
    image,
    type: 'article',
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline: clip(story.title, 110),
        description,
        url: `${SITE}${link(urlPath)}`,
        ...(image && { image }),
        datePublished: story.createdAt,
        dateModified: story.updatedAt || story.createdAt,
        ...(author && { author: { '@type': 'Person', name: author, url: `${SITE}${link(`/u/${story.author.username}`)}` } }),
        ...(place && { contentLocation: { '@type': 'Country', name: place } }),
      },
      breadcrumb([[say(lang, 'home'), '/'], [say(lang, 'stories'), '/stories'], [story.title, urlPath]], lang),
    ],
    body: shell(`
    <p class="text-sm text-gray-500"><a href="${link('/stories')}" class="text-primary-600">${esc(say(lang, 'stories'))}</a>${place ? ` › ${esc(place)}` : ''}</p>
    <h1 class="mt-6 text-5xl text-gray-900">${esc(story.title)}</h1>
    ${author ? `<p class="mt-3 text-gray-600">${esc(say(lang, 'by'))} <a href="${link(`/u/${esc(story.author.username)}`)}">${esc(author)}</a></p>` : ''}
    <p class="mt-6 max-w-2xl text-lg text-gray-600">${esc(story.excerpt)}</p>`),
  };
}

async function profilePage(username, lang) {
  const User = require('../models/User');
  const user = await User.findOne({ username: String(username), isActive: { $ne: false } })
    .select('username firstName lastName avatar bio location profileVisibility visitedCountries.country')
    .lean();
  if (!user) return null;

  const urlPath = `/u/${user.username}`;
  // Private and followers-only profiles exist, but say nothing about the person and stay unindexed.
  if (user.profileVisibility && user.profileVisibility !== 'public') {
    return { ...plainPage(urlPath, lang), title: say(lang, 'privateProfileTitle', { username: user.username }) };
  }

  const name = fullName(user);
  const count = user.visitedCountries?.length || 0;
  const summary = say(lang, 'visited', {
    name,
    count,
    place: user.location ? say(lang, 'livesIn', { location: user.location }) : '',
  });
  const description = clip(user.bio) || summary;
  return {
    urlPath,
    lang,
    title: say(lang, 'profileTitle', { name, username: user.username }),
    description,
    image: user.avatar && /^https:\/\//.test(user.avatar) ? user.avatar : undefined,
    type: 'profile',
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'ProfilePage',
        url: `${SITE}${pathFor(lang, urlPath)}`,
        mainEntity: {
          '@type': 'Person',
          name,
          alternateName: `@${user.username}`,
          ...(user.bio && { description: user.bio }),
          ...(user.avatar && { image: user.avatar }),
        },
      },
    ],
    body: shell(`
    <h1 class="text-5xl text-gray-900">${esc(name)}</h1>
    <p class="mt-2 text-gray-500">@${esc(user.username)}</p>
    <p class="mt-6 max-w-2xl text-lg text-gray-600">${esc(user.bio || summary)}</p>`),
  };
}

async function collectionPage(id, lang) {
  if (!mongoose.isValidObjectId(id)) return null;
  const Collection = require('../models/Collection');
  const collection = await Collection.findOne({ _id: id, visibility: 'public' })
    .select('name description countries user')
    .populate('countries', 'name flag')
    .populate('user', 'username firstName lastName')
    .lean();
  if (!collection) return null;

  const urlPath = `/collections/${collection._id}`;
  const link = (p) => pathFor(lang, p);
  const countries = (collection.countries || []).filter(Boolean);
  const names = countries.map((c) => countryName(c, lang));
  const join = say(lang, 'listJoin');
  const list = names.length > 5 ? say(lang, 'andMore', { list: names.slice(0, 5).join(join), count: names.length - 5 }) : names.join(join);
  const description =
    clip(collection.description) ||
    (names.length ? say(lang, 'countries', { count: names.length, list }) : say(lang, 'emptyCollection'));
  return {
    urlPath,
    lang,
    title: say(lang, 'collectionTitle', { name: collection.name }),
    description,
    image: flagLarge(countries[0]?.flag) || undefined,
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        name: collection.name,
        url: `${SITE}${link(urlPath)}`,
        numberOfItems: countries.length,
        itemListElement: countries.slice(0, 100).map((c, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          name: names[i],
          url: `${SITE}${link(`/countries/${slugify(c.name)}`)}`,
        })),
      },
      breadcrumb([[say(lang, 'home'), '/'], [say(lang, 'collections'), '/collections'], [collection.name, urlPath]], lang),
    ],
    body: shell(`
    <p class="text-sm text-gray-500"><a href="${link('/collections')}" class="text-primary-600">${esc(say(lang, 'collections'))}</a></p>
    <h1 class="mt-6 text-5xl text-gray-900">${esc(collection.name)}</h1>
    ${collection.user ? `<p class="mt-3 text-gray-600">${esc(say(lang, 'by'))} <a href="${link(`/u/${esc(collection.user.username)}`)}">${esc(fullName(collection.user))}</a></p>` : ''}
    <p class="mt-6 max-w-2xl text-lg text-gray-600">${esc(description)}</p>
    ${names.length ? `<ul class="mt-6 list-disc ps-5 text-gray-700">${countries.slice(0, 50).map((c, i) => `<li><a href="${link(`/countries/${slugify(c.name)}`)}">${esc(names[i])}</a></li>`).join('')}</ul>` : ''}`),
  };
}

const notFoundPage = (urlPath, lang) => ({
  urlPath,
  lang,
  title: say(lang, 'notFoundTitle'),
  description: say(lang, 'notFoundDescription'),
  noindex: true,
});

// --- Handler -------------------------------------------------------------------
/**
 * @param {object} options.hasDatabase async () => boolean: connects to the database if needed.
 */
module.exports = ({ hasDatabase }) => {
  router.get(/^\/(?!api\/).*/, async (req, res, next) => {
    // Only page requests; a trailing slash is the same page.
    const address = req.path.length > 1 ? req.path.replace(/\/+$/, '') : req.path;
    if (/\.\w+$/.test(address)) return next(); // a missing file, not a page
    const lang = urlLanguage(address);
    const urlPath = stripLanguage(address); // the page, without /ar

    const send = async (status, page, cache) => {
      const template = await getTemplate(req);
      // helmet's content policy is written for JSON; on a page it would block the app's
      // images (flags, Cloudinary) and fonts. Static pages are served without one too.
      res.removeHeader('Content-Security-Policy');
      res
        .status(status)
        .type('html')
        .set('Cache-Control', cache)
        .send(renderPage(template, page));
    };
    const SHORT = 'public, max-age=0, s-maxage=300, stale-while-revalidate=600';

    if (PRIVATE_PAGES.some((re) => re.test(urlPath))) {
      return send(200, plainPage(urlPath, lang), 'public, max-age=0, s-maxage=3600');
    }

    const [, section, id, extra] = urlPath.split('/');
    const dynamic = { stories: storyPage, u: profilePage, collections: collectionPage }[section];

    if (section === 'countries' && id && !extra && mongoose.isValidObjectId(id)) {
      // Country pages are prerendered by slug, so only old ID links and unknown names reach here.
      const country = (await hasDatabase())
        ? await require('../models/Country').findById(id).select('name').lean()
        : require('../seed').allCountries.find((c) => String(c._id) === id);
      if (country) return res.redirect(301, pathFor(lang, `/countries/${slugify(country.name)}`));
    } else if (dynamic && id && !extra) {
      if (!(await hasDatabase())) {
        // Can't check without the database: serve the shell and let the app decide.
        return send(200, plainPage(urlPath, lang), 'no-store');
      }
      let key;
      try {
        key = decodeURIComponent(id);
      } catch {
        key = null; // malformed escape: not a real page
      }
      const page = key && (await dynamic(key, lang));
      if (page) return send(200, page, page.noindex ? 'public, max-age=0, s-maxage=60' : SHORT);
    }

    return send(404, notFoundPage(urlPath, lang), 'public, max-age=0, s-maxage=60');
  });
  return router;
};

module.exports.setTemplate = router.setTemplate;
