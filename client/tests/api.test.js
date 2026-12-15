// @vitest-environment node
// End-to-end API tests against an in-memory MongoDB.
// On distros mongodb-memory-server can't detect, set MONGOMS_DISTRO (e.g. ubuntu-22.04).
const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const request = require('supertest');

let mongod;
let app;
let egypt;
let france;

const uniq = () => Math.random().toString(36).slice(2, 8);

async function register(name) {
  const id = uniq();
  const res = await request(app)
    .post('/api/auth/register')
    .send({ username: `${name}${id}`, email: `${name}.${id}@Example.com`, password: 'secret123', firstName: name, lastName: 'T' });
  expect(res.status).toBe(201);
  return { session: cookiesOf(res), user: res.body.user, email: `${name}.${id}@example.com` };
}
// Cookie values a response set, e.g. { woco_access: '...', woco_csrf: '...' }.
const cookiesOf = (res) => Object.fromEntries(
  (res.headers['set-cookie'] || []).map((c) => c.split(';')[0]).map((c) => [c.slice(0, c.indexOf('=')), c.slice(c.indexOf('=') + 1)])
);
const setCookie = (res, name) => (res.headers['set-cookie'] || []).find((c) => c.startsWith(`${name}=`));
// Headers a signed-in browser page sends: the cookies plus the CSRF header.
const as = (session) => ({ Cookie: `woco_access=${session.woco_access}; woco_csrf=${session.woco_csrf}`, 'X-CSRF-Token': session.woco_csrf });
const forRefresh = (session) => ({ Cookie: `woco_refresh=${session.woco_refresh}; woco_csrf=${session.woco_csrf}`, 'X-CSRF-Token': session.woco_csrf });

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongod.getUri('woco-test');
  process.env.JWT_SECRET = 'test-secret';
  app = require('../server');
  await app.ensureDB(); // connects and seeds countries
  const { body } = await request(app).get('/api/countries');
  egypt = body.countries.find((c) => c.code === 'EG');
  france = body.countries.find((c) => c.code === 'FR');
}, 180_000);

afterAll(async () => {
  await mongoose.disconnect();
  await mongod?.stop();
});

describe('countries', () => {
  it('honours limit and sort', async () => {
    const res = await request(app).get('/api/countries?limit=3&sortBy=population&sortOrder=desc');
    expect(res.body.countries).toHaveLength(3);
    expect(res.body.countries[0].population.total).toBeGreaterThanOrEqual(res.body.countries[1].population.total);
  });

  it('treats regex characters in search as text', async () => {
    const res = await request(app).get(`/api/countries/search/${encodeURIComponent('(')}`);
    expect(res.status).toBe(200);
  });

  it('rejects overlong searches', async () => {
    const res = await request(app).get(`/api/countries/search/${'x'.repeat(150)}`);
    expect(res.status).toBe(400);
  });

  it('searches by capital and in Arabic', async () => {
    const byCapital = await request(app).get('/api/countries/search/cairo');
    expect(byCapital.body.countries.map((c) => c.code)).toContain('EG');
    const arabic = await request(app).get(`/api/countries/search/${encodeURIComponent('مصر')}`).set('Accept-Language', 'ar');
    expect(arabic.body.countries.map((c) => c.code)).toContain('EG');
  });

  it('localizes to Arabic', async () => {
    const res = await request(app).get('/api/countries/EG').set('Accept-Language', 'ar');
    expect(res.body.name).toBe('مصر');
  });

  it('finds countries by URL slug and includes the slug, even in Arabic', async () => {
    const res = await request(app).get('/api/countries/bosnia-and-herzegovina').set('Accept-Language', 'ar');
    expect(res.status).toBe(200);
    expect(res.body.code).toBe('BA');
    expect(res.body.slug).toBe('bosnia-and-herzegovina');
    const list = await request(app).get('/api/countries?limit=5');
    expect(list.body.countries.every((c) => /^[a-z0-9-]+$/.test(c.slug))).toBe(true);
    expect((await request(app).get('/api/countries/no-such-country')).status).toBe(404);
  });
});

