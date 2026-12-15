const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { ACCESS_COOKIE, readCookies } = require('../utils/session');

// The short-lived access token from the httpOnly cookie (see utils/session.js).
const readToken = (req) => readCookies(req)[ACCESS_COOKIE] || null;

async function resolveUser(token) {
  const decoded = jwt.verify(token, process.env.JWT_SECRET);
  return User.findById(decoded.userId).select('-password');
}

/** Require a valid token; sets req.user. */
const auth = async (req, res, next) => {
  const token = readToken(req);
  if (!token) {
    return res.status(401).json({ message: req.t('middleware.noToken') });
  }
  try {
    const user = await resolveUser(token);
    if (!user || user.isActive === false) {
      return res.status(401).json({ message: req.t('middleware.tokenInvalid') });
    }
    req.user = user;
    next();
  } catch {
    res.status(401).json({ message: req.t('middleware.tokenInvalid') });
  }
};

/** Attach req.user when a valid token is present, but never reject the request. */
auth.optional = async (req, res, next) => {
  const token = readToken(req);
  if (token) {
    try {
      const user = await resolveUser(token);
      if (user && user.isActive !== false) req.user = user;
    } catch {
      // invalid/expired token: treat as anonymous
    }
  }
  next();
};

/** Must run after `auth`. */
auth.admin = (req, res, next) => {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ message: req.t('middleware.adminOnly') });
  }
  next();
};

module.exports = auth;
