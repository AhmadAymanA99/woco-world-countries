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
// Vite gives it a hashed file name, so browsers keep it cached until it changes.
import worldShapesUrl from '../assets/world-countries.geo.json?url';

let pending = null;

// Downloads the outlines once per page load; a failed download is retried on
// the next call.
export function loadWorldShapes() {
  if (!pending) {
    pending = fetch(worldShapesUrl)
      .then((response) => {
        if (!response.ok) throw new Error(`World map shapes: HTTP ${response.status}`);
        return response.json();
      })
      .catch((error) => {
        pending = null;
        throw error;
      });
  }
  return pending;
}

// The ISO code stored on a shape, upper case, or '' when it has none.
export const shapeCode = (feature) => (feature?.properties?.c || '').toUpperCase();