describe('auth', () => {
  it('logs in with any email casing', async () => {
    const alice = await register('alice');
    const res = await request(app).post('/api/auth/login').send({ email: alice.email.toUpperCase(), password: 'secret123' });
    expect(res.status).toBe(200);
  });

  it('does not let users change their own role', async () => {
    const alice = await register('alice');
    const res = await request(app).put('/api/auth/profile').set(as(alice.session)).send({ role: 'admin', bio: 'hi' });
    expect(res.body.user.role).toBe('user');
    expect(res.body.user.bio).toBe('hi');
  });

  it('rejects bad tokens', async () => {
    const res = await request(app).get('/api/auth/me').set('Cookie', 'woco_access=nope');
    expect(res.status).toBe(401);
    const bearer = await request(app).get('/api/auth/me').set('Authorization', 'Bearer nope');
    expect(bearer.status).toBe(401);
  });

  it('keeps the sign-in in httpOnly cookies, never in the response body', async () => {
    const id = uniq();
    const res = await request(app).post('/api/auth/register')
      .send({ username: `cookie${id}`, email: `cookie.${id}@example.com`, password: 'secret123', firstName: 'C', lastName: 'T' });
    expect(res.status).toBe(201);
    expect(JSON.stringify(res.body)).not.toMatch(/token/i);
    expect(setCookie(res, 'woco_access')).toMatch(/HttpOnly/);
    expect(setCookie(res, 'woco_access')).toMatch(/Path=\/api;/);
    expect(setCookie(res, 'woco_access')).toMatch(/SameSite=Lax/);
    expect(setCookie(res, 'woco_refresh')).toMatch(/HttpOnly/);
    expect(setCookie(res, 'woco_refresh')).toMatch(/Path=\/api\/auth;/);
    expect(setCookie(res, 'woco_refresh')).toMatch(/SameSite=Strict/);
    expect(setCookie(res, 'woco_csrf')).not.toMatch(/HttpOnly/);

    const login = await request(app).post('/api/auth/login').send({ email: `cookie.${id}@example.com`, password: 'secret123' });
    expect(JSON.stringify(login.body)).not.toMatch(/token/i);
    const me = await request(app).get('/api/auth/me').set(as(cookiesOf(login)));
    expect(me.body.username).toBe(`cookie${id}`);
  });

  it('refuses change requests without the CSRF header or from other sites', async () => {
    const alice = await register('alice');
    const cookieOnly = `woco_access=${alice.session.woco_access}; woco_csrf=${alice.session.woco_csrf}`;
    // Reading is fine with the cookie alone.
    expect((await request(app).get('/api/auth/me').set('Cookie', cookieOnly)).status).toBe(200);
    // Changing needs the header, matching the cookie.
    const noHeader = await request(app).put('/api/auth/profile').set('Cookie', cookieOnly).send({ bio: 'x' });
    expect(noHeader.status).toBe(403);
    const wrong = await request(app).put('/api/auth/profile').set('Cookie', cookieOnly).set('X-CSRF-Token', 'guess').send({ bio: 'x' });
    expect(wrong.status).toBe(403);
    expect((await request(app).put('/api/auth/profile').set(as(alice.session)).send({ bio: 'x' })).status).toBe(200);

    const login = { email: alice.email, password: 'secret123' };
    expect((await request(app).post('/api/auth/login').set('Origin', 'https://evil.example').send(login)).status).toBe(403);
    expect((await request(app).post('/api/auth/login').set('Origin', 'null').send(login)).status).toBe(403);
    expect((await request(app).post('/api/auth/login').set('Origin', 'http://localhost:3000').send(login)).status).toBe(200);
  });

  it('refresh replaces the token, and reusing an old one ends the session', async () => {
    const alice = await register('alice');
    const first = await request(app).post('/api/auth/refresh').set(forRefresh(alice.session));
    expect(first.status).toBe(200);
    const next = { ...alice.session, ...cookiesOf(first) };
    expect(next.woco_refresh).not.toBe(alice.session.woco_refresh);
    expect((await request(app).get('/api/auth/me').set(as(next))).status).toBe(200);

    // Another tab refreshing with the old token at the same moment still gets in.
    const race = await request(app).post('/api/auth/refresh').set(forRefresh(alice.session));
    expect(race.status).toBe(200);
    expect(setCookie(race, 'woco_access')).toBeDefined();
    expect(setCookie(race, 'woco_refresh')).toBeUndefined();

    // Later, the old token looks stolen: the whole session ends.
    await mongoose.model('Session').updateMany({ user: alice.user.id, replacedAt: { $ne: null } }, { replacedAt: new Date(Date.now() - 5 * 60 * 1000) });
    const reused = await request(app).post('/api/auth/refresh').set(forRefresh(alice.session));
    expect(reused.status).toBe(401);
    expect(setCookie(reused, 'woco_refresh')).toMatch(/Expires=Thu, 01 Jan 1970/);
    expect((await request(app).post('/api/auth/refresh').set(forRefresh(next))).status).toBe(401);

    expect((await request(app).post('/api/auth/refresh')).status).toBe(401);
  });

  it('logging out or deleting the account ends the session', async () => {
    const alice = await register('alice');
    const out = await request(app).post('/api/auth/logout').set(forRefresh(alice.session));
    expect(out.status).toBe(200);
    expect(setCookie(out, 'woco_access')).toMatch(/Expires=Thu, 01 Jan 1970/);
    expect((await request(app).post('/api/auth/refresh').set(forRefresh(alice.session))).status).toBe(401);

    const bob = await register('bob');
    const again = cookiesOf(await request(app).post('/api/auth/login').send({ email: bob.email, password: 'secret123' }));
    expect((await request(app).delete('/api/auth/account').set(as(bob.session))).status).toBe(200);
    expect((await request(app).post('/api/auth/refresh').set(forRefresh(again))).status).toBe(401);
  });
});

