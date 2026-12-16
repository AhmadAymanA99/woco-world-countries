import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import '../i18n/config';
import TripGlobe, { fitZoom, routeSoFar } from './TripGlobe';

// Squares traced counter-clockwise, like the bundled outlines, along the equator.
const square = (code, lon, lat = -3, size = 6) => ({
  type: 'Feature',
  properties: { c: code },
  geometry: {
    type: 'Polygon',
    coordinates: [[[lon, lat], [lon + size, lat], [lon + size, lat + size], [lon, lat + size], [lon, lat]]],
  },
});

const load = vi.fn();
vi.mock('../utils/worldShapes', () => ({
  loadWorldShapes: (...args) => load(...args),
  shapeCode: (feature) => (feature?.properties?.c || '').toUpperCase(),
}));

const stop = (code, name) => ({ _id: code, country: { _id: code, code, name } });
const trip = [stop('AA', 'Aland'), stop('BB', 'Borland'), stop('CC', 'Colland')];

const reduceMotion = (reduce) => {
  window.matchMedia = (query) => ({
    matches: reduce && query.includes('reduce'),
    media: query,
    addEventListener() {},
    removeEventListener() {},
  });
};

const shapesIn = () => waitFor(() => expect(document.querySelector('path[data-trip-countries]')).toBeInTheDocument());
const route = () => document.querySelector('path[data-route]');
const stopNumbers = () => [...document.querySelectorAll('[data-stop]')].map((g) => g.getAttribute('data-stop'));
const recenter = () => screen.queryByRole('button', { name: 'Show the whole trip' });

describe('routeSoFar', () => {
  const points = [[0, 0], [10, 0], [20, 0]];

  it('joins every stop when the route is all drawn', () => {
    expect(routeSoFar(points, null).coordinates).toEqual([[[0, 0], [10, 0]], [[10, 0], [20, 0]]]);
  });

  it('draws part of a leg along the great circle', () => {
    const { coordinates } = routeSoFar(points, 1.5);
    expect(coordinates).toHaveLength(2);
    expect(coordinates[1][0]).toEqual([10, 0]);
    expect(coordinates[1][1][0]).toBeCloseTo(15);
  });

  it('has nothing to draw before the first leg, or for one stop', () => {
    expect(routeSoFar(points, 0)).toBeNull();
    expect(routeSoFar([[0, 0]], null)).toBeNull();
  });
});

describe('TripGlobe', () => {
  beforeEach(() => {
    reduceMotion(true);
    load.mockResolvedValue({
      type: 'FeatureCollection',
      features: [square('AA', -20), square('BB', 0), square('CC', 20), square('DD', 40), square('EE', 160)],
    });
  });

  it('highlights the trip, numbers its stops and joins them', async () => {
    render(<TripGlobe stops={trip} />);
    expect(await screen.findByRole('group', { name: /route on a globe: Aland, Borland, and Colland/ })).toBeInTheDocument();
    await shapesIn();
    expect(load).toHaveBeenCalledWith('coarse');
    expect(document.querySelector('path[data-trip-countries]')).toBeInTheDocument();
    expect(route()).toBeInTheDocument();
    expect(stopNumbers()).toEqual(['1', '2', '3']);
    // Facing the trip already: no button to turn back.
    expect(recenter()).toBeNull();
  });

  it('shows one stop without a route', async () => {
    render(<TripGlobe stops={[stop('BB', 'Borland')]} />);
    await shapesIn();
    expect(stopNumbers()).toEqual(['1']);
    expect(route()).toBeNull();
  });

  it('keeps the itinerary numbers when a stop has no outline', async () => {
    render(<TripGlobe stops={[stop('AA', 'Aland'), stop('ZZ', 'Nowhere'), stop('CC', 'Colland')]} />);
    await shapesIn();
    expect(stopNumbers()).toEqual(['1', '3']);
  });

  it('turns with the arrow keys, and the button turns it back', async () => {
    render(<TripGlobe stops={trip} />);
    const globe = await screen.findByRole('group');
    await shapesIn();
    const facing = route().getAttribute('d');

    for (let i = 0; i < 9; i += 1) fireEvent.keyDown(globe, { key: 'ArrowRight' });
    // 90° on, the first stop has gone round the back.
    expect(route().getAttribute('d')).not.toEqual(facing);
    expect(stopNumbers()).not.toContain('1');

    fireEvent.click(recenter());
    expect(route().getAttribute('d')).toEqual(facing);
    expect(recenter()).toBeNull();
  });

  it('turns to the trip and draws the route leg by leg when it comes into view', async () => {
    reduceMotion(false);
    let observed;
    window.IntersectionObserver = class {
      constructor(callback) { observed = callback; }
      observe() {}
      disconnect() {}
    };
    const frames = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => frames.push(cb));
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
    const runFrame = (now) => act(() => { frames.splice(0).forEach((cb) => cb(now)); });

    try {
      render(<TripGlobe stops={trip} />);
      await shapesIn();
      // Nothing moves, and no route shows, until the globe is on screen.
      expect(route()).toBeNull();
      expect(frames).toHaveLength(0);

      act(() => observed([{ isIntersecting: true }]));
      runFrame(0);
      expect(route()).toBeNull();
      expect(stopNumbers()).not.toContain('2');

      runFrame(700 + 650 * 1.5); // a leg and a half drawn
      expect(route()).toBeInTheDocument();
      expect(stopNumbers()).not.toContain('3');

      runFrame(10_000);
      expect(stopNumbers()).toEqual(['1', '2', '3']);
      expect(recenter()).toBeNull();
    } finally {
      delete window.IntersectionObserver;
      vi.restoreAllMocks();
    }
  });

  it('shows nothing when the outlines fail to load', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    load.mockRejectedValue(new Error('offline'));
    const { container } = render(<TripGlobe stops={trip} />);
    await waitFor(() => expect(container).toBeEmptyDOMElement());
    vi.restoreAllMocks();
  });
});

describe('fitZoom', () => {
  it('zooms in on a trip within one region, but not on one across the world', () => {
    expect(fitZoom([0, 0], [[-10, 0], [10, 0]])).toBeGreaterThan(2);
    expect(fitZoom([0, 0], [[-30, 0], [30, 0]])).toBeCloseTo(1.24, 1);
    expect(fitZoom([0, 0], [[-100, 0], [100, 0]])).toBe(1);
    // One stop: as close as it goes.
    expect(fitZoom([5, 5], [[5, 5]])).toBe(2.5);
  });
});
