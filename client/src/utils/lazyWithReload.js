import { lazy } from 'react';

const RELOAD_KEY = 'woco-chunk-reload';

/** True for the errors browsers raise when a code-split file can't be fetched or parsed. */
export const isChunkLoadError = (err) =>
  /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS|is not a valid JavaScript MIME type/i
    .test(String(err?.message || err));

/** Reloads the page once to pick up a new deploy; returns false if we already tried. */
export function reloadOnceForNewVersion() {
  try {
    if (sessionStorage.getItem(RELOAD_KEY)) return false;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    // Storage blocked (private mode): fall through and reload anyway.
  }
  window.location.reload();
  return true;
}

/**
 * React.lazy for route pages. After a deploy, a tab opened on the previous version asks
 * for page files whose hashed names no longer exist. Instead of crashing to a blank page,
 * reload once so the browser fetches the new version.
 */
export default function lazyWithReload(factory) {
  return lazy(() =>
    factory()
      .then((mod) => {
        try { sessionStorage.removeItem(RELOAD_KEY); } catch { /* storage blocked */ }
        return mod;
      })
      .catch((err) => {
        if (isChunkLoadError(err) && reloadOnceForNewVersion()) {
          return new Promise(() => {}); // the page is reloading
        }
        throw err;
      })
  );
}
