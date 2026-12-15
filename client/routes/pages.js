// HTML for app pages that aren't prerendered (vercel.json sends them here):
//   - stories, profiles and collections get their own title, description and preview image,
//     so shared links show a proper card and search engines read real content;
//   - signed-in-only pages get the plain app shell, kept out of search results;
//   - anything that doesn't exist answers 404 (the app then shows its "not found" page);
//   - old country links by database ID redirect to the slug address.
// The React app boots on top of every page as usual.
const fs = require('fs');
const path = require('path');
const express = require('express');
const mongoose = require('mongoose');
const { SITE, esc, clip, renderPage, breadcrumb, shell } = require('../utils/pageHtml');
const { slugify } = require('../utils/slug');

const router = express.Router();

const DEFAULT_DESCRIPTION =
  'Discover detailed information about every country in the world. Track your travels, explore cultures, learn about population, GDP, landmarks, and traditions.';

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

// --- Page data -----------------------------------------------------------------
const flagLarge = (flag) => (flag || '').replace('/w320/', '/w640/');
const fullName = (u) => [u.firstName, u.lastName].filter(Boolean).join(' ') || u.username;

async function storyPage(id) {
  if (!mongoose.isValidObjectId(id)) return null;
  const Story = require('../models/Story');
  const story = await Story.findOne({ _id: id, visibility: 'public', isPublished: true })
    .select('title excerpt coverImage author country createdAt updatedAt')
    .populate('author', 'username firstName lastName')
    .populate('country', 'name flag')
    .lean();
  if (!story) return null;

  const urlPath = `/stories/${story._id}`;
  const author = story.author ? fullName(story.author) : '';
  const place = story.country?.name;
  const description = clip(story.excerpt) || (place ? `A travel story from ${place} on WoCo.` : DEFAULT_DESCRIPTION);
  const image = story.coverImage || flagLarge(story.country?.flag) || undefined;
  return {
    urlPath,
    title: `${story.title} | WoCo travel stories`,
    description,
    image,
    type: 'article',
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline: clip(story.title, 110),
        description,
        url: `${SITE}${urlPath}`,
        ...(image && { image }),
        datePublished: story.createdAt,
        dateModified: story.updatedAt || story.createdAt,
        ...(author && { author: { '@type': 'Person', name: author, url: `${SITE}/u/${story.author.username}` } }),
        ...(place && { contentLocation: { '@type': 'Country', name: place } }),
      },
      breadcrumb([['Home', '/'], ['Stories', '/stories'], [story.title, urlPath]]),
    ],
    body: shell(`
    <p class="text-sm text-gray-500"><a href="/stories" class="text-primary-600">Travel stories</a>${place ? ` › ${esc(place)}` : ''}</p>
    <h1 class="mt-6 text-5xl text-gray-900">${esc(story.title)}</h1>
    ${author ? `<p class="mt-3 text-gray-600">by <a href="/u/${esc(story.author.username)}">${esc(author)}</a></p>` : ''}
    <p class="mt-6 max-w-2xl text-lg text-gray-600">${esc(story.excerpt)}</p>`),
  };
}

