import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Crosshair } from 'lucide-react';
import { geoOrthographic, geoPath, geoDistance, geoInterpolate } from 'd3-geo';
import { loadWorldShapes, shapeCode } from '../utils/worldShapes';
import { rewind, landCenter, meanCenter, facingRotation, prefersReducedMotion } from '../utils/globe';
import { useGlobeControls } from './globe/useGlobeControls';
import { GlobeBackdrop, GlobeOverlay, PlainCountry } from './globe/GlobeLayers';

// The trip page's globe: the trip's countries highlighted, numbered in the
// order of the itinerary and joined by great-circle arcs. When it comes into
// view it turns to the trip and draws the route one leg after another. It can
// be dragged or arrow-keyed, and turned back with a button. Trips within one
// region are shown closer up, inside the same round frame.

const SIZE = 280;
const RADIUS = SIZE / 2 - 6;
const TURN_MS = 1400;
const DRAW_FROM_MS = 700; // the route starts drawing while the globe is still turning
const LEG_MS = 650;
const MAX_DRAW_MS = 4000; // long trips draw faster
const ARRIVE_FROM = 70; // degrees east of the trip the first turn starts from
const FIT = 0.62; // the farthest stop sits this far out from the middle, as a share of the radius
const MAX_ZOOM = 2.5;

const lonDelta = (from, to) => ((((to - from) % 360) + 540) % 360) - 180;
const easeOut = (x) => 1 - (1 - x) ** 3;
const clamp01 = (x) => Math.max(0, Math.min(1, x));

/**
 * How far to zoom in so the stops spread across the globe's face: 1 for trips
 * over a quarter of the world, up to MAX_ZOOM for one small region.
 */
export function fitZoom(center, points) {
  const spread = Math.max(0, ...points.map((point) => geoDistance(center, point)));
  if (spread >= Math.PI / 2) return 1;
  return Math.max(1, Math.min(MAX_ZOOM, FIT / Math.sin(spread)));
}

/**
 * The route drawn so far, as one MultiLineString: `drawn` counts legs (2.5 is
 * two legs and half the third); null means the whole route.
 */
export function routeSoFar(points, drawn) {
  const legs = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    const done = drawn == null ? 1 : clamp01(drawn - i);
    if (done <= 0) break;
    const [a, b] = [points[i], points[i + 1]];
    legs.push(done >= 1 ? [a, b] : [a, geoInterpolate(a, b)(done)]);
  }
  return legs.length ? { type: 'MultiLineString', coordinates: legs } : null;
}

