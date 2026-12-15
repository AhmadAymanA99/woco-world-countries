// Sign-in lives in httpOnly cookies the app can't read (see utils/session.js
// on the server). The app only sees `woco_csrf`, which it copies into the
// X-CSRF-Token header on change requests and which tells it a session exists.
// When the 15-minute access cookie runs out, a request fails with 401; the
// app then refreshes the session once and repeats the request.

export const CSRF_COOKIE = 'woco_csrf';
const CSRF_HEADER = 'X-CSRF-Token';
const UNSAFE = new Set(['post', 'put', 'patch', 'delete']);

export function readCookie(name) {
  if (typeof document === 'undefined') return null;
  for (const part of document.cookie.split(';')) {
    const at = part.indexOf('=');
    if (at > -1 && part.slice(0, at).trim() === name) {
      try {
        return decodeURIComponent(part.slice(at + 1).trim());
      } catch {
        return part.slice(at + 1).trim();
      }
    }
  }
  return null;
}

/** True while this browser holds a session (it may still need a refresh). */
export const hasSession = () => Boolean(readCookie(CSRF_COOKIE));

const endedListeners = new Set();
/** Call `listener` when the session ends behind the app's back; returns an unsubscribe. */
export function onSessionEnded(listener) {
  endedListeners.add(listener);
  return () => endedListeners.delete(listener);
}
const sessionEnded = () => endedListeners.forEach((listener) => listener());

/**
 * Adds the CSRF header and the refresh-and-retry step to an axios instance.
 * Requests sent with `skipSessionRefresh: true` (refresh and logout) are never retried.
 */
export function installSessionHandling(client, refreshUrl) {
  let refreshing = null;
  const refreshOnce = () => {
    if (!refreshing) {
      refreshing = client
        .post(refreshUrl, null, { skipSessionRefresh: true })
        .then(() => true, () => false)
        .finally(() => {
          refreshing = null;
        });
    }
    return refreshing;
  };

  client.interceptors.request.use((config) => {
    if (UNSAFE.has(String(config.method || 'get').toLowerCase())) {
      const csrf = readCookie(CSRF_COOKIE);
      if (csrf && typeof config.headers?.set === 'function') config.headers.set(CSRF_HEADER, csrf);
      else if (csrf) config.headers = { ...config.headers, [CSRF_HEADER]: csrf };
    }
    return config;
  });

  client.interceptors.response.use(undefined, async (error) => {
    const config = error.config;
    if (error.response?.status !== 401 || !config || config.skipSessionRefresh || config.sessionRetried) {
      throw error;
    }
    // Signed out in another tab, or the session already expired.
    if (!hasSession()) {
      sessionEnded();
      throw error;
    }
    if (await refreshOnce()) {
      config.sessionRetried = true;
      return client(config);
    }
    sessionEnded();
    throw error;
  });
}
