// Usage: node scripts/export-seed.js [output file]
// Writes the countries in the database (MONGODB_URI in config.env) to seed.js,
// the data a new, empty database is filled from (see seedIfEmpty in server.js).
// Run it after changing countries through the app, e.g. on /admin/attractions,
// so fresh installs and the tests get the same data. It only reads the database.
//
// Each country keeps its _id: visits, wishlists and collections point at
// countries by id, so the ids must not change between installs.
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', 'config.env'), quiet: true });
const mongoose = require('mongoose');

async function main() {
  const out = path.resolve(process.argv[2] || path.join(__dirname, '..', 'seed.js'));
  if (!process.env.MONGODB_URI) {
    console.error('MONGODB_URI is not set (config.env).');
    process.exit(1);
  }
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
  // Read straight from the collection so every stored field is kept as is.
  const countries = await mongoose.connection.db.collection('countries').find({}).toArray();
  await mongoose.disconnect();
  if (countries.length === 0) {
    console.error('The countries collection is empty; nothing written.');
    process.exit(1);
  }
  const content = '// Auto-generated seed data - do not edit manually\n'
    + `const allCountries = ${JSON.stringify(countries, null, 2)};\n`
    + 'module.exports = { allCountries };\n';
  fs.writeFileSync(out, content);
  console.log(`Wrote ${countries.length} countries to ${path.relative(process.cwd(), out) || out}`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
