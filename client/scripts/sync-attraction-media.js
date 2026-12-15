// Usage: node scripts/sync-attraction-media.js [--apply]
// Copies attraction coordinates and photos from seed.js into the database named by
// MONGODB_URI (config.env), for databases seeded before seed.js had them.
//
// Attractions are matched by country and attraction id, which a database seeded from
// seed.js shares with it. Only empty fields are filled: an attraction that already has
// coordinates or photos (e.g. set on /admin/attractions) keeps them.
// Without --apply it only lists what it would change.
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', 'config.env'), quiet: true });
const mongoose = require('mongoose');
const Country = require('../models/Country');
const { allCountries } = require('../seed');

const hasCoords = (a) => a?.coordinates?.latitude != null && a?.coordinates?.longitude != null;

async function main() {
  const apply = process.argv.includes('--apply');
  if (!process.env.MONGODB_URI) {
    console.error('MONGODB_URI is not set (config.env).');
    process.exit(1);
  }
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 });

  let coords = 0, photos = 0, missing = 0;
  for (const seedCountry of allCountries) {
    const wanted = (seedCountry.touristAttractions || []).filter((a) => hasCoords(a) || a.images?.length);
    if (!wanted.length) continue;
    const country = await Country.findById(seedCountry._id).select('name touristAttractions').lean();
    for (const seedAttraction of wanted) {
      const current = country?.touristAttractions?.find((a) => String(a._id) === String(seedAttraction._id));
      if (!current) {
        missing++;
        continue;
      }
      const set = {};
      if (hasCoords(seedAttraction) && !hasCoords(current)) set['touristAttractions.$.coordinates'] = seedAttraction.coordinates;
      if (seedAttraction.images?.length && !current.images?.length && !current.imageUrl) set['touristAttractions.$.images'] = seedAttraction.images;
      if (!Object.keys(set).length) continue;
      if (set['touristAttractions.$.coordinates']) coords++;
      if (set['touristAttractions.$.images']) photos++;
      console.log(`${apply ? 'update' : 'would update'}: ${country.name} / ${current.name}: ${Object.keys(set).map((k) => k.split('.').pop()).join(', ')}`);
      if (apply) {
        await Country.updateOne({ _id: seedCountry._id, 'touristAttractions._id': seedAttraction._id }, { $set: set });
      }
    }
  }
  console.log(`${apply ? 'Updated' : 'Would update'}: coordinates on ${coords} attractions, photos on ${photos}.`
    + (missing ? ` ${missing} seed attractions are not in this database (skipped).` : '')
    + (apply ? '' : ' Run with --apply to write.'));
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
