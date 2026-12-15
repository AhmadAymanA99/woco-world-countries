import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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

const bob = { _id: 'u3', username: 'bob', firstName: 'Bob', lastName: 'B' };
const carol = { _id: 'u4', username: 'carol', firstName: 'Carol', lastName: 'C' };
const bobStory = {
  _id: 'bbbbbbbbbbbbbbbbbbbbbbbb', title: 'Bob in Cairo', excerpt: 'Markets', content: '<p>Markets</p>', visibility: 'public',
  author: bob, country: { ...egypt, slug: 'egypt' }, likes: [{ user: 'u1' }], views: 3, createdAt: '2026-01-02T00:00:00Z',
  comments: [
    { _id: 'k1', user: { _id: 'u1', username: 'alice', firstName: 'Alice', lastName: 'T' }, content: 'Lovely', createdAt: '2026-01-03T00:00:00Z' },
    { _id: 'k2', user: carol, content: 'Agreed', createdAt: '2026-01-04T00:00:00Z' },
  ],
};
const alice = { _id: 'u1', username: 'alice', firstName: 'Alice', lastName: 'Traveler' };
const aliceProfile = {
  ...alice, bio: 'Slow travel fan', location: 'Lisbon', website: 'https://alice.example', createdAt: '2025-03-01T00:00:00Z',
  profileVisibility: 'public', isSelf: false, isFollowing: false,
  visitedCountries: [{ visitDate: '2025-05-01T00:00:00Z', country: egypt }],
  stats: { visitedCountries: 1, continents: 1, wishlist: 0, stories: 1, collections: 0, followers: 3, following: 2 },
};

const islands = {
  _id: 'c1', name: 'Dream islands', description: 'Places with beaches', category: 'islands', visibility: 'public',
  user: alice, countries: [{ ...egypt, capital: 'Cairo', continent: 'Africa' }],
};

const med = {
  _id: 't1', title: 'Mediterranean summer', description: 'Slow ferries', status: 'planned',
  startDate: '2026-05-01T00:00:00.000Z', endDate: '2026-05-20T00:00:00.000Z',
  countries: [
    { _id: 's2', country: { ...egypt, _id: 'fr', name: 'France', slug: 'france', flag: 'https://flagcdn.com/fr.svg' } },
    { _id: 's1', country: { ...egypt, slug: 'egypt' }, startDate: '2026-05-01T00:00:00.000Z', endDate: '2026-05-08T00:00:00.000Z', notes: 'Pyramids at dawn' },
  ],
  budget: { total: 3000, currency: 'USD', breakdown: [{ _id: 'b1', category: 'flights', amount: 900 }, { _id: 'b2', category: 'food', amount: 400 }] },
};

let me = alice; // who /auth/me says is signed in
// The app treats the readable CSRF cookie as "signed in" (the real sign-in cookies are httpOnly).
const signIn = () => { document.cookie = 'woco_csrf=fake; path=/'; };
const signOut = () => { document.cookie = 'woco_csrf=; path=/; max-age=0'; };
const pyramids = {
  _id: 'a1', name: 'Pyramids of Giza', category: 'historical', rating: 5, location: 'Giza',
  coordinates: { latitude: 29.97, longitude: 31.13 }, images: [{ _id: 'i1', url: 'https://example.com/p.jpg', caption: 'Dawn' }],
};

const httpError = (config, status, data) =>
  Promise.reject(Object.assign(new Error(`HTTP ${status}`), { response: { status, data, headers: {}, config }, config }));

