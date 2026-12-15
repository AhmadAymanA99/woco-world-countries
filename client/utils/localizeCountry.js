const { slugify } = require('./slug');
const fs = require('fs');
const path = require('path');

let arabicData = null;

function loadArabicData() {
  if (arabicData) return arabicData;
  try {
    arabicData = JSON.parse(
      fs.readFileSync(path.join(__dirname, '..', 'data', 'ar', 'countries.json'), 'utf8')
    );
  } catch {
    arabicData = {};
  }
  return arabicData;
}

// English → Arabic lookups for country fields (data/ar/terms.json). Values the
// tables don't cover are shown as stored.
const terms = require('../data/ar/terms.json');
const {
  continents: continentMap,
  climates: climateMap,
  governments: governmentMap,
  religions: religionMap,
  traditionCategories: traditionCategoryMap,
  attractionCategories: attractionCategoryMap,
  languages: languageMap,
  currencies: currencyMap,
  timezones: timezoneMap,
  borders: borderCodeMap, // ISO 3166 alpha-3 code → Arabic name
  capitals: capitalMap,
} = terms;

function localizeCountry(country, lang) {
  const localized = country.toObject ? country.toObject() : { ...country };
  // Stable URL slug from the English name, set before any renaming or translation.
  if (country.name) localized.slug = slugify(country.name);

  if (country.name === 'Israel') {
    localized.name = lang === 'ar' ? 'إسرائيل (النظام القمعي)' : 'Israel (oppressive regime)';
  }

  if (lang !== 'ar') return localized;

  const countryJson = loadArabicData();
  const countryName = country.name;

  const localizeArray = (arr, map) => {
    if (!arr || !Array.isArray(arr)) return arr;
    return arr.map(item => map[item] || item);
  };

  localized.name = countryJson[countryName] || countryName;
  if (localized.name === 'إسرائيل' || localized.name === 'Israel') {
    localized.name = 'إسرائيل (النظام القمعي)';
  }
  localized.capital = capitalMap[country.capital] || country.capital;
  localized.continent = continentMap[country.continent] || country.continent;
  localized.currency = currencyMap[country.currency] || country.currency;
  localized.languages = localizeArray(country.languages, languageMap);
  localized.climate = climateMap[country.climate] || country.climate;
  localized.government = governmentMap[country.government] || country.government;
  localized.timezone = localizeArray(country.timezone, timezoneMap);

  if (country.independence) {
    try {
      const date = new Date(country.independence);
      if (!isNaN(date.getTime())) {
        localized.independence = date.toLocaleDateString('ar-SA', {
          year: 'numeric', month: 'long', day: 'numeric'
        });
      }
    } catch { /* unparseable date: keep original */ }
  }

  if (country.nationalDay) {
    try {
      const date = new Date(country.nationalDay);
      if (!isNaN(date.getTime())) {
        localized.nationalDay = date.toLocaleDateString('ar-SA', {
          month: 'long', day: 'numeric'
        });
      }
    } catch { /* unparseable date: keep original */ }
  }

  if (country.geographicLocation?.borders && Array.isArray(country.geographicLocation.borders)) {
    localized.geographicLocation = {
      ...(localized.geographicLocation || {}),
      borders: country.geographicLocation.borders.map(b => borderCodeMap[b] || b),
    };
  }

  if (country.religions && Array.isArray(country.religions)) {
    localized.religions = country.religions.map(r => ({
      ...r.toObject ? r.toObject() : r,
      name: religionMap[r.name] || r.name,
    }));
  }

  if (country.traditions && Array.isArray(country.traditions)) {
    localized.traditions = country.traditions.map(t => ({
      ...t.toObject ? t.toObject() : t,
      category: traditionCategoryMap[t.category] || t.category,
    }));
  }

  // Attractions are stored in English only; just the category is translated.
  if (country.touristAttractions && Array.isArray(country.touristAttractions)) {
    localized.touristAttractions = country.touristAttractions.map(a => {
      const attraction = a.toObject ? a.toObject() : a;
      return {
        ...attraction,
        category: attractionCategoryMap[attraction.category] || attraction.category,
      };
    });
  }

  return localized;
}

// Normalize Arabic text for loose matching: drop diacritics/tatweel, unify alef/yaa/taa marbuta.
function normalizeArabic(str) {
  return String(str)
    .replace(/[ً-ْـ]/g, '')
    .replace(/[إأآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .trim();
}

const ARABIC_RE = /[؀-ۿ]/;

// Given an Arabic search term, return the English country names and capitals it matches,
// so callers can query the (English) database or seed data.
function matchArabicSearch(term) {
  if (!ARABIC_RE.test(term)) return { names: [], capitals: [] };
  const q = normalizeArabic(term);
  const names = Object.entries(loadArabicData())
    .filter(([, ar]) => typeof ar === 'string' && normalizeArabic(ar).includes(q))
    .map(([en]) => en);
  const capitals = Object.entries(capitalMap)
    .filter(([, ar]) => normalizeArabic(ar).includes(q))
    .map(([en]) => en);
  return { names, capitals };
}

module.exports = { localizeCountry, matchArabicSearch };
