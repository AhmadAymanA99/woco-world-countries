import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Shuffle } from 'lucide-react';
import { geoOrthographic, geoPath, geoContains, geoDistance } from 'd3-geo';
import { loadWorldShapes, shapeCode } from '../utils/worldShapes';
import { countryPath } from '../utils/countryPath';
import { fmtAbbr, isContinent, localizeName, localizeContinent } from '../utils/format';
import { DEG, rewind, landCenter, facingRotation, prefersReducedMotion } from '../utils/globe';
import { useGlobeControls } from './globe/useGlobeControls';
import { GlobeBackdrop, GlobeOverlay, PlainCountry } from './globe/GlobeLayers';

// The home page's globe: every country, turning slowly until touched. Click a
// country, pick a continent or ask for a surprise, and it turns there and shows
// the country beside it. With the arrow keys, the country in the middle is the
// one shown.

const SIZE = 520;
const RADIUS = SIZE / 2 - 8;
const SPIN = 5; // degrees a second while idle
const TURN_MS = 1100;
const NEAR = 6 / DEG; // with the middle over the sea, a country this close still counts
const SMALL_AREA = 80; // square SVG units: below this the picked country gets a ring

// Where each button turns the globe, as [longitude, latitude].
export const CONTINENT_VIEWS = {
  Africa: [18, 3],
  Asia: [88, 32],
  Europe: [15, 50],
  'North America': [-95, 35],
  'South America': [-60, -18],
  Oceania: [150, -20],
};
const START = facingRotation([20, 20]);

const lonDelta = (from, to) => ((((to - from) % 360) + 540) % 360) - 180;
const easeInOut = (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);

/** The app country at [longitude, latitude], or the nearest one within NEAR; null over open sea. */
export function countryAt(point, places) {
  let nearest = null;
  let best = NEAR;
  for (const place of places) {
    if (place.features.some((feature) => geoContains(feature, point))) return place.code;
    const distance = geoDistance(point, place.center);
    if (distance < best) {
      best = distance;
      nearest = place.code;
    }
  }
  return nearest;
}

