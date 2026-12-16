// Starts the API for the browser tests, always on a throwaway in-memory MongoDB
// seeded with the countries. MONGODB_URI is cleared before server.js loads
// config.env (dotenv never replaces a variable that is already set), so the
// tests can never reach a real database, even on a machine whose config.env
// points at production. NODE_ENV=test turns off the rate limits.
process.env.MONGODB_URI = '';
process.env.NODE_ENV = 'test';
process.env.PORT = '5000'; // vite.config.mjs sends /api here
delete process.env.VERCEL;

const app = require('../server');

app.ensureDB().then(() => {
  app.listen(process.env.PORT, () => console.log(`Browser-test API on port ${process.env.PORT}`));
});
