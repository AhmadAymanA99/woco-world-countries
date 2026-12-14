/** Same rules as utils/slug.js on the server: "Côte d'Ivoire" -> "cote-d-ivoire". */
export const slugify = (name) =>
  String(name || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/**
 * Link to a country page: /countries/japan. The API adds `slug` to every country; if a populated
 * reference lacks it, fall back to the ID (the page then redirects to the slug URL).
 */
export const countryPath = (country) => {
  if (!country) return '/countries';
  if (country.slug) return `/countries/${country.slug}`;
  // Populated references (stories, trips) carry the raw English name: derive the slug from it.
  // A translated (e.g. Arabic) name can't be slugified, so use the ID instead.
  const fromName = /^[\p{Script=Latin}\s\p{P}\d]+$/u.test(country.name || '') ? slugify(country.name) : '';
  return `/countries/${fromName || country._id}`;
};
