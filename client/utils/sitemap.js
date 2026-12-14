// /sitemap.xml: public pages, every country, and public stories and collections from the DB.
const mongoose = require('mongoose');
const { allCountries } = require('../seed');
const { slugify } = require('./slug');

const SITE = (process.env.SITE_URL || process.env.VITE_APP_URL || 'https://woco-world-countries.vercel.app').replace(/\/$/, '');
const STATIC = [
  ['/', 'weekly', '1.0'],
  ['/countries', 'weekly', '0.9'],
  ['/stories', 'daily', '0.8'],
  ['/collections', 'weekly', '0.6'],
  ['/community', 'daily', '0.6'],
  ['/compare', 'monthly', '0.5'],
];

const xmlEscape = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const entry = (loc, { lastmod, changefreq, priority } = {}) =>
  `  <url><loc>${xmlEscape(SITE + loc)}</loc>${lastmod ? `<lastmod>${new Date(lastmod).toISOString().slice(0, 10)}</lastmod>` : ''}${changefreq ? `<changefreq>${changefreq}</changefreq>` : ''}${priority ? `<priority>${priority}</priority>` : ''}</url>`;

async function buildSitemap({ withDatabase }) {
  const urls = STATIC.map(([p, changefreq, priority]) => entry(p, { changefreq, priority }));
  for (const c of allCountries) {
    urls.push(entry(`/countries/${slugify(c.name)}`, { changefreq: 'monthly', priority: '0.8' }));
  }
  if (withDatabase && mongoose.connection.readyState === 1) {
    const Story = require('../models/Story');
    const Collection = require('../models/Collection');
    const [stories, collections] = await Promise.all([
      Story.find({ visibility: 'public', isPublished: true }).select('_id updatedAt').sort({ updatedAt: -1 }).limit(10000).lean(),
      Collection.find({ visibility: 'public' }).select('_id updatedAt').sort({ updatedAt: -1 }).limit(10000).lean(),
    ]);
    for (const s of stories) urls.push(entry(`/stories/${s._id}`, { lastmod: s.updatedAt, changefreq: 'weekly', priority: '0.6' }));
    for (const c of collections) urls.push(entry(`/collections/${c._id}`, { lastmod: c.updatedAt, changefreq: 'weekly', priority: '0.4' }));
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

module.exports = { buildSitemap };
