import axios, { AxiosError } from 'axios';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { hasSession, installSessionHandling, onSessionEnded, readCookie } from './session';

const setCsrf = (value) => { document.cookie = `woco_csrf=${value}; path=/`; };
const clearCsrf = () => { document.cookie = 'woco_csrf=; path=/; max-age=0'; };

// An axios instance whose "server" is `respond(config) -> status`.
function fakeClient(respond) {
  const seen = [];
  const client = axios.create({
    adapter: async (config) => {
      seen.push({ url: config.url, method: config.method, csrf: config.headers['X-CSRF-Token'] });
      const status = await respond(config);
      const response = { data: {}, status, statusText: String(status), headers: {}, config };
      if (status >= 400) throw new AxiosError(`HTTP ${status}`, 'ERR_BAD_REQUEST', config, null, response);
      return response;
    },
  });
  installSessionHandling(client, '/api/auth/refresh');
  return { client, seen };
}

afterEach(clearCsrf);

describe('session cookies in the app', () => {
  it('reads the CSRF cookie and knows a session exists', () => {
    expect(hasSession()).toBe(false);
    setCsrf('abc%20def');
    expect(readCookie('woco_csrf')).toBe('abc def');
    expect(hasSession()).toBe(true);
  });

  it('sends the CSRF header on change requests only', async () => {
    setCsrf('tok');
    const { client, seen } = fakeClient(() => 200);
    await client.get('/api/x');
    await client.post('/api/x', {});
    await client.delete('/api/x');
    expect(seen.map((r) => r.csrf)).toEqual([undefined, 'tok', 'tok']);
  });

  it('refreshes once when the access cookie has run out, then repeats the requests', async () => {
    setCsrf('tok');
    let refreshed = false;
    const { client, seen } = fakeClient((config) => {
      if (config.url === '/api/auth/refresh') {
        refreshed = true;
        return 200;
      }
      return refreshed ? 200 : 401;
    });
    const [a, b] = await Promise.all([client.get('/api/a'), client.put('/api/b', {})]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(seen.filter((r) => r.url === '/api/auth/refresh')).toHaveLength(1);
    expect(seen.filter((r) => r.url === '/api/b').map((r) => r.csrf)).toEqual(['tok', 'tok']);
  });

  it('reports the end of the session when the refresh fails', async () => {
    setCsrf('tok');
    const ended = vi.fn();
    const stop = onSessionEnded(ended);
    const { client, seen } = fakeClient(() => 401);
    await expect(client.get('/api/a')).rejects.toThrow('401');
    expect(ended).toHaveBeenCalledTimes(1);
    expect(seen.map((r) => r.url)).toEqual(['/api/a', '/api/auth/refresh']);
    stop();
  });

  it('does not try to refresh without a session', async () => {
    const ended = vi.fn();
    const stop = onSessionEnded(ended);
    const { client, seen } = fakeClient(() => 401);
    await expect(client.get('/api/a')).rejects.toThrow('401');
    expect(seen).toHaveLength(1);
    expect(ended).toHaveBeenCalledTimes(1);
    stop();
  });
});
