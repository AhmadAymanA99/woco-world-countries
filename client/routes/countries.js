const express = require('express');
const Country = require('../models/Country');
const { localizeCountry, matchArabicSearch } = require('../utils/localizeCountry');
const { escapeRegex, intParam } = require('../utils/helpers');
const { slugify } = require('../utils/slug');

const router = express.Router();

const LIST_FIELDS = 'name code continent flag capital population.total gdp.total';

function sortOptionsFor(sortBy, sortOrder) {
  const dir = sortOrder === 'desc' ? -1 : 1;
  switch (sortBy) {
    case 'continent':
      return { continent: dir, name: 1 };
    case 'population':
      return { 'population.total': dir };
    case 'gdp':
      return { 'gdp.total': dir };
    default:
      return { name: dir };
  }
}

/** Mongo filter matching a free-text search in English or Arabic. Returns null if the term is invalid. */
function searchFilter(term) {
  const q = String(term || '').trim();
  if (!q || q.length > 100) return null;
  const rx = { $regex: escapeRegex(q), $options: 'i' };
  const or = [{ name: rx }, { capital: rx }, { code: rx }];
  const { names, capitals } = matchArabicSearch(q);
  if (names.length) or.push({ name: { $in: names } });
  if (capitals.length) or.push({ capital: { $in: capitals } });
  return { $or: or };
}

const localizeAll = (docs, lang) => docs.map((c) => localizeCountry(c, lang));

// List countries: ?continent=&sortBy=name|population|gdp|continent&sortOrder=&search=&limit=
router.get('/', async (req, res) => {
  const { continent, sortBy = 'name', sortOrder = 'asc', search } = req.query;
  const query = {};
  if (continent && continent !== 'all') query.continent = String(continent);
  if (search) {
    const filter = searchFilter(search);
    if (!filter) return res.status(400).json({ message: req.t('validation.invalidSearch') });
    Object.assign(query, filter);
  }
  const limit = intParam(req.query.limit, { def: 0, min: 0, max: 500 });

  const countries = await Country.find(query)
    .select(LIST_FIELDS)
    .sort(sortOptionsFor(sortBy, sortOrder))
    .limit(limit)
    .lean();

  res.json({ countries: localizeAll(countries, req.language), total: countries.length });
});

router.get('/meta/continents', async (req, res) => {
  const continents = await Country.distinct('continent');
  res.json(continents.sort());
});

router.get('/continent/:continent', async (req, res) => {
  const { continent } = req.params;
  const { sortBy = 'name', sortOrder = 'asc' } = req.query;
  const countries = await Country.find({ continent })
    .select(LIST_FIELDS)
    .sort(sortOptionsFor(sortBy === 'continent' ? 'name' : sortBy, sortOrder))
    .lean();
  res.json({ countries: localizeAll(countries, req.language), total: countries.length, continent });
});

router.get('/search/:query', async (req, res) => {
  const { query } = req.params;
  const filter = searchFilter(query);
  if (!filter) return res.status(400).json({ message: req.t('validation.invalidSearch') });
  const countries = await Country.find(filter)
    .select(LIST_FIELDS)
    .limit(intParam(req.query.limit, { def: 20, max: 50 }))
    .sort({ name: 1 })
    .lean();
  res.json({ countries: localizeAll(countries, req.language), total: countries.length, query });
});

router.post('/compare', async (req, res) => {
  const { countryIds } = req.body || {};
  if (!Array.isArray(countryIds) || countryIds.length < 2 || countryIds.length > 4) {
    return res.status(400).json({ message: req.t('countries.compareIdsRequired') });
  }
  const countries = await Country.find({ _id: { $in: countryIds } }).lean();
  if (countries.length !== countryIds.length) {
    return res.status(404).json({ message: req.t('countries.someCountriesNotFound') });
  }
  // Keep the order the client asked for.
  const byId = new Map(countries.map((c) => [String(c._id), c]));
  res.json(countryIds.map((id) => localizeCountry(byId.get(String(id)), req.language)));
});

// slug -> _id, built from the country names on first use. Countries rarely change, so a miss
// triggers one rebuild (e.g. after a reseed) before answering 404.
let slugIndex = null;
async function idForSlug(slug) {
  const build = async () => {
    const docs = await Country.find({}, 'name').lean();
    slugIndex = new Map(docs.map((d) => [slugify(d.name), d._id]));
  };
  if (!slugIndex) await build();
  if (!slugIndex.has(slug)) await build();
  return slugIndex.get(slug);
}

// Single country by Mongo ID, URL slug, ISO code or exact name. Keep this last: it matches any path segment.
router.get('/:identifier', async (req, res) => {
  const { identifier } = req.params;
  let country;
  if (/^[0-9a-fA-F]{24}$/.test(identifier)) {
    country = await Country.findById(identifier).lean();
  } else {
    const bySlug = /^[a-z0-9-]+$/.test(identifier) && identifier.length > 2 ? await idForSlug(identifier) : null;
    country = bySlug
      ? await Country.findById(bySlug).lean()
      : await Country.findOne({
          $or: [{ code: identifier.toUpperCase() }, { name: { $regex: `^${escapeRegex(identifier)}$`, $options: 'i' } }],
        }).lean();
  }

  if (!country) return res.status(404).json({ message: req.t('countries.notFound') });
  res.json(localizeCountry(country, req.language));
});

module.exports = router;
module.exports.searchFilter = searchFilter;
