import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import axios from 'axios';
import DOMPurify from 'dompurify';
import App from './App';

const egypt = {
  _id: '6a0d7ba8b803bf6f883c2cbf', name: 'Egypt', code: 'EG', continent: 'Africa', capital: 'Cairo',
  flag: 'https://flagcdn.com/eg.svg', population: { total: 110000000 }, gdp: { total: 400000000000 },
};
const story = {
  _id: 'aaaaaaaaaaaaaaaaaaaaaaaa', title: 'Nile trip', excerpt: 'Boats', content: '<p>Boats<img src=x onerror="window.__pwned=1"></p>',
  author: { _id: 'u1', username: 'alice', firstName: 'Alice', lastName: 'T' },
  country: egypt, likes: [], comments: [], views: 1, createdAt: '2026-01-01T00:00:00Z',
};

// Fake API: answer by URL so pages render with data instead of network errors.
function fakeAdapter(config) {
  const url = config.url;
  let data;
  if (url.endsWith('/countries/meta/continents')) data = ['Africa', 'Europe'];
  else if (url.includes('/countries/search/')) data = { countries: [egypt], total: 1 };
  else if (/\/countries\/[^/]+$/.test(url) && !url.endsWith('/countries')) data = egypt;
  else if (url.includes('/countries')) data = { countries: [egypt], total: 1 };
  else if (url.endsWith(`/stories/${story._id}`)) data = story;
  else if (url.includes('/stories')) data = { stories: [story], total: 1, page: 1, totalPages: 1 };
  else if (url.includes('/collections')) data = { collections: [], total: 0 };
  else data = {};
  return Promise.resolve({ data, status: 200, statusText: 'OK', headers: {}, config });
}

function renderAt(path) {
  axios.defaults.adapter = fakeAdapter;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('public pages render with the upgraded stack', () => {
  it('home shows featured countries', async () => {
    renderAt('/');
    expect(await screen.findAllByText(/Egypt/)).not.toHaveLength(0);
  });

  it('countries list', async () => {
    renderAt('/countries');
    expect(await screen.findAllByText(/Egypt/, {}, { timeout: 5000 })).not.toHaveLength(0);
  });

  it('login and register forms', async () => {
    renderAt('/login');
    expect(await screen.findByLabelText(/email/i, {}, { timeout: 5000 })).toBeInTheDocument();
    renderAt('/register');
    await waitFor(() => expect(screen.getAllByLabelText(/password/i).length).toBeGreaterThan(0), { timeout: 5000 });
  });

  it('stories list', async () => {
    renderAt('/stories');
    expect(await screen.findByText('Nile trip', {}, { timeout: 5000 })).toBeInTheDocument();
  });

  it('story detail strips dangerous HTML', async () => {
    const { container } = renderAt(`/stories/${story._id}`);
    await screen.findAllByText(/Nile trip/, {}, { timeout: 5000 });
    expect(container.innerHTML).not.toMatch(/onerror/);
    expect(window.__pwned).toBeUndefined();
  });
});

describe('DOMPurify', () => {
  it('is available in the browser bundle', () => {
    expect(DOMPurify.sanitize('<img src=x onerror=alert(1)>')).toBe('<img src="x">');
  });
});
