import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DollarSign, MapPin, Music, Users } from 'lucide-react';
import { fmtNum, fmtAbbr } from '../../utils/format';

// The fact cards on the country page. Each one renders nothing when the
// country has no data for it.

const FactRow = ({ label, children }) => (
  <div className="flex items-baseline justify-between gap-4 border-b border-gray-100 pb-3 last:border-0 last:pb-0 dark:border-gray-800">
    <span className="text-sm text-gray-500 dark:text-gray-400">{label}</span>
    <span className="text-end font-medium text-gray-900 dark:text-gray-100">{children}</span>
  </div>
);

const CardTitle = ({ icon: Icon, children }) => (
  <h2 className="mb-5 flex items-center gap-2.5 text-2xl text-gray-900 dark:text-white">
    {Icon && <Icon className="h-5 w-5 text-primary-600 dark:text-primary-400" />}
    {children}
  </h2>
);

// The globe (d3-geo and the outlines) downloads only when the card is about to
// scroll into view.
const LocatorGlobe = lazy(() => import('./LocatorGlobe'));

const GlobeWhenVisible = ({ country }) => {
  const box = useRef(null);
  const [near, setNear] = useState(() => typeof IntersectionObserver !== 'function');

  useEffect(() => {
    if (near || !box.current) return undefined;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setNear(true);
    }, { rootMargin: '300px' });
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [near]);

  return (
    <div ref={box} className="mx-auto w-48 shrink-0 @md:mx-0 @md:w-44 @lg:w-52">
      {near && (
        <Suspense fallback={null}>
          <LocatorGlobe country={country} />
        </Suspense>
      )}
    </div>
  );
};

// "35.7°N, 139.7°E", or the reader's language's words for north/south/east/west.
const Coordinates = ({ latitude, longitude }) => {
  const { t } = useTranslation();
  const lat = t(latitude < 0 ? 'countryDetail.latSouth' : 'countryDetail.latNorth', { value: fmtNum(Math.abs(latitude)) });
  const lon = t(longitude < 0 ? 'countryDetail.lonWest' : 'countryDetail.lonEast', { value: fmtNum(Math.abs(longitude)) });
  return <>{t('countryDetail.coordinatesValue', { lat, lon })}</>;
};

const ShareBar = ({ label, value, barClass, labelClass, valueClass }) => (
  <div>
    <div className="mb-1.5 flex justify-between text-sm">
      <span className={labelClass}>{label}</span>
      <span className={valueClass}>{fmtNum(value)}%</span>
    </div>
    <div className="h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
      <div className={`h-full rounded-full ${barClass}`} style={{ width: `${Math.min(100, value || 0)}%` }} />
    </div>
  </div>
);

export const AnthemSection = ({ anthem }) => {
  const { t } = useTranslation();
  if (!anthem || !(anthem.title || anthem.lyrics || anthem.audioUrl)) return null;

  return (
    <div className="card">
      <CardTitle icon={Music}>{t('countryDetail.nationalAnthem')}</CardTitle>
      {anthem.title && (
        <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200 mb-2">
          {anthem.title}
        </h3>
      )}
      {anthem.lyrics && (
        <div className="bg-gray-50 dark:bg-gray-900 p-4 rounded-lg">
          <pre className="whitespace-pre-wrap text-gray-700 dark:text-gray-300 font-serif">
            {anthem.lyrics}
          </pre>
        </div>
      )}
      {anthem.audioUrl && (
        <div className="mt-4">
          <audio controls className="w-full">
            <source src={anthem.audioUrl} type="audio/mpeg" />
            {t('countryDetail.audioUnsupported')}
          </audio>
        </div>
      )}
    </div>
  );
};

export const GeographyAndPopulation = ({ country }) => {
  const { t } = useTranslation();
  const geo = country.geographicLocation;
  const pop = country.population;

  return (
    <div className="grid md:grid-cols-2 gap-6">
      <div className="card @container">
        <CardTitle icon={MapPin}>{t('countryDetail.geographicLocation')}</CardTitle>
        <div className="flex flex-col gap-6 @md:flex-row-reverse @md:items-start">
        <GlobeWhenVisible country={country} />
        <div className="min-w-0 flex-1 space-y-3">
          {geo?.coordinates && (
            <FactRow label={t('countryDetail.coordinates')}>
              <Coordinates latitude={geo.coordinates.latitude} longitude={geo.coordinates.longitude} />
            </FactRow>
          )}
          {geo?.area && (
            <FactRow label={t('countryDetail.area')}>
              {fmtNum(geo.area)} {t('countryDetail.sqKm')}
            </FactRow>
          )}
          {!!geo?.coastline && (
            <FactRow label={t('countryDetail.coastline')}>
              {fmtNum(geo.coastline)} {t('countryDetail.km')}
            </FactRow>
          )}
          {geo?.borders?.length > 0 && (
            <FactRow label={t('countryDetail.borders')}>{geo.borders.join(', ')}</FactRow>
          )}
          {country.climate && (
            <FactRow label={t('countryDetail.climate')}>{country.climate}</FactRow>
          )}
        </div>
        </div>
      </div>

      <div className="card">
        <CardTitle icon={Users}>{t('countryDetail.population')}</CardTitle>
        <div className="space-y-3">
          {pop?.total && (
            <FactRow label={t('countryDetail.totalPopulation')}>{fmtNum(pop.total)}</FactRow>
          )}
          {pop?.density && (
            <FactRow label={t('countryDetail.density')}>
              {fmtNum(pop.density)} {t('countryDetail.peoplePerKm')}
            </FactRow>
          )}
          {pop?.growthRate && (
            <FactRow label={t('countryDetail.growthRate')}>
              {fmtNum(pop.growthRate)}% {t('countryDetail.annually')}
            </FactRow>
          )}
          {pop?.urbanPopulation && (
            <FactRow label={t('countryDetail.urbanPopulation')}>{fmtNum(pop.urbanPopulation)}%</FactRow>
          )}
        </div>
      </div>
    </div>
  );
};

