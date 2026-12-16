import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Crosshair } from 'lucide-react';
import { geoOrthographic, geoPath, geoDistance } from 'd3-geo';
import { loadWorldShapes, shapeCode } from '../../utils/worldShapes';
import { rewind, landCenter, facingRotation, prefersReducedMotion } from '../../utils/globe';
import { useGlobeControls } from '../globe/useGlobeControls';
import { GlobeBackdrop, GlobeOverlay, PlainCountry } from '../globe/GlobeLayers';

// A small globe on the country page that turns to show where the country is,
// with the country highlighted. Small countries also get a ring so they can be
// found. It can be dragged or arrow-keyed, and turned back with a button.

const SIZE = 240;
const RADIUS = SIZE / 2 - 6;
const TURN_MS = 1400;
const ARRIVE_FROM = 70; // degrees east of the country the first turn starts from
const SMALL_AREA = 60; // square SVG units: below this the country gets a ring

// Shortest way from one longitude to another, so turning back never goes the long way round.
const lonDelta = (from, to) => ((((to - from) % 360) + 540) % 360) - 180;
const easeOut = (x) => 1 - (1 - x) ** 3;

const LocatorGlobe = ({ country }) => {
  const { t } = useTranslation();
  const ids = useId();
  const svgRef = useRef(null);
  const [shapes, setShapes] = useState(null);
  const [failed, setFailed] = useState(false);
  const [rotation, setRotation] = useState(null);
  // A turn in progress: { from, to } (null ends: the target), or 'arrive' for
  // the first turn to the country, which starts once the outlines are in.
  const [turn, setTurn] = useState(() => (prefersReducedMotion() ? null : 'arrive'));
  // The first turn waits until most of the globe is on screen, so it isn't missed.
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

  const code = country.code?.toUpperCase();
  const { own, others } = useMemo(() => {
    const mine = [], rest = [];
    for (const raw of shapes?.features || []) {
      const feature = rewind(raw);
      (code && shapeCode(raw) === code ? mine : rest).push(feature);
    }
    return { own: mine, others: rest };
  }, [shapes, code]);

  // Where the country is: the middle of its largest piece of land, or its
  // stored coordinates when the outlines have no shape for it.
  const latitude = country.geographicLocation?.coordinates?.latitude;
  const longitude = country.geographicLocation?.coordinates?.longitude;
  const center = useMemo(() => {
    if (!shapes) return null;
    const fromShape = landCenter(own);
    if (fromShape) return fromShape;
    return latitude != null && longitude != null ? [longitude, latitude] : null;
  }, [shapes, own, latitude, longitude]);
  const target = useMemo(() => (center ? facingRotation(center) : null), [center]);
  const arriveFrom = useMemo(() => (target ? [target[0] + ARRIVE_FROM, target[1]] : null), [target]);

  useEffect(() => {
    if (!turn || !target || (turn === 'arrive' && !onScreen)) return undefined;
    const from = turn === 'arrive' ? arriveFrom : turn.from;
    let frame;
    let startedAt = null;
    const tick = (now) => {
      if (startedAt === null) startedAt = now;
      const progress = Math.min(1, (now - startedAt) / TURN_MS);
      const k = easeOut(progress);
      setRotation([from[0] + lonDelta(from[0], target[0]) * k, from[1] + (target[1] - from[1]) * k]);
      if (progress < 1) frame = requestAnimationFrame(tick);
      else setTurn(null);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [turn, target, arriveFrom, onScreen]);

  // Before the first frame of the arrival, show where it starts from.
  const current = rotation || (turn === 'arrive' ? arriveFrom : target) || [0, -20];
  const { onPointerDown, onKeyDown } = useGlobeControls({
    rotation: current,
    setRotation,
    size: SIZE,
    radius: RADIUS,
    svgRef,
    onTurn: () => setTurn(null),
  });

  if (failed || (shapes && !center)) return null;

  const projection = geoOrthographic()
    .scale(RADIUS)
    .translate([SIZE / 2, SIZE / 2])
    .rotate(current)
    .precision(0.5);
  const draw = geoPath(projection);

  const ownPaths = own.map((feature) => draw(feature)).filter(Boolean).join('');
  const ownArea = own.reduce((sum, feature) => sum + draw.area(feature), 0);
  const facing = [-current[0], -current[1]];
  const ring = center && geoDistance(center, facing) < Math.PI / 2 - 0.05 && ownArea < SMALL_AREA
    ? projection(center)
    : null;

  const away = target && !turn
    && (Math.abs(lonDelta(current[0], target[0])) > 2 || Math.abs(current[1] - target[1]) > 2);

  const turnBack = () => {
    if (prefersReducedMotion()) setRotation(target);
    else setTurn({ from: current });
  };

  return (
    <figure className="flex flex-col items-center gap-2">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        role="group"
        aria-label={t('countryGlobe.label', { name: country.name })}
        tabIndex={0}
        onPointerDown={onPointerDown}
        onKeyDown={onKeyDown}
        className="block w-full cursor-grab touch-pan-y select-none rounded-full focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary-500 active:cursor-grabbing"
      >
        <GlobeBackdrop draw={draw} />
        {others.map((feature, i) => {
          const d = draw(feature);
          return d ? <PlainCountry key={i} d={d} /> : null;
        })}
        {ownPaths && (
          <path d={ownPaths} strokeWidth="0.75" data-country={code} className="fill-primary-600 stroke-primary-800 dark:fill-primary-400 dark:stroke-primary-200" />
        )}
        {ring && (
          <circle cx={ring[0]} cy={ring[1]} r="8" fill="none" strokeWidth="2" className="stroke-primary-600 dark:stroke-primary-400" />
        )}
        <GlobeOverlay draw={draw} id={`${ids}-shade`} />
      </svg>
      {/* A fixed-height row, so the page doesn't shift when the button appears. */}
      <div className="flex h-7 items-center">
        {away && (
          <button
            type="button"
            onClick={turnBack}
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium text-primary-700 hover:bg-primary-50 dark:text-primary-300 dark:hover:bg-primary-500/10"
          >
            <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
            {t('countryGlobe.recenter', { name: country.name })}
          </button>
        )}
      </div>
    </figure>
  );
};

export default LocatorGlobe;
