import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { geoOrthographic, geoPath, geoDistance } from 'd3-geo';
import { loadWorldShapes, shapeCode } from '../utils/worldShapes';
import { countryPath } from '../utils/countryPath';
import { localizeName } from '../utils/format';
import { rewind, meanCenter, landCenter, facingRotation, prefersReducedMotion } from '../utils/globe';
import { useGlobeControls } from './globe/useGlobeControls';
import { GlobeBackdrop, GlobeOverlay, PlainCountry } from './globe/GlobeLayers';

// A globe of the user's travels, drawn as SVG from the same country outlines as
// the flat map. Visited countries are green links to their pages, and
// wishlist countries amber ones (a diamond marks them instead of a dot); the globe
// turns slowly until the user drags it (or arrow-keys it) and stays still for
// people who prefer reduced motion.

const SIZE = 500;
const RADIUS = SIZE / 2 - 8;
const SPIN = 6; // degrees a second while idle

const WorldGlobe = ({ visitedCountries = [], wishlist = [] }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const ids = useId();
  const svgRef = useRef(null);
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

  const visitsByCode = useMemo(() => {
    const byCode = new Map();
    for (const visit of visitedCountries) {
      const code = visit.country?.code?.toUpperCase();
      if (code && !byCode.has(code)) byCode.set(code, visit);
    }
    return byCode;
  }, [visitedCountries]);

  // Wishlist countries not visited yet: a visit wins.
  const wishByCode = useMemo(() => {
    const byCode = new Map();
    for (const country of wishlist) {
      const code = country?.code?.toUpperCase();
      if (code && !visitsByCode.has(code) && !byCode.has(code)) byCode.set(code, country);
    }
    return byCode;
  }, [wishlist, visitsByCode]);

  const features = useMemo(() => (shapes?.features || []).map(rewind), [shapes]);

  // A country can have several shapes (Australia and its island territories)
  // and far-off parts (France and French Guiana): one link each, with its dot
  // on the largest piece of land.
  const { visitedShapes, wishShapes, otherShapes } = useMemo(() => {
    const visited = new Map();
    const wished = new Map();
    const other = [];
    for (const feature of features) {
      const code = shapeCode(feature);
      const visit = visitsByCode.get(code);
      const wish = !visit && wishByCode.get(code);
      const group = visit ? visited : wish ? wished : null;
      if (!group) {
        other.push(feature);
        continue;
      }
      if (!group.has(code)) group.set(code, { code, country: visit ? visit.country : wish, features: [] });
      group.get(code).features.push(feature);
    }
    const placed = (group) => [...group.values()]
      .map((entry) => ({ ...entry, centroid: landCenter(entry.features) }))
      .filter((entry) => entry.centroid);
    return { visitedShapes: placed(visited), wishShapes: placed(wished), otherShapes: other };
  }, [features, visitsByCode, wishByCode]);

  // Start turned towards the user's travels, or their wishlist before any travels.
  const start = useMemo(() => {
    const places = visitedShapes.length ? visitedShapes : wishShapes;
    return facingRotation(places.length ? meanCenter(places.map((v) => v.centroid)) : [0, 20]);
  }, [visitedShapes, wishShapes]);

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

  const [lambda, phi] = rotation || start;
  const { onPointerDown, onKeyDown, wasDrag } = useGlobeControls({
    rotation: [lambda, phi],
    setRotation,
    size: SIZE,
    radius: RADIUS,
    svgRef,
    onTurn: () => setSpinning(false),
  });

  if (failed) {
    return (
      <div className="card text-center text-gray-600 dark:text-gray-400">{t('worldGlobe.loadError')}</div>
    );
  }

  const projection = geoOrthographic()
    .scale(RADIUS)
    .translate([SIZE / 2, SIZE / 2])
    .rotate([lambda, phi])
    .precision(0.5);
  const draw = geoPath(projection);
  const facing = [-lambda, -phi];

  const openCountry = (event, path) => {
    event.preventDefault();
    if (wasDrag()) return; // the press was a drag, not a click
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
        <GlobeBackdrop draw={draw} />

        {otherShapes.map((feature, i) => {
          const d = draw(feature);
          return d ? <PlainCountry key={i} d={d} /> : null;
        })}

        {[...wishShapes.map((entry) => ({ ...entry, wish: true })), ...visitedShapes].map(({ code, features: parts, country, centroid, wish }) => {
          const d = parts.map((part) => draw(part)).filter(Boolean).join('');
          if (!d) return null; // on the far side
          const name = localizeName(country.name);
          const path = countryPath(country);
          const dot = geoDistance(centroid, facing) < Math.PI / 2 - 0.05 ? projection(centroid) : null;
          return (
            <a key={code} href={path} onClick={(e) => openCountry(e, path)} className="group outline-none" data-kind={wish ? 'wishlist' : 'visited'}>
              <title>{wish ? t('worldGlobe.wishTitle', { name }) : name}</title>
              {wish ? (
                <>
                  <path d={d} strokeWidth="0.75" className="fill-amber-300 stroke-amber-600 transition-colors group-hover:fill-amber-200 group-focus-visible:fill-amber-200 dark:fill-amber-400 dark:stroke-amber-200" />
                  {dot && (
                    <rect x={dot[0] - 3.5} y={dot[1] - 3.5} width="7" height="7" transform={`rotate(45 ${dot[0]} ${dot[1]})`} strokeWidth="1.5" className="fill-white stroke-amber-700 group-focus-visible:stroke-primary-600" />
                  )}
                </>
              ) : (
                <>
                  <path d={d} strokeWidth="0.75" className="fill-emerald-500 stroke-emerald-700 transition-colors group-hover:fill-emerald-400 group-focus-visible:fill-emerald-400 dark:stroke-emerald-300" />
                  {dot && (
                    <circle cx={dot[0]} cy={dot[1]} r="4" strokeWidth="1.5" className="fill-white stroke-emerald-700 group-focus-visible:stroke-primary-600" />
                  )}
                </>
              )}
            </a>
          );
        })}

        <GlobeOverlay draw={draw} id={shadeId} />
      </svg>

      <div className="mt-4 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-gray-600 dark:text-gray-400">
        <span className="flex items-center gap-2">
          <span className="inline-block h-3 w-3 rounded-full bg-emerald-500" aria-hidden="true" />
          {t('worldMap.visited')}
        </span>
        {wishShapes.length > 0 && (
          <span className="flex items-center gap-2">
            <span className="inline-block h-2.5 w-2.5 rotate-45 border-2 border-amber-600 bg-amber-300 dark:bg-amber-400" aria-hidden="true" />
            {t('worldMap.wishlist')}
          </span>
        )}
        <span id={hintId}>{t('worldGlobe.hint')}</span>
      </div>
    </div>
  );
};

export default WorldGlobe;
