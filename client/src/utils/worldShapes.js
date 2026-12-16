// Country outlines for the world map, shipped with the app.
//
// The file is Natural Earth's 1:50m countries (public domain), cut down with
// mapshaper so each shape keeps only its two-letter ISO code in `c` (empty for
// places without one, such as Somaliland):
//
//   mapshaper -i ne_50m_admin_0_countries.geojson \
//     -each 'c = (ISO_A2_EH && ISO_A2_EH !== "-99") ? ISO_A2_EH : ""' \
//     -filter-fields c -simplify 15% keep-shapes weighted \
//     -o world-countries.geo.json format=geojson precision=0.01
//
// The small globe on country pages uses a coarser copy (about a quarter of the
// download), made from that file. Precision stays at 0.01 so tiny countries
// such as Monaco and Tuvalu keep a shape:
//
//   mapshaper -i world-countries.geo.json -simplify 20% keep-shapes weighted \
//     -o world-countries-coarse.geo.json format=geojson precision=0.01
//
// Vite gives the files hashed names, so browsers keep them cached until they change.
import worldShapesUrl from '../assets/world-countries.geo.json?url';
import coarseShapesUrl from '../assets/world-countries-coarse.geo.json?url';

const urls = { full: worldShapesUrl, coarse: coarseShapesUrl };
const pending = {};

// Downloads the outlines ('full' or 'coarse') once per page load; a failed
// download is retried on the next call.
export function loadWorldShapes(detail = 'full') {
  if (!pending[detail]) {
    pending[detail] = fetch(urls[detail])
      .then((response) => {
        if (!response.ok) throw new Error(`World map shapes: HTTP ${response.status}`);
        return response.json();
      })
      .catch((error) => {
        delete pending[detail];
        throw error;
      });
  }
  return pending[detail];
}

// The ISO code stored on a shape, upper case, or '' when it has none.
export const shapeCode = (feature) => (feature?.properties?.c || '').toUpperCase();