describe('stories', () => {
  it('sanitizes HTML and protects server-managed fields', async () => {
    const alice = await register('alice');
    const bob = await register('bob');
    const created = await request(app)
      .post('/api/stories')
      .set(as(alice.session))
      .send({ title: 'T', content: '<p>Hi<script>alert(1)</script><img src=x onerror=alert(2)></p>', countryId: egypt._id });
    expect(created.status).toBe(201);
    expect(created.body.content).not.toMatch(/script|onerror/i);

    const updated = await request(app)
      .put(`/api/stories/${created.body._id}`)
      .set(as(alice.session))
      .send({ views: 999, author: bob.user.id, likes: [{ user: bob.user.id }], title: 'T2' });
    expect(updated.body).toMatchObject({ title: 'T2', views: 0, likes: [] });
    expect(String(updated.body.author._id)).toBe(String(alice.user.id));

    const hijack = await request(app).put(`/api/stories/${created.body._id}`).set(as(bob.session)).send({ title: 'x' });
    expect(hijack.status).toBe(403);
  });

  it('returns 404 for missing and 400 for malformed ids', async () => {
    expect((await request(app).get('/api/stories/0123456789abcdef01234567')).status).toBe(404);
    expect((await request(app).get('/api/stories/not-an-id')).status).toBe(400);
  });

  it('hides private stories from everyone but the author', async () => {
    const alice = await register('alice');
    const bob = await register('bob');
    const { body } = await request(app)
      .post('/api/stories')
      .set(as(alice.session))
      .send({ title: 'secret', content: '<p>x</p>', countryId: egypt._id, visibility: 'private' });
    expect((await request(app).get(`/api/stories/${body._id}`).set(as(bob.session))).status).toBe(404);
    expect((await request(app).get(`/api/stories/${body._id}`)).status).toBe(404);
    expect((await request(app).get(`/api/stories/${body._id}`).set(as(alice.session))).status).toBe(200);
  });

  it('lets authors edit the text, summary and country', async () => {
    const alice = await register('alice');
    const { body } = await request(app).post('/api/stories').set(as(alice.session)).send({ title: 'T', content: '<p>Old text</p>', countryId: egypt._id });
    const url = `/api/stories/${body._id}`;

    const edited = await request(app).put(url).set(as(alice.session)).send({ content: '<p>New <b>text</b></p>', countryId: france._id, tags: ['food'] });
    expect(edited.status).toBe(200);
    expect(edited.body).toMatchObject({ excerpt: 'New text', tags: ['food'] });
    expect(edited.body.country).toMatchObject({ code: 'FR', slug: 'france' });
    expect(edited.body.author.username).toBe(alice.user.username);

    expect(edited.body.excerptIsAuto).toBe(true);

    // Sending back the summary that was made from the text still lets it follow a new text.
    const resent = await request(app).put(url).set(as(alice.session)).send({ content: '<p>Newer</p>', excerpt: 'New text' });
    expect(resent.body.excerpt).toBe('Newer');

    const summary = await request(app).put(url).set(as(alice.session)).send({ excerpt: 'My summary' });
    expect(summary.body).toMatchObject({ excerpt: 'My summary', excerptIsAuto: false });
    const keeps = await request(app).put(url).set(as(alice.session)).send({ content: '<p>Newest</p>' });
    expect(keeps.body.excerpt).toBe('My summary');
    const cleared = await request(app).put(url).set(as(alice.session)).send({ excerpt: '' });
    expect(cleared.body.excerpt).toBe('Newest');

    const badCountry = await request(app).put(url).set(as(alice.session)).send({ countryId: '0123456789abcdef01234567' });
    expect(badCountry.status).toBe(404);
  });

  it('comments can be deleted by their writer and by the story author only', async () => {
    const alice = await register('alice');
    const bob = await register('bob');
    const carol = await register('carol');
    const { body } = await request(app).post('/api/stories').set(as(alice.session)).send({ title: 'T', content: 'x', countryId: egypt._id });
    const comment = async (who) => (await request(app).post(`/api/stories/${body._id}/comments`).set(as(who.session)).send({ content: 'hi' })).body;
    const del = (c, who) => request(app).delete(`/api/stories/${body._id}/comments/${c._id}`).set(as(who.session));

    const byBob = await comment(bob);
    expect((await del(byBob, carol)).status).toBe(403);
    expect((await del(byBob, bob)).status).toBe(200);
    expect((await del(await comment(carol), alice)).status).toBe(200);
    expect((await del(byBob, bob)).status).toBe(404);

    const story = await request(app).get(`/api/stories/${body._id}`);
    expect(story.body.comments).toHaveLength(0);
  });

  it('never double-counts concurrent likes', async () => {
    const alice = await register('alice');
    const bob = await register('bob');
    const { body } = await request(app).post('/api/stories').set(as(alice.session)).send({ title: 'T', content: 'x', countryId: egypt._id });
    await Promise.all([1, 2, 3].map(() => request(app).post(`/api/stories/${body._id}/like`).set(as(bob.session))));
    const story = await request(app).get(`/api/stories/${body._id}`);
    expect(story.body.likes.length).toBeLessThanOrEqual(1);
  });
});

describe('ownership (mass assignment)', () => {
  it('trips and collections keep their owner', async () => {
    const alice = await register('alice');
    const bob = await register('bob');

    const trip = await request(app)
      .post('/api/trips')
      .set(as(alice.session))
      .send({ title: 'T', startDate: '2026-01-01', endDate: '2026-01-05', user: bob.user.id });
    expect(String(trip.body.user)).toBe(String(alice.user.id));
    const tripUpdate = await request(app).put(`/api/trips/${trip.body._id}`).set(as(alice.session)).send({ user: bob.user.id });
    expect(String(tripUpdate.body.user)).toBe(String(alice.user.id));

    const col = await request(app).post('/api/collections').set(as(alice.session)).send({ name: 'C' });
    const colUpdate = await request(app).put(`/api/collections/${col.body._id}`).set(as(alice.session)).send({ user: bob.user.id });
    expect(String(colUpdate.body.user)).toBe(String(alice.user.id));
  });

  it('rejects trips that end before they start', async () => {
    const alice = await register('alice');
    const res = await request(app).post('/api/trips').set(as(alice.session)).send({ title: 'T', startDate: '2026-02-01', endDate: '2026-01-01' });
    expect(res.status).toBe(400);
  });

  it('only admins can change attractions', async () => {
    const alice = await register('alice');
    const add = await request(app).post(`/api/attractions/country/${egypt._id}`).set(as(alice.session)).send({ name: 'Fake' });
    expect(add.status).toBe(403);
    expect((await request(app).get(`/api/attractions/admin/country/${egypt._id}`).set(as(alice.session))).status).toBe(403);

    await mongoose.model('User').updateOne({ _id: alice.user.id }, { role: 'admin' });
    const adminAdd = await request(app).post(`/api/attractions/country/${egypt._id}`).set(as(alice.session)).send({ name: 'Real' });
    expect(adminAdd.status).toBe(201);
  });
});

