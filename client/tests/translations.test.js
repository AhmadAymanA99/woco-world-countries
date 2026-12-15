// @vitest-environment node
// English and Arabic must offer the same messages, and every message the code
// asks for by name must exist in both. A key missing from Arabic doesn't break
// anything visibly: i18next quietly falls back to English, so Arabic pages end
// up with stray English labels.
//
// Two sets of files:
// - src/locales/{en,ar}/translation.json: the app (flat, dotted keys).
// - locales/{en,ar}/translation.json: the API's messages (nested).
//
// Keys built at runtime (t(`countryDetail.${sector}`)) can't be found by
// reading the code; the key-parity check still covers them.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (file) => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));

// Flatten nested objects to dotted keys, and drop plural suffixes: Arabic
// has six plural forms (_zero, _one, _two, _few, _many, _other), English two.
const PLURAL = /_(zero|one|two|few|many|other|plural)$/;
function keys(obj, prefix = '') {
  return Object.entries(obj).flatMap(([k, v]) =>
    v && typeof v === 'object' && !Array.isArray(v) ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`.replace(PLURAL, '')]);
}

function sourceFiles(entries) {
  return entries.flatMap((entry) => {
    const full = path.join(root, entry);
    if (fs.statSync(full).isFile()) return [full];
    return fs.readdirSync(full, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? sourceFiles([path.join(entry, e.name)])
        : /\.(js|jsx|mjs)$/.test(e.name) && !/\.test\./.test(e.name) ? [path.join(full, e.name)] : []);
  });
}

// Keys passed as a plain string literal: t('a.b'), req.t('a.b'), say('a.b').
const CALL = /\b(?:t|say)\(\s*['"]([\w.-]+)['"]/g;
function usedKeys(files) {
  const used = new Set();
  for (const file of files) {
    for (const [, key] of fs.readFileSync(file, 'utf8').matchAll(CALL)) used.add(key);
  }
  return [...used].sort();
}

const missing = (wanted, have) => wanted.filter((k) => !have.has(k));

describe.each([
  { name: 'app', dir: 'src/locales', code: ['src'] },
  { name: 'API', dir: 'locales', code: ['server.js', 'routes', 'middleware', 'utils', 'models'] },
])('$name translations', ({ dir, code }) => {
  const en = new Set(keys(read(`${dir}/en/translation.json`)));
  const ar = new Set(keys(read(`${dir}/ar/translation.json`)));

  it('English and Arabic have the same keys', () => {
    expect(missing([...en], ar), 'in English but not Arabic').toEqual([]);
    expect(missing([...ar], en), 'in Arabic but not English').toEqual([]);
  });

  it('every key the code uses exists', () => {
    const used = usedKeys(sourceFiles(code));
    expect(used.length).toBeGreaterThan(50);
    expect(missing(used, en), 'missing from English').toEqual([]);
    expect(missing(used, ar), 'missing from Arabic').toEqual([]);
  });
});
