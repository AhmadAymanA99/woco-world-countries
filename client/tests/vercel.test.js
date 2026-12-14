// @vitest-environment node
// Vercel's runtime can't require() ES modules. Load the API the way the Vercel function
// does, with that Node feature switched off, so an ESM-only dependency fails here
// instead of in production (FUNCTION_INVOCATION_FAILED / ERR_REQUIRE_ESM).
const { spawnSync } = require('child_process');
const path = require('path');

// Exit right after loading: with a database configured the server starts connecting,
// and that pending connection would otherwise keep the child alive.
const script = "require('./api/index.js'); console.log('loaded'); process.exit(0)";

const loadApi = (env) => {
  const res = spawnSync(process.execPath, ['--no-experimental-require-module', '-e', script], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, VERCEL: '1', JWT_SECRET: 'x', ...env },
    encoding: 'utf8',
    timeout: 20000,
  });
  return { status: res.status, out: `${res.stdout}\n${res.stderr}` };
};

describe('Vercel function entry', () => {
  it('loads without require(esm), with a database configured', () => {
    const { status, out } = loadApi({ MONGODB_URI: 'mongodb://127.0.0.1:1/never-used' });
    expect(out).not.toContain('API failed to load');
    expect(out).not.toContain('ERR_REQUIRE_ESM');
    expect(out).toContain('loaded');
    expect(status).toBe(0);
  }, 25000);

  it('loads without require(esm) in seed-data mode', () => {
    const { status, out } = loadApi({ MONGODB_URI: '' });
    expect(out).not.toContain('API failed to load');
    expect(out).toContain('loaded');
    expect(status).toBe(0);
  }, 25000);
});