const TripGlobe = ({ stops }) => {
  const { t, i18n } = useTranslation();
  const ids = useId();
  const svgRef = useRef(null);
  const [shapes, setShapes] = useState(null);
  const [failed, setFailed] = useState(false);
  const [rotation, setRotation] = useState(null);
  const [still] = useState(prefersReducedMotion);
  // 'arrive' for the first turn and drawing, { from } for a turn back, or null.
  const [turn, setTurn] = useState(() => (still ? null : 'arrive'));
  // Legs of the route drawn so far; null once it is all drawn.
  const [drawn, setDrawn] = useState(() => (still ? null : 0));
  const [onScreen, setOnScreen] = useState(() => typeof IntersectionObserver !== 'function');

  useEffect(() => {
    if (onScreen || !svgRef.current) return undefined;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setOnScreen(true);
    }, { threshold: 0.6 });
    observer.observe(svgRef.current);
    return () => observer.disconnect();
  }, [onScreen]);

  useEffect(() => {
    let active = true;
    loadWorldShapes('coarse')
      .then((data) => { if (active) setShapes(data); })
      .catch((error) => {
        console.warn('Could not load country outlines for the globe.', error);
        if (active) setFailed(true);
      });
    return () => { active = false; };
  }, []);

  const codeList = stops.map((stop) => stop.country.code?.toUpperCase() || '').join(',');
  const { byCode, others } = useMemo(() => {
    const codes = new Set(codeList.split(',').filter(Boolean));
    const mine = new Map(), rest = [];
    for (const raw of shapes?.features || []) {
      const feature = rewind(raw);
      const code = shapeCode(raw);
      if (codes.has(code)) mine.set(code, [...(mine.get(code) || []), feature]);
      else rest.push(feature);
    }
    return { byCode: mine, others: rest };
  }, [shapes, codeList]);

  // Each stop's place on the globe and its number in the itinerary; stops without an outline are left out.
  const placed = useMemo(
    () => codeList.split(',')
      .map((code, i) => ({ n: i + 1, point: landCenter(byCode.get(code) || []) }))
      .filter(({ point }) => point),
    [codeList, byCode],
  );
  const points = useMemo(() => placed.map(({ point }) => point), [placed]);
  const { target, zoom } = useMemo(() => {
    if (!points.length) return { target: null, zoom: 1 };
    const center = meanCenter(points);
    return { target: facingRotation(center), zoom: fitZoom(center, points) };
  }, [points]);
  const scale = RADIUS * zoom;
  const arriveFrom = useMemo(() => (target ? [target[0] + ARRIVE_FROM, target[1]] : null), [target]);
  const legs = Math.max(0, points.length - 1);

  useEffect(() => {
    if (!turn || !target || (turn === 'arrive' && !onScreen)) return undefined;
    const arriving = turn === 'arrive';
    const from = arriving ? arriveFrom : turn.from;
    const drawMs = Math.min(MAX_DRAW_MS, legs * LEG_MS);
    const totalMs = arriving ? Math.max(TURN_MS, DRAW_FROM_MS + drawMs) : TURN_MS;
    let frame;
    let startedAt = null;
    const tick = (now) => {
      if (startedAt === null) startedAt = now;
      const elapsed = now - startedAt;
      const k = easeOut(clamp01(elapsed / TURN_MS));
      setRotation([from[0] + lonDelta(from[0], target[0]) * k, from[1] + (target[1] - from[1]) * k]);
      if (arriving) setDrawn(drawMs ? legs * clamp01((elapsed - DRAW_FROM_MS) / drawMs) : null);
      if (elapsed < totalMs) {
        frame = requestAnimationFrame(tick);
      } else {
        setTurn(null);
        setDrawn(null);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [turn, target, arriveFrom, onScreen, legs]);

  const current = rotation || (turn === 'arrive' ? arriveFrom : target) || [0, -20];
  const { onPointerDown, onKeyDown } = useGlobeControls({
    rotation: current,
    setRotation,
    size: SIZE,
    radius: scale,
    svgRef,
    // Turning it by hand ends the opening: show the whole route at once.
    onTurn: () => {
      setTurn(null);
      setDrawn(null);
    },
  });

  if (failed || (shapes && !points.length)) return null;

  const projection = geoOrthographic()
    .scale(scale)
    .translate([SIZE / 2, SIZE / 2])
    .rotate(current)
    .precision(0.5);
  const draw = geoPath(projection);
  // The round frame: the globe's outline when not zoomed in.
  const frame = geoPath(geoOrthographic().scale(RADIUS).translate([SIZE / 2, SIZE / 2]));
  const clipId = `${ids}-frame`;
  const facing = [-current[0], -current[1]];

  const tripPaths = [...byCode.values()].flat().map((feature) => draw(feature)).filter(Boolean).join('');
  const route = routeSoFar(points, drawn);
  const routePath = route && draw(route);
  // Numbered stops on the near side, each shown once the route reaches it.
  const markers = placed
    .filter(({ point }, i) => (drawn == null || i <= drawn) && geoDistance(point, facing) < Math.PI / 2 - 0.03)
    .map(({ n, point }) => ({ n, at: projection(point) }))
    .filter(({ at }) => Math.hypot(at[0] - SIZE / 2, at[1] - SIZE / 2) < RADIUS - 4);

  const away = target && !turn
    && (Math.abs(lonDelta(current[0], target[0])) > 2 || Math.abs(current[1] - target[1]) > 2);
  const turnBack = () => {
    if (still) setRotation(target);
    else setTurn({ from: current });
  };

  const names = new Intl.ListFormat(i18n.language, { type: 'conjunction' }).format(stops.map((stop) => stop.country.name));

  return (
    <figure className="flex flex-col items-center gap-2">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        role="group"
        aria-label={t('tripGlobe.label', { stops: names })}
        tabIndex={0}
        onPointerDown={onPointerDown}
        onKeyDown={onKeyDown}
        className="block w-full max-w-72 cursor-grab touch-pan-y select-none rounded-full focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary-500 active:cursor-grabbing"
      >
        <clipPath id={clipId}>
          <circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} />
        </clipPath>
        <g clipPath={`url(#${clipId})`}>
          <GlobeBackdrop draw={draw} />
          {others.map((feature, i) => {
            const d = draw(feature);
            return d ? <PlainCountry key={i} d={d} /> : null;
          })}
          {tripPaths && (
            <path d={tripPaths} strokeWidth="0.75" data-trip-countries className="fill-primary-200 stroke-primary-400 dark:fill-primary-900 dark:stroke-primary-600" />
          )}
          {routePath && (
            <path
              d={routePath}
              fill="none"
              strokeWidth="2"
              strokeLinecap="round"
              data-route
              className="stroke-primary-600 dark:stroke-primary-300"
            />
          )}
        </g>
        <GlobeOverlay draw={frame} id={`${ids}-shade`} />
        {markers.map(({ n, at }) => (
          <g key={n} transform={`translate(${at[0]} ${at[1]})`} data-stop={n} aria-hidden="true">
            <circle r="8.5" strokeWidth="1.5" className="fill-primary-600 stroke-white dark:fill-primary-400 dark:stroke-gray-900" />
            <text
              textAnchor="middle"
              dominantBaseline="central"
              fontSize="10"
              fontWeight="600"
              className="fill-white dark:fill-gray-950"
            >
              {n}
            </text>
          </g>
        ))}
      </svg>
      <div className="flex h-7 items-center">
        {away && (
          <button
            type="button"
            onClick={turnBack}
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium text-primary-700 hover:bg-primary-50 dark:text-primary-300 dark:hover:bg-primary-500/10"
          >
            <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
            {t('tripGlobe.recenter')}
          </button>
        )}
      </div>
    </figure>
  );
};

export default TripGlobe;
