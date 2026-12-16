import { geoArea } from 'd3-geo';
import { rewind, meanCenter, landCenter, facingRotation, clampTilt } from './globe';

// A square traced counter-clockwise, like the bundled outlines.
const square = (lon, lat, size = 4) => ({
  type: 'Feature',
  properties: { c: 'XX' },
  geometry: {
    type: 'Polygon',
    coordinates: [[[lon, lat], [lon + size, lat], [lon + size, lat + size], [lon, lat + size], [lon, lat]]],
  },
});

describe('rewind', () => {
  it('flips a country traced counter-clockwise so it covers only itself', () => {
    const ccw = square(0, -2); // GeoJSON order: d3 reads it as the rest of the world
    expect(geoArea(ccw)).toBeGreaterThan(2 * Math.PI);
    const fixed = rewind(ccw);
    expect(geoArea(fixed)).toBeLessThan(0.01);
    expect(ccw.geometry.coordinates[0][1]).toEqual([4, -2]); // the original is left alone
    expect(rewind(fixed)).toEqual(fixed); // already right: unchanged
  });
});

describe('meanCenter', () => {
  it('averages across the date line', () => {
    const [lon, lat] = meanCenter([[170, 0], [-170, 0]]);
    expect(Math.abs(lon)).toBeCloseTo(180);
    expect(lat).toBeCloseTo(0);
  });

  it('falls back to a default view for opposite points', () => {
    expect(meanCenter([[0, 0], [180, 0]])).toEqual([0, 20]);
  });
});

describe('landCenter', () => {
  it('uses the largest piece of land', () => {
    const country = rewind({
      type: 'Feature',
      properties: { c: 'FR' },
      geometry: {
        type: 'MultiPolygon',
        coordinates: [square(-54, 3, 2).geometry.coordinates, square(0, 44, 6).geometry.coordinates],
      },
    });
    const [lon, lat] = landCenter([country]);
    expect(lon).toBeCloseTo(3, 0);
    expect(lat).toBeCloseTo(47, 0);
  });

  it('is null without shapes', () => {
    expect(landCenter([])).toBeNull();
    expect(landCenter([{ type: 'Feature', properties: {}, geometry: null }])).toBeNull();
  });
});

describe('facingRotation', () => {
  it('turns a place to the middle without tipping over a pole', () => {
    expect(facingRotation([30, 10])).toEqual([-30, -10]);
    expect(facingRotation([0, 89])).toEqual([-0, clampTilt(-89)]);
    expect(clampTilt(-89)).toBe(-75);
  });
});
