import React, { memo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { countriesAPI } from "../utils/api";
import { Search, SortAsc, SortDesc, Grid, List, ArrowRight, Users, DollarSign } from "lucide-react";
import { SEO } from "../components/SEO";
import { useTranslation } from 'react-i18next';
import ErrorDisplay from '../components/ErrorDisplay';
import { localizeName, localizeContinent } from '../utils/format';
import useDebouncedValue from '../utils/useDebouncedValue';
import useProgressiveList from '../utils/useProgressiveList';
import { countryPath } from '../utils/countryPath';

// Making an Intl.NumberFormat is slow, and every card formats two numbers.
const formatters = new Map();
const numberFormat = (locale, options) => {
    const key = `${locale}${JSON.stringify(options || {})}`;
    if (!formatters.has(key)) formatters.set(key, new Intl.NumberFormat(locale, options));
    return formatters.get(key);
};
const formatNumber = (num, lang) => numberFormat(lang === 'ar' ? 'ar-SA' : 'en-US').format(num);

// 1.2B / 34M style, or "1.2 مليار" in Arabic.
const formatAbbr = (num, t, lang) => {
    if (lang === 'ar') {
        const ar = (n) => numberFormat('ar-SA', { maximumFractionDigits: 1 }).format(n);
        if (num >= 1000000000) return `${ar(num / 1000000000)} ${t('common.billion')}`;
        if (num >= 1000000) return `${ar(num / 1000000)} ${t('common.million')}`;
        if (num >= 1000) return `${ar(num / 1000)} ${t('common.thousand')}`;
        return formatNumber(num, lang);
    }
    if (num >= 1e12) return `${(num / 1e12).toFixed(1)}T`;
    if (num >= 1000000000) return `${(num / 1000000000).toFixed(1)}B`;
    if (num >= 1000000) return `${Math.round(num / 1000000)}M`;
    if (num >= 1000) return `${Math.round(num / 1000)}K`;
    return formatNumber(num, lang);
};

const SortButton = ({ field, sortBy, sortOrder, onSort, children }) => (
    <button onClick={() => onSort(field)} className={`flex items-center gap-1 whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${sortBy === field ? "bg-gray-900 text-white dark:bg-white dark:text-gray-900" : "text-gray-600 hover:bg-gray-900/5 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-white"}`}>
        <span>{children}</span>
        {sortBy === field && (sortOrder === "asc" ? <SortAsc className="h-4 w-4" /> : <SortDesc className="h-4 w-4" />)}
    </button>
);

// memo: the list grows a chunk at a time, and cards already shown needn't render again.
const CountryCard = memo(function CountryCard({ country }) {
    const { t, i18n } = useTranslation();
    const fmtAbbr = (num) => formatAbbr(num, t, i18n.language);
    return (
        <Link to={countryPath(country)} className="country-card group block">
            <div className="flag-frame aspect-[3/2] shadow-soft transition-all duration-300 group-hover:-translate-y-1 group-hover:shadow-lift">
                <img src={country.flag} alt={t('countries.flagAlt', { name: localizeName(country.name) })} loading="lazy" className="h-full w-full object-cover" />
            </div>
            <div className="mt-3 flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <h3 className="truncate font-semibold text-gray-900 transition-colors group-hover:text-primary-600 dark:text-gray-100 dark:group-hover:text-primary-400">{localizeName(country.name)}</h3>
                    <p className="truncate text-sm text-gray-500 dark:text-gray-400">
                        {localizeContinent(country.continent)}{country.capital ? ` · ${country.capital}` : ''}
                    </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-0.5 text-xs tabular-nums text-gray-500 dark:text-gray-400">
                    {country.population?.total && (
                        <span className="flex items-center gap-1" title={t('countries.sortPopulation')}>
                            <Users className="h-3 w-3" />{fmtAbbr(country.population.total)}
                        </span>
                    )}
                    {country.gdp?.total && (
                        <span className="flex items-center gap-1" title={t('countries.sortGdp')}>
                            <DollarSign className="h-3 w-3" />{fmtAbbr(country.gdp.total)}
                        </span>
                    )}
                </div>
            </div>
        </Link>
    );
});

const CountryListItem = memo(function CountryListItem({ country }) {
    const { t, i18n } = useTranslation();
    const fmtAbbr = (num) => formatAbbr(num, t, i18n.language);
    return (
        <Link to={countryPath(country)} className="country-row group flex flex-col justify-between gap-3 border-b border-gray-200 px-2 py-3.5 transition-colors hover:bg-white md:flex-row md:items-center dark:border-gray-800 dark:hover:bg-gray-900">
            <div className="flex items-center gap-4 flex-1 min-w-0">
                <img src={country.flag} alt={t('countries.flagAlt', { name: country.name })} loading="lazy" className="h-8 w-12 shrink-0 rounded-md object-cover ring-1 ring-gray-900/10 dark:ring-white/10" />
                <div className="min-w-0 flex-1">
                    <h3 className="font-semibold text-gray-900 dark:text-gray-100 group-hover:text-primary-600 dark:group-hover:text-primary-400 transition-colors truncate">{localizeName(country.name)}</h3>
                    <p className="text-sm text-gray-600 dark:text-gray-400 truncate">{localizeContinent(country.continent)}</p>
                </div>
            </div>
            <div className="flex items-center gap-4 md:gap-6 text-sm text-gray-500 dark:text-gray-400 flex-wrap justify-end">
                {country.capital && <span className="whitespace-nowrap">{country.capital}</span>}
                {country.population?.total && <span className="whitespace-nowrap">{fmtAbbr(country.population.total)}</span>}
                {country.gdp?.total && <span className="whitespace-nowrap">${fmtAbbr(country.gdp.total)}</span>}
                <ArrowRight className="h-4 w-4 text-gray-400 dark:text-gray-500 group-hover:text-primary-600 dark:group-hover:text-primary-400 transition-colors shrink-0 rtl:rotate-180" />
            </div>
        </Link>
    );
});

const Countries = () => {
    const { t, i18n } = useTranslation();
    const fmtNum = (num) => formatNumber(num, i18n.language);

    const [searchParams, setSearchParams] = useSearchParams();
    const continentFromUrl = searchParams.get("continent");

    const [searchTerm, setSearchTerm] = useState(() => searchParams.get("q") || "");
    const debouncedSearch = useDebouncedValue(searchTerm.trim(), 300);
    // The address (?continent=) holds the filter, so links and Back keep it.
    const selectedContinent = continentFromUrl || "all";
    const [sortBy, setSortBy] = useState("name");
    const [sortOrder, setSortOrder] = useState("asc");
    const [viewMode, setViewMode] = useState("grid");

    const { data: continentsData } = useQuery({ queryKey: ["continents"], queryFn: countriesAPI.getContinents });

    const { data: countriesData, isLoading, isError: countriesError, refetch: refetchCountries } = useQuery({ queryKey: ["countries", selectedContinent, sortBy, sortOrder, debouncedSearch], queryFn: () => {
        if (debouncedSearch) {
            return countriesAPI.search(debouncedSearch, 50);
        }
        if (selectedContinent !== "all") {
            return countriesAPI.getByContinent(selectedContinent, { sortBy, sortOrder });
        }
        return countriesAPI.getAll({ continent: selectedContinent, sortBy, sortOrder });
    } });
    const { visible: shownCountries } = useProgressiveList(countriesData?.data.countries, { first: 12, step: 12 });

    const handleSort = (field) => {
        if (sortBy === field) {
            setSortOrder(sortOrder === "asc" ? "desc" : "asc");
        } else {
            setSortBy(field);
            setSortOrder("asc");
        }
    };

    return (
        <div className="space-y-8">
            <SEO 
                title={t('seo.countriesTitle')}
                description={t('countries.seoDescription')}
                keywords={`countries, ${selectedContinent !== 'all' ? selectedContinent : ''}, world map, population, GDP, travel, ${searchTerm}`}
                url={`/countries${searchParams.toString() ? `?${searchParams}` : ''}`}
            />
            {/* Header */}
            <header className="pt-4">
                <h1 className="text-4xl text-gray-900 sm:text-5xl dark:text-white">{t('countries.title')}</h1>
                <p className="mt-3 max-w-2xl text-lg text-gray-600 dark:text-gray-400">{t('countries.description')}</p>
            </header>

            {/* Filters and Search */}
            <div className="sticky top-16 z-30 -mx-4 border-y border-gray-200/70 bg-gray-50/85 px-4 py-3 backdrop-blur-xl dark:border-gray-800/80 dark:bg-gray-950/85">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                    {/* Search */}
                    <div className="flex-1">
                        <div className="relative">
                            <Search className="absolute start-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400 dark:text-gray-500" />
                            <input type="text" placeholder={t('countries.searchPlaceholder')} value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="input-field ps-10" />
                        </div>
                    </div>

                    {/* Continent Filter */}
                    <div className="lg:w-48">
                        <select
                            aria-label={t('countries.filterByContinent')}
                            value={selectedContinent}
                            onChange={(e) => {
                                const value = e.target.value;
                                setSearchParams((current) => {
                                    const next = new URLSearchParams(current);
                                    if (value === "all") next.delete("continent");
                                    else next.set("continent", value);
                                    return next;
                                });
                            }}
                            className="input-field"
                        >
                            <option value="all">{t('countries.allContinents')}</option>
                            {continentsData?.data.map((continent) => (
                                <option key={continent} value={continent}>
                                    {localizeContinent(continent)}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Sort Options */}
                    <div className="flex items-center gap-1 overflow-x-auto">
                        <SortButton field="name" sortBy={sortBy} sortOrder={sortOrder} onSort={handleSort}>{t('countries.sortName')}</SortButton>
                        <SortButton field="continent" sortBy={sortBy} sortOrder={sortOrder} onSort={handleSort}>{t('countries.sortContinent')}</SortButton>
                        <SortButton field="population" sortBy={sortBy} sortOrder={sortOrder} onSort={handleSort}>{t('countries.sortPopulation')}</SortButton>
                        <SortButton field="gdp" sortBy={sortBy} sortOrder={sortOrder} onSort={handleSort}>{t('countries.sortGdp')}</SortButton>
                    </div>

                    {/* View Mode */}
                    <div className="flex items-center gap-0.5 rounded-full bg-gray-900/[0.04] p-1 dark:bg-white/[0.06]">
                        <button onClick={() => setViewMode("grid")} aria-label="Grid" className={`rounded-full p-2 transition-colors ${viewMode === "grid" ? "bg-white text-gray-900 shadow-xs ring-1 ring-gray-200 dark:bg-gray-800 dark:text-white dark:ring-gray-700" : "text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white"}`}>
                            <Grid className="h-4 w-4" />
                        </button>
                        <button onClick={() => setViewMode("list")} aria-label="List" className={`rounded-full p-2 transition-colors ${viewMode === "list" ? "bg-white text-gray-900 shadow-xs ring-1 ring-gray-200 dark:bg-gray-800 dark:text-white dark:ring-gray-700" : "text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white"}`}>
                            <List className="h-4 w-4" />
                        </button>
                    </div>
                </div>
            </div>

            {/* Results */}
            <div className="space-y-4">
                {!isLoading && (
                    <div className="flex justify-between items-center">
                        <h2 className="font-sans text-sm font-medium tracking-normal text-gray-500 dark:text-gray-400">{t('countries.resultsFound', { count: fmtNum(countriesData?.data.total || 0) })}</h2>
                        {searchTerm && (
                            <button onClick={() => setSearchTerm("")} className="text-sm text-primary-600 dark:text-primary-400 hover:text-primary-700 dark:hover:text-primary-600">
                                {t('countries.clearSearch')}
                            </button>
                        )}
                    </div>
                )}
                {isLoading ? (
                    <div className="grid grid-cols-2 gap-x-5 gap-y-8 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                        {Array.from({ length: 8 }, (_, i) => (
                            <div key={i} className="animate-pulse">
                                <div className="aspect-[3/2] rounded-lg bg-gray-200 dark:bg-gray-800" />
                                <div className="mt-3 h-4 w-2/3 rounded-sm bg-gray-200 dark:bg-gray-800" />
                                <div className="mt-2 h-3 w-1/2 rounded-sm bg-gray-200 dark:bg-gray-800" />
                            </div>
                        ))}
                    </div>
                ) : countriesError ? (
                    <ErrorDisplay onRetry={refetchCountries} />
                ) : countriesData?.data.countries.length === 0 ? (
                    <div className="text-center py-12">
                        <div className="text-gray-400 dark:text-gray-500 mb-4">
                            <Search className="h-12 w-12 mx-auto" />
                        </div>
                        <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">{t('countries.noResults')}</h3>
                        <p className="text-gray-600 dark:text-gray-400">{t('countries.adjustSearch')}</p>
                    </div>
                ) : (
                    <div className={viewMode === "grid" ? "grid grid-cols-2 gap-x-5 gap-y-8 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5" : "border-t border-gray-200 dark:border-gray-800"}>
                        {shownCountries.map((country) => (viewMode === "grid" ? <CountryCard key={country._id} country={country} /> : <CountryListItem key={country._id} country={country} />))}
                    </div>
                )}
            </div>
        </div>
    );
};

export default Countries;
