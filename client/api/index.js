// Vercel serverless entry. If the API fails to load, log the full error (visible in
// Vercel's function logs) and answer with its error code instead of crashing the function.
let app;
try {
  app = require('../server'); // server.js is in client/
} catch (err) {
  console.error('API failed to load:', err);
  app = (req, res) => {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ message: 'API failed to start', code: err.code || err.name }));
  };
}

module.exports = app;