describe('attractions admin', () => {
  let admin;
  beforeAll(async () => {
    admin = await register('admin');
    await mongoose.model('User').updateOne({ _id: admin.user.id }, { role: 'admin' });
  });
  const base = () => `/api/attractions/country/${france._id}`;

  it('adds, edits, clears fields and deletes by id', async () => {
    const created = await request(app).post(base()).set(as(admin.session)).send({
      name: ' Louvre ', category: 'cultural', rating: 5, latitude: 48.86, longitude: 2.34, website: 'https://louvre.fr', openingHours: '9–18',
    });
    expect(created.status).toBe(201);
    const { attraction } = created.body;
    expect(attraction).toMatchObject({ name: 'Louvre', rating: 5, coordinates: { latitude: 48.86, longitude: 2.34 } });

    const url = `${base()}/attractions/${attraction._id}`;
    const edited = await request(app).put(url).set(as(admin.session)).send({ description: 'Art', latitude: '', longitude: '', website: '', rating: '' });
    expect(edited.status).toBe(200);
    expect(edited.body.attraction).toMatchObject({ name: 'Louvre', description: 'Art', openingHours: '9–18' });
    expect(edited.body.attraction.coordinates).toBeUndefined();
    expect(edited.body.attraction.website).toBeUndefined();
    expect(edited.body.attraction.rating).toBeUndefined();

    const halfCoords = await request(app).put(url).set(as(admin.session)).send({ latitude: 10 });
    expect(halfCoords.status).toBe(400);
    const badCategory = await request(app).put(url).set(as(admin.session)).send({ category: 'casino' });
    expect(badCategory.status).toBe(400);

    const raw = await request(app).get(`/api/attractions/admin/country/${france._id}`).set(as(admin.session));
    expect(raw.body.country).toMatchObject({ code: 'FR', slug: 'france' });
    expect(raw.body.attractions.map((a) => a.name)).toContain('Louvre');
    expect(raw.body.categories).toContain('cultural');

    expect((await request(app).delete(url).set(as(admin.session))).status).toBe(200);
    expect((await request(app).delete(url).set(as(admin.session))).status).toBe(404);
    expect((await request(app).put(`${base()}/attractions/not-an-id`).set(as(admin.session)).send({ name: 'x' })).status).toBe(404);
  });

  it('adds images by address and removes them, keeping the cover in step', async () => {
    const { body } = await request(app).post(base()).set(as(admin.session)).send({ name: 'Eiffel Tower' });
    const images = `${base()}/attractions/${body.attraction._id}/images`;

    const first = await request(app).post(images).set(as(admin.session)).send({ url: 'https://example.com/a.jpg', caption: 'Day' });
    expect(first.status).toBe(201);
    const second = await request(app).post(images).set(as(admin.session)).send({ url: 'https://example.com/b.jpg' });
    expect(second.body.attraction.imageUrl).toBe('https://example.com/a.jpg');

    const insecure = await request(app).post(images).set(as(admin.session)).send({ url: 'http://example.com/c.jpg' });
    expect(insecure.status).toBe(400);
    const nothing = await request(app).post(images).set(as(admin.session)).send({});
    expect(nothing.status).toBe(400);

    const firstId = second.body.attraction.images[0]._id;
    const removed = await request(app).delete(`${images}/${firstId}`).set(as(admin.session));
    expect(removed.body.attraction.images.map((i) => i.url)).toEqual(['https://example.com/b.jpg']);
    expect(removed.body.attraction.imageUrl).toBe('https://example.com/b.jpg');

    // Without Cloudinary keys, file uploads are refused (tests must never reach the real service).
    const saved = process.env.CLOUDINARY_API_SECRET;
    delete process.env.CLOUDINARY_API_SECRET;
    try {
      const upload = await request(app).post(images).set(as(admin.session)).attach('image', Buffer.from('fake'), { filename: 'x.png', contentType: 'image/png' });
      expect(upload.status).toBe(503);
    } finally {
      if (saved !== undefined) process.env.CLOUDINARY_API_SECRET = saved;
    }
  });
});