export const EconomySection = ({ gdp }) => {
  const { t } = useTranslation();
  if (!gdp) return null;

  const sectors = ['agriculture', 'industry', 'services'];

  return (
    <div className="card">
      <CardTitle icon={DollarSign}>{t('countryDetail.gdp')}</CardTitle>
      <div className="grid md:grid-cols-2 gap-6">
        <div className="space-y-3">
          {gdp.total && (
            <FactRow label={t('countryDetail.totalGdp')}>${fmtAbbr(gdp.total)}</FactRow>
          )}
          {gdp.perCapita && (
            <FactRow label={t('countryDetail.gdpPerCapita')}>${fmtNum(gdp.perCapita)}</FactRow>
          )}
          {gdp.growthRate && (
            <FactRow label={t('countryDetail.growthRate')}>
              {fmtNum(gdp.growthRate)}% {t('countryDetail.annually')}
            </FactRow>
          )}
        </div>
        {gdp.sectors && (
          <div>
            <h3 className="mb-3 text-sm text-gray-500 dark:text-gray-400">{t('countryDetail.economicSectors')}</h3>
            <div className="space-y-4">
              {sectors.map(sector => gdp.sectors[sector] && (
                <ShareBar
                  key={sector}
                  label={t(`countryDetail.${sector}`)}
                  value={gdp.sectors[sector]}
                  barClass="bg-primary-500"
                  labelClass="text-gray-600 dark:text-gray-400"
                  valueClass="font-medium tabular-nums text-gray-900 dark:text-gray-100"
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const ReligionsSection = ({ religions }) => {
  const { t } = useTranslation();
  if (!(religions?.length > 0)) return null;

  return (
    <div className="card">
      <h2 className="mb-5 text-2xl text-gray-900 dark:text-white">{t('countryDetail.religions')}</h2>
      <div className="grid gap-x-8 gap-y-4 md:grid-cols-2">
        {religions.map((religion, index) => (
          <ShareBar
            key={index}
            label={religion.name}
            value={religion.percentage}
            barClass="bg-amber-500/80"
            labelClass="font-medium text-gray-900 dark:text-gray-100"
            valueClass="tabular-nums text-gray-600 dark:text-gray-400"
          />
        ))}
      </div>
    </div>
  );
};

export const TraditionsSection = ({ traditions }) => {
  const { t } = useTranslation();
  if (!(traditions?.length > 0)) return null;

  return (
    <div className="card">
      <h2 className="mb-5 text-2xl text-gray-900 dark:text-white">{t('countryDetail.traditions')}</h2>
      <div className="grid md:grid-cols-2 gap-6">
        {traditions.map((tradition, index) => (
          <div key={index} className="p-4 border border-gray-200 dark:border-gray-700 rounded-lg">
            <h3 className="font-semibold text-gray-900 dark:text-gray-100 mb-2">{tradition.name}</h3>
            <p className="text-gray-600 dark:text-gray-400 mb-2">{tradition.description}</p>
            <span className="inline-block px-2 py-1 bg-primary-100 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300 text-xs rounded-full">
              {tradition.category}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export const AdditionalInfo = ({ country }) => {
  const { t } = useTranslation();

  return (
    <div className="grid md:grid-cols-2 gap-6">
      <div className="card">
        <h2 className="mb-5 text-2xl text-gray-900 dark:text-white">{t('countryDetail.additionalInfo')}</h2>
        <div className="space-y-3">
          {country.languages?.length > 0 && (
            <FactRow label={t('countryDetail.languages')}>{country.languages.join(', ')}</FactRow>
          )}
          {country.timezone?.length > 0 && (
            <FactRow label={t('countryDetail.timezone')}>{country.timezone.join(', ')}</FactRow>
          )}
          {country.government && (
            <FactRow label={t('countryDetail.government')}>{country.government}</FactRow>
          )}
          {country.independence && (
            <FactRow label={t('countryDetail.independence')}>{country.independence}</FactRow>
          )}
          {country.nationalDay && (
            <FactRow label={t('countryDetail.nationalDay')}>{country.nationalDay}</FactRow>
          )}
        </div>
      </div>
    </div>
  );
};
