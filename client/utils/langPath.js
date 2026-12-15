// Arabic pages live under /ar; English pages have no prefix. Same rules as src/utils/langPath.js.
const AR_PREFIX = '/ar';

const urlLanguage = (pathname = '/') => (pathname === AR_PREFIX || pathname.startsWith(`${AR_PREFIX}/`) ? 'ar' : 'en');

const stripLanguage = (pathname = '/') => (urlLanguage(pathname) === 'ar' ? pathname.slice(AR_PREFIX.length) || '/' : pathname);

const pathFor = (lang, pathname = '/') => {
  const page = stripLanguage(pathname);
  if (lang !== 'ar') return page;
  return page === '/' ? AR_PREFIX : `${AR_PREFIX}${page}`;
};

module.exports = { AR_PREFIX, urlLanguage, stripLanguage, pathFor };