describe('trips', () => {
  const newTrip = (session) =>
    request(app).post('/api/trips').set(as(session)).send({ title: 'Med', startDate: '2026-05-01', endDate: '2026-05-20' });

  it('adds, edits and removes countries, with slugs and Arabic names', async () => {
    const alice = await register('alice');
    const trip = (await newTrip(alice.session)).body;
    const url = `/api/trips/${trip._id}/countries`;

    const added = await request(app).post(url).set(as(alice.session)).send({ countryId: egypt._id, startDate: '2026-05-01', notes: 'Pyramids' });
    expect(added.status).toBe(200);
    expect(added.body.countries).toHaveLength(1);
    expect(added.body.countries[0].country.slug).toBe('egypt');

    const dupe = await request(app).post(url).set(as(alice.session)).send({ countryId: egypt._id });
    expect(dupe.status).toBe(409);

    const stopId = added.body.countries[0]._id;
    const edited = await request(app).put(`${url}/${stopId}`).set(as(alice.session)).send({ budget: 800, notes: 'Nile cruise', startDate: '' });
    expect(edited.status).toBe(200);
    expect(edited.body.countries[0]).toMatchObject({ budget: 800, notes: 'Nile cruise' });
    expect(edited.body.countries[0].startDate).toBeUndefined();

    const badDates = await request(app).put(`${url}/${stopId}`).set(as(alice.session)).send({ startDate: '2026-05-10', endDate: '2026-05-02' });
    expect(badDates.status).toBe(400);

    await request(app).post(url).set(as(alice.session)).send({ countryId: france._id });
    const arabic = await request(app).get(`/api/trips/${trip._id}`).set(as(alice.session)).set('Accept-Language', 'ar');
    expect(arabic.body.countries.map((s) => s.country.name)).toContain('مصر');

    const removed = await request(app).delete(`${url}/${stopId}`).set(as(alice.session));
    expect(removed.status).toBe(200);
    expect(removed.body.countries.map((s) => s.country.code)).toEqual(['FR']);
  });

  it('saves a budget and checks dates on partial edits', async () => {
    const alice = await register('alice');
    const trip = (await newTrip(alice.session)).body;
    const url = `/api/trips/${trip._id}`;

    const budget = { total: 3000, currency: 'EUR', breakdown: [{ category: 'flights', amount: 900 }, { category: 'food', amount: 400 }] };
    const saved = await request(app).put(url).set(as(alice.session)).send({ budget, status: 'in-progress' });
    expect(saved.status).toBe(200);
    expect(saved.body.status).toBe('in-progress');
    expect(saved.body.budget).toMatchObject({ total: 3000, currency: 'EUR' });
    expect(saved.body.budget.breakdown.map((b) => b.amount)).toEqual([900, 400]);

    const negative = await request(app).put(url).set(as(alice.session)).send({ budget: { breakdown: [{ category: 'food', amount: -5 }] } });
    expect(negative.status).toBe(400);

    // Only the end date changes, and it falls before the saved start date.
    const early = await request(app).put(url).set(as(alice.session)).send({ endDate: '2026-04-01' });
    expect(early.status).toBe(400);
  });

  it('keeps trips private to their owner', async () => {
    const alice = await register('alice');
    const bob = await register('bob');
    const trip = (await newTrip(alice.session)).body;

    expect((await request(app).get(`/api/trips/${trip._id}`).set(as(bob.session))).status).toBe(404);
    expect((await request(app).put(`/api/trips/${trip._id}`).set(as(bob.session)).send({ title: 'Mine' })).status).toBe(404);
    expect((await request(app).post(`/api/trips/${trip._id}/countries`).set(as(bob.session)).send({ countryId: egypt._id })).status).toBe(404);
    expect((await request(app).get('/api/trips/not-an-id').set(as(alice.session))).status).toBe(404);
  });
});

describe('collections', () => {
  it('dedupes countries, pages public lists, and hides private ones', async () => {
    const alice = await register('alice');
    const bob = await register('bob');
    const created = await request(app)
      .post('/api/collections')
      .set(as(alice.session))
      .send({ name: 'Dupes', countries: [egypt._id, egypt._id, france._id] });
    expect(created.status).toBe(201);
    expect(created.body.countries).toHaveLength(2);

    // add again -> no duplicate; remove -> gone
    await request(app).post(`/api/collections/${created.body._id}/countries/${egypt._id}`).set(as(alice.session));
    const removed = await request(app).delete(`/api/collections/${created.body._id}/countries/${france._id}`).set(as(alice.session));
    expect(removed.body.countries.map((c) => c.code)).toEqual(['EG']);

    // someone else can't change it
    const hijack = await request(app).post(`/api/collections/${created.body._id}/countries/${france._id}`).set(as(bob.session));
    expect(hijack.status).toBe(403);

    // detail is localized
    const detail = await request(app).get(`/api/collections/${created.body._id}`).set('Accept-Language', 'ar');
    expect(detail.body.countries[0].name).toBe('مصر');
    expect(detail.body.user.username).toBe(alice.user.username);

    const priv = await request(app).post('/api/collections').set(as(alice.session)).send({ name: 'Secret', visibility: 'private' });
    const list = await request(app).get('/api/collections?limit=50');
    expect(list.body.collections.map((c) => c._id)).not.toContain(priv.body._id);
    expect((await request(app).get(`/api/collections/${priv.body._id}`).set(as(alice.session))).status).toBe(200);
    const mine = await request(app).get('/api/collections/my-collections').set(as(alice.session));
    expect(mine.body.collections.map((c) => c.name)).toEqual(expect.arrayContaining(['Dupes', 'Secret']));

    const page = await request(app).get('/api/collections?limit=1&page=1');
    expect(page.body).toMatchObject({ page: 1, limit: 1 });
    expect(page.body.collections).toHaveLength(1);
  });
});

