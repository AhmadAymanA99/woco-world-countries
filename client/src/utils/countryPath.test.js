import { slugify, countryPath } from './countryPath';

describe('countryPath', () => {
  it('slugifies names the same way as the server', () => {
    expect(slugify('Bosnia and Herzegovina')).toBe('bosnia-and-herzegovina');
    expect(slugify("Côte d'Ivoire")).toBe('cote-d-ivoire');
    expect(slugify('São Tomé & Príncipe')).toBe('sao-tome-and-principe');
  });

  it('prefers the slug, then a Latin name, then the ID', () => {
    expect(countryPath({ _id: 'abc', slug: 'japan', name: 'اليابان' })).toBe('/countries/japan');
    expect(countryPath({ _id: 'abc', name: 'United States' })).toBe('/countries/united-states');
    expect(countryPath({ _id: 'abc', name: 'اليابان' })).toBe('/countries/abc');
    expect(countryPath(null)).toBe('/countries');
  });
});
