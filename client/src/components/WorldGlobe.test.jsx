import { render, screen, fireEvent, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import WorldGlobe, { meanCenter, rewind } from './WorldGlobe';

// Two small squares on the equator stand in for the real outlines, traced
// counter-clockwise like the real file.
const square = (code, lon, lat) => ({
  type: 'Feature',
  properties: { c: code },
  geometry: {
    type: 'Polygon',
    coordinates: [[[lon, lat], [lon + 4, lat], [lon + 4, lat + 4], [lon, lat + 4], [lon, lat]]],
  },
});

vi.mock('../utils/worldShapes', () => ({
  loadWorldShapes: () => Promise.resolve({
    type: 'FeatureCollection',
    features: [square('FR', 0, -2), square('JP', 136, -2)],
  }),
  shapeCode: (feature) => (feature?.properties?.c || '').toUpperCase(),
}));

const visits = [{ _id: 'v1', country: { _id: 'c1', name: 'France', code: 'fr', slug: 'france' } }];

const renderGlobe = (visitedCountries = visits) =>
  render(
    <MemoryRouter initialEntries={['/my-world']}>
      <Routes>
        <Route path="/my-world" element={<WorldGlobe visitedCountries={visitedCountries} />} />
        <Route path="/countries/:slug" element={<p>country page</p>} />
      </Routes>
    </MemoryRouter>,
  );

const reduceMotion = (reduce) => {
  window.matchMedia = vi.fn().mockImplementation((query) => ({
    matches: reduce && query.includes('reduce'),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
};

describe('WorldGlobe', () => {
  beforeEach(() => reduceMotion(true));
  afterEach(() => {
    delete window.matchMedia;
  });

  it('links each visited country on the near side to its page', async () => {
    renderGlobe();
    const link = await screen.findByRole('link', { name: 'France' });
    expect(link).toHaveAttribute('href', '/countries/france');
    // Only visited countries are links.
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });

  it('opens the country page when a visited country is selected', async () => {
    renderGlobe();
    fireEvent.click(await screen.findByRole('link', { name: 'France' }));
    expect(screen.getByText('country page')).toBeInTheDocument();
  });

  it('turns with the arrow keys and leaves a country on the far side out', async () => {
    renderGlobe();
    const globe = await screen.findByRole('group');
    expect(screen.getByRole('link', { name: 'France' })).toBeInTheDocument();
    // Half a turn puts France on the back of the globe.
    for (let i = 0; i < 18; i += 1) fireEvent.keyDown(globe, { key: 'ArrowLeft' });
    expect(screen.queryByRole('link', { name: 'France' })).not.toBeInTheDocument();
    // And half a turn more brings it back.
    for (let i = 0; i < 18; i += 1) fireEvent.keyDown(globe, { key: 'ArrowRight' });
    expect(screen.getByRole('link', { name: 'France' })).toBeInTheDocument();
  });

  it('does not follow a link when the press was a drag', async () => {
    renderGlobe();
    const link = await screen.findByRole('link', { name: 'France' });
    fireEvent.pointerDown(link, { button: 0, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(window, { clientX: 160, clientY: 100 });
    fireEvent.pointerUp(window);
    fireEvent.click(link);
    expect(screen.queryByText('country page')).not.toBeInTheDocument();
  });

  it('spins on its own unless reduced motion is preferred', async () => {
    reduceMotion(false);
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    try {
      renderGlobe();
      await act(async () => {});
      const outline = () => document.querySelector('a path').getAttribute('d');
      const before = outline();
      await act(async () => { vi.advanceTimersByTime(1000); });
      expect(outline()).not.toEqual(before);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('rewind', () => {
  it('flips a country traced counter-clockwise so it covers only itself', async () => {
    const { geoArea } = await import('d3-geo');
    const ccw = square('FR', 0, -2); // GeoJSON order: d3 reads it as the rest of the world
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
