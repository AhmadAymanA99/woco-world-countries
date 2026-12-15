import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { useAuth } from '../contexts/AuthContext';
import { countriesAPI, usersAPI } from '../utils/api';
import Skeleton from '../components/Skeleton';
import ErrorDisplay from '../components/ErrorDisplay';
import { SEO } from '../components/SEO';
import { fmtAbbr } from '../utils/format';
import CountryHero from '../components/country/CountryHero';
import {
  AnthemSection,
  GeographyAndPopulation,
  EconomySection,
  ReligionsSection,
  TraditionsSection,
  AdditionalInfo,
} from '../components/country/CountryFacts';
import AttractionsSection from '../components/country/AttractionsSection';
import AddVisitModal from '../components/country/AddVisitModal';

const CountryDetail = () => {
  const { t, i18n } = useTranslation();
  // `id` is the URL segment: a slug (/countries/japan) or, for old links, a database ID.
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [showAddVisitForm, setShowAddVisitForm] = useState(false);

  const { data: country, isLoading, isError: countryError, refetch: refetchCountry } = useQuery({ queryKey: ['country', id, i18n.language], queryFn: () => countriesAPI.getById(id), enabled: !!id, staleTime: 0 });

  const countryId = country?.data?._id;

  // Old ID links: switch the address bar to the slug URL without adding a history entry.
  useEffect(() => {
    const slug = country?.data?.slug;
    if (slug && slug !== id && /^[0-9a-fA-F]{24}$/.test(id)) navigate(`/countries/${slug}`, { replace: true });
  }, [country, id, navigate]);

  const { data: visitedCountries, isError: visitedError } = useQuery({ queryKey: ['visited-countries'], queryFn: usersAPI.getVisitedCountries, enabled: !!user });

  const { data: wishlist, isError: wishlistError } = useQuery({ queryKey: ['wishlist'], queryFn: usersAPI.getWishlist, enabled: !!user });

  const addToWishlistMutation = useMutation({
    mutationFn: () => usersAPI.addToWishlist(countryId),
    onSuccess: () => {
      toast.success(t('countryDetail.addedToWishlist'));
      queryClient.invalidateQueries({ queryKey: ['wishlist'] });
    },
    onError: () => toast.error(t('countryDetail.wishlistAddError')),
  });

  const removeFromWishlistMutation = useMutation({
    mutationFn: () => usersAPI.removeFromWishlist(countryId),
    onSuccess: () => {
      toast.success(t('countryDetail.removedFromWishlist'));
      queryClient.invalidateQueries({ queryKey: ['wishlist'] });
    },
    onError: () => toast.error(t('countryDetail.wishlistRemoveError')),
  });

  const isVisited = !visitedError && visitedCountries?.data?.some(
    visit => visit.country?._id === countryId
  );

  const isInWishlist = !wishlistError && wishlist?.data?.some(
    c => c._id === countryId
  );

  const handleToggleWishlist = () => {
    if (isInWishlist) {
      removeFromWishlistMutation.mutate();
    } else {
      addToWishlistMutation.mutate();
    }
  };

  if (isLoading) {
    return (
      <div className="flex justify-center items-center min-h-96 dark:bg-gray-700">
        <Skeleton variant="avatar" className="!h-32 !w-32" />
      </div>
    );
  }

  if (countryError) {
    return (
      <ErrorDisplay onRetry={refetchCountry} />
    );
  }

  if (!country?.data) {
    return (
      <div className="text-center py-12">
        <h2 className="mb-5 text-2xl text-gray-900 dark:text-white">{t('countryDetail.notFound')}</h2>
        <Link to="/countries" className="btn-primary">
          {t('countryDetail.backToCountries')}
        </Link>
      </div>
    );
  }

  const countryData = country.data;

  return (
    <div className="space-y-8">
      <SEO
        title={t('seo.countryDetailTitle', { name: countryData.name })}
        description={t('seo.countryDetailDescription', {
          name: countryData.name,
          continent: countryData.continent,
          populationPart: countryData.population?.total ? t('seo.populationPart', { population: fmtAbbr(countryData.population.total) }) : '',
          capitalPart: countryData.capital ? t('seo.capitalPart', { capital: countryData.capital }) : '',
          interpolation: { escapeValue: false },
        })}
        keywords={`${countryData.name}, ${countryData.continent}, country information, population, GDP, landmarks, travel, ${countryData.capital || ''}`}
        image={countryData.flag}
        url={`/countries/${countryData.slug || countryData._id}`}
      />

      <CountryHero
        country={countryData}
        user={user}
        isInWishlist={isInWishlist}
        isVisited={isVisited}
        onToggleWishlist={handleToggleWishlist}
        onMarkVisited={() => setShowAddVisitForm(true)}
      />
      <AnthemSection anthem={countryData.anthem} />
      <GeographyAndPopulation country={countryData} />
      <EconomySection gdp={countryData.gdp} />
      <ReligionsSection religions={countryData.religions} />
      <TraditionsSection traditions={countryData.traditions} />
      {/* Keyed by country: the filter, map/list choice and open details start fresh on each country. */}
      <AttractionsSection key={countryData._id} country={countryData} />
      <AdditionalInfo country={countryData} />

      {showAddVisitForm && (
        <AddVisitModal countryId={countryId} onClose={() => setShowAddVisitForm(false)} />
      )}
    </div>
  );
};

export default CountryDetail;
