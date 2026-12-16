// Helpers shared by the globes (My World and the country pages), built on d3-geo.
import { geoArea, geoCentroid } from 'd3-geo';

export const DEG = 180 / Math.PI;
export const MAX_TILT = 75;

/** Keeps the globe from tipping over the poles. */
export const clampTilt = (tilt) => Math.max(-MAX_TILT, Math.min(MAX_TILT, tilt));

// GeoJSON files (like ours) trace outer rings counter-clockwise, but d3 reads a
// ring's direction on the sphere and takes those as "everything but this
// country". Flip any polygon that covers more than half the globe. Returns new
// objects: the flat map shares the loaded data.
const fixPolygon = (rings) =>
  geoArea({ type: 'Polygon', coordinates: rings }) > 2 * Math.PI ? rings.map((ring) => [...ring].reverse()) : rings;

export function rewind(feature) {
  const { geometry } = feature;
  if (geometry?.type === 'Polygon') {
    return { ...feature, geometry: { ...geometry, coordinates: fixPolygon(geometry.coordinates) } };
  }
  if (geometry?.type === 'MultiPolygon') {
    return { ...feature, geometry: { ...geometry, coordinates: geometry.coordinates.map(fixPolygon) } };
  }
  return feature;
}

/** Middle of several [longitude, latitude] points, averaged on the sphere so it works across the date line. */
export function meanCenter(points) {
  let x = 0, y = 0, z = 0;
  for (const [lon, lat] of points) {
    const l = lon / DEG, p = lat / DEG;
    x += Math.cos(p) * Math.cos(l);
    y += Math.cos(p) * Math.sin(l);
    z += Math.sin(p);
  }
  const flat = Math.hypot(x, y);
  if (flat < 1e-9 && Math.abs(z) < 1e-9) return [0, 20];
  return [Math.atan2(y, x) * DEG, Math.atan2(z, flat) * DEG];
}

/**
 * The middle of a country's largest piece of land, as [longitude, latitude]:
 * France's is in France, not pulled towards French Guiana. Takes the country's
 * (already rewound) shapes; null when there are none.
 */
export function landCenter(features) {
  const pieces = features.flatMap(({ geometry }) => {
    if (geometry?.type === 'MultiPolygon') return geometry.coordinates.map((coordinates) => ({ type: 'Polygon', coordinates }));
    return geometry ? [geometry] : [];
  });
  if (!pieces.length) return null;
  return geoCentroid(pieces.reduce((a, b) => (geoArea(b) > geoArea(a) ? b : a)));
}

/** The rotation that puts [longitude, latitude] in the middle of the globe. */
export const facingRotation = ([lon, lat]) => [-lon, clampTilt(-lat)];

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
