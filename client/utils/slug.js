/**
 * URL slug for a country, from its English name: "Bosnia and Herzegovina" -> "bosnia-and-herzegovina",
 * "Côte d'Ivoire" -> "cote-d-ivoire". Keep in sync with src/utils/countryPath.js.
 */
function slugify(name) {
  return String(name || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

module.exports = { slugify };
