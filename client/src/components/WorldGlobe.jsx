import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { geoOrthographic, geoPath, geoGraticule10, geoCentroid, geoDistance, geoArea } from 'd3-geo';
import { loadWorldShapes, shapeCode } from '../utils/worldShapes';
import { countryPath } from '../utils/countryPath';
import { localizeName } from '../utils/format';

// A globe of the user's travels, drawn as SVG from the same country outlines as
// the flat map. Visited countries are green links to their pages; the globe
// turns slowly until the user drags it (or arrow-keys it) and stays still for
// people who prefer reduced motion.

const SIZE = 500;
const RADIUS = SIZE / 2 - 8;
const SPIN = 6; // degrees a second while idle
const KEY_STEP = 10; // degrees per arrow-key press
const MAX_TILT = 75;
const DRAG_THRESHOLD = 4; // px before a press counts as a drag, not a click
const DEG = 180 / Math.PI;

const graticule = geoGraticule10();
const clampTilt = (tilt) => Math.max(-MAX_TILT, Math.min(MAX_TILT, tilt));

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

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

const WorldGlobe = ({ visitedCountries = [] }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const ids = useId();
  const svgRef = useRef(null);
  const dragged = useRef(false);
  const stopDrag = useRef(null);
  const [shapes, setShapes] = useState(null);
  const [failed, setFailed] = useState(false);
  const [rotation, setRotation] = useState(null); // [lambda, phi]; null until it first moves
  const [spinning, setSpinning] = useState(() => !prefersReducedMotion());

  useEffect(() => {
    let active = true;
    loadWorldShapes()
      .then((data) => { if (active) setShapes(data); })
      .catch((error) => {
        console.warn('Could not load country outlines for the globe.', error);
        if (active) setFailed(true);
      });
    return () => { active = false; };
  }, []);

  // End a drag in progress if the globe goes away mid-drag.
  useEffect(() => () => stopDrag.current?.(), []);

  const visitsByCode = useMemo(() => {
    const byCode = new Map();
    for (const visit of visitedCountries) {
      const code = visit.country?.code?.toUpperCase();
      if (code && !byCode.has(code)) byCode.set(code, visit);
    }
    return byCode;
  }, [visitedCountries]);

  const features = useMemo(() => (shapes?.features || []).map(rewind), [shapes]);

  // A country can have several shapes (Australia and its island territories)
  // and far-off parts (France and French Guiana): one link each, with its dot
  // on the largest piece of land.
  const { visitedShapes, otherShapes } = useMemo(() => {
    const byCode = new Map();
    const other = [];
    for (const feature of features) {
      const code = shapeCode(feature);
      const visit = visitsByCode.get(code);
      if (!visit) {
        other.push(feature);
        continue;
      }
      if (!byCode.has(code)) byCode.set(code, { code, visit, features: [] });
      byCode.get(code).features.push(feature);
    }
    const visited = [...byCode.values()].map((entry) => {
      const pieces = entry.features.flatMap(({ geometry }) => (
        geometry.type === 'MultiPolygon'
          ? geometry.coordinates.map((coordinates) => ({ type: 'Polygon', coordinates }))
          : [geometry]
      ));
      const largest = pieces.reduce((a, b) => (geoArea(b) > geoArea(a) ? b : a));
      return { ...entry, centroid: geoCentroid(largest) };
    });
    return { visitedShapes: visited, otherShapes: other };
  }, [features, visitsByCode]);

  // Start turned towards the user's travels.
  const start = useMemo(() => {
    const [lon, lat] = visitedShapes.length ? meanCenter(visitedShapes.map((v) => v.centroid)) : [0, 20];
    return [-lon, clampTilt(-lat)];
  }, [visitedShapes]);

  useEffect(() => {
    if (!spinning || !shapes) return undefined;
    let frame;
    let last = null;
    let onScreen = true;
    const observer = typeof IntersectionObserver === 'function'
      ? new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; })
      : null;
    if (observer && svgRef.current) observer.observe(svgRef.current);
    const tick = (now) => {
      if (last !== null && onScreen) {
        const seconds = Math.min(now - last, 100) / 1000;
        setRotation((current) => {
          const [lambda, phi] = current || start;
          return [(lambda + SPIN * seconds) % 360, phi];
        });
      }
      last = now;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
    };
  }, [spinning, shapes, start]);

  if (failed) {
    return (
      <div className="card text-center text-gray-600 dark:text-gray-400">{t('worldGlobe.loadError')}</div>
    );
  }

  const [lambda, phi] = rotation || start;
  const projection = geoOrthographic()
    .scale(RADIUS)
    .translate([SIZE / 2, SIZE / 2])
    .rotate([lambda, phi])
    .precision(0.5);
  const draw = geoPath(projection);
  const facing = [-lambda, -phi];

  const onPointerDown = (event) => {
    if (event.button !== 0) return;
    stopDrag.current?.();
    dragged.current = false;
    const from = [lambda, phi];
    const startX = event.clientX;
    const startY = event.clientY;
    // Screen pixels to SVG units, then SVG units on the globe's face to degrees.
    const scale = SIZE / (svgRef.current?.getBoundingClientRect().width || SIZE);
    const move = (e) => {
      const dx = (e.clientX - startX) * scale;
      const dy = (e.clientY - startY) * scale;
      if (!dragged.current && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      dragged.current = true;
      setSpinning(false);
      setRotation([from[0] + (dx / RADIUS) * DEG, clampTilt(from[1] - (dy / RADIUS) * DEG)]);
    };
    const stop = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
      stopDrag.current = null;
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
    stopDrag.current = stop;
  };

  const onKeyDown = (event) => {
    const turn = {
      ArrowLeft: [KEY_STEP, 0],
      ArrowRight: [-KEY_STEP, 0],
      // Like panning a map: Up shows more of the north.
      ArrowUp: [0, -KEY_STEP],
      ArrowDown: [0, KEY_STEP],
    }[event.key];
    if (!turn) return;
    event.preventDefault();
    setSpinning(false);
    setRotation([lambda + turn[0], clampTilt(phi + turn[1])]);
  };

  const openCountry = (event, path) => {
    event.preventDefault();
    if (dragged.current) return; // the press was a drag, not a click
    navigate(path);
  };

  const shadeId = `${ids}-shade`;
  const hintId = `${ids}-hint`;

  return (
    <div className="card overflow-hidden p-4 sm:p-6">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        role="group"
        aria-label={t('worldGlobe.label')}
        aria-describedby={hintId}
        tabIndex={0}
        onPointerDown={onPointerDown}
        onKeyDown={onKeyDown}
        className="mx-auto block w-full max-w-[500px] cursor-grab touch-pan-y select-none rounded-full focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary-500 active:cursor-grabbing"
      >
        <defs>
          <radialGradient id={shadeId} cx="38%" cy="32%" r="75%">
            <stop offset="0%" stopColor="#fff" stopOpacity="0.25" />
            <stop offset="65%" stopColor="#fff" stopOpacity="0" />
            <stop offset="100%" stopColor="#0f172a" stopOpacity="0.22" />
          </radialGradient>
        </defs>

        <path d={draw({ type: 'Sphere' })} className="fill-primary-50 dark:fill-gray-900" />
        <path d={draw(graticule)} fill="none" strokeWidth="0.5" className="stroke-primary-100 dark:stroke-gray-800" />

        {otherShapes.map((feature, i) => {
          const d = draw(feature);
          return d ? (
            <path key={i} d={d} strokeWidth="0.5" className="fill-white stroke-gray-300 dark:fill-gray-700 dark:stroke-gray-600" />
          ) : null;
        })}

        {visitedShapes.map(({ code, features: parts, visit, centroid }) => {
          const d = parts.map((part) => draw(part)).filter(Boolean).join('');
          if (!d) return null; // on the far side
          const name = localizeName(visit.country.name);
          const path = countryPath(visit.country);
          const dot = geoDistance(centroid, facing) < Math.PI / 2 - 0.05 ? projection(centroid) : null;
          return (
            <a key={code} href={path} onClick={(e) => openCountry(e, path)} className="group outline-none">
              <title>{name}</title>
              <path d={d} strokeWidth="0.75" className="fill-emerald-500 stroke-emerald-700 transition-colors group-hover:fill-emerald-400 group-focus-visible:fill-emerald-400 dark:stroke-emerald-300" />
              {dot && (
                <circle cx={dot[0]} cy={dot[1]} r="4" strokeWidth="1.5" className="fill-emerald-500 stroke-white group-focus-visible:stroke-primary-600 dark:stroke-gray-900" />
              )}
            </a>
          );
        })}

        <path d={draw({ type: 'Sphere' })} fill={`url(#${shadeId})`} pointerEvents="none" />
        <path d={draw({ type: 'Sphere' })} fill="none" strokeWidth="1" pointerEvents="none" className="stroke-primary-200 dark:stroke-gray-700" />
      </svg>

      <div className="mt-4 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-gray-600 dark:text-gray-400">
        <span className="flex items-center gap-2">
          <span className="inline-block h-3 w-3 rounded-full bg-emerald-500" aria-hidden="true" />
          {t('worldMap.visited')}
        </span>
        <span id={hintId}>{t('worldGlobe.hint')}</span>
      </div>
    </div>
  );
};

export default WorldGlobe;