async function profilePage(username) {
  const User = require('../models/User');
  const user = await User.findOne({ username: String(username), isActive: { $ne: false } })
    .select('username firstName lastName avatar bio location profileVisibility visitedCountries.country')
    .lean();
  if (!user) return null;

  const urlPath = `/u/${user.username}`;
  // Private and followers-only profiles exist, but say nothing about the person and stay unindexed.
  if (user.profileVisibility && user.profileVisibility !== 'public') {
    return { urlPath, title: `@${user.username} | WoCo`, description: DEFAULT_DESCRIPTION, noindex: true };
  }

  const name = fullName(user);
  const visited = user.visitedCountries?.length || 0;
  const summary = `${name} has visited ${visited} ${visited === 1 ? 'country' : 'countries'}${user.location ? ` and lives in ${user.location}` : ''}. See their travels on WoCo.`;
  const description = clip(user.bio) || summary;
  return {
    urlPath,
    title: `${name} (@${user.username}) | WoCo`,
    description,
    image: user.avatar && /^https:\/\//.test(user.avatar) ? user.avatar : undefined,
    type: 'profile',
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'ProfilePage',
        url: `${SITE}${urlPath}`,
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

async function collectionPage(id) {
  if (!mongoose.isValidObjectId(id)) return null;
  const Collection = require('../models/Collection');
  const collection = await Collection.findOne({ _id: id, visibility: 'public' })
    .select('name description countries user')
    .populate('countries', 'name flag')
    .populate('user', 'username firstName lastName')
    .lean();
  if (!collection) return null;

  const urlPath = `/collections/${collection._id}`;
  const countries = (collection.countries || []).filter(Boolean);
  const names = countries.map((c) => c.name);
  const listed = names.length > 5 ? `${names.slice(0, 5).join(', ')} and ${names.length - 5} more` : names.join(', ');
  const description =
    clip(collection.description) ||
    (names.length ? `${names.length} ${names.length === 1 ? 'country' : 'countries'}: ${listed}.` : 'A country collection on WoCo.');
  return {
    urlPath,
    title: `${collection.name} | WoCo collections`,
    description,
    image: flagLarge(countries[0]?.flag) || undefined,
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        name: collection.name,
        url: `${SITE}${urlPath}`,
        numberOfItems: countries.length,
        itemListElement: countries.slice(0, 100).map((c, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          name: c.name,
          url: `${SITE}/countries/${slugify(c.name)}`,
        })),
      },
      breadcrumb([['Home', '/'], ['Collections', '/collections'], [collection.name, urlPath]]),
    ],
    body: shell(`
    <p class="text-sm text-gray-500"><a href="/collections" class="text-primary-600">Collections</a></p>
    <h1 class="mt-6 text-5xl text-gray-900">${esc(collection.name)}</h1>
    ${collection.user ? `<p class="mt-3 text-gray-600">by <a href="/u/${esc(collection.user.username)}">${esc(fullName(collection.user))}</a></p>` : ''}
    <p class="mt-6 max-w-2xl text-lg text-gray-600">${esc(description)}</p>
    ${names.length ? `<ul class="mt-6 list-disc ps-5 text-gray-700">${countries.slice(0, 50).map((c) => `<li><a href="/countries/${slugify(c.name)}">${esc(c.name)}</a></li>`).join('')}</ul>` : ''}`),
  };
}

const notFoundPage = (urlPath) => ({
  urlPath,
  title: 'Page not found | WoCo',
  description: "This page doesn't exist. Explore all 196 countries of the world on WoCo.",
  noindex: true,
});

// --- Handler -------------------------------------------------------------------
/**
 * @param {object} options.hasDatabase async () => boolean: connects to the database if needed.
 */
module.exports = ({ hasDatabase }) => {
  router.get(/^\/(?!api\/).*/, async (req, res, next) => {
    // Only page requests; a trailing slash is the same page.
    const urlPath = req.path.length > 1 ? req.path.replace(/\/+$/, '') : req.path;
    if (/\.\w+$/.test(urlPath)) return next(); // a missing file, not a page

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
      return send(200, { urlPath, title: 'WoCo - World Countries', description: DEFAULT_DESCRIPTION, noindex: true }, 'public, max-age=0, s-maxage=3600');
    }

    const [, section, id, extra] = urlPath.split('/');
    const dynamic = { stories: storyPage, u: profilePage, collections: collectionPage }[section];

    if (section === 'countries' && id && !extra) {
      // Country pages are prerendered by slug, so only old ID links and unknown names reach here.
      if (mongoose.isValidObjectId(id) && (await hasDatabase())) {
        const country = await require('../models/Country').findById(id).select('name').lean();
        if (country) return res.redirect(301, `/countries/${slugify(country.name)}`);
      } else if (mongoose.isValidObjectId(id)) {
        const { allCountries } = require('../seed');
        const country = allCountries.find((c) => String(c._id) === id);
        if (country) return res.redirect(301, `/countries/${slugify(country.name)}`);
      }
    } else if (dynamic && id && !extra) {
      if (!(await hasDatabase())) {
        // Can't check without the database: serve the shell and let the app decide.
        return send(200, { urlPath, title: 'WoCo - World Countries', description: DEFAULT_DESCRIPTION, noindex: true }, 'no-store');
      }
      let key;
      try {
        key = decodeURIComponent(id);
      } catch {
        key = null; // malformed escape: not a real page
      }
      const page = key && (await dynamic(key));
      if (page) return send(200, page, page.noindex ? 'public, max-age=0, s-maxage=60' : SHORT);
    }

    return send(404, notFoundPage(urlPath), 'public, max-age=0, s-maxage=60');
  });
  return router;
};
module.exports.setTemplate = router.setTemplate;
