// Read-only countries API served from seed data (used on Vercel when no MongoDB is configured).
const express = require('express');
const { allCountries } = require('../seed');
const { localizeCountry, matchArabicSearch } = require('../utils/localizeCountry');
const { intParam } = require('../utils/helpers');
const { slugify } = require('../utils/slug');

const router = express.Router();

const LIST_FIELDS = ['_id', 'name', 'code', 'continent', 'flag', 'capital', 'population', 'gdp'];
const listView = (c) => {
  const out = {};
  for (const f of LIST_FIELDS) if (c[f] !== undefined) out[f] = c[f];
  out.population = { total: c.population?.total };
  out.gdp = { total: c.gdp?.total };
  return out;
};

function sortCountries(arr, sortBy, sortOrder) {
  const dir = sortOrder === 'desc' ? -1 : 1;
  const byName = (a, b) => a.name.localeCompare(b.name);
  const cmp = {
    population: (a, b) => dir * ((a.population?.total || 0) - (b.population?.total || 0)),
    gdp: (a, b) => dir * ((a.gdp?.total || 0) - (b.gdp?.total || 0)),
    continent: (a, b) => dir * (a.continent || '').localeCompare(b.continent || '') || byName(a, b),
  }[sortBy] || ((a, b) => dir * byName(a, b));
  return [...arr].sort(cmp);
}

function matches(term) {
  const q = String(term || '').trim().toLowerCase();
  if (!q || q.length > 100) return null;
  const { names, capitals } = matchArabicSearch(q);
  return (c) =>
    c.name.toLowerCase().includes(q) ||
    c.code.toLowerCase().includes(q) ||
    (c.capital || '').toLowerCase().includes(q) ||
    names.includes(c.name) ||
    capitals.includes(c.capital);
}

router.get('/', (req, res) => {
  let list = allCountries;
  if (req.query.continent && req.query.continent !== 'all') list = list.filter((c) => c.continent === req.query.continent);
  if (req.query.search) {
    const fn = matches(req.query.search);
    if (!fn) return res.status(400).json({ message: req.t('validation.invalidSearch') });
    list = list.filter(fn);
  }
  list = sortCountries(list, req.query.sortBy, req.query.sortOrder);
  const limit = intParam(req.query.limit, { def: 0, min: 0, max: 500 });
  if (limit) list = list.slice(0, limit);
  const countries = list.map((c) => localizeCountry(listView(c), req.language));
  res.json({ countries, total: countries.length });
});

router.get('/meta/continents', (req, res) => {
  res.json([...new Set(allCountries.map((c) => c.continent).filter(Boolean))].sort());
});

router.get('/continent/:continent', (req, res) => {
  const list = sortCountries(
    allCountries.filter((c) => c.continent === req.params.continent),
    req.query.sortBy,
    req.query.sortOrder
  );
  const countries = list.map((c) => localizeCountry(listView(c), req.language));
  res.json({ countries, total: countries.length, continent: req.params.continent });
});

router.get('/search/:query', (req, res) => {
  const fn = matches(req.params.query);
  if (!fn) return res.status(400).json({ message: req.t('validation.invalidSearch') });
  const found = allCountries.filter(fn).slice(0, intParam(req.query.limit, { def: 20, max: 50 }));
  res.json({
    countries: found.map((c) => localizeCountry(listView(c), req.language)),
    total: found.length,
    query: req.params.query,
  });
});

router.post('/compare', (req, res) => {
  const ids = (req.body?.countryIds || []).map(String);
  if (ids.length < 2 || ids.length > 4) {
    return res.status(400).json({ message: req.t('countries.compareIdsRequired') });
  }
  const found = ids.map((id) => allCountries.find((c) => String(c._id) === id)).filter(Boolean);
  if (found.length !== ids.length) return res.status(404).json({ message: req.t('countries.someCountriesNotFound') });
  res.json(found.map((c) => localizeCountry({ ...c }, req.language)));
});

router.get('/:identifier', (req, res) => {
  const id = req.params.identifier;
  const country = allCountries.find(
    (c) => String(c._id) === id || slugify(c.name) === id || c.code === id.toUpperCase() || c.name.toLowerCase() === id.toLowerCase()
  );
  if (!country) return res.status(404).json({ message: req.t('countries.notFound') });
  res.json(localizeCountry({ ...country }, req.language));
});

module.exports = router;
