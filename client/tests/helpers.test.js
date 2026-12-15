// @vitest-environment node
const { pick, escapeRegex, intParam, sanitizeHtml, htmlToText } = require('../utils/helpers');
const { matchArabicSearch } = require('../utils/localizeCountry');

describe('pick', () => {
  it('keeps only allowed, defined keys', () => {
    expect(pick({ a: 1, b: undefined, c: 3, role: 'admin' }, ['a', 'b', 'c'])).toEqual({ a: 1, c: 3 });
  });
  it('ignores inherited keys and non-objects', () => {
    expect(pick(Object.create({ a: 1 }), ['a'])).toEqual({});
    expect(pick(null, ['a'])).toEqual({});
  });
});

describe('escapeRegex', () => {
  it('makes user input literal', () => {
    const rx = new RegExp(escapeRegex('a(b)*.c'));
    expect(rx.test('a(b)*.c')).toBe(true);
    expect(rx.test('abbbxc')).toBe(false);
  });
});

describe('intParam', () => {
  it('clamps and defaults', () => {
    expect(intParam('5', { def: 1, max: 3 })).toBe(3);
    expect(intParam('x', { def: 7 })).toBe(7);
    expect(intParam('-4', { def: 1 })).toBe(1);
  });
});

describe('sanitizeHtml', () => {
  it('removes scripts, event handlers and javascript: links', () => {
    const out = sanitizeHtml('<p onclick="x()">Hi<script>alert(1)</script><a href="javascript:alert(2)">l</a><img src="x" onerror="y()"></p>');
    expect(out).not.toMatch(/script|onclick|onerror|javascript:/i);
    expect(out).toContain('<p>Hi');
  });
  it('keeps formatting and hardens links', () => {
    const out = sanitizeHtml('<h2>T</h2><strong>b</strong><a href="https://x.org">x</a>');
    expect(out).toContain('<h2>T</h2><strong>b</strong>');
    expect(out).toContain('rel="noopener noreferrer nofollow"');
  });
  it('htmlToText strips tags', () => {
    expect(htmlToText('<p>Hello <b>world</b></p>')).toBe('Hello world');
  });
});

describe('matchArabicSearch', () => {
  it('maps Arabic names (ignoring hamza/diacritics) to English names', () => {
    expect(matchArabicSearch('مصر').names).toContain('Egypt');
    expect(matchArabicSearch('الجزائر').names).toContain('Algeria');
  });
  it('ignores non-Arabic input', () => {
    expect(matchArabicSearch('egypt')).toEqual({ names: [], capitals: [] });
  });
});

describe('renderPage: Arabic messages preload', () => {
  const { renderPage } = require('../utils/pageHtml');
  const template = '<html lang="en"><head><title>x</title>\n    <meta name="woco-ar-messages" content="/assets/translation-abc.js">\n  </head><body><div id="root"></div></body></html>';
  const page = { urlPath: '/countries', title: 'T', description: 'D' };

  it('preloads the Arabic messages on Arabic pages', () => {
    const html = renderPage(template, { ...page, lang: 'ar' });
    expect(html).toContain('<link rel="modulepreload" crossorigin href="/assets/translation-abc.js" />');
    expect(html).not.toContain('woco-ar-messages');
  });

  it('leaves them out of English pages', () => {
    const html = renderPage(template, { ...page, lang: 'en' });
    expect(html).not.toContain('translation-abc.js');
    expect(html).not.toContain('woco-ar-messages');
  });
});
