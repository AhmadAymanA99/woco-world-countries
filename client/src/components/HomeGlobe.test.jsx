import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '../i18n/config';
import HomeGlobe, { countryAt } from './HomeGlobe';
import { rewind } from '../utils/globe';

// Squares traced counter-clockwise, like the bundled outlines.
const square = (code, lon, lat, size = 8) => ({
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

const country = (code, name, continent, extra = {}) => ({
  _id: code, code, name, continent, slug: name.toLowerCase(), flag: `/${code}.svg`, ...extra,
});
const countries = [
  country('EG', 'Egypt', 'Africa', { capital: 'Cairo', population: { total: 110_000_000 } }),
  country('KE', 'Kenya', 'Africa'),
  country('FR', 'France', 'Europe'),
  country('JP', 'Japan', 'Asia'),
  // Arabic pages get continent names in Arabic.
  country('MA', 'Morocco', 'أفريقيا'),
];
// Egypt sits where the globe starts facing; the XX shape is not an app country.
const features = [square('EG', 8, 12, 24), square('KE', 34, -4), square('FR', -2, 44), square('JP', 136, 32), square('MA', -8, 28, 4), square('XX', 60, 60)];

const reduceMotion = () => {
  window.matchMedia = (query) => ({ matches: query.includes('reduce'), media: query, addEventListener() {}, removeEventListener() {} });
};

const renderGlobe = () => render(<MemoryRouter><HomeGlobe countries={countries} /></MemoryRouter>);
const shapesIn = () => waitFor(() => expect(document.querySelector('path[data-code]')).toBeInTheDocument());
const shape = (code) => document.querySelector(`path[data-code="${code}"]`);
const panel = () => document.querySelector('[aria-live]');

describe('countryAt', () => {
  const places = [
    { code: 'EG', features: [rewind(features[0])], center: [20, 24] },
    { code: 'KE', features: [rewind(features[1])], center: [38, 0] },
  ];

  it('finds the country under a point, or a small one close by', () => {
    expect(countryAt([12, 14], places)).toBe('EG');
    expect(countryAt([38, -5.5], places)).toBe('KE'); // off its coast, 5.5° from its middle
    expect(countryAt([38, -8], places)).toBeNull();
    expect(countryAt([-60, -40], places)).toBeNull();
  });
});

describe('HomeGlobe', () => {
  beforeEach(() => {
    reduceMotion();
    load.mockResolvedValue({ type: 'FeatureCollection', features });
  });

  it('shows the countries, with only app countries clickable', async () => {
    renderGlobe();
    expect(await screen.findByRole('group', { name: /Globe of the world's countries/ })).toBeInTheDocument();
    await shapesIn();
    expect(load).toHaveBeenCalledWith('coarse');
    expect(shape('EG')).toBeInTheDocument();
    expect(shape('XX')).toBeNull();
    expect(panel()).toHaveTextContent('Click a country, pick a continent');
  });

  it('shows a clicked country beside the globe, with a link to its page', async () => {
    renderGlobe();
    await shapesIn();
    fireEvent.click(shape('EG'));
    expect(within(panel()).getByRole('heading', { name: 'Egypt' })).toBeInTheDocument();
    expect(panel()).toHaveTextContent('Capital: Cairo');
    expect(panel()).toHaveTextContent('110');
    expect(within(panel()).getByRole('link', { name: /Open Egypt/ })).toHaveAttribute('href', '/countries/egypt');
    expect(shape('EG').getAttribute('class')).toContain('fill-primary-600');
  });

  it('turns to a continent and shades its countries', async () => {
    renderGlobe();
    await shapesIn();
    const africa = screen.getByRole('button', { name: 'Africa' });
    fireEvent.click(africa);
    expect(africa).toHaveAttribute('aria-pressed', 'true');
    expect(shape('KE').getAttribute('class')).toContain('fill-primary-200');
    expect(shape('MA').getAttribute('class')).toContain('fill-primary-200');
    expect(shape('FR').getAttribute('class')).not.toContain('fill-primary-200');
    // Picking a country elsewhere lets go of the continent.
    fireEvent.click(screen.getByRole('button', { name: 'Europe' }));
    fireEvent.click(shape('FR'));
    expect(screen.getByRole('button', { name: 'Europe' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Africa' }));
    await waitFor(() => expect(shape('JP')).toBeNull()); // Japan is round the back of Africa
  });

  it('picks a random country for a surprise, never the one already shown', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    renderGlobe();
    await shapesIn();
    fireEvent.click(screen.getByRole('button', { name: 'Surprise me' }));
    const first = within(panel()).getByRole('heading').textContent;
    fireEvent.click(screen.getByRole('button', { name: 'Surprise me' }));
    expect(within(panel()).getByRole('heading').textContent).not.toEqual(first);
    vi.restoreAllMocks();
  });

  it('with the arrow keys, shows the country in the middle, or the open sea', async () => {
    renderGlobe();
    const globe = await screen.findByRole('group', { name: /Globe/ });
    await shapesIn();
    fireEvent.keyDown(globe, { key: 'ArrowLeft' }); // the middle moves from 20°E to 10°E, still in Egypt
    expect(within(panel()).getByRole('heading', { name: 'Egypt' })).toBeInTheDocument();
    for (let i = 0; i < 6; i += 1) fireEvent.keyDown(globe, { key: 'ArrowLeft' }); // 50°W: the Atlantic
    expect(panel()).toHaveTextContent('Open sea');
  });

  it('shows nothing when the outlines fail to load', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    load.mockRejectedValue(new Error('offline'));
    const { container } = renderGlobe();
    await waitFor(() => expect(container).toBeEmptyDOMElement());
    vi.restoreAllMocks();
  });
});
