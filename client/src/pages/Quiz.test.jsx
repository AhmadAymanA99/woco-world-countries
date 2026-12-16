import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '../i18n/config';
import Quiz from './Quiz';

// Six African and six European countries, each a small square (counter-clockwise, like the real outlines).
const codes = { Africa: ['EG', 'KE', 'NG', 'GH', 'MA', 'SN'], Europe: ['FR', 'DE', 'IT', 'ES', 'PT', 'NL'] };
const countries = Object.entries(codes).flatMap(([continent, list], c) => list.map((code, i) => ({
  _id: code, code, continent, name: `Land ${code}`, slug: `land-${code.toLowerCase()}`, flag: `/flags/${code}.svg`,
  square: [-20 + i * 9, c * 30],
})));
const square = ({ code, square: [lon, lat] }) => ({
  type: 'Feature',
  properties: { c: code },
  geometry: { type: 'Polygon', coordinates: [[[lon, lat], [lon + 6, lat], [lon + 6, lat + 6], [lon, lat + 6], [lon, lat]]] },
});

vi.mock('../utils/worldShapes', () => ({
  loadWorldShapes: () => Promise.resolve({ type: 'FeatureCollection', features: countries.map(square) }),
  shapeCode: (feature) => (feature?.properties?.c || '').toUpperCase(),
}));
vi.mock('../utils/api', () => ({
  countriesAPI: { getAll: () => Promise.resolve({ data: { countries } }) },
}));

const renderQuiz = () => render(
  <QueryClientProvider client={new QueryClient()}>
    <MemoryRouter><Quiz /></MemoryRouter>
  </QueryClientProvider>,
);

const options = () => within(screen.getByRole('list')).getAllByRole('button');
// A button's country name, without its key number (hidden from screen readers).
const label = (button) => button.textContent.replace(/^\d+/, '');
// In "Whose flag?" the flag on show gives away the answer, for the test.
const answerName = () => {
  const code = screen.getByRole('img', { name: 'The flag to name' }).getAttribute('src').match(/flags\/(\w+)/)[1];
  return `Land ${code}`;
};

describe('Quiz', () => {
  beforeEach(() => {
    localStorage.clear();
    window.matchMedia = (query) => ({ matches: query.includes('reduce'), media: query, addEventListener() {}, removeEventListener() {} });
  });

  it('asks about a country highlighted on the globe', async () => {
    renderQuiz();
    expect(await screen.findByText('Question 1 of 10')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Which country is highlighted on the globe?' })).toBeInTheDocument();
    expect(options()).toHaveLength(4);
    await waitFor(() => expect(document.querySelector('path[data-highlight="target"]')).toBeInTheDocument());

    fireEvent.click(options()[0]);
    // Answered: the right country turns green, and a wrong pick shows red.
    expect(document.querySelector('path[data-highlight="right"]')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next question' })).toHaveFocus();
  });

  it('plays a round of flags to the end, keeping the best score', async () => {
    renderQuiz();
    await screen.findByText('Question 1 of 10');
    fireEvent.click(screen.getByRole('button', { name: 'Whose flag?' }));
    expect(screen.getByRole('heading', { name: 'Which country has this flag?' })).toBeInTheDocument();

    for (let q = 0; q < 10; q += 1) {
      expect(screen.getByText(`Question ${q + 1} of 10`)).toBeInTheDocument();
      const right = answerName();
      const pick = q < 7 ? right : label(options().find((b) => label(b) !== right));
      fireEvent.click(screen.getByRole('button', { name: pick }));
      expect(screen.getByText(q < 7 ? `Right! That's ${right}.` : `Not quite. It's ${right}.`)).toBeInTheDocument();
      if (q === 2) expect(screen.getByText('3 in a row')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: q < 9 ? 'Next question' : 'See results' }));
    }

    expect(screen.getByRole('heading', { name: 'You got 7 of 10' })).toBeInTheDocument();
    expect(screen.getByText('A new best score!')).toBeInTheDocument();
    expect(screen.getAllByLabelText('Wrong')).toHaveLength(3);
    expect(screen.getAllByText(/^You said Land/)).toHaveLength(3);

    // A worse round leaves the best alone.
    fireEvent.click(screen.getByRole('button', { name: 'Play again' }));
    for (let q = 0; q < 10; q += 1) {
      const right = answerName();
      fireEvent.click(options().find((b) => label(b) !== right));
      fireEvent.click(screen.getByRole('button', { name: q < 9 ? 'Next question' : 'See results' }));
    }
    expect(screen.getByRole('heading', { name: 'You got 0 of 10' })).toBeInTheDocument();
    expect(screen.getByText('Your best here: 7 of 10')).toBeInTheDocument();
  });

  it('answers with the number keys', async () => {
    renderQuiz();
    await screen.findByText('Question 1 of 10');
    fireEvent.keyDown(window, { key: '2' });
    expect(options()[1]).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next question' })).toBeInTheDocument();
  });

  it('keeps to one continent when asked', async () => {
    renderQuiz();
    await screen.findByText('Question 1 of 10');
    fireEvent.click(screen.getByRole('button', { name: 'Europe' }));
    expect(screen.getByRole('button', { name: 'Europe' })).toHaveAttribute('aria-pressed', 'true');
    // Six European countries: a six-question round, all European.
    expect(screen.getByText('Question 1 of 6')).toBeInTheDocument();
    const european = new Set(codes.Europe.map((c) => `Land ${c}`));
    expect(options().every((b) => european.has(label(b)))).toBe(true);
  });
});
