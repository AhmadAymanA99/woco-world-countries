import { createRequire } from 'module';
import { afterEach, describe, expect, it, vi } from 'vitest';
import fullShapes from '../assets/world-countries.geo.json';
import coarseShapes from '../assets/world-countries-coarse.geo.json';

const require = createRequire(import.meta.url);
const { allCountries } = require('../../seed');

describe.each([['full', fullShapes], ['coarse', coarseShapes]])('bundled %s world map shapes', (_, shapes) => {
  it('has an outline for every country in the app', () => {
    const codes = new Set(shapes.features.map((feature) => feature.properties.c));
    const missing = allCountries.filter((country) => !codes.has(country.code)).map((country) => country.name);
    expect(missing).toEqual([]);
  });

  it('gives every shape an outline, however small', () => {
    expect(shapes.features.filter((feature) => !feature.geometry).map((feature) => feature.properties.c)).toEqual([]);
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

  it('keeps the full and coarse downloads apart', async () => {
    const fetchMock = vi.fn().mockImplementation(async (url) => ({ ok: true, json: async () => ({ url }) }));
    vi.stubGlobal('fetch', fetchMock);
    const { loadWorldShapes } = await import('./worldShapes');

    const full = await loadWorldShapes();
    const coarse = await loadWorldShapes('coarse');
    expect(full.url).not.toEqual(coarse.url);
    expect(coarse.url).toMatch(/coarse/);
    await loadWorldShapes('coarse');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
