// Usage: node scripts/make-admin.js <email> [--revoke]
// Grants (or revokes) the admin role, which is required to manage tourist attractions.
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', 'config.env'), quiet: true });
const mongoose = require('mongoose');
const User = require('../models/User');

async function main() {
  const [email, flag] = process.argv.slice(2);
  if (!email) {
    console.error('Usage: node scripts/make-admin.js <email> [--revoke]');
    process.exit(1);
  }
  if (!process.env.MONGODB_URI) {
    console.error('MONGODB_URI is not set (config.env).');
    process.exit(1);
  }
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
  const role = flag === '--revoke' ? 'user' : 'admin';
  const user = await User.findOneAndUpdate({ email: email.trim().toLowerCase() }, { role }, { returnDocument: 'after' });
  if (!user) {
    console.error(`No user with email ${email}`);
    process.exitCode = 1;
  } else {
    console.log(`${user.email} is now: ${user.role}`);
  }
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
