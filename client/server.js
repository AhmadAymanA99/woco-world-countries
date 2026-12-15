// Log unhandled rejections (e.g. i18n async init) instead of crashing the process.
process.on('unhandledRejection', (reason) => {
  console.error('Unhandled Rejection (caught):', reason);
});

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', 'config.env'), quiet: true });

const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');

const app = express();
const PORT = process.env.PORT || 5000;
app.set('trust proxy', 1);
app.disable('x-powered-by');

// ——— SECURITY ———
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

const allowedOrigins = new Set(
  [
    'http://localhost:3000',
    'http://localhost:5173',
    'https://woco-world-countries.vercel.app',
    process.env.VERCEL_URL && `https://${process.env.VERCEL_URL}`,
    ...(process.env.CORS_ORIGINS || '').split(','),
  ]
    .map((o) => o && o.trim())
    .filter(Boolean)
);

app.use(
  cors({
    // Same-origin and non-browser requests have no Origin header.
    origin: (origin, cb) => cb(null, !origin || allowedOrigins.has(origin)),
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Accept-Language', 'X-CSRF-Token'],
  })
);

app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true, limit: '5mb' }));

// ——— I18N ———
try {
  const i18next = require('./config/i18n');
  const i18nextMiddleware = require('i18next-http-middleware');
  app.use(i18nextMiddleware.handle(i18next));
} catch (err) {
  console.error('i18n init failed:', err.message);
}
app.use((req, res, next) => {
  if (!req.t) req.t = (key) => key;
  next();
});

// ——— RATE LIMITING ———
// Note: on serverless each instance keeps its own counters, so limits are per instance.
const limitHandler = (req, res) => res.status(429).json({ message: req.t('server.tooManyRequests') });
const skipInTests = () => process.env.NODE_ENV === 'test';
app.use(
  '/api',
  rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: 'draft-8', legacyHeaders: false, handler: limitHandler, skip: skipInTests })
);
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: limitHandler,
  skip: skipInTests,
});
app.use(['/api/auth/login', '/api/auth/register'], authLimiter);

// ——— CSRF (sign-in is by cookie; see utils/session.js) ———
app.use('/api', require('./utils/session').csrfProtection(allowedOrigins));

// ——— HEALTH (no DB required) ———
app.get('/', (req, res) => {
  res.json({ message: req.t('server.apiRunning'), status: 'healthy', timestamp: new Date().toISOString() });
});
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', db: mongoose.connection.readyState === 1, timestamp: new Date().toISOString() });
});

// ——— DATA LAYER ———
// On Vercel without MONGODB_URI we serve countries from seed data only.
// Everywhere else we connect to MongoDB (falling back to in-memory MongoDB locally).
const useSeedFallback = Boolean(process.env.VERCEL) && !process.env.MONGODB_URI;

if (!useSeedFallback && !process.env.JWT_SECRET) {
  console.error('JWT_SECRET is not set. Refusing to start without it.');
  if (!process.env.VERCEL) process.exit(1);
}

let dbConnectionPromise = null;

async function seedIfEmpty() {
  const Country = require('./models/Country');
  if ((await Country.estimatedDocumentCount()) > 0) return;
  console.log('Seeding database with country data...');
  const { allCountries } = require('./seed');
  for (let i = 0; i < allCountries.length; i += 50) {
    await Country.insertMany(allCountries.slice(i, i + 50));
  }
  console.log(`Seeded ${allCountries.length} countries`);
}

async function connectDB() {
  try {
    if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is not set');
    await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
    console.log('MongoDB connected successfully (Atlas)');
  } catch (err) {
    if (process.env.VERCEL) {
      console.error('MongoDB connection failed on Vercel:', err.message);
      return false;
    }
    console.warn(`MongoDB connection failed (${err.message}); starting in-memory MongoDB...`);
    try {
      const fs = require('fs');
      const os = require('os');
      const { MongoMemoryServer } = require('mongodb-memory-server');
      // Reuse one data folder and wipe it on start, so restarts and hard kills never pile up
      // temp folders. The data is throwaway either way.
      const dbPath = path.join(os.tmpdir(), `woco-dev-mongodb-${PORT}`);
      fs.rmSync(dbPath, { recursive: true, force: true });
      fs.mkdirSync(dbPath, { recursive: true });
      const mongod = await MongoMemoryServer.create({ instance: { dbName: 'woco', dbPath, launchTimeout: 60000 } });
      await mongoose.connect(mongod.getUri());
      console.log('MongoDB connected successfully (in-memory)');
      const shutdown = (signal) => async () => {
        await mongoose.disconnect().catch(() => {});
        await mongod.stop().catch(() => {});
        process.kill(process.pid, signal);
      };
      for (const signal of ['SIGINT', 'SIGTERM', 'SIGUSR2']) process.once(signal, shutdown(signal));
    } catch (memErr) {
      console.error('Failed to start in-memory MongoDB:', memErr.message);
      return false;
    }
  }
  // Mongoose builds each model's indexes (unique usernames and emails, session
  // expiry...) in the background and drops any failure silently; say so instead.
  for (const name of mongoose.modelNames()) {
    mongoose.model(name).init().catch((err) => console.error(`Index build failed for ${name}:`, err.message));
  }
  try {
    await seedIfEmpty();
  } catch (seedErr) {
    console.error('Auto-seed failed:', seedErr.message);
  }
  return true;
}

