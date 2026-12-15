// Arabic pages live under /ar (/ar, /ar/countries/japan …); English pages have no prefix.
// The address decides the language, so each version can be shared and indexed on its own.
// Keep in step with utils/langPath.js on the server.

export const AR_PREFIX = '/ar';
export const LANG_STORAGE_KEY = 'woco-lang';

/** 'ar' for /ar and /ar/…, otherwise 'en'. */
export const urlLanguage = (pathname = '/') =>
  pathname === AR_PREFIX || pathname.startsWith(`${AR_PREFIX}/`) ? 'ar' : 'en';

/** The page's address without the language prefix: /ar/countries → /countries, /ar → /. */
export const stripLanguage = (pathname = '/') =>
  urlLanguage(pathname) === 'ar' ? pathname.slice(AR_PREFIX.length) || '/' : pathname;

/** A page's address in a language: ('ar', '/countries') → /ar/countries, ('ar', '/') → /ar. */
export const pathFor = (lang, pathname = '/') => {
  const page = stripLanguage(pathname);
  if (lang !== 'ar') return page;
  return page === '/' ? AR_PREFIX : `${AR_PREFIX}${page}`;
};

/**
 * The language a visitor asked for: the one they last picked with the language switch, or
 * for a first visit, their browser's language. Null when there is no reason to move them.
 */
export const preferredLanguage = () => {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'ar' || saved === 'en') return saved;
  } catch {
    // storage blocked: fall through
  }
  return /^ar\b/i.test(navigator.language || '') ? 'ar' : null;
};
