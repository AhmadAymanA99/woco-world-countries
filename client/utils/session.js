// Sign-in cookies.
//
// - woco_access: a 15-minute JWT, httpOnly, sent to /api only.
// - woco_refresh: a random token for /api/auth/refresh, httpOnly, sent only
//   there. Stored hashed in Session; each use replaces it with a new one.
// - woco_csrf: readable by the app, which copies it into the X-CSRF-Token
//   header on every change request (double-submit). It also tells the app a
//   session exists, since it can't see the other two.
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const Session = require('../models/Session');

const ACCESS_COOKIE = 'woco_access';
const REFRESH_COOKIE = 'woco_refresh';
const CSRF_COOKIE = 'woco_csrf';
const CSRF_HEADER = 'x-csrf-token';

const ACCESS_TTL_MS = 15 * 60 * 1000;
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
// Two tabs can refresh with the same token at once; the slower one gets a
// fresh access cookie instead of being treated as a stolen token.
const REUSE_GRACE_MS = 60 * 1000;

const randomToken = () => crypto.randomBytes(32).toString('base64url');
const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

function readCookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const at = part.indexOf('=');
    if (at < 0) continue;
    const name = part.slice(0, at).trim();
    if (!name || name in out) continue;
    try {
      out[name] = decodeURIComponent(part.slice(at + 1).trim());
    } catch {
      out[name] = part.slice(at + 1).trim();
    }
  }
  return out;
}

const cookieBase = (req) => ({ secure: req.secure, sameSite: 'lax' });
const accessOptions = (req) => ({ ...cookieBase(req), httpOnly: true, path: '/api', maxAge: ACCESS_TTL_MS });
const refreshOptions = (req) => ({ ...cookieBase(req), httpOnly: true, sameSite: 'strict', path: '/api/auth', maxAge: SESSION_TTL_MS });
const csrfOptions = (req) => ({ ...cookieBase(req), httpOnly: false, path: '/', maxAge: SESSION_TTL_MS });

const signAccess = (userId) => jwt.sign({ userId: String(userId) }, process.env.JWT_SECRET, { expiresIn: Math.floor(ACCESS_TTL_MS / 1000) });

const setAccessCookie = (req, res, userId) => res.cookie(ACCESS_COOKIE, signAccess(userId), accessOptions(req));

async function saveRefreshToken(userId, family) {
  const token = randomToken();
  await Session.create({ user: userId, family, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + SESSION_TTL_MS) });
  return token;
}

/** Start a session after sign-in or sign-up: sets all three cookies. */
async function startSession(req, res, user) {
  const refresh = await saveRefreshToken(user._id, randomToken());
  setAccessCookie(req, res, user._id);
  res.cookie(REFRESH_COOKIE, refresh, refreshOptions(req));
  res.cookie(CSRF_COOKIE, randomToken(), csrfOptions(req));
}

// Express 5's clearCookie drops maxAge itself; the path must match to clear.
function clearCookies(req, res) {
  res.clearCookie(ACCESS_COOKIE, accessOptions(req));
  res.clearCookie(REFRESH_COOKIE, refreshOptions(req));
  res.clearCookie(CSRF_COOKIE, csrfOptions(req));
}

/**
 * Exchange the refresh cookie for new cookies.
 * Resolves to the session's user id, or null when the session is gone, in
 * which case the cookies are cleared. A token used twice (outside the grace
 * period) ends its whole family: someone else may hold a copy.
 */
async function refreshSession(req, res) {
  const token = readCookies(req)[REFRESH_COOKIE];
  const session = token ? await Session.findOne({ tokenHash: hashToken(token) }) : null;
  if (!session || session.expiresAt <= new Date()) {
    clearCookies(req, res);
    return null;
  }
  if (session.replacedAt) {
    if (Date.now() - session.replacedAt.getTime() <= REUSE_GRACE_MS) {
      setAccessCookie(req, res, session.user);
      return session.user;
    }
    await Session.deleteMany({ family: session.family });
    clearCookies(req, res);
    return null;
  }
  // Claim the token atomically so two simultaneous refreshes can't both rotate it.
  const claimed = await Session.findOneAndUpdate(
    { _id: session._id, replacedAt: null },
    { $set: { replacedAt: new Date() } }
  );
  if (!claimed) {
    setAccessCookie(req, res, session.user);
    return session.user;
  }
  const next = await saveRefreshToken(session.user, session.family);
  setAccessCookie(req, res, session.user);
  res.cookie(REFRESH_COOKIE, next, refreshOptions(req));
  const csrf = readCookies(req)[CSRF_COOKIE] || randomToken();
  res.cookie(CSRF_COOKIE, csrf, csrfOptions(req));
  return session.user;
}

/** Sign out this device: forget its session family and clear the cookies. */
async function endSession(req, res) {
  const token = readCookies(req)[REFRESH_COOKIE];
  if (token) {
    const session = await Session.findOne({ tokenHash: hashToken(token) });
    if (session) await Session.deleteMany({ family: session.family });
  }
  clearCookies(req, res);
}

/** Sign out every device, e.g. when the account is deleted. */
const endAllSessions = (userId) => Session.deleteMany({ user: userId });

const UNSAFE = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

const sameValue = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

/**
 * CSRF protection for /api:
 * - a change request from a browser page on another site is refused (Origin);
 * - a change request that carries sign-in cookies must echo the CSRF cookie
 *   in the X-CSRF-Token header, which only this site's pages can read.
 */
const csrfProtection = (allowedOrigins) => (req, res, next) => {
  if (!UNSAFE.has(req.method)) return next();
  const refuse = () => res.status(403).json({ message: req.t('middleware.csrfFailed') });

  const origin = req.get('origin');
  if (origin && !allowedOrigins.has(origin)) {
    let host = null;
    try {
      host = new URL(origin).host;
    } catch {
      // malformed or "null" Origin: refused below
    }
    if (host !== req.get('host')) return refuse();
  }

  const cookies = readCookies(req);
  if (cookies[ACCESS_COOKIE] || cookies[REFRESH_COOKIE]) {
    const sent = req.get(CSRF_HEADER);
    if (!sent || !cookies[CSRF_COOKIE] || !sameValue(sent, cookies[CSRF_COOKIE])) return refuse();
  }
  next();
};

module.exports = {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  CSRF_COOKIE,
  ACCESS_TTL_MS,
  SESSION_TTL_MS,
  REUSE_GRACE_MS,
  readCookies,
  startSession,
  refreshSession,
  endSession,
  endAllSessions,
  clearCookies,
  csrfProtection,
};