function ensureDB() {
  if (!dbConnectionPromise) {
    dbConnectionPromise = connectDB().then((ok) => {
      if (!ok) dbConnectionPromise = null; // retry on the next request
      return ok;
    });
  }
  return dbConnectionPromise;
}

// ——— ROUTES ———
// Sitemap (vercel.json routes /sitemap.xml here). Countries always; stories and collections when the DB is up.
app.get('/sitemap.xml', async (req, res) => {
  const { buildSitemap } = require('./utils/sitemap');
  const withDatabase = !useSeedFallback && (mongoose.connection.readyState === 1 || (await ensureDB()));
  res.type('application/xml').set('Cache-Control', 'public, max-age=3600, s-maxage=3600');
  res.send(await buildSitemap({ withDatabase }));
});

if (useSeedFallback) {
  app.use('/api/countries', require('./routes/countriesSeed'));
  const dbUnavailable = (req, res) => res.status(503).json({ message: 'Database not available on serverless' });
  app.use(
    ['/api/auth', '/api/users', '/api/stories', '/api/trips', '/api/collections', '/api/social', '/api/analytics', '/api/attractions'],
    dbUnavailable
  );
} else {
  // Wait for the DB (serverless cold start) and fail fast if it is unavailable.
  app.use('/api', async (req, res, next) => {
    if (mongoose.connection.readyState === 1) return next();
    const ok = await ensureDB();
    if (!ok) return res.status(503).json({ message: req.t('server.databaseUnavailable') });
    next();
  });
  app.use('/api/auth', require('./routes/auth'));
  app.use('/api/countries', require('./routes/countries'));
  app.use('/api/users', require('./routes/users'));
  app.use('/api/stories', require('./routes/stories'));
  app.use('/api/trips', require('./routes/trips'));
  app.use('/api/collections', require('./routes/collections'));
  app.use('/api/social', require('./routes/social'));
  app.use('/api/analytics', require('./routes/analytics'));
  app.use('/api/attractions', require('./routes/attractions'));
}

// App pages that aren't prerendered: previews for stories, profiles and collections, and a
// real 404 status for unknown pages (vercel.json routes them here).
app.use(
  require('./routes/pages')({
    hasDatabase: async () => !useSeedFallback && (mongoose.connection.readyState === 1 || (await ensureDB())),
  })
);

// 404
app.use((req, res) => {
  res.status(404).json({ message: req.t('server.routeNotFound') });
});

// Errors (Express 5 forwards rejected promises from async handlers here)
app.use((err, req, res, next) => {
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ message: req.t('server.fileTooLarge') });
  }
  if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') {
    return res.status(err.status || 400).json({ message: err.message });
  }
  if (err.name === 'CastError') {
    return res.status(400).json({ message: req.t('validation.invalidId') });
  }
  // Mongoose schema checks (required, enum, maxlength...) the route didn't catch first.
  if (err.name === 'ValidationError' && err.errors) {
    const errors = Object.values(err.errors).map((e) => ({ path: e.path, msg: e.message }));
    return res.status(400).json({ message: errors[0]?.msg || err.message, errors });
  }
  // Unique index clash, e.g. two sign-ups racing for the same username.
  if (err.code === 11000) {
    return res.status(409).json({ message: req.t('server.alreadyExists') });
  }
  const status = err.status || err.statusCode || 500;
  if (status >= 500) console.error(`${req.method} ${req.originalUrl} failed:`, err);
  res.status(status).json({
    message: status >= 500 ? req.t('server.somethingWentWrong') : err.message,
    ...(process.env.NODE_ENV === 'development' && status >= 500 ? { error: err.message } : {}),
  });
});

if (process.env.VERCEL) {
  if (!useSeedFallback) ensureDB();
  else console.log('Running on Vercel without MongoDB, using seed data');
} else if (require.main === module) {
  ensureDB().then(() => {
    app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
  });
}

module.exports = app;
module.exports.ensureDB = ensureDB;
