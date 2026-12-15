// @vitest-environment node
// Attraction coordinates and photos in seed.js (filled from Wikidata and Wikimedia Commons).
const { allCountries } = require('../seed');

const attractions = allCountries.flatMap((c) => (c.touristAttractions || []).map((a) => ({ country: c, a })));

describe('seed attractions', () => {
  it('have coordinates in range', () => {
    const withCoords = attractions.filter(({ a }) => a.coordinates);
    expect(withCoords.length).toBeGreaterThan(150);
    for (const { a } of withCoords) {
      expect(Math.abs(a.coordinates.latitude), a.name).toBeLessThanOrEqual(90);
      expect(Math.abs(a.coordinates.longitude), a.name).toBeLessThanOrEqual(180);
    }
  });

  it('credit every photo and link to its source', () => {
    const photos = attractions.flatMap(({ a }) => (a.images || []).map((img) => ({ name: a.name, img })));
    expect(photos.length).toBeGreaterThan(150);
    for (const { name, img } of photos) {
      expect(img.url, name).toMatch(/^https:\/\//);
      expect(img.url, name).not.toContain('?');
      expect(img.credit, name).toMatch(/\S, \S/); // "Author, License"
      expect(img.credit, name).not.toMatch(/&(amp|quot|#\d+);|<|https?:/);
      expect(img.sourceUrl, name).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
    }
  });
});