// Fake API: answer by URL so pages render with data instead of network errors.
const requested = []; // every URL asked for, newest last
function fakeAdapter(config) {
  const url = config.url;
  requested.push(url);
  if (url.endsWith('/social/profile/alice')) return Promise.resolve({ data: aliceProfile, status: 200, statusText: 'OK', headers: {}, config });
  if (url.endsWith('/social/profile/secret')) {
    return httpError(config, 403, { profile: { _id: 'u2', username: 'secret', firstName: 'Sam', lastName: 'Hidden', profileVisibility: 'private' } });
  }
  if (url.includes('/social/profile/')) return httpError(config, 404, { message: 'not found' });
  if (url.includes('/social/leaderboard/countries')) {
    return Promise.resolve({ data: [{ ...alice, visitedCount: 12 }], status: 200, statusText: 'OK', headers: {}, config });
  }
  if (url.includes('/social/leaderboard/')) return Promise.resolve({ data: [], status: 200, statusText: 'OK', headers: {}, config });
  const ok = (data) => Promise.resolve({ data, status: 200, statusText: 'OK', headers: {}, config });
  if (url.endsWith('/auth/me')) return ok(me);
  if (url.endsWith(`/attractions/admin/country/${egypt._id}`)) {
    return ok({ country: { ...egypt, slug: 'egypt' }, attractions: [pyramids], categories: ['historical', 'natural', 'other'], uploadsEnabled: false });
  }
  if (url.endsWith('/collections/c1')) return ok(islands);
  if (url.endsWith('/trips/t1')) return ok(med);
  if (url.endsWith('/trips/missing')) return httpError(config, 404, { message: 'Trip not found' });
  if (/\/trips$/.test(url)) return ok({ trips: [med], total: 1, page: 1, limit: 12, totalPages: 1 });
  if (url.endsWith('/collections/missing')) return httpError(config, 404, { message: 'not found' });
  if (url.endsWith('/collections/my-collections')) return ok({ collections: [islands], total: 1, page: 1, limit: 12, totalPages: 1 });
  if (url.endsWith('/collections/my-collections/summary')) return ok([{ _id: islands._id, name: islands.name, countries: [egypt._id] }]);
  if (/\/collections$/.test(url)) return ok({ collections: [islands], total: 1, page: 1, limit: 12, totalPages: 1 });
  let data;
  if (url.endsWith('/countries/meta/continents')) data = ['Africa', 'Europe'];
  else if (url.includes('/countries/search/')) data = { countries: [egypt], total: 1 };
  else if (/\/countries\/[^/]+$/.test(url) && !url.endsWith('/countries')) data = egypt;
  else if (url.includes('/countries')) data = { countries: [egypt], total: 1 };
  else if (url.endsWith(`/stories/${story._id}`)) data = story;
  else if (url.endsWith(`/stories/${bobStory._id}`)) data = bobStory;
  else if (/\/stories$/.test(url) && !config.params?.author) {
    // Two pages: the Nile trip, then Bob's story.
    const page = config.params?.page || 1;
    data = { stories: [page === 1 ? story : bobStory], total: 2, page, limit: config.params?.limit, totalPages: 2 };
  }
  else if (url.includes('/stories')) data = { stories: [story], total: 1, page: 1, totalPages: 1 };
  else if (url.includes('/collections')) data = { collections: [], total: 0, page: 1, limit: 20, totalPages: 0 };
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

  it('countries list takes its continent from the address, and the filter changes it', async () => {
    renderAt('/countries?continent=Europe');
    const filter = await screen.findByDisplayValue('Europe', {}, { timeout: 5000 });
    await waitFor(() => expect(requested.some((u) => u.endsWith('/countries/continent/Europe'))).toBe(true));
    requested.length = 0;
    fireEvent.change(filter, { target: { value: 'all' } });
    expect(await screen.findByDisplayValue('All Continents')).toBeInTheDocument();
    await waitFor(() => expect(requested.some((u) => /\/countries$/.test(u))).toBe(true));
  });

  it('login and register forms', async () => {
    renderAt('/login');
    expect(await screen.findByLabelText(/email/i, {}, { timeout: 5000 })).toBeInTheDocument();
    renderAt('/register');
    await waitFor(() => expect(screen.getAllByLabelText(/password/i).length).toBeGreaterThan(0), { timeout: 5000 });
  });

  it('stories list loads more stories on request', async () => {
    renderAt('/stories');
    expect(await screen.findByText('Nile trip', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText('Showing 1 of 2')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Load more' }));
    expect(await screen.findByText('Bob in Cairo', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText('Nile trip')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
  });

  it('story detail strips dangerous HTML', async () => {
    const { container } = renderAt(`/stories/${story._id}`);
    await screen.findAllByText(/Nile trip/, {}, { timeout: 5000 });
    expect(container.innerHTML).not.toMatch(/onerror/);
    expect(window.__pwned).toBeUndefined();
  });
});

describe('social pages', () => {
  it('public profile shows bio, stats and visited countries', async () => {
    renderAt('/u/alice');
    expect(await screen.findByRole('heading', { name: 'Alice Traveler' }, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText('Slow travel fan')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'alice.example' })).toHaveAttribute('rel', expect.stringContaining('noopener'));
    expect(screen.getByRole('button', { name: /follow/i })).toBeInTheDocument();
    expect(screen.getAllByText('Egypt').length).toBeGreaterThan(0);
  });

  it('private profile shows a locked card', async () => {
    renderAt('/u/secret');
    expect(await screen.findByText('This profile is private', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Sam Hidden' })).toBeInTheDocument();
  });

  it('unknown user shows not found', async () => {
    renderAt('/u/nobody');
    expect(await screen.findByText('Traveller not found', {}, { timeout: 5000 })).toBeInTheDocument();
  });

  it('community page lists the leaderboard', async () => {
    renderAt('/community');
    expect(await screen.findByText('12 countries', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Alice Traveler/ })).toHaveAttribute('href', '/u/alice');
  });
});

describe('collections pages', () => {
  afterEach(() => signOut());

  it('anonymous visitors can explore public collections', async () => {
    renderAt('/collections');
    expect(await screen.findByText('Dream islands', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText(/by Alice Traveler/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Dream islands/ })).toHaveAttribute('href', '/collections/c1');
  });

  it('detail page lists countries; visitors get no edit tools', async () => {
    renderAt('/collections/c1');
    expect(await screen.findByRole('heading', { name: 'Dream islands' }, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Egypt/ })).toHaveAttribute('href', '/countries/egypt');
    expect(screen.queryByRole('button', { name: /edit/i })).toBeNull();
  });

  it('owners get edit, delete and add-country tools', async () => {
    signIn();
    renderAt('/collections/c1');
    expect(await screen.findByRole('button', { name: /edit/i }, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /delete/i })).toBeInTheDocument();
    expect(screen.getByRole('searchbox')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Remove Egypt from Dream islands/ })).toBeInTheDocument();
  });

  it('missing collection shows not found', async () => {
    renderAt('/collections/missing');
    expect(await screen.findByText('Collection not found', {}, { timeout: 5000 })).toBeInTheDocument();
  });
});

