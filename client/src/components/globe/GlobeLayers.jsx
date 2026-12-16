import React from 'react';
import { geoGraticule10 } from 'd3-geo';

const graticule = geoGraticule10();
const SPHERE = { type: 'Sphere' };

/** The sea and the latitude/longitude grid, drawn under the countries. */
export const GlobeBackdrop = ({ draw }) => (
  <>
    <path d={draw(SPHERE)} className="fill-primary-50 dark:fill-gray-900" />
    <path d={draw(graticule)} fill="none" strokeWidth="0.5" className="stroke-primary-100 dark:stroke-gray-800" />
  </>
);

/** Light-and-shade and the rim, drawn over the countries; `id` must be unique on the page. */
export const GlobeOverlay = ({ draw, id }) => (
  <>
    <defs>
      <radialGradient id={id} cx="38%" cy="32%" r="75%">
        <stop offset="0%" stopColor="#fff" stopOpacity="0.25" />
        <stop offset="65%" stopColor="#fff" stopOpacity="0" />
        <stop offset="100%" stopColor="#0f172a" stopOpacity="0.22" />
      </radialGradient>
    </defs>
    <path d={draw(SPHERE)} fill={`url(#${id})`} pointerEvents="none" />
    <path d={draw(SPHERE)} fill="none" strokeWidth="1" pointerEvents="none" className="stroke-primary-200 dark:stroke-gray-700" />
  </>
);

/** Land that isn't highlighted. */
export const PlainCountry = ({ d }) => (
  <path d={d} strokeWidth="0.5" className="fill-white stroke-gray-300 dark:fill-gray-700 dark:stroke-gray-600" />
);
