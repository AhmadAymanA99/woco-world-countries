import React, { lazy, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { countriesAPI } from "../utils/api";
import { ArrowRight, ArrowUpRight, Search } from "lucide-react";
import { SEO } from "../components/SEO";
import { useTranslation, Trans } from 'react-i18next';
import { fmtNum, fmtAbbr, localizeName, localizeContinent } from '../utils/format';
import { useAuth } from '../contexts/AuthContext';
import ErrorDisplay from '../components/ErrorDisplay';
import { countryPath } from '../utils/countryPath';
import WhenNearScreen from '../components/globe/WhenNearScreen';

// The globe, d3-geo and the outlines load only when the section nears the screen.
const HomeGlobe = lazy(() => import('../components/HomeGlobe'));

// Flags for the hero "postcard wall", picked for colour variety. Missing codes are skipped.
const HERO_FLAGS = ['JP', 'BR', 'KE', 'IS', 'MX', 'IN', 'ZA', 'IT', 'PE'];

const Home = () => {
    const { t, i18n } = useTranslation();
    const { user } = useAuth();
    const navigate = useNavigate();
    const [query, setQuery] = useState('');

    // One request: every country, most populous first. Continent tiles and featured cards derive from it.
    const { data, isError, refetch } = useQuery({
        queryKey: ["countries", "all", "population", "desc"],
        queryFn: () => countriesAPI.getAll({ sortBy: "population", sortOrder: "desc" }),
    });
    const countries = useMemo(() => data?.data.countries ?? [], [data]);

    const continents = useMemo(() => {
        const map = new Map();
        for (const c of countries) {
            if (!c.continent) continue;
            if (!map.has(c.continent)) map.set(c.continent, []);
            map.get(c.continent).push(c);
        }
        return [...map.entries()].sort((a, b) => b[1].length - a[1].length);
    }, [countries]);

    const heroFlags = useMemo(() => {
        const byCode = new Map(countries.map((c) => [c.code, c]));
        return HERO_FLAGS.map((code) => byCode.get(code)).filter(Boolean);
    }, [countries]);

    const featured = countries.slice(0, 6);
    // Until the countries arrive, placeholders the size of the real content hold
    // their places, so nothing below them jumps when they appear.
    const loading = !data && !isError;
    const pulse = 'animate-pulse rounded-md bg-gray-200/70 dark:bg-gray-800';

    const features = [
        { title: t('home.feature1Title'), description: t('home.feature1Desc'), link: "/countries" },
        { title: t('home.feature2Title'), description: t('home.feature2Desc'), link: "/my-world" },
        { title: t('home.feature3Title'), description: t('home.feature3Desc'), link: "/profile" },
    ];

    const onSearch = (e) => {
        e.preventDefault();
        const q = query.trim();
        navigate(q ? `/countries?q=${encodeURIComponent(q)}` : '/countries');
    };

    return (
        <div className="space-y-24 pb-8">
            <SEO
                title={t('seo.homeTitle')}
                description={t('seo.homeDescription')}
                keywords="countries, world countries, travel tracker, country information, world map, population, GDP, landmarks, cultures, traditions"
                url="/"
            />

            {/* Hero */}
            <section className="grid grid-cols-[minmax(0,1fr)] items-center gap-12 pt-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:pt-12">
                <div className="min-w-0">
                    <p className="eyebrow mb-5">
                        {countries.length > 0
                            ? t('home.heroEyebrow', { countries: fmtNum(countries.length), continents: fmtNum(continents.length) })
                            : '\u00a0'}
                    </p>
                    <h1 className="text-5xl leading-[1.05] text-gray-900 sm:text-6xl lg:text-7xl dark:text-white">
                        <Trans i18nKey="home.heroHeadline" components={[<span key="0" />, <span key="1" className="text-gradient" />]} />
                    </h1>
                    <p className="mt-6 max-w-xl text-lg leading-relaxed text-gray-600 dark:text-gray-400">{t('home.heroLead')}</p>

                    <form onSubmit={onSearch} className="mt-8 flex max-w-xl items-center gap-2 rounded-full border border-gray-200 bg-white p-1.5 shadow-soft focus-within:border-primary-400 focus-within:ring-4 focus-within:ring-primary-500/15 dark:border-gray-800 dark:bg-gray-900">
                        <Search className="ms-3 h-5 w-5 shrink-0 text-gray-400" aria-hidden="true" />
                        <input
                            type="search"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder={t('home.searchPlaceholder')}
                            aria-label={t('home.searchPlaceholder')}
                            className="min-w-0 flex-1 bg-transparent py-2 text-base text-gray-900 placeholder-gray-400 outline-hidden dark:text-white"
                        />
                        <button type="submit" className="btn-primary">{t('home.searchButton')}</button>
                    </form>

                    <div className="mt-6 flex flex-wrap items-center gap-3">
                        <Link to="/countries" className="btn-dark">
                            {t('home.heroExploreBtn')}
                            <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                        </Link>
                        {user ? (
                            <Link to="/my-world" className="btn-outline">{t('home.myWorldBtn')}</Link>
                        ) : (
                            <Link to="/register" className="btn-outline">{t('home.heroStartBtn')}</Link>
                        )}
                    </div>
                </div>

                {/* Postcard wall of flags */}
                {loading && (
                    <div className="relative mx-auto w-full max-w-md lg:max-w-none" aria-hidden="true">
                        <div className="grid grid-cols-3 gap-3 sm:gap-4">
                            {HERO_FLAGS.map((code, i) => (
                                <div key={code} className={`rounded-xl bg-white p-1.5 shadow-lift ring-1 ring-gray-900/5 dark:bg-gray-900 dark:ring-white/10 ${i % 3 === 1 ? 'translate-y-6' : ''}`}>
                                    <div className={`aspect-[4/3] w-full ${pulse}`} />
                                    <div className="px-1 pb-0.5 pt-1.5"><div className={`h-[16.5px] w-2/3 ${pulse}`} /></div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
                {heroFlags.length > 0 && (
                    <div className="relative mx-auto w-full max-w-md lg:max-w-none" aria-hidden="true">
                        <div className="absolute -inset-4 -z-10 rounded-[3rem] sm:-inset-8 bg-gradient-to-br from-primary-100 via-transparent to-amber-100/70 blur-2xl dark:from-primary-500/15 dark:to-amber-500/5" />
                        <div className="grid grid-cols-3 gap-3 sm:gap-4">
                            {heroFlags.map((c, i) => (
                                <Link
                                    key={c._id}
                                    to={countryPath(c)}
                                    tabIndex={-1}
                                    className={`group block ${i % 3 === 1 ? 'translate-y-6' : ''}`}
                                >
                                    <div className={`overflow-hidden rounded-xl bg-white p-1.5 shadow-lift ring-1 ring-gray-900/5 transition-transform duration-300 group-hover:-translate-y-1 group-hover:rotate-0 dark:bg-gray-900 dark:ring-white/10 ${['-rotate-2', 'rotate-1', 'rotate-2', 'rotate-1', '-rotate-1', '-rotate-2', 'rotate-2', '-rotate-1', 'rotate-1'][i]}`}>
                                        <img src={c.flag} alt="" loading="eager" className="aspect-[4/3] w-full rounded-lg object-cover" />
                                        <p className="truncate px-1 pb-0.5 pt-1.5 text-[11px] font-medium text-gray-600 dark:text-gray-400">{localizeName(c.name)}</p>
                                    </div>
                                </Link>
                            ))}
                        </div>
                    </div>
                )}
            </section>

            {isError ? (
                <ErrorDisplay onRetry={refetch} />
            ) : (
                <>
                    {/* Globe */}
                    {(loading || countries.length > 0) && (
                        <section aria-labelledby="home-globe-title">
                            <div className="mb-8">
                                <p className="eyebrow mb-2">{t('homeGlobe.eyebrow')}</p>
                                <h2 id="home-globe-title" className="text-3xl text-gray-900 sm:text-4xl dark:text-white">{t('homeGlobe.title')}</h2>
                                <p className="mt-3 max-w-xl text-gray-600 dark:text-gray-400">{t('homeGlobe.lead')}</p>
                                <Link to="/quiz" className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-primary-600 hover:text-primary-700 dark:text-primary-400">
                                    {t('homeGlobe.quiz')}
                                    <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                                </Link>
                            </div>
                            {loading ? (
                                <div className="mx-auto aspect-square w-full max-w-[30rem] lg:mx-0" />
                            ) : (
                                <WhenNearScreen fallback={<div className="mx-auto aspect-square w-full max-w-[30rem] lg:mx-0" />}>
                                    <HomeGlobe countries={countries} />
                                </WhenNearScreen>
                            )}
                        </section>
                    )}

                    {/* Continents */}
                    {loading && (
                        <section aria-hidden="true">
                            <div className="mb-8">
                                <p className="eyebrow mb-2">{t('home.continentsEyebrow')}</p>
                                <h2 className="text-3xl text-gray-900 sm:text-4xl dark:text-white">{t('home.continentsTitle')}</h2>
                            </div>
                            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                                {Array.from({ length: 6 }, (_, i) => (
                                    <div key={i} className="card flex flex-col justify-between gap-8">
                                        <div>
                                            <div className={`h-8 w-1/2 ${pulse}`} />
                                            <div className={`mt-1 h-5 w-1/3 ${pulse}`} />
                                        </div>
                                        <div className={`h-7 w-3/4 ${pulse}`} />
                                    </div>
                                ))}
                            </div>
                        </section>
                    )}
                    {continents.length > 0 && (
                        <section>
                            <div className="mb-8">
                                <p className="eyebrow mb-2">{t('home.continentsEyebrow')}</p>
                                <h2 className="text-3xl text-gray-900 sm:text-4xl dark:text-white">{t('home.continentsTitle')}</h2>
                            </div>
                            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                                {continents.map(([continent, list]) => (
                                    <Link
                                        key={continent}
                                        to={`/countries?continent=${encodeURIComponent(continent)}`}
                                        className="card card-hover group flex flex-col justify-between gap-8"
                                    >
                                        <div className="flex items-start justify-between gap-4">
                                            <div>
                                                <h3 className="font-display text-2xl font-semibold text-gray-900 rtl:font-arabic dark:text-white">{localizeContinent(continent)}</h3>
                                                <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{t('home.continentCount', { count: fmtNum(list.length) })}</p>
                                            </div>
                                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-gray-200 text-gray-500 transition-colors group-hover:border-primary-600 group-hover:bg-primary-600 group-hover:text-white dark:border-gray-700">
                                                <ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" />
                                            </span>
                                        </div>
                                        <div className="flex flex-wrap gap-1.5">
                                            {list.slice(0, 6).map((c) => (
                                                <img key={c._id} src={c.flag} alt="" loading="lazy" className="h-7 w-10 rounded-[5px] object-cover ring-1 ring-gray-900/10 dark:ring-white/10" />
                                            ))}
                                        </div>
                                    </Link>
                                ))}
                            </div>
                        </section>
                    )}

                    {/* Most populous */}
                    {loading && (
                        <section aria-hidden="true">
                            <div className="mb-8">
                                <p className="eyebrow mb-2">{t('home.populousEyebrow')}</p>
                                <h2 className="text-3xl text-gray-900 sm:text-4xl dark:text-white">{t('home.popularTitle')}</h2>
                            </div>
                            <div className="grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 lg:grid-cols-6">
                                {Array.from({ length: 6 }, (_, i) => (
                                    <div key={i}>
                                        <div className={`aspect-[4/3] rounded-lg ${pulse}`} />
                                        <div className={`mt-3 h-7 w-2/3 ${pulse}`} />
                                        <div className={`mt-0.5 h-5 w-1/2 ${pulse}`} />
                                        <div className={`mt-1.5 h-5 w-1/3 ${pulse}`} />
                                    </div>
                                ))}
                            </div>
                        </section>
                    )}
                    {featured.length > 0 && (
                        <section>
                            <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
                                <div>
                                    <p className="eyebrow mb-2">{t('home.populousEyebrow')}</p>
                                    <h2 className="text-3xl text-gray-900 sm:text-4xl dark:text-white">{t('home.popularTitle')}</h2>
                                </div>
                                <Link to="/countries" className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary-600 hover:text-primary-700 dark:text-primary-400">
                                    {t('home.viewAllCountries')}
                                    <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                                </Link>
                            </div>
                            <div className="grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 lg:grid-cols-6">
                                {featured.map((country, i) => (
                                    <Link key={country._id} to={countryPath(country)} className="group block">
                                        <div className="flag-frame relative aspect-[4/3] shadow-soft transition-all duration-300 group-hover:-translate-y-1 group-hover:shadow-lift">
                                            <img src={country.flag} alt={t('home.flagAlt', { name: localizeName(country.name) })} loading="lazy" className="h-full w-full object-cover" />
                                            <span className="absolute start-3 top-3 rounded-full bg-white/90 px-2.5 py-0.5 text-xs font-semibold text-gray-900 backdrop-blur-sm dark:bg-gray-950/80 dark:text-white">
                                                #{fmtNum(i + 1)}
                                            </span>
                                        </div>
                                        <div className="mt-3">
                                            <div className="min-w-0">
                                                <h3 className="truncate font-display text-lg font-semibold text-gray-900 group-hover:text-primary-600 rtl:font-arabic dark:text-white dark:group-hover:text-primary-400">{localizeName(country.name)}</h3>
                                                <p className="mt-0.5 truncate text-sm text-gray-500 dark:text-gray-400">
                                                    {localizeContinent(country.continent)}{country.capital ? ` · ${country.capital}` : ''}
                                                </p>
                                            </div>
                                            {country.population?.total && (
                                                <p className="mt-1.5 text-sm tabular-nums text-gray-900 dark:text-gray-200">
                                                    <span className="font-semibold">{fmtAbbr(country.population.total)}</span>{' '}
                                                    <span className="text-gray-500 dark:text-gray-400">{t('home.people')}</span>
                                                </p>
                                            )}
                                        </div>
                                    </Link>
                                ))}
                            </div>
                        </section>
                    )}
                </>
            )}

            {/* Features */}
            <section className="border-t border-gray-200 pt-12 dark:border-gray-800">
                <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
                    <div>
                        <p className="eyebrow mb-2">{t('home.featuresEyebrow')}</p>
                        <h2 className="text-3xl text-gray-900 sm:text-4xl dark:text-white">{t('home.featuresTitle')}</h2>
                        <p className="mt-4 max-w-md text-gray-600 dark:text-gray-400">{t('home.featuresDesc')}</p>
                    </div>
                    <div className="grid gap-8 sm:grid-cols-3">
                        {features.map(({ title, description, link }, i) => (
                            <Link key={title} to={link} className="group block">
                                <span className="font-display text-sm font-semibold text-primary-600 tabular-nums dark:text-primary-400">{new Intl.NumberFormat(i18n.language === 'ar' ? 'ar-SA' : 'en-US', { minimumIntegerDigits: 2 }).format(i + 1)}</span>
                                <h3 className="mt-3 text-lg font-semibold text-gray-900 group-hover:text-primary-600 dark:text-white dark:group-hover:text-primary-400">{title}</h3>
                                <p className="mt-2 text-sm leading-relaxed text-gray-600 dark:text-gray-400">{description}</p>
                            </Link>
                        ))}
                    </div>
                </div>
            </section>

            {/* Call to action, for visitors only */}
            {!user && (
                <section className="gradient-bg relative overflow-hidden rounded-3xl px-8 py-14 text-white sm:px-14">
                    <div className="flex flex-col items-start justify-between gap-8 md:flex-row md:items-center">
                        <div className="max-w-xl">
                            <h2 className="text-3xl sm:text-4xl">{t('home.ctaTitle')}</h2>
                            <p className="mt-3 text-lg text-white/75">{t('home.ctaDesc')}</p>
                        </div>
                        <Link to="/register" className="inline-flex shrink-0 items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold text-gray-900 shadow-lift transition-transform hover:-translate-y-0.5">
                            {t('home.ctaButton')}
                            <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                        </Link>
                    </div>
                </section>
            )}
        </div>
    );
};

export default Home;
