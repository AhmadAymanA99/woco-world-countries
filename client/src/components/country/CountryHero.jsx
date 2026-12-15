import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Building, DollarSign, Globe, Heart, Landmark, Plus } from 'lucide-react';
import AddToCollection from '../AddToCollection';
import ImageWithErrorHandling from './ImageWithErrorHandling';
import { fmtNum, fmtAbbr } from '../../utils/format';

// The country page header: flag, name, quick chips, the signed-in actions and
// the key-facts strip.
const CountryHero = ({ country, user, isInWishlist, isVisited, onToggleWishlist, onMarkVisited }) => {
  const { t } = useTranslation();

  const facts = [
    country.population?.total && { label: t('countryDetail.population'), value: fmtAbbr(country.population.total) },
    country.geographicLocation?.area && { label: t('countryDetail.area'), value: `${fmtAbbr(country.geographicLocation.area)} ${t('countryDetail.sqKm')}` },
    country.gdp?.total && { label: t('countryDetail.gdp'), value: `$${fmtAbbr(country.gdp.total)}` },
    country.gdp?.perCapita && { label: t('countryDetail.gdpPerCapita'), value: `$${fmtNum(country.gdp.perCapita)}` },
  ].filter(Boolean);

  return (
    <section className="relative isolate overflow-hidden rounded-3xl border border-gray-200/80 bg-white dark:border-gray-800 dark:bg-gray-900">
      <img src={country.flag} alt="" aria-hidden="true" className="absolute inset-0 -z-10 h-full w-full scale-125 object-cover opacity-25 blur-3xl saturate-150 dark:opacity-20" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-b from-white/40 via-white/70 to-white dark:from-gray-900/30 dark:via-gray-900/70 dark:to-gray-900" />

      <div className="px-6 pb-8 pt-6 sm:px-10 sm:pb-10">
        <Link to="/countries" className="inline-flex items-center gap-1.5 rounded-full bg-white/70 px-3 py-1.5 text-sm font-medium text-gray-700 backdrop-blur-sm transition-colors hover:text-gray-900 dark:bg-gray-950/50 dark:text-gray-300 dark:hover:text-white">
          <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
          <span>{t('countryDetail.backToCountries')}</span>
        </Link>

        <div className="mt-8 flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-end">
            <div className="flag-frame w-40 shrink-0 shadow-lift sm:w-48">
              <ImageWithErrorHandling
                src={country.flag}
                alt={t('countries.flagAlt', { name: country.name })}
                className="aspect-[3/2] w-full object-cover"
              />
            </div>
            <div>
              <p className="eyebrow mb-2">{country.continent}</p>
              <h1 className="text-4xl leading-tight text-gray-900 sm:text-5xl lg:text-6xl dark:text-white">{country.name}</h1>
              <div className="mt-4 flex flex-wrap gap-2">
                {country.capital && (
                  <span className="chip"><Building className="h-3.5 w-3.5" />{country.capital}</span>
                )}
                {country.currency && (
                  <span className="chip"><DollarSign className="h-3.5 w-3.5" />{country.currency}</span>
                )}
                {country.languages?.length > 0 && (
                  <span className="chip"><Globe className="h-3.5 w-3.5" />{country.languages.slice(0, 2).join(', ')}</span>
                )}
              </div>
            </div>
          </div>

          {user && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={onToggleWishlist}
                className={isInWishlist
                  ? 'inline-flex items-center gap-2 rounded-full bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700 ring-1 ring-rose-200 transition-colors hover:bg-rose-100 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-500/30'
                  : 'btn-outline'}
              >
                <Heart className={`h-4 w-4 ${isInWishlist ? 'fill-current' : ''}`} />
                <span>{isInWishlist ? t('countryDetail.inWishlist') : t('countries.addToWishlist')}</span>
              </button>

              <AddToCollection country={country} />

              {user.role === 'admin' && (
                <Link to={`/admin/attractions?country=${country._id}`} className="btn-outline">
                  <Landmark className="h-4 w-4" />
                  <span>{t('nav.manageAttractions')}</span>
                </Link>
              )}

              {!isVisited && (
                <button onClick={onMarkVisited} className="btn-primary">
                  <Plus className="h-4 w-4" />
                  <span>{t('countryDetail.markVisited')}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {facts.length > 0 && (
        <dl className="grid grid-cols-2 border-t border-gray-200/80 bg-white/60 backdrop-blur-sm sm:grid-cols-4 dark:border-gray-800 dark:bg-gray-950/30">
          {facts.map(({ label, value }, i) => (
            <div key={label} className={`px-6 py-5 sm:px-10 ${i > 0 ? 'sm:border-s border-gray-200/80 dark:border-gray-800' : ''} ${i % 2 === 1 ? 'border-s sm:border-s' : ''} ${i >= 2 ? 'border-t sm:border-t-0' : ''}`}>
              <dt className="text-xs font-medium uppercase tracking-wider text-gray-500 rtl:tracking-normal dark:text-gray-400">{label}</dt>
              <dd className="mt-1 font-display text-2xl font-semibold tabular-nums text-gray-900 rtl:font-arabic sm:text-3xl dark:text-white">{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
};

export default CountryHero;
