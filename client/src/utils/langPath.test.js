import { urlLanguage, stripLanguage, pathFor } from './langPath';

describe('language in the address', () => {
  it('reads the language from the address', () => {
    expect(urlLanguage('/ar')).toBe('ar');
    expect(urlLanguage('/ar/countries/japan')).toBe('ar');
    expect(urlLanguage('/arctic')).toBe('en');
    expect(urlLanguage('/countries')).toBe('en');
  });

  it('builds the same page in either language', () => {
    expect(pathFor('ar', '/')).toBe('/ar');
    expect(pathFor('ar', '/countries/japan')).toBe('/ar/countries/japan');
    expect(pathFor('ar', '/ar/countries')).toBe('/ar/countries');
    expect(pathFor('en', '/ar/countries')).toBe('/countries');
    expect(pathFor('en', '/ar')).toBe('/');
    expect(stripLanguage('/ar/u/alice')).toBe('/u/alice');
  });
});
