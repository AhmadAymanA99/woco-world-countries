import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Crosshair } from 'lucide-react';
import { geoOrthographic, geoPath, geoDistance } from 'd3-geo';
import { shapeCode } from '../utils/worldShapes';
import { rewind, landCenter, facingRotation, prefersReducedMotion } from '../utils/globe';
import { useGlobeControls } from './globe/useGlobeControls';
import { GlobeBackdrop, GlobeOverlay, PlainCountries } from './globe/GlobeLayers';

// The quiz's globe. It turns to `target` and highlights it: in the quiz's
// colour while the question is open, green once answered (`answered`), with a
// wrong pick (`wrong`) in red. With no target it stays where it is.

const SIZE = 440;
const RADIUS = SIZE / 2 - 8;
const TURN_MS = 1100;
const SMALL_AREA = 70; // square SVG units: below this a highlighted country gets a ring
const START = facingRotation([20, 20]);

const lonDelta = (from, to) => ((((to - from) % 360) + 540) % 360) - 180;
const easeInOut = (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);

const TONES = {
  target: 'fill-primary-600 stroke-primary-800 dark:fill-primary-400 dark:stroke-primary-200',
  right: 'fill-emerald-500 stroke-emerald-700 dark:fill-emerald-400 dark:stroke-emerald-200',
  wrong: 'fill-red-500 stroke-red-700 dark:fill-red-400 dark:stroke-red-200',
};
const RING = { target: 'stroke-primary-600 dark:stroke-primary-400', right: 'stroke-emerald-600 dark:stroke-emerald-400', wrong: 'stroke-red-600 dark:stroke-red-400' };

const QuizGlobe = ({ shapes, target = null, answered = false, wrong = null }) => {
  const { t } = useTranslation();
  const ids = useId();
  const svgRef = useRef(null);
  const [still] = useState(prefersReducedMotion);
  const [rotation, setRotation] = useState(START);
  const [turn, setTurn] = useState(null); // { from, to } while turning

  const { byCode, features } = useMemo(() => {
    const map = new Map();
    const all = [];
    for (const raw of shapes?.features || []) {
      const feature = rewind(raw);
      const code = shapeCode(raw);
      all.push({ code, feature });
      map.set(code, [...(map.get(code) || []), feature]);
    }
    return { byCode: map, features: all };
  }, [shapes]);

  const center = useMemo(() => (target ? landCenter(byCode.get(target) || []) : null), [target, byCode]);
  const facing = useMemo(() => (center ? facingRotation(center) : null), [center]);

  // Turn to each new target. Done from the render that sees a new target, so
  // the turn starts at once; reduced motion (and the first target) jump straight there.
  const [turnedTo, setTurnedTo] = useState(null);
  if (facing && turnedTo !== facing) {
    setTurnedTo(facing);
    // The first question starts facing its country: no turning while the page loads.
    if (still || turnedTo === null) setRotation(facing);
    else setTurn({ from: rotation, to: facing });
  }

  useEffect(() => {
    if (!turn) return undefined;
    const { from, to } = turn;
    let frame;
    let startedAt = null;
    const tick = (now) => {
      if (startedAt === null) startedAt = now;
      const progress = Math.min(1, (now - startedAt) / TURN_MS);
      const k = easeInOut(progress);
      setRotation([from[0] + lonDelta(from[0], to[0]) * k, from[1] + (to[1] - from[1]) * k]);
      if (progress < 1) frame = requestAnimationFrame(tick);
      else setTurn(null);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [turn]);

  const { onPointerDown, onKeyDown } = useGlobeControls({
    rotation,
    setRotation,
    size: SIZE,
    radius: RADIUS,
    svgRef,
    onTurn: () => setTurn(null),
  });

  const projection = geoOrthographic()
    .scale(RADIUS)
    .translate([SIZE / 2, SIZE / 2])
    .rotate(rotation)
    .precision(0.5);
  const draw = geoPath(projection);
  const facingPoint = [-rotation[0], -rotation[1]];

  const toneOf = (code) => {
    if (code === target) return answered ? 'right' : 'target';
    if (code && code === wrong) return 'wrong';
    return null;
  };

  const highlighted = features.filter(({ code }) => toneOf(code));
  const plain = features.filter(({ code }) => !toneOf(code)).map(({ feature }) => feature);

  // Rings for highlighted countries too small to see, on the near side.
  const rings = [target, wrong].filter(Boolean).flatMap((code) => {
    const own = byCode.get(code) || [];
    const middle = landCenter(own);
    if (!middle || geoDistance(middle, facingPoint) > Math.PI / 2 - 0.05) return [];
    if (own.reduce((sum, feature) => sum + draw.area(feature), 0) >= SMALL_AREA) return [];
    const [x, y] = projection(middle);
    return [{ code, x, y, tone: toneOf(code) }];
  });

  const away = facing && !turn
    && (Math.abs(lonDelta(rotation[0], facing[0])) > 2 || Math.abs(rotation[1] - facing[1]) > 2);
  const turnBack = () => {
    if (still) setRotation(facing);
    else setTurn({ from: rotation, to: facing });
  };

  return (
    <figure className="flex flex-col items-center gap-2">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        role="group"
        aria-label={t('quiz.globeLabel')}
        tabIndex={0}
        onPointerDown={onPointerDown}
        onKeyDown={onKeyDown}
        className="block w-full max-w-[17rem] cursor-grab sm:max-w-[26rem] touch-pan-y select-none rounded-full focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary-500 active:cursor-grabbing"
      >
        <GlobeBackdrop draw={draw} />
        <PlainCountries draw={draw} features={plain} />
        {highlighted.map(({ code, feature }, i) => {
          const d = draw(feature);
          const tone = toneOf(code);
          return d ? <path key={i} d={d} strokeWidth="0.75" data-highlight={tone} className={TONES[tone]} /> : null;
        })}
        {rings.map(({ code, x, y, tone }) => (
          <circle key={code} cx={x} cy={y} r="9" fill="none" strokeWidth="2" className={RING[tone]} />
        ))}
        <GlobeOverlay draw={draw} id={`${ids}-shade`} />
      </svg>
      <div className="flex h-7 items-center">
        {away && (
          <button
            type="button"
            onClick={turnBack}
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium text-primary-700 hover:bg-primary-50 dark:text-primary-300 dark:hover:bg-primary-500/10"
          >
            <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
            {t('quiz.recenter')}
          </button>
        )}
      </div>
    </figure>
  );
};

export default QuizGlobe;
