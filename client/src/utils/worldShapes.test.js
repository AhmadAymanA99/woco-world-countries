import { createRequire } from 'module';
import { afterEach, describe, expect, it, vi } from 'vitest';
import shapes from '../assets/world-countries.geo.json';

const require = createRequire(import.meta.url);
const { allCountries } = require('../../seed');

describe('bundled world map shapes', () => {
  it('has an outline for every country in the app', () => {
    const codes = new Set(shapes.features.map((feature) => feature.properties.c));
    const missing = allCountries.filter((country) => !codes.has(country.code)).map((country) => country.name);
    expect(missing).toEqual([]);
  });

  it('keeps only the code on each shape', () => {
    for (const feature of shapes.features) {
      expect(Object.keys(feature.properties)).toEqual(['c']);
    }
  });
});

describe('loadWorldShapes', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('downloads the shapes once, and tries again after a failure', async () => {
    const data = { type: 'FeatureCollection', features: [] };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 503 })
      .mockResolvedValue({ ok: true, json: async () => data });
    vi.stubGlobal('fetch', fetchMock);
    const { loadWorldShapes, shapeCode } = await import('./worldShapes');

    await expect(loadWorldShapes()).rejects.toThrow('503');
    await expect(loadWorldShapes()).resolves.toBe(data);
    await expect(loadWorldShapes()).resolves.toBe(data);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    expect(shapeCode({ properties: { c: 'jp' } })).toBe('JP');
    expect(shapeCode({ properties: { c: '' } })).toBe('');
  });
});