const HomeGlobe = ({ countries }) => {
  const { t } = useTranslation();
  const ids = useId();
  const svgRef = useRef(null);
  const [shapes, setShapes] = useState(null);
  const [failed, setFailed] = useState(false);
  const [rotation, setRotation] = useState(null);
  const [still] = useState(prefersReducedMotion);
  const [spinning, setSpinning] = useState(() => !still);
  const [turn, setTurn] = useState(null); // { from, to } while turning to a place
  // What the panel shows: a picked country, or ('middle') whatever the arrow keys bring to the middle.
  const [picked, setPicked] = useState(null);
  const [continent, setContinent] = useState(null);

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

  const byCode = useMemo(() => {
    const map = new Map();
    for (const country of countries) if (country.code) map.set(country.code.toUpperCase(), country);
    return map;
  }, [countries]);

  // The app's countries, each with its shapes and the middle of its largest piece of land.
  const { places, others } = useMemo(() => {
    const grouped = new Map();
    const rest = [];
    for (const raw of shapes?.features || []) {
      const code = shapeCode(raw);
      const feature = rewind(raw);
      if (byCode.has(code)) grouped.set(code, [...(grouped.get(code) || []), feature]);
      else rest.push(feature);
    }
    const list = [...grouped].map(([code, features]) => ({ code, features, center: landCenter(features) }))
      .filter((place) => place.center);
    return { places: list, others: rest };
  }, [shapes, byCode]);
  const placeByCode = useMemo(() => new Map(places.map((place) => [place.code, place])), [places]);

  // Turning slowly while idle, paused off screen.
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
          const [lambda, phi] = current || START;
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
  }, [spinning, shapes]);

  // Turning to a picked place.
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

  const current = rotation || START;
  const { onPointerDown, onKeyDown, wasDrag } = useGlobeControls({
    rotation: current,
    setRotation,
    size: SIZE,
    radius: RADIUS,
    svgRef,
    onTurn: () => {
      setSpinning(false);
      setTurn(null);
    },
  });

  const facing = [-current[0], -current[1]];
  const middle = useMemo(
    () => (picked === 'middle' ? countryAt([-current[0], -current[1]], places) : null),
    [picked, current, places],
  );
  const shown = picked === 'middle' ? middle : picked;
  const country = shown ? byCode.get(shown) : null;

  const turnTo = (point) => {
    setSpinning(false);
    const to = facingRotation(point);
    if (still) setRotation(to);
    else setTurn({ from: current, to });
  };

  const pick = (code) => {
    const place = placeByCode.get(code);
    if (!place) return;
    setPicked(code);
    if (continent && !isContinent(byCode.get(code)?.continent, continent)) setContinent(null);
    turnTo(place.center);
  };

  const pickContinent = (name) => {
    setContinent(name);
    setPicked(null);
    turnTo(CONTINENT_VIEWS[name]);
  };

  const surprise = () => {
    const choices = places.filter((place) => place.code !== shown);
    if (choices.length) pick(choices[Math.floor(Math.random() * choices.length)].code);
  };

  const keyDown = (event) => {
    if (event.key.startsWith('Arrow')) setPicked('middle');
    onKeyDown(event);
  };

  if (failed) return null;

  const projection = geoOrthographic()
    .scale(RADIUS)
    .translate([SIZE / 2, SIZE / 2])
    .rotate(current)
    .precision(0.5);
  const draw = geoPath(projection);

  const shownPlace = shown ? placeByCode.get(shown) : null;
  const shownArea = shownPlace ? shownPlace.features.reduce((sum, feature) => sum + draw.area(feature), 0) : 0;
  const ring = shownPlace && shownArea < SMALL_AREA && geoDistance(shownPlace.center, facing) < Math.PI / 2 - 0.05
    ? projection(shownPlace.center)
    : null;

  const continents = Object.keys(CONTINENT_VIEWS);

  return (
    <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        role="group"
        aria-label={t('homeGlobe.label')}
        tabIndex={0}
        onPointerDown={onPointerDown}
        onKeyDown={keyDown}
        className="mx-auto block w-full max-w-[30rem] cursor-grab touch-pan-y select-none rounded-full focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary-500 active:cursor-grabbing"
      >
        <GlobeBackdrop draw={draw} />
        {others.map((feature, i) => {
          const d = draw(feature);
          return d ? <PlainCountry key={i} d={d} /> : null;
        })}
        {places.map(({ code, features }) => {
          const d = features.map((feature) => draw(feature)).filter(Boolean).join('');
          if (!d) return null;
          const tone = code === shown
            ? 'fill-primary-600 stroke-primary-800 dark:fill-primary-400 dark:stroke-primary-200'
            : continent && isContinent(byCode.get(code)?.continent, continent)
              ? 'fill-primary-200 stroke-primary-400 hover:fill-primary-300 dark:fill-primary-900 dark:stroke-primary-700 dark:hover:fill-primary-800'
              : 'fill-white stroke-gray-300 hover:fill-primary-100 dark:fill-gray-700 dark:stroke-gray-600 dark:hover:fill-gray-600';
          return (
            <path
              key={code}
              d={d}
              strokeWidth="0.5"
              data-code={code}
              className={`cursor-pointer transition-colors ${tone}`}
              onClick={() => { if (!wasDrag()) pick(code); }}
            >
              <title>{localizeName(byCode.get(code).name)}</title>
            </path>
          );
        })}
        {ring && (
          <circle cx={ring[0]} cy={ring[1]} r="9" fill="none" strokeWidth="2" className="stroke-primary-600 dark:stroke-primary-400" />
        )}
        <GlobeOverlay draw={draw} id={`${ids}-shade`} />
        {picked === 'middle' && (
          <g aria-hidden="true" strokeWidth="1.5" className="stroke-gray-900/60 dark:stroke-white/70">
            <line x1={SIZE / 2 - 8} x2={SIZE / 2 + 8} y1={SIZE / 2} y2={SIZE / 2} />
            <line x1={SIZE / 2} x2={SIZE / 2} y1={SIZE / 2 - 8} y2={SIZE / 2 + 8} />
          </g>
        )}
      </svg>

      <div className="min-w-0">
        <div role="group" aria-label={t('homeGlobe.continents')} className="flex flex-wrap gap-2">
          {continents.map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={continent === name}
              onClick={() => pickContinent(name)}
              className={`rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors ${continent === name
                ? 'border-primary-600 bg-primary-600 text-white dark:border-primary-400 dark:bg-primary-400 dark:text-gray-950'
                : 'border-gray-200 bg-white text-gray-700 hover:border-primary-400 hover:text-primary-700 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 dark:hover:text-primary-300'}`}
            >
              {localizeContinent(name)}
            </button>
          ))}
          <button
            type="button"
            onClick={surprise}
            disabled={!places.length}
            className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold text-primary-700 hover:bg-primary-50 disabled:opacity-50 dark:text-primary-300 dark:hover:bg-primary-500/10"
          >
            <Shuffle className="h-4 w-4" aria-hidden="true" />
            {t('homeGlobe.surprise')}
          </button>
        </div>

        <div aria-live="polite" className="mt-6 min-h-44">
          {country ? (
            <div className="card flex items-center gap-5">
              <img src={country.flag} alt="" className="aspect-[4/3] w-24 shrink-0 rounded-lg object-cover ring-1 ring-gray-900/10 dark:ring-white/10" />
              <div className="min-w-0">
                <p className="eyebrow">{localizeContinent(country.continent)}</p>
                <h3 className="mt-1 truncate font-display text-2xl font-semibold text-gray-900 rtl:font-arabic dark:text-white">{localizeName(country.name)}</h3>
                <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
                  {country.capital && <>{t('home.capital')}: {country.capital}</>}
                  {country.capital && country.population?.total ? ' · ' : ''}
                  {country.population?.total ? <>{fmtAbbr(country.population.total)} {t('home.people')}</> : null}
                </p>
                <Link to={countryPath(country)} className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-primary-600 hover:text-primary-700 dark:text-primary-400">
                  {t('homeGlobe.open', { name: localizeName(country.name) })}
                  <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                </Link>
              </div>
            </div>
          ) : (
            <p className="rounded-2xl border border-dashed border-gray-300 px-6 py-8 text-center text-gray-500 dark:border-gray-700 dark:text-gray-400">
              {picked === 'middle' ? t('homeGlobe.sea') : t('homeGlobe.empty')}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

export default HomeGlobe;
