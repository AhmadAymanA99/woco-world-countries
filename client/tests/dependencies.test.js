// @vitest-environment node
// package.json keeps two lists:
// - dependencies: what the API needs at runtime. `npm ci --omit=dev` installs
//   only these, enough to run server.js on its own.
// - devDependencies: everything used to build and test, including the React
//   app's libraries, which Vite bundles into build/ at build time.
// These checks keep the lists honest as code changes.
const fs = require('fs');
const path = require('path');
const { builtinModules } = require('module');

const root = path.join(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

// Code that runs in the API (server.js and what it loads), not the build scripts.
const RUNTIME = ['server.js', 'seed.js', 'api', 'routes', 'models', 'middleware', 'utils', 'config'];
// Loaded only on a developer's machine, where the full install is present.
const DEV_ONLY_AT_RUNTIME = new Set(['mongodb-memory-server']);

function files(entry) {
  const full = path.join(root, entry);
  if (fs.statSync(full).isFile()) return [full];
  return fs.readdirSync(full).flatMap((name) => files(path.join(entry, name)));
}

const packageName = (spec) => (spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0]);
const builtins = new Set(builtinModules);

function runtimePackages() {
  const found = new Set();
  for (const file of RUNTIME.flatMap(files)) {
    if (!file.endsWith('.js') || file.endsWith('.test.js')) continue;
    const source = fs.readFileSync(file, 'utf8');
    for (const [, spec] of source.matchAll(/require\(\s*['"]([^'"]+)['"]\s*\)/g)) {
      if (spec.startsWith('.') || spec.startsWith('node:') || builtins.has(spec)) continue;
      found.add(packageName(spec));
    }
  }
  return found;
}

describe('package lists', () => {
  const used = runtimePackages();

  it('lists every package the API loads under dependencies', () => {
    const missing = [...used].filter((name) => !pkg.dependencies[name] && !DEV_ONLY_AT_RUNTIME.has(name));
    expect(missing).toEqual([]);
  });

  it('keeps build-only and app-only packages out of dependencies', () => {
    const unused = Object.keys(pkg.dependencies).filter((name) => !used.has(name));
    expect(unused).toEqual([]);
  });

  it('lists each package once', () => {
    const both = Object.keys(pkg.dependencies).filter((name) => pkg.devDependencies[name]);
    expect(both).toEqual([]);
  });
});
