// Starts the API in this process and checks a few public endpoints answer.
// CI runs it from a production-only install (`npm ci --omit=dev`) to prove
// `dependencies` holds everything the API needs. Set VERCEL=1 without
// MONGODB_URI to serve countries from the seed data, with no database.
const http = require('http');
const app = require('../server');

const CHECKS = [
  ['/api/health', (body) => body.includes('"status":"ok"')],
  ['/api/countries?limit=2', (body) => JSON.parse(body).countries.length === 2],
  ['/api/countries/japan', (body) => JSON.parse(body).code === 'JP'],
  ['/sitemap.xml', (body) => body.includes('/countries/japan')],
];

const server = http.createServer(app).listen(0, async () => {
  const base = `http://127.0.0.1:${server.address().port}`;
  let failed = 0;
  for (const [path, ok] of CHECKS) {
    try {
      const res = await fetch(base + path);
      const body = await res.text();
      const pass = res.status === 200 && ok(body);
      if (!pass) failed += 1;
      console.log(`${pass ? 'ok  ' : 'FAIL'} ${res.status} ${path}`);
    } catch (error) {
      failed += 1;
      console.log(`FAIL ${path}: ${error.message}`);
    }
  }
  server.close();
  process.exit(failed ? 1 : 0);
});