describe('paging', () => {
  // Fetches every page of a list and returns the items, checking the paging fields.
  async function allPages(url, session, key, limit) {
    const items = [];
    let total;
    for (let page = 1; ; page += 1) {
      const res = await request(app).get(`${url}${url.includes('?') ? '&' : '?'}page=${page}&limit=${limit}`).set(session ? as(session) : {});
      expect(res.status).toBe(200);
      total = res.body.total;
      expect(res.body).toMatchObject({ page, limit, totalPages: Math.ceil(total / limit) });
      expect(res.body[key].length).toBeLessThanOrEqual(limit);
      items.push(...res.body[key]);
      if (page >= res.body.totalPages) break;
    }
    expect(items).toHaveLength(total);
    expect(new Set(items.map((i) => String(i._id))).size).toBe(total); // no repeats across pages
    return items;
  }

  it('pages trips, newest first, and only the owner\'s', async () => {
    const alice = await register('alice');
    const bob = await register('bob');
    for (const month of ['01', '03', '02']) {
      await request(app).post('/api/trips').set(as(alice.session)).send({ title: `T${month}`, startDate: `2026-${month}-01`, endDate: `2026-${month}-10` });
    }
    await request(app).post('/api/trips').set(as(bob.session)).send({ title: 'Bob', startDate: '2026-01-01', endDate: '2026-01-02' });
    const trips = await allPages('/api/trips', alice.session, 'trips', 2);
    expect(trips.map((t) => t.title)).toEqual(['T03', 'T02', 'T01']);
    const planned = await request(app).get('/api/trips?status=planned&limit=50').set(as(alice.session));
    expect(planned.body.total).toBe(3);
  });

  it('pages my collections, and the menu summary lists them all in brief', async () => {
    const alice = await register('alice');
    for (const name of ['A', 'B', 'C']) {
      await request(app).post('/api/collections').set(as(alice.session)).send({ name, countries: [egypt._id] });
    }
    const mine = await allPages('/api/collections/my-collections', alice.session, 'collections', 2);
    expect(mine.map((c) => c.name)).toEqual(['C', 'B', 'A']);
    const summary = await request(app).get('/api/collections/my-collections/summary').set(as(alice.session));
    expect(summary.body.map((c) => c.name)).toEqual(['C', 'B', 'A']);
    expect(summary.body[0]).toEqual({ _id: expect.any(String), name: 'C', countries: [String(egypt._id)] });
    expect((await request(app).get('/api/collections/my-collections/summary')).status).toBe(401);
  });

  it('pages followers and following', async () => {
    const alice = await register('alice');
    const fans = [];
    for (const name of ['f1', 'f2', 'f3']) {
      const fan = await register(name);
      fans.push(fan);
      await request(app).post(`/api/social/follow/${alice.user.id}`).set(as(fan.session));
      await request(app).post(`/api/social/follow/${fan.user.id}`).set(as(alice.session));
    }
    const followers = await allPages(`/api/social/followers/${alice.user.id}`, null, 'users', 2);
    expect(followers.map((u) => u.username).sort()).toEqual(fans.map((f) => f.user.username).sort());
    const following = await allPages(`/api/social/following/${alice.user.id}`, null, 'users', 2);
    expect(following).toHaveLength(3);
  });

  it('pages stories with the same fields', async () => {
    const alice = await register('alice');
    for (const title of ['S1', 'S2', 'S3']) {
      await request(app).post('/api/stories').set(as(alice.session)).send({ title, content: '<p>x</p>', countryId: egypt._id, visibility: 'public' });
    }
    const stories = await allPages(`/api/stories?author=${alice.user.id}`, null, 'stories', 2);
    expect(stories.map((st) => st.title)).toEqual(['S3', 'S2', 'S1']);
  });
});

describe('error handling', () => {
  afterEach(() => vi.restoreAllMocks());

  it('answers a crash with a generic message and logs which request failed', async () => {
    const alice = await register('alice');
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(mongoose.model('Trip'), 'countDocuments').mockRejectedValueOnce(new Error('database exploded'));
    const res = await request(app).get('/api/trips').set(as(alice.session));
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ message: 'Something went wrong!' });
    expect(log).toHaveBeenCalledWith('GET /api/trips failed:', expect.objectContaining({ message: 'database exploded' }));
  });

  it('answers a malformed id with 400, not a crash', async () => {
    const alice = await register('alice');
    const res = await request(app).get('/api/collections/not-an-id').set(as(alice.session));
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/invalid/i);
  });

  it('answers broken rules with 400 and the failing fields, in the request\'s language', async () => {
    const res = await request(app).post('/api/auth/register').set('Accept-Language', 'ar')
      .send({ username: 'ab', email: 'nope', password: '1', firstName: 'A', lastName: 'B' });
    expect(res.status).toBe(400);
    expect(res.body.errors.map((e) => e.path)).toEqual(['username', 'email', 'password']);
    expect(res.body.errors[1].msg).not.toMatch(/[a-z]{4}/i); // Arabic, not the English default
  });

  it('answers values the database schema refuses with 400', async () => {
    const alice = await register('alice');
    const res = await request(app).put('/api/auth/profile').set(as(alice.session)).send({ preferences: { travelStyle: 'teleport' } });
    expect(res.status).toBe(400);
    expect(res.body.errors[0].path).toBe('preferences.travelStyle');
  });

  it('answers a duplicate the database catches with 409', async () => {
    const alice = await register('alice');
    const bob = await register('bob');
    // Skip the route's own "username taken" check, as when two requests race.
    const User = mongoose.model('User');
    const findOne = User.findOne.bind(User);
    vi.spyOn(User, 'findOne').mockImplementation((filter, ...rest) => (filter?.username ? Promise.resolve(null) : findOne(filter, ...rest)));
    const res = await request(app).put('/api/auth/profile').set(as(alice.session)).send({ username: bob.user.username });
    expect(res.status).toBe(409);
    expect(res.body.message).toBe('That already exists.');
  });

  it('gives trip date errors in the request\'s language', async () => {
    const alice = await register('alice');
    const res = await request(app).post('/api/trips').set(as(alice.session)).set('Accept-Language', 'ar')
      .send({ title: 'T', startDate: '2026-02-01', endDate: '2026-01-01' });
    expect(res.status).toBe(400);
    expect(res.body.errors[0].msg).toBe('يجب أن يكون تاريخ النهاية بعد تاريخ البداية');
  });
});

describe('analytics', () => {
  it('computes stats from visits', async () => {
    const alice = await register('alice');
    await request(app).post('/api/users/visited-countries').set(as(alice.session)).send({ countryId: egypt._id, visitDate: '2025-05-01', rating: 5, duration: 7, cities: ['Cairo'] });
    await request(app).post('/api/users/visited-countries').set(as(alice.session)).send({ countryId: france._id, visitDate: '2024-05-01', rating: 3, duration: 3 });
    const res = await request(app).get('/api/analytics/stats').set(as(alice.session));
    expect(res.body.overview).toMatchObject({ totalCountries: 2, averageRating: '4.0', totalDays: 10, continentsVisited: 2 });
    expect(res.body.topCities[0]).toEqual({ city: 'Cairo', count: 1 });
  });
});