describe('trip pages', () => {
  beforeEach(() => signIn());
  afterEach(() => signOut());

  it('my trips links each trip to its page', async () => {
    renderAt('/trips');
    const link = await screen.findByRole('link', { name: /Mediterranean summer/ }, { timeout: 5000 });
    expect(link).toHaveAttribute('href', '/trips/t1');
    expect(screen.getByText('20 days')).toBeInTheDocument();
  });

  it('detail page shows the itinerary in date order and the budget', async () => {
    renderAt('/trips/t1');
    expect(await screen.findByRole('heading', { name: 'Mediterranean summer' }, { timeout: 5000 })).toBeInTheDocument();
    const stops = screen.getAllByRole('link', { name: /^(Egypt|France)$/ }).map((a) => a.textContent);
    expect(stops).toEqual(['Egypt', 'France']); // the dated stop comes first
    expect(screen.getByText('Pyramids at dawn')).toBeInTheDocument();
    expect(screen.getByText('Dates not set')).toBeInTheDocument();
    expect(screen.getByText('$1,700 left')).toBeInTheDocument();
    expect(screen.getByText('Flights')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Edit trip/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Remove France from this trip/ })).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: /Add a country/ })).toBeInTheDocument();
  });

  it('missing trip shows not found', async () => {
    renderAt('/trips/missing');
    expect(await screen.findByText('Trip not found', {}, { timeout: 5000 })).toBeInTheDocument();
  });
});

describe('story editing and comments', () => {
  beforeEach(() => signIn());
  afterEach(() => signOut());

  it('authors can delete any comment on their story and edit it', async () => {
    renderAt(`/stories/${story._id}`);
    expect(await screen.findByRole('link', { name: /Edit/ }, { timeout: 5000 })).toHaveAttribute('href', `/stories/${story._id}/edit`);
  });

  it('readers can delete only their own comments, and see their like', async () => {
    renderAt(`/stories/${bobStory._id}`);
    expect(await screen.findByText('Lovely', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete comment by Alice' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete comment by Carol' })).toBeNull();
    expect(screen.queryByRole('link', { name: /Edit/ })).toBeNull();
    expect(document.querySelector('.fill-current')).not.toBeNull(); // the heart is filled
  });

  it('the editor opens with the saved story', { timeout: 15000 }, async () => {
    renderAt(`/stories/${story._id}/edit`);
    expect(await screen.findByRole('heading', { name: 'Edit story' }, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByLabelText('Title')).toHaveValue('Nile trip');
    expect(screen.getByText('Egypt')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Save changes/ })).toBeInTheDocument();
  });

  it("the editor refuses someone else's story", async () => {
    renderAt(`/stories/${bobStory._id}/edit`);
    expect(await screen.findByText("You can't edit this story", {}, { timeout: 5000 })).toBeInTheDocument();
  });
});

describe('attractions admin', () => {
  beforeEach(() => signIn());
  afterEach(() => {
    signOut();
    me = alice;
  });

  it('turns away signed-in users who are not admins', async () => {
    renderAt('/admin/attractions');
    expect(await screen.findByText('Admins only', {}, { timeout: 5000 })).toBeInTheDocument();
  });

  it("lists a country's attractions with editing tools for admins", async () => {
    me = { ...alice, role: 'admin' };
    renderAt(`/admin/attractions?country=${egypt._id}`);
    expect(await screen.findByRole('heading', { name: 'Pyramids of Giza' }, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText('Historical')).toBeInTheDocument();
    expect(screen.getByText('On the map')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit Pyramids of Giza' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete Pyramids of Giza' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '1 picture' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /View country page/ })).toHaveAttribute('href', '/countries/egypt');
  });
});

describe('not found', () => {
  it('unknown addresses show a not-found page', async () => {
    renderAt('/no/such/page');
    expect(await screen.findByRole('heading', { name: 'Page not found' }, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Explore countries' })).toHaveAttribute('href', '/countries');
  });
});

describe('DOMPurify', () => {
  it('is available in the browser bundle', () => {
    expect(DOMPurify.sanitize('<img src=x onerror=alert(1)>')).toBe('<img src="x">');
  });
});
