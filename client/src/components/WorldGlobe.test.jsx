import { render, screen, fireEvent, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import '../i18n/config';
import WorldGlobe from './WorldGlobe';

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
    features: [square('FR', 0, -2), square('JP', 136, -2), square('KE', 10, -2)],
  }),
  shapeCode: (feature) => (feature?.properties?.c || '').toUpperCase(),
}));

const visits = [{ _id: 'v1', country: { _id: 'c1', name: 'France', code: 'fr', slug: 'france' } }];

const renderGlobe = (visitedCountries = visits, wishlist = []) =>
  render(
    <MemoryRouter initialEntries={['/my-world']}>
      <Routes>
        <Route path="/my-world" element={<WorldGlobe visitedCountries={visitedCountries} wishlist={wishlist} />} />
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

  describe('with a wishlist', () => {
    const kenya = { _id: 'c2', name: 'Kenya', code: 'KE', slug: 'kenya' };
    const france = visits[0].country;

    it('shows wishlist countries as their own links, with a legend', async () => {
      renderGlobe(visits, [kenya]);
      const link = await screen.findByRole('link', { name: 'Kenya, on your wishlist' });
      expect(link).toHaveAttribute('href', '/countries/kenya');
      expect(link).toHaveAttribute('data-kind', 'wishlist');
      expect(screen.getByRole('link', { name: 'France' })).toHaveAttribute('data-kind', 'visited');
      expect(screen.getByText('On your wishlist')).toBeInTheDocument();
    });

    it('counts a country both visited and wished for as visited', async () => {
      renderGlobe(visits, [{ ...france, code: 'FR' }]);
      expect(await screen.findByRole('link', { name: 'France' })).toHaveAttribute('data-kind', 'visited');
      expect(screen.getAllByRole('link')).toHaveLength(1);
      expect(screen.queryByText('On your wishlist')).toBeNull();
    });

    it('faces the wishlist when there are no visits yet', async () => {
      renderGlobe([], [{ ...kenya, code: 'JP', name: 'Japan', slug: 'japan' }]);
      // Japan is on the far side from the default start; facing the wishlist brings it round.
      expect(await screen.findByRole('link', { name: 'Japan, on your wishlist' })).toBeInTheDocument();
    });
  });
});