describe('social privacy', () => {
  it('hides private profiles and keeps them off leaderboards', async () => {
    const alice = await register('alice');
    const bob = await register('bob');
    await request(app).post('/api/users/visited-countries').set(as(alice.session)).send({ countryId: egypt._id, visitDate: '2025-05-01' });
    await request(app).put('/api/auth/profile').set(as(alice.session)).send({ profileVisibility: 'private' });

    expect((await request(app).get(`/api/social/profile/${alice.user.username}`).set(as(bob.session))).status).toBe(403);
    expect((await request(app).get(`/api/social/profile/${alice.user.username}`).set(as(alice.session))).status).toBe(200);
    const board = await request(app).get('/api/social/leaderboard/countries?limit=50');
    expect(board.body.map((u) => u.username)).not.toContain(alice.user.username);
  });

  it('shows visited countries and follow state on public profiles', async () => {
    const alice = await register('alice');
    const bob = await register('bob');
    await request(app).post('/api/users/visited-countries').set(as(alice.session)).send({ countryId: egypt._id, visitDate: '2024-01-01' });
    await request(app).post('/api/users/visited-countries').set(as(alice.session)).send({ countryId: france._id, visitDate: '2025-01-01' });
    await request(app).post(`/api/social/follow/${alice.user.id}`).set(as(bob.session));

    const res = await request(app).get(`/api/social/profile/${alice.user.username}`).set(as(bob.session)).set('Accept-Language', 'ar');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ isSelf: false, isFollowing: true });
    expect(res.body.stats).toMatchObject({ visitedCountries: 2, continents: 2, followers: 1 });
    // newest visit first, localized
    expect(res.body.visitedCountries.map((v) => v.country.code)).toEqual(['FR', 'EG']);
    expect(res.body.visitedCountries[1].country.name).toBe('مصر');
    expect(res.body.email).toBeUndefined();

    const own = await request(app).get(`/api/social/profile/${alice.user.username}`).set(as(alice.session));
    expect(own.body).toMatchObject({ isSelf: true, isFollowing: false });
  });

  it('followers-only profiles open up once you follow', async () => {
    const alice = await register('alice');
    const bob = await register('bob');
    await request(app).put('/api/auth/profile').set(as(alice.session)).send({ profileVisibility: 'friends' });
    const before = await request(app).get(`/api/social/profile/${alice.user.username}`).set(as(bob.session));
    expect(before.status).toBe(403);
    expect(before.body.profile).toMatchObject({ username: alice.user.username, isFollowing: false });
    await request(app).post(`/api/social/follow/${alice.user.id}`).set(as(bob.session));
    const after = await request(app).get(`/api/social/profile/${alice.user.username}`).set(as(bob.session));
    expect(after.status).toBe(200);
  });

  it('recommends users with shared countries', async () => {
    const alice = await register('alice');
    const bob = await register('bob');
    await request(app).post('/api/users/visited-countries').set(as(alice.session)).send({ countryId: france._id, visitDate: '2025-05-01' });
    await request(app).post('/api/users/visited-countries').set(as(bob.session)).send({ countryId: france._id, visitDate: '2025-05-01' });
    const res = await request(app).get('/api/social/recommendations/users').set(as(bob.session));
    expect(res.status).toBe(200);
    expect(res.body.map((u) => u.username)).toContain(alice.user.username);
  });
});

describe('platform', () => {
  it('404s unknown routes and sets security headers', async () => {
    expect((await request(app).get('/api/nope')).status).toBe(404);
    const health = await request(app).get('/api/health');
    expect(health.headers['x-content-type-options']).toBe('nosniff');
  });

  it('allows known origins only', async () => {
    const evil = await request(app).get('/api/health').set('Origin', 'https://evil.example');
    expect(evil.headers['access-control-allow-origin']).toBeUndefined();
    const dev = await request(app).get('/api/health').set('Origin', 'http://localhost:3000');
    expect(dev.headers['access-control-allow-origin']).toBe('http://localhost:3000');
  });
});

