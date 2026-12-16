import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import '../../i18n/config';
import LocatorGlobe from './LocatorGlobe';
import { GeographyAndPopulation } from './CountryFacts';

// Squares traced counter-clockwise, like the bundled outlines: a big "France"
// and a tiny "Monaco" beside it.
const square = (code, lon, lat, size) => ({
  type: 'Feature',
  properties: { c: code },
  geometry: {
    type: 'Polygon',
    coordinates: [[[lon, lat], [lon + size, lat], [lon + size, lat + size], [lon, lat + size], [lon, lat]]],
  },
});

const load = vi.fn();
vi.mock('../../utils/worldShapes', () => ({
  loadWorldShapes: (...args) => load(...args),
  shapeCode: (feature) => (feature?.properties?.c || '').toUpperCase(),
}));

const france = { _id: 'fr', name: 'France', code: 'FR' };
const monaco = { _id: 'mc', name: 'Monaco', code: 'MC' };

const reduceMotion = (reduce) => {
  window.matchMedia = (query) => ({
    matches: reduce && query.includes('reduce'),
    media: query,
    addEventListener() {},
    removeEventListener() {},
  });
};

const highlighted = () => document.querySelector('path[data-country]');
const recenter = (name) => screen.queryByRole('button', { name: `Back to ${name}` });
// The globe's outline shows at once; the countries once the shapes have loaded.
const shapesIn = () => waitFor(() => expect(document.querySelectorAll('svg path').length).toBeGreaterThan(5));

describe('LocatorGlobe', () => {
  beforeEach(() => {
    reduceMotion(true);
    load.mockResolvedValue({
      type: 'FeatureCollection',
      features: [square('FR', -2, 43, 8), square('MC', 7.4, 43.7, 0.1), square('JP', 136, 34, 6)],
    });
  });

  it('uses the coarse outlines and shows the country, highlighted', async () => {
    render(<LocatorGlobe country={france} />);
    expect(await screen.findByRole('group', { name: /France on a globe/ })).toBeInTheDocument();
    await shapesIn();
    expect(load).toHaveBeenCalledWith('coarse');
    expect(highlighted()).toHaveAttribute('data-country', 'FR');
    // Facing France already: no button to turn back.
    expect(recenter('France')).toBeNull();
  });

  it('rings a country too small to see, but not a big one', async () => {
    const { unmount } = render(<LocatorGlobe country={monaco} />);
    await shapesIn();
    expect(highlighted()).toHaveAttribute('data-country', 'MC');
    expect(document.querySelector('circle')).toBeInTheDocument();
    unmount();

    render(<LocatorGlobe country={france} />);
    await shapesIn();
    expect(highlighted()).toHaveAttribute('data-country', 'FR');
    expect(document.querySelector('circle')).not.toBeInTheDocument();
  });

  it('turns with the arrow keys, and the button turns it back', async () => {
    render(<LocatorGlobe country={france} />);
    const globe = await screen.findByRole('group');
    await shapesIn();
    const facing = highlighted().getAttribute('d');

    for (let i = 0; i < 3; i += 1) fireEvent.keyDown(globe, { key: 'ArrowRight' });
    expect(highlighted().getAttribute('d')).not.toEqual(facing);
    expect(recenter('France')).toBeInTheDocument();

    fireEvent.click(recenter('France'));
    expect(highlighted().getAttribute('d')).toEqual(facing);
    expect(recenter('France')).toBeNull();
  });

  it('falls back to the stored coordinates when there is no outline', async () => {
    const { unmount } = render(
      <LocatorGlobe country={{ name: 'Nowhere', code: 'ZZ', geographicLocation: { coordinates: { latitude: 10, longitude: 20 } } }} />,
    );
    expect(await screen.findByRole('group', { name: /Nowhere/ })).toBeInTheDocument();
    await shapesIn();
    expect(highlighted()).toBeNull();
    unmount();

    // No outline and no coordinates: nothing to point at.
    const { container } = render(<LocatorGlobe country={{ name: 'Nowhere', code: 'ZZ' }} />);
    await act(async () => {});
    expect(container).toBeEmptyDOMElement();
  });

  it('turns to the country when it first appears', async () => {
    const { unmount } = render(<LocatorGlobe country={france} />);
    await shapesIn();
    const facing = highlighted().getAttribute('d');
    unmount();

    reduceMotion(false);
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    try {
      render(<LocatorGlobe country={france} />);
      await act(async () => {});
      await act(async () => {});
      const start = highlighted()?.getAttribute('d');
      expect(start).toBeTruthy();
      expect(start).not.toEqual(facing);
      await act(async () => { vi.advanceTimersByTime(2000); });
      expect(highlighted().getAttribute('d')).toEqual(facing);
      expect(recenter('France')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows nothing if the outlines cannot be loaded', async () => {
    load.mockRejectedValue(new Error('offline'));
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { container } = render(<LocatorGlobe country={france} />);
    await act(async () => {});
    expect(container).toBeEmptyDOMElement();
  });
});

describe('LocatorGlobe off screen', () => {
  let observed;
  beforeEach(() => {
    reduceMotion(false);
    load.mockResolvedValue({ type: 'FeatureCollection', features: [square('FR', -2, 43, 8)] });
    observed = null;
    window.IntersectionObserver = class {
      constructor(callback) { observed = callback; }
      observe() {}
      disconnect() {}
    };
  });
  afterEach(() => {
    delete window.IntersectionObserver;
  });

  it('waits until it is on screen before turning to the country', async () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    try {
      render(<LocatorGlobe country={france} />);
      await act(async () => {});
      await act(async () => {});
      const start = highlighted().getAttribute('d');
      await act(async () => { vi.advanceTimersByTime(2000); });
      expect(highlighted().getAttribute('d')).toEqual(start); // still waiting

      await act(async () => { observed([{ isIntersecting: true }]); });
      await act(async () => { vi.advanceTimersByTime(2000); });
      expect(highlighted().getAttribute('d')).not.toEqual(start);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('GeographyAndPopulation coordinates', () => {
  it('says south and west for negative coordinates', () => {
    render(<GeographyAndPopulation country={{ name: 'Brazil', geographicLocation: { coordinates: { latitude: -14.2, longitude: -51.9 } } }} />);
    expect(screen.getByText('14.2°S, 51.9°W')).toBeInTheDocument();
  });

  it('says north and east for positive ones', () => {
    render(<GeographyAndPopulation country={{ name: 'Japan', geographicLocation: { coordinates: { latitude: 36.2, longitude: 138.3 } } }} />);
    expect(screen.getByText('36.2°N, 138.3°E')).toBeInTheDocument();
  });
});
