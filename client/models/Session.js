const mongoose = require('mongoose');

// One refresh token. Each refresh replaces the token with a new one in the
// same family; a family is one sign-in on one device.
const sessionSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  family: { type: String, required: true, index: true },
  // SHA-256 of the token; the token itself is only ever in the browser's cookie.
  tokenHash: { type: String, required: true, unique: true },
  // Set when this token was exchanged for a new one.
  replacedAt: { type: Date, default: null },
  // MongoDB deletes the session once this passes.
  expiresAt: { type: Date, required: true },
}, { timestamps: true });

sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('Session', sessionSchema);