describe('pages (link previews and 404s)', () => {
  const SHELL = '<!doctype html><html><head><title>WoCo</title><meta name="description" content="x" /><meta property="og:title" content="x" /><meta property="og:image" content="https://woco-world-countries.vercel.app/og-image.png" /><meta name="robots" content="index, follow" /><link rel="canonical" href="https://woco-world-countries.vercel.app/" /></head><body><div id="root"></div></body></html>';
  beforeAll(() => require('../routes/pages').setTemplate(SHELL));
  const meta = (html, key) => html.match(new RegExp(`(?:name|property)="${key}" content="([^"]*)"`))?.[1];

  it('gives public stories their own preview and hides private ones', async () => {
    const alice = await register('alice');
    const pub = (await request(app).post('/api/stories').set(as(alice.session)).send({ title: 'Nile <dawn>', content: '<p>Felucca at sunrise</p>', countryId: egypt._id })).body;
    const res = await request(app).get(`/stories/${pub._id}`);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/html/);
    expect(res.headers['content-security-policy']).toBeUndefined();
    expect(res.text).toContain('<title>Nile &lt;dawn&gt; | WoCo travel stories</title>');
    expect(meta(res.text, 'description')).toBe('Felucca at sunrise');
    expect(meta(res.text, 'og:image')).toContain('flagcdn');
    expect(meta(res.text, 'og:type')).toBe('article');
    expect(res.text).toContain(`<link rel="canonical" href="https://woco-world-countries.vercel.app/stories/${pub._id}" />`);
    expect(res.text).toContain('"@type":"Article"');
    expect(res.text).toMatch(/<div id="root"><main[\s\S]*Felucca at sunrise/);

    const hidden = (await request(app).post('/api/stories').set(as(alice.session)).send({ title: 'Secret', content: 'x', countryId: egypt._id, visibility: 'private' })).body;
    const priv = await request(app).get(`/stories/${hidden._id}`);
    expect(priv.status).toBe(404);
    expect(priv.text).not.toContain('Secret');
    expect(meta(priv.text, 'robots')).toBe('noindex');
    expect(priv.text).not.toContain('rel="canonical"');
  });

  it('previews public profiles; private ones exist but stay anonymous and unindexed', async () => {
    const alice = await register('alice');
    await request(app).put('/api/auth/profile').set(as(alice.session)).send({ bio: 'Slow travel fan' });
    const res = await request(app).get(`/u/${alice.user.username}`);
    expect(res.status).toBe(200);
    expect(res.text).toContain(`(@${alice.user.username}) | WoCo</title>`);
    expect(res.text).toContain('"@type":"ProfilePage"');

    await mongoose.model('User').updateOne({ _id: alice.user.id }, { profileVisibility: 'private', bio: 'Hidden bio' });
    const priv = await request(app).get(`/u/${alice.user.username}`);
    expect(priv.status).toBe(200);
    expect(priv.text).not.toContain('Hidden bio');
    expect(priv.text).not.toContain('alice T');
    expect(meta(priv.text, 'robots')).toBe('noindex');

    expect((await request(app).get('/u/nobody-here-123')).status).toBe(404);
  });

  it('previews public collections with their countries', async () => {
    const alice = await register('alice');
    const col = (await request(app).post('/api/collections').set(as(alice.session)).send({ name: 'Nile & Seine' })).body;
    for (const c of [egypt, france]) await request(app).post(`/api/collections/${col._id}/countries/${c._id}`).set(as(alice.session));
    const res = await request(app).get(`/collections/${col._id}`);
    expect(res.status).toBe(200);
    expect(res.text).toContain('<title>Nile &amp; Seine | WoCo collections</title>');
    expect(meta(res.text, 'description')).toMatch(/2 countries: (Egypt, France|France, Egypt)\./);
    expect(res.text).toContain('href="/countries/france"');

    await request(app).put(`/api/collections/${col._id}`).set(as(alice.session)).send({ visibility: 'private' });
    expect((await request(app).get(`/collections/${col._id}`)).status).toBe(404);
  });

  it('serves Arabic addresses in Arabic, linked to the English version', async () => {
    const alice = await register('alice');
    const col = (await request(app).post('/api/collections').set(as(alice.session)).send({ name: 'Nile' })).body;
    await request(app).post(`/api/collections/${col._id}/countries/${egypt._id}`).set(as(alice.session));
    const res = await request(app).get(`/ar/collections/${col._id}`);
    expect(res.status).toBe(200);
    expect(res.text).toContain('<html lang="ar" dir="rtl">');
    expect(res.text).toContain('<title>Nile | مجموعات ووكو</title>');
    expect(meta(res.text, 'description')).toBe('دولة واحدة: مصر.');
    expect(res.text).toContain(`<link rel="canonical" href="https://woco-world-countries.vercel.app/ar/collections/${col._id}" />`);
    expect(res.text).toContain(`hreflang="en" href="https://woco-world-countries.vercel.app/collections/${col._id}"`);
    expect(res.text).toContain('href="/ar/countries/egypt"');

    const missing = await request(app).get('/ar/no/such/page');
    expect(missing.status).toBe(404);
    expect(missing.text).toContain('الصفحة غير موجودة');
    const old = await request(app).get(`/ar/countries/${egypt._id}`);
    expect(old.headers.location).toBe('/ar/countries/egypt');
    expect(meta((await request(app).get('/ar/trips')).text, 'robots')).toBe('noindex');
  });

  it('answers 404 for unknown pages, redirects old country IDs, and serves private pages unindexed', async () => {
    const unknown = await request(app).get('/no/such/page');
    expect(unknown.status).toBe(404);
    expect(unknown.text).toContain('Page not found');
    expect((await request(app).get('/countries/atlantis')).status).toBe(404);
    expect((await request(app).get('/stories/not-an-id')).status).toBe(404);
    expect((await request(app).get('/stories/%E0%A4%A')).status).toBe(404);

    const old = await request(app).get(`/countries/${egypt._id}`);
    expect(old.status).toBe(301);
    expect(old.headers.location).toBe('/countries/egypt');

    for (const p of ['/trips', '/trips/abc', '/my-world/', '/stories/create', `/stories/${egypt._id}/edit`, '/admin/attractions']) {
      const res = await request(app).get(p);
      expect(res.status, p).toBe(200);
      expect(meta(res.text, 'robots'), p).toBe('noindex');
    }
    expect((await request(app).get('/api/nope')).headers['content-type']).toMatch(/json/);
    expect((await request(app).get('/missing.png')).headers['content-type']).toMatch(/json/);
  });
});

describe('sitemap', () => {
  it('lists every country by slug plus public stories', async () => {
    const res = await request(app).get('/sitemap.xml');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/xml/);
    const locs = [...res.text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    expect(locs.filter((u) => /\/countries\/[a-z0-9-]+$/.test(u)).length).toBeGreaterThanOrEqual(190);
    expect(locs.some((u) => u.endsWith('/countries/japan'))).toBe(true);
    expect(locs.some((u) => /\/(login|register|profile|my-world)$/.test(u))).toBe(false);
  });

  it('lists the Arabic version of each page, linked to the English one', async () => {
    const res = await request(app).get('/sitemap.xml');
    const locs = [...res.text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    expect(locs).toContain('https://woco-world-countries.vercel.app/ar');
    expect(locs).toContain('https://woco-world-countries.vercel.app/ar/countries/japan');
    expect(locs.filter((u) => u.includes('/ar/')).length).toBe(locs.filter((u) => !/\/ar(\/|$)/.test(u)).length - 1);
    expect(res.text).toContain('<xhtml:link rel="alternate" hreflang="ar" href="https://woco-world-countries.vercel.app/ar/countries/japan"/>');
  });
});
