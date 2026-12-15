import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../contexts/AuthContext';
import { countriesAPI, usersAPI } from '../utils/api';
import Skeleton from '../components/Skeleton';
import ErrorDisplay from '../components/ErrorDisplay';
import { fmtNum, fmtAbbr } from '../utils/format';
import { SEO } from '../components/SEO';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { 
  ArrowLeft, 
  MapPin, 
  Users, 
  DollarSign, 
  Music,
  Plus,
  X,
  Globe,
  Mountain,
  Building,
  Star,
  Heart,
  Filter,
  Clock,
  DollarSign as DollarIcon,
  ExternalLink, Landmark
} from 'lucide-react';
import ImageGallery from 'react-image-gallery';
import AddToCollection from '../components/AddToCollection';
import 'react-image-gallery/styles/image-gallery.css';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Fix for default marker icons in react-leaflet
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
});

// Component to handle image loading errors
const ImageWithErrorHandling = ({ src, alt, className, onClick, onError, ...props }) => {
  const [imageError, setImageError] = useState(false);

  const handleError = () => {
    setImageError(true);
    if (onError) onError();
  };

  if (imageError || !src) {
    return null; // Don't render anything if image fails to load or no src
  }

  return (
    <img
      src={src}
      alt={alt}
      className={className}
      onClick={onClick}
      onError={handleError}
      style={{ display: imageError ? 'none' : 'block' }}
      {...props}
    />
  );
};

const CountryDetail = () => {
  const { t, i18n } = useTranslation();
  // `id` is the URL segment: a slug (/countries/japan) or, for old links, a database ID.
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [showAddVisitForm, setShowAddVisitForm] = useState(false);
  const [visitFormData, setVisitFormData] = useState({
    visitDate: '',
    duration: '',
    notes: '',
    rating: 5,
    cities: '',
    activities: ''
  });
  
  const { data: country, isLoading, isError: countryError, refetch: refetchCountry } = useQuery({ queryKey: ['country', id, i18n.language], queryFn: () => countriesAPI.getById(id), enabled: !!id, staleTime: 0 });

  const countryId = country?.data?._id;

  // Old ID links: switch the address bar to the slug URL without adding a history entry.
  useEffect(() => {
    const slug = country?.data?.slug;
    if (slug && slug !== id && /^[0-9a-fA-F]{24}$/.test(id)) navigate(`/countries/${slug}`, { replace: true });
  }, [country, id, navigate]);

  const { data: visitedCountries, isError: visitedError } = useQuery({ queryKey: ['visited-countries'], queryFn: usersAPI.getVisitedCountries, enabled: !!user });

  const { data: wishlist, isError: wishlistError } = useQuery({ queryKey: ['wishlist'], queryFn: usersAPI.getWishlist, enabled: !!user });

  const addToWishlistMutation = useMutation({ mutationFn: () => usersAPI.addToWishlist(countryId), onSuccess: () => {
        toast.success(t('countryDetail.addedToWishlist'));
        queryClient.invalidateQueries({ queryKey: ['wishlist'] });
      },
      onError: () => toast.error(t('countryDetail.wishlistAddError')) });

  const removeFromWishlistMutation = useMutation({ mutationFn: () => usersAPI.removeFromWishlist(countryId), onSuccess: () => {
        toast.success(t('countryDetail.removedFromWishlist'));
        queryClient.invalidateQueries({ queryKey: ['wishlist'] });
      },
      onError: () => toast.error(t('countryDetail.wishlistRemoveError')) });

  const addVisitedCountryMutation = useMutation({ mutationFn: (data) => usersAPI.addVisitedCountry(data), onSuccess: () => {
        toast.success(t('countryDetail.addedToVisited'));
        setShowAddVisitForm(false);
        queryClient.invalidateQueries({ queryKey: ['visited-countries'] });
        queryClient.invalidateQueries({ queryKey: ['wishlist'] });
      },
      onError: () => toast.error(t('countryDetail.visitedAddError')) });

  const isVisited = !visitedError && visitedCountries?.data?.some(
    visit => visit.country?._id === countryId
  );

  const isInWishlist = !wishlistError && wishlist?.data?.some(
    c => c._id === countryId
  );

  const handleAddToWishlist = () => {
    if (isInWishlist) {
      removeFromWishlistMutation.mutate();
    } else {
      addToWishlistMutation.mutate();
    }
  };

  const handleAddVisit = (e) => {
    e.preventDefault();
    const data = {
      countryId,
      ...visitFormData,
      cities: visitFormData.cities.split(',').map(c => c.trim()).filter(c => c),
      activities: visitFormData.activities.split(',').map(a => a.trim()).filter(a => a)
    };
    addVisitedCountryMutation.mutate(data);
  };

  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedAttraction, setSelectedAttraction] = useState(null);
  // Map or list: the map by default when some attraction has coordinates,
  // until the visitor picks one. The pick applies to this country only.
  const [mapPick, setMapPick] = useState({ countryId: null, map: false });
  const hasAttractionsWithCoords = Boolean(country?.data?.touristAttractions?.some(
    a => a.coordinates?.latitude && a.coordinates?.longitude
  ));
  const mapView = mapPick.countryId === countryId ? mapPick.map : hasAttractionsWithCoords;
  const setMapView = (map) => setMapPick({ countryId, map });

  const [imageErrors, setImageErrors] = useState(new Set());

  const getAttractionImages = (attraction) => {
    const images = [];
    // Add images from images array
    if (attraction.images && attraction.images.length > 0) {
      attraction.images.forEach(img => {
        const imageUrl = img.url;
        // Only include images that haven't failed to load
        if (!imageErrors.has(imageUrl)) {
          images.push({
            original: imageUrl,
            thumbnail: imageUrl,
            description: img.caption || attraction.name
          });
        }
      });
    }
    // Add legacy imageUrl if no images array and it hasn't failed
    if (images.length === 0 && attraction.imageUrl && !imageErrors.has(attraction.imageUrl)) {
      images.push({
        original: attraction.imageUrl,
        thumbnail: attraction.imageUrl,
        description: attraction.name
      });
    }
    return images;
  };

  const handleImageError = (imageUrl) => {
    setImageErrors(prev => new Set([...prev, imageUrl]));
  };


  const filteredAttractions = country?.data?.touristAttractions?.filter(attraction => {
    if (selectedCategory === 'all') return true;
    return attraction.category === selectedCategory;
  }) || [];

  const attractionsWithCoords = filteredAttractions.filter(a => a.coordinates?.latitude && a.coordinates?.longitude);
  
  const getMapCenter = () => {
    if (attractionsWithCoords.length === 0) {
      return country?.data?.geographicLocation?.coordinates 
        ? [country.data.geographicLocation.coordinates.latitude, country.data.geographicLocation.coordinates.longitude]
        : [0, 0];
    }
    
    const avgLat = attractionsWithCoords.reduce((sum, a) => sum + a.coordinates.latitude, 0) / attractionsWithCoords.length;
    const avgLng = attractionsWithCoords.reduce((sum, a) => sum + a.coordinates.longitude, 0) / attractionsWithCoords.length;
    return [avgLat, avgLng];
  };

  const categories = [...new Set(country?.data?.touristAttractions?.map(a => a.category).filter(Boolean))];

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
      {/* Hero */}
      <section className="relative isolate overflow-hidden rounded-3xl border border-gray-200/80 bg-white dark:border-gray-800 dark:bg-gray-900">
        <img src={countryData.flag} alt="" aria-hidden="true" className="absolute inset-0 -z-10 h-full w-full scale-125 object-cover opacity-25 blur-3xl saturate-150 dark:opacity-20" />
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
                  src={countryData.flag}
                  alt={t('countries.flagAlt', { name: countryData.name })}
                  className="aspect-[3/2] w-full object-cover"
                />
              </div>
              <div>
                <p className="eyebrow mb-2">{countryData.continent}</p>
                <h1 className="text-4xl leading-tight text-gray-900 sm:text-5xl lg:text-6xl dark:text-white">{countryData.name}</h1>
                <div className="mt-4 flex flex-wrap gap-2">
                  {countryData.capital && (
                    <span className="chip"><Building className="h-3.5 w-3.5" />{countryData.capital}</span>
                  )}
                  {countryData.currency && (
                    <span className="chip"><DollarSign className="h-3.5 w-3.5" />{countryData.currency}</span>
                  )}
                  {countryData.languages?.length > 0 && (
                    <span className="chip"><Globe className="h-3.5 w-3.5" />{countryData.languages.slice(0, 2).join(', ')}</span>
                  )}
                </div>
              </div>
            </div>

            {user && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={handleAddToWishlist}
                  className={isInWishlist
                    ? 'inline-flex items-center gap-2 rounded-full bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700 ring-1 ring-rose-200 transition-colors hover:bg-rose-100 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-500/30'
                    : 'btn-outline'}
                >
                  <Heart className={`h-4 w-4 ${isInWishlist ? 'fill-current' : ''}`} />
                  <span>{isInWishlist ? t('countryDetail.inWishlist') : t('countries.addToWishlist')}</span>
                </button>

                <AddToCollection country={countryData} />

                {user.role === 'admin' && (
                  <Link to={`/admin/attractions?country=${countryData._id}`} className="btn-outline">
                    <Landmark className="h-4 w-4" />
                    <span>{t('nav.manageAttractions')}</span>
                  </Link>
                )}

                {!isVisited && (
                  <button onClick={() => setShowAddVisitForm(true)} className="btn-primary">
                    <Plus className="h-4 w-4" />
                    <span>{t('countryDetail.markVisited')}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Key facts */}
        {(() => {
          const facts = [
            countryData.population?.total && { label: t('countryDetail.population'), value: fmtAbbr(countryData.population.total) },
            countryData.geographicLocation?.area && { label: t('countryDetail.area'), value: `${fmtAbbr(countryData.geographicLocation.area)} ${t('countryDetail.sqKm')}` },
            countryData.gdp?.total && { label: t('countryDetail.gdp'), value: `$${fmtAbbr(countryData.gdp.total)}` },
            countryData.gdp?.perCapita && { label: t('countryDetail.gdpPerCapita'), value: `$${fmtNum(countryData.gdp.perCapita)}` },
          ].filter(Boolean);
          if (!facts.length) return null;
          return (
            <dl className="grid grid-cols-2 border-t border-gray-200/80 bg-white/60 backdrop-blur-sm sm:grid-cols-4 dark:border-gray-800 dark:bg-gray-950/30">
              {facts.map(({ label, value }, i) => (
                <div key={label} className={`px-6 py-5 sm:px-10 ${i > 0 ? 'sm:border-s border-gray-200/80 dark:border-gray-800' : ''} ${i % 2 === 1 ? 'border-s sm:border-s' : ''} ${i >= 2 ? 'border-t sm:border-t-0' : ''}`}>
                  <dt className="text-xs font-medium uppercase tracking-wider text-gray-500 rtl:tracking-normal dark:text-gray-400">{label}</dt>
                  <dd className="mt-1 font-display text-2xl font-semibold tabular-nums text-gray-900 rtl:font-arabic sm:text-3xl dark:text-white">{value}</dd>
                </div>
              ))}
            </dl>
          );
        })()}
      </section>

      {/* Anthem Section */}
      {countryData.anthem && (countryData.anthem.title || countryData.anthem.lyrics || countryData.anthem.audioUrl) && (
        <div className="card">
          <h2 className="mb-5 flex items-center gap-2.5 text-2xl text-gray-900 dark:text-white">
            <Music className="h-5 w-5 text-primary-600 dark:text-primary-400" />
            {t('countryDetail.nationalAnthem')}
          </h2>
          {countryData.anthem.title && (
            <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200 mb-2">
              {countryData.anthem.title}
            </h3>
          )}
          {countryData.anthem.lyrics && (
            <div className="bg-gray-50 dark:bg-gray-900 p-4 rounded-lg">
              <pre className="whitespace-pre-wrap text-gray-700 dark:text-gray-300 font-serif">
                {countryData.anthem.lyrics}
              </pre>
            </div>
          )}
          {countryData.anthem.audioUrl && (
            <div className="mt-4">
              <audio controls className="w-full">
                <source src={countryData.anthem.audioUrl} type="audio/mpeg" />
                {t('countryDetail.audioUnsupported')}
              </audio>
            </div>
          )}
        </div>
      )}

      {/* Geographic Information */}
      <div className="grid md:grid-cols-2 gap-6">
        <div className="card">
          <h2 className="mb-5 flex items-center gap-2.5 text-2xl text-gray-900 dark:text-white">
            <MapPin className="h-5 w-5 text-primary-600 dark:text-primary-400" />
            {t('countryDetail.geographicLocation')}
          </h2>
          <div className="space-y-3">
            {countryData.geographicLocation?.coordinates && (
              <div className="flex items-baseline justify-between gap-4 border-b border-gray-100 pb-3 last:border-0 last:pb-0 dark:border-gray-800">
                <span className="text-sm text-gray-500 dark:text-gray-400">{t('countryDetail.coordinates')}</span>
                <span className="text-end font-medium text-gray-900 dark:text-gray-100">
                  {fmtNum(countryData.geographicLocation.coordinates.latitude)}°N, 
                  {fmtNum(countryData.geographicLocation.coordinates.longitude)}°E
                </span>
              </div>
            )}
            {countryData.geographicLocation?.area && (
              <div className="flex items-baseline justify-between gap-4 border-b border-gray-100 pb-3 last:border-0 last:pb-0 dark:border-gray-800">
                <span className="text-sm text-gray-500 dark:text-gray-400">{t('countryDetail.area')}</span>
                <span className="text-end font-medium text-gray-900 dark:text-gray-100">
                  {fmtNum(countryData.geographicLocation.area)} {t('countryDetail.sqKm')}
                </span>
              </div>
            )}
            {!!countryData.geographicLocation?.coastline && (
              <div className="flex items-baseline justify-between gap-4 border-b border-gray-100 pb-3 last:border-0 last:pb-0 dark:border-gray-800">
                <span className="text-sm text-gray-500 dark:text-gray-400">{t('countryDetail.coastline')}</span>
                <span className="text-end font-medium text-gray-900 dark:text-gray-100">
                  {fmtNum(countryData.geographicLocation.coastline)} {t('countryDetail.km')}
                </span>
              </div>
            )}
            {countryData.geographicLocation?.borders?.length > 0 && (
              <div className="flex items-baseline justify-between gap-4 border-b border-gray-100 pb-3 last:border-0 last:pb-0 dark:border-gray-800">
                <span className="text-sm text-gray-500 dark:text-gray-400">{t('countryDetail.borders')}</span>
                <span className="text-end font-medium text-gray-900 dark:text-gray-100">
                  {countryData.geographicLocation.borders.join(', ')}
                </span>
              </div>
            )}
            {countryData.climate && (
              <div className="flex items-baseline justify-between gap-4 border-b border-gray-100 pb-3 last:border-0 last:pb-0 dark:border-gray-800">
                <span className="text-sm text-gray-500 dark:text-gray-400">{t('countryDetail.climate')}</span>
                <span className="text-end font-medium text-gray-900 dark:text-gray-100">{countryData.climate}</span>
              </div>
            )}
          </div>
        </div>

        <div className="card">
          <h2 className="mb-5 flex items-center gap-2.5 text-2xl text-gray-900 dark:text-white">
            <Users className="h-5 w-5 text-primary-600 dark:text-primary-400" />
            {t('countryDetail.population')}
          </h2>
          <div className="space-y-3">
            {countryData.population?.total && (
              <div className="flex items-baseline justify-between gap-4 border-b border-gray-100 pb-3 last:border-0 last:pb-0 dark:border-gray-800">
                <span className="text-sm text-gray-500 dark:text-gray-400">{t('countryDetail.totalPopulation')}</span>
                <span className="text-end font-medium text-gray-900 dark:text-gray-100">
                  {fmtNum(countryData.population.total)}
                </span>
              </div>
            )}
            {countryData.population?.density && (
              <div className="flex items-baseline justify-between gap-4 border-b border-gray-100 pb-3 last:border-0 last:pb-0 dark:border-gray-800">
                <span className="text-sm text-gray-500 dark:text-gray-400">{t('countryDetail.density')}</span>
                <span className="text-end font-medium text-gray-900 dark:text-gray-100">
                  {fmtNum(countryData.population.density)} {t('countryDetail.peoplePerKm')}
                </span>
              </div>
            )}
            {countryData.population?.growthRate && (
              <div className="flex items-baseline justify-between gap-4 border-b border-gray-100 pb-3 last:border-0 last:pb-0 dark:border-gray-800">
                <span className="text-sm text-gray-500 dark:text-gray-400">{t('countryDetail.growthRate')}</span>
                <span className="text-end font-medium text-gray-900 dark:text-gray-100">
                                      {fmtNum(countryData.population.growthRate)}% {t('countryDetail.annually')}
                </span>
              </div>
            )}
            {countryData.population?.urbanPopulation && (
              <div className="flex items-baseline justify-between gap-4 border-b border-gray-100 pb-3 last:border-0 last:pb-0 dark:border-gray-800">
                <span className="text-sm text-gray-500 dark:text-gray-400">{t('countryDetail.urbanPopulation')}</span>
                <span className="text-end font-medium text-gray-900 dark:text-gray-100">
                  {fmtNum(countryData.population.urbanPopulation)}%
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* GDP Section */}
      {countryData.gdp && (
        <div className="card">
          <h2 className="mb-5 flex items-center gap-2.5 text-2xl text-gray-900 dark:text-white">
            <DollarSign className="h-5 w-5 text-primary-600 dark:text-primary-400" />
            {t('countryDetail.gdp')}
          </h2>
          <div className="grid md:grid-cols-2 gap-6">
            <div className="space-y-3">
              {countryData.gdp.total && (
                <div className="flex items-baseline justify-between gap-4 border-b border-gray-100 pb-3 last:border-0 last:pb-0 dark:border-gray-800">
                  <span className="text-sm text-gray-500 dark:text-gray-400">{t('countryDetail.totalGdp')}</span>
                  <span className="text-end font-medium text-gray-900 dark:text-gray-100">
                    ${fmtAbbr(countryData.gdp.total)}
                  </span>
                </div>
              )}
              {countryData.gdp.perCapita && (
                <div className="flex items-baseline justify-between gap-4 border-b border-gray-100 pb-3 last:border-0 last:pb-0 dark:border-gray-800">
                  <span className="text-sm text-gray-500 dark:text-gray-400">{t('countryDetail.gdpPerCapita')}</span>
                  <span className="text-end font-medium text-gray-900 dark:text-gray-100">
                    ${fmtNum(countryData.gdp.perCapita)}
                  </span>
                </div>
              )}
              {countryData.gdp.growthRate && (
                <div className="flex items-baseline justify-between gap-4 border-b border-gray-100 pb-3 last:border-0 last:pb-0 dark:border-gray-800">
<span className="text-sm text-gray-500 dark:text-gray-400">{t('countryDetail.growthRate')}</span>
                  <span className="text-end font-medium text-gray-900 dark:text-gray-100">
                    {fmtNum(countryData.gdp.growthRate)}% {t('countryDetail.annually')}
                  </span>
                </div>
              )}
            </div>
            {countryData.gdp.sectors && (
              <div>
                <h3 className="mb-3 text-sm text-gray-500 dark:text-gray-400">{t('countryDetail.economicSectors')}</h3>
                <div className="space-y-4">
                  {countryData.gdp.sectors.agriculture && (
                    <div>
                      <div className="mb-1.5 flex justify-between text-sm">
                        <span className="text-gray-600 dark:text-gray-400">{t('countryDetail.agriculture')}</span>
                        <span className="font-medium tabular-nums text-gray-900 dark:text-gray-100">{fmtNum(countryData.gdp.sectors.agriculture)}%</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                        <div className="h-full rounded-full bg-primary-500" style={{ width: `${Math.min(100, countryData.gdp.sectors.agriculture)}%` }} />
                      </div>
                    </div>
                  )}
                  {countryData.gdp.sectors.industry && (
                    <div>
                      <div className="mb-1.5 flex justify-between text-sm">
                        <span className="text-gray-600 dark:text-gray-400">{t('countryDetail.industry')}</span>
                        <span className="font-medium tabular-nums text-gray-900 dark:text-gray-100">{fmtNum(countryData.gdp.sectors.industry)}%</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                        <div className="h-full rounded-full bg-primary-500" style={{ width: `${Math.min(100, countryData.gdp.sectors.industry)}%` }} />
                      </div>
                    </div>
                  )}
                  {countryData.gdp.sectors.services && (
                    <div>
                      <div className="mb-1.5 flex justify-between text-sm">
                        <span className="text-gray-600 dark:text-gray-400">{t('countryDetail.services')}</span>
                        <span className="font-medium tabular-nums text-gray-900 dark:text-gray-100">{fmtNum(countryData.gdp.sectors.services)}%</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                        <div className="h-full rounded-full bg-primary-500" style={{ width: `${Math.min(100, countryData.gdp.sectors.services)}%` }} />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Religions */}
      {countryData.religions?.length > 0 && (
        <div className="card">
          <h2 className="mb-5 text-2xl text-gray-900 dark:text-white">{t('countryDetail.religions')}</h2>
          <div className="grid gap-x-8 gap-y-4 md:grid-cols-2">
            {countryData.religions.map((religion, index) => (
              <div key={index}>
                <div className="mb-1.5 flex justify-between text-sm">
                  <span className="font-medium text-gray-900 dark:text-gray-100">{religion.name}</span>
                  <span className="tabular-nums text-gray-600 dark:text-gray-400">{fmtNum(religion.percentage)}%</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                  <div className="h-full rounded-full bg-amber-500/80" style={{ width: `${Math.min(100, religion.percentage || 0)}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Traditions */}
      {countryData.traditions?.length > 0 && (
        <div className="card">
          <h2 className="mb-5 text-2xl text-gray-900 dark:text-white">{t('countryDetail.traditions')}</h2>
          <div className="grid md:grid-cols-2 gap-6">
            {countryData.traditions.map((tradition, index) => (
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
      )}

      {/* Tourist Attractions */}
      {countryData.touristAttractions?.length > 0 && (
        <div className="space-y-6">
          <div className="card">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between mb-6">
                <h2 className="mb-4 flex items-center gap-2.5 text-2xl text-gray-900 md:mb-0 dark:text-white">
                  <Mountain className="h-5 w-5 text-primary-600 dark:text-primary-400" />
                  {t('countryDetail.touristAttractions')} ({fmtNum(countryData.touristAttractions.length)})
              </h2>
              
              {/* Filter and View Toggle */}
              <div className="flex items-center gap-4">
                {categories.length > 0 && (
                  <div className="flex items-center gap-2">
                    <Filter className="h-4 w-4 text-gray-600 dark:text-gray-400" />
                    <select
                      value={selectedCategory}
                      onChange={(e) => setSelectedCategory(e.target.value)}
                      className="input-field py-1 text-sm"
                    >
                      <option value="all">{t('countryDetail.allCategories')}</option>
                      {categories.map(cat => (
                        <option key={cat} value={cat}>{cat.charAt(0).toUpperCase() + cat.slice(1)}</option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="flex items-center gap-2 bg-gray-100 dark:bg-gray-800 rounded-lg p-1">
                  <button
                    onClick={() => setMapView(true)}
                    className={`px-3 py-1 rounded-sm text-sm transition-colors ${
mapView ? 'bg-white dark:bg-gray-700 shadow-xs dark:shadow-gray-900/50 text-gray-900 dark:text-gray-100' : 'text-gray-600 dark:text-gray-400'
                    }`}
                  >
                    {t('countryDetail.map')}
                  </button>
                  <button
                    onClick={() => setMapView(false)}
                    className={`px-3 py-1 rounded-sm text-sm transition-colors ${
                      !mapView ? 'bg-white dark:bg-gray-700 shadow-xs dark:shadow-gray-900/50 text-gray-900 dark:text-gray-100' : 'text-gray-600 dark:text-gray-400'
                    }`}
                  >
                    {t('countryDetail.listView')}
                  </button>
                </div>
              </div>
            </div>

            {/* Map View */}
            {mapView && (
              <div className="mb-6" style={{ height: attractionsWithCoords.length > 0 ? '500px' : '300px' }}>
                {attractionsWithCoords.length > 0 ? (
                  <MapContainer
                    center={getMapCenter()}
                    zoom={attractionsWithCoords.length === 1 ? 10 : 7}
                    style={{ height: '100%', width: '100%' }}
                    scrollWheelZoom={true}
                  >
                    <TileLayer
                      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    />
                    {attractionsWithCoords.map((attraction, index) => (
                      <Marker
                        key={index}
                        position={[attraction.coordinates.latitude, attraction.coordinates.longitude]}
                        eventHandlers={{
                          click: () => setSelectedAttraction(attraction)
                        }}
                      >
                        <Popup>
                          <div className="text-center">
                            <h3 className="font-semibold text-gray-900 dark:text-gray-100 mb-1">{attraction.name}</h3>
                            {attraction.location && (
                              <p className="text-sm text-gray-600 dark:text-gray-400">{attraction.location}</p>
                            )}
                            {attraction.rating && (
                              <div className="flex items-center justify-center gap-1 mt-1">
                                <Star className="h-3 w-3 text-yellow-400 fill-current" />
                                <span className="text-xs">{fmtNum(attraction.rating)}/5</span>
                              </div>
                            )}
                          </div>
                        </Popup>
                      </Marker>
                    ))}
                  </MapContainer>
                ) : (
                  <div className="flex items-center justify-center h-full bg-gray-100 dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700">
                    <p className="text-gray-500 dark:text-gray-400">{t('countryDetail.noCoordinates') || 'No locations with coordinates available'}</p>
                  </div>
                )}
              </div>
            )}

            {/* Attractions Grid/List */}
            {!mapView ? (
              filteredAttractions.length > 0 ? (
              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredAttractions.map((attraction, index) => {
                  const images = getAttractionImages(attraction);
                  return (
                    <div key={index} className="border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden hover:shadow-lg dark:hover:shadow-gray-900/50 transition-shadow">
                      {/* Images */}
                      {images.length > 0 ? (
                        <div className="relative h-48">
                          {images.length === 1 ? (
                            <ImageWithErrorHandling
                              src={images[0].original}
                              alt={attraction.name}
                              className="w-full h-full object-cover cursor-pointer"
                              onClick={() => setSelectedAttraction(attraction)}
                              onError={() => handleImageError(images[0].original)}
                            />
                          ) : (
                            <div className="relative h-full">
                              <ImageWithErrorHandling
                                src={images[0].original}
                                alt={attraction.name}
                                className="w-full h-full object-cover cursor-pointer"
                                onClick={() => setSelectedAttraction(attraction)}
                                onError={() => handleImageError(images[0].original)}
                              />
                              {images.length > 1 && (
                                <div className="absolute bottom-2 end-2 bg-black/60 text-white px-2 py-1 rounded-sm text-xs">
                                  {t('countryDetail.moreImages', { count: fmtNum(images.length - 1) })}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      ) : null}
                      
                      {/* Content */}
                      <div className="p-4">
                        <div className="flex items-start justify-between mb-2">
                          <h3 className="font-semibold text-gray-900 dark:text-gray-100 text-lg">{attraction.name}</h3>
                          {attraction.rating && (
                            <div className="flex items-center gap-1 shrink-0 ms-2">
                              <Star className="h-4 w-4 text-yellow-400 fill-current" />
                              <span className="text-sm text-gray-600 dark:text-gray-400">{fmtNum(attraction.rating)}</span>
                            </div>
                          )}
                        </div>
                        
                        {attraction.description && (
                          <p className="text-gray-600 dark:text-gray-400 text-sm mb-3 line-clamp-2">{attraction.description}</p>
                        )}
                        
                        {attraction.location && (
                          <div className="flex items-center gap-1 text-sm text-gray-500 dark:text-gray-400 mb-2">
                            <MapPin className="h-3 w-3" />
                            <span>{attraction.location}</span>
                          </div>
                        )}
                        
                        <div className="flex items-center justify-between mt-3 pt-3 border-t border-gray-100 dark:border-gray-700">
                          {attraction.category && (
                            <span className="inline-block px-2 py-1 bg-primary-100 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300 text-xs rounded-full capitalize">
                              {attraction.category}
                            </span>
                          )}
                          {images.length > 1 && (
                            <button
                              onClick={() => setSelectedAttraction(attraction)}
                              className="text-xs text-primary-600 dark:text-primary-400 hover:text-primary-700 font-medium"
                            >
                              {t('countryDetail.viewPhotos', { count: fmtNum(images.length) })}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              ) : (
                <div className="text-center py-8">
                  <p className="text-gray-600 dark:text-gray-400">{t('countryDetail.noAttractions')}</p>
                </div>
              )
            ) : null}
          </div>

          {/* Attraction Detail Modal */}
          {selectedAttraction && (
            <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 !mt-0" style={{ zIndex: 9999 }} onClick={() => setSelectedAttraction(null)}>
              <div className="bg-white dark:bg-gray-800 rounded-lg max-w-4xl w-full max-h-[90vh] overflow-y-auto" style={{ zIndex: 10000 }} onClick={(e) => e.stopPropagation()}>
                <div className="sticky top-0 bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 p-4 flex justify-between items-center z-10">
                  <h2 className="text-2xl font-bold text-gray-900 dark:text-gray-100">{selectedAttraction.name}</h2>
                  <button
                    onClick={() => setSelectedAttraction(null)}
                    className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-400"
                  >
                    <X className="h-6 w-6" />
                  </button>
                </div>
                
                <div className="p-6">
                  {/* Image Gallery */}
                  {(() => {
                    const modalImages = getAttractionImages(selectedAttraction);
                    // Filter out images that have already failed
                    const validImages = modalImages.filter(img => 
                      img.original && !imageErrors.has(img.original)
                    );
                    return validImages.length > 0 && (
                      <div className="mb-6">
                        <ImageGallery 
                          items={validImages}
                          showPlayButton={false}
                          showFullscreenButton={true}
                        />
                      </div>
                    );
                  })()}
                  
                  {/* Details */}
                  <div className="space-y-4">
                    {selectedAttraction.description && (
                      <p className="text-gray-700 dark:text-gray-300 leading-relaxed">{selectedAttraction.description}</p>
                    )}
                    
                    <div className="grid md:grid-cols-2 gap-4">
                      {selectedAttraction.location && (
                        <div className="flex items-start gap-2">
                          <MapPin className="h-5 w-5 text-gray-400 mt-0.5" />
                          <div>
                            <p className="text-sm font-medium text-gray-700 dark:text-gray-300">{t('countryDetail.location')}</p>
                            <p className="text-gray-600 dark:text-gray-400">{selectedAttraction.location}</p>
                            {selectedAttraction.coordinates && (
                              <a
                                href={`https://www.google.com/maps?q=${selectedAttraction.coordinates.latitude},${selectedAttraction.coordinates.longitude}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-primary-600 dark:text-primary-400 hover:underline text-sm flex items-center gap-1 mt-1"
                              >
                                <span>{t('countryDetail.openInGoogleMaps')}</span>
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </div>
                        </div>
                      )}
                      
                      {selectedAttraction.category && (
                        <div className="flex items-start gap-2">
                          <Mountain className="h-5 w-5 text-gray-400 mt-0.5" />
                          <div>
                            <p className="text-sm font-medium text-gray-700 dark:text-gray-300">{t('countryDetail.category')}</p>
                            <p className="text-gray-600 dark:text-gray-400 capitalize">{selectedAttraction.category}</p>
                          </div>
                        </div>
                      )}
                      
                      {selectedAttraction.openingHours && (
                        <div className="flex items-start gap-2">
                          <Clock className="h-5 w-5 text-gray-400 mt-0.5" />
                          <div>
                            <p className="text-sm font-medium text-gray-700 dark:text-gray-300">{t('countryDetail.openingHours')}</p>
                            <p className="text-gray-600 dark:text-gray-400">{selectedAttraction.openingHours}</p>
                          </div>
                        </div>
                      )}
                      
                      {selectedAttraction.admissionFee && (
                        <div className="flex items-start gap-2">
                          <DollarIcon className="h-5 w-5 text-gray-400 mt-0.5" />
                          <div>
                            <p className="text-sm font-medium text-gray-700 dark:text-gray-300">{t('countryDetail.admissionFee')}</p>
                            <p className="text-gray-600 dark:text-gray-400">{selectedAttraction.admissionFee}</p>
                          </div>
                        </div>
                      )}
                      
                      {selectedAttraction.rating && (
                        <div className="flex items-start gap-2">
                          <Star className="h-5 w-5 text-gray-400 mt-0.5" />
                          <div>
                            <p className="text-sm font-medium text-gray-700 dark:text-gray-300">{t('countryDetail.rating')}</p>
                            <div className="flex items-center gap-1">
                              <Star className="h-4 w-4 text-yellow-400 fill-current" />
                              <span className="text-gray-600 dark:text-gray-400">{fmtNum(selectedAttraction.rating)}/5</span>
                            </div>
                          </div>
                        </div>
                      )}
                      
                      {selectedAttraction.website && (
                        <div className="flex items-start gap-2">
                          <Globe className="h-5 w-5 text-gray-400 mt-0.5" />
                          <div>
                            <p className="text-sm font-medium text-gray-700 dark:text-gray-300">{t('countryDetail.website')}</p>
                            <a
                              href={selectedAttraction.website}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-primary-600 dark:text-primary-400 hover:underline text-sm flex items-center gap-1"
                            >
                              <span>{t('countryDetail.visitWebsite')}</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          </div>
                        </div>
                      )}
                    </div>
                    
                    {/* Map for single attraction */}
                    {selectedAttraction.coordinates && (
                      <div className="mt-6" style={{ height: '300px' }}>
                        <MapContainer
                          center={[selectedAttraction.coordinates.latitude, selectedAttraction.coordinates.longitude]}
                          zoom={13}
                          style={{ height: '100%', width: '100%' }}
                          scrollWheelZoom={true}
                        >
                          <TileLayer
                            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                          />
                          <Marker
                            position={[selectedAttraction.coordinates.latitude, selectedAttraction.coordinates.longitude]}
                          >
                            <Popup>
                              <div className="text-center">
                                <h3 className="font-semibold">{selectedAttraction.name}</h3>
                                {selectedAttraction.location && (
                                  <p className="text-sm text-gray-600 dark:text-gray-400">{selectedAttraction.location}</p>
                                )}
                              </div>
                            </Popup>
                          </Marker>
                        </MapContainer>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Additional Information */}
      <div className="grid md:grid-cols-2 gap-6">
        <div className="card">
          <h2 className="mb-5 text-2xl text-gray-900 dark:text-white">{t('countryDetail.additionalInfo')}</h2>
          <div className="space-y-3">
            {countryData.languages?.length > 0 && (
              <div className="flex items-baseline justify-between gap-4 border-b border-gray-100 pb-3 last:border-0 last:pb-0 dark:border-gray-800">
                <span className="text-sm text-gray-500 dark:text-gray-400">{t('countryDetail.languages')}</span>
                <span className="text-end font-medium text-gray-900 dark:text-gray-100">{countryData.languages.join(', ')}</span>
              </div>
            )}
            {countryData.timezone?.length > 0 && (
              <div className="flex items-baseline justify-between gap-4 border-b border-gray-100 pb-3 last:border-0 last:pb-0 dark:border-gray-800">
                <span className="text-sm text-gray-500 dark:text-gray-400">{t('countryDetail.timezone')}</span>
                <span className="text-end font-medium text-gray-900 dark:text-gray-100">{countryData.timezone.join(', ')}</span>
              </div>
            )}
            {countryData.government && (
              <div className="flex items-baseline justify-between gap-4 border-b border-gray-100 pb-3 last:border-0 last:pb-0 dark:border-gray-800">
                <span className="text-sm text-gray-500 dark:text-gray-400">{t('countryDetail.government')}</span>
                <span className="text-end font-medium text-gray-900 dark:text-gray-100">{countryData.government}</span>
              </div>
            )}
            {countryData.independence && (
              <div className="flex items-baseline justify-between gap-4 border-b border-gray-100 pb-3 last:border-0 last:pb-0 dark:border-gray-800">
                <span className="text-sm text-gray-500 dark:text-gray-400">{t('countryDetail.independence')}</span>
                <span className="text-end font-medium text-gray-900 dark:text-gray-100">{countryData.independence}</span>
              </div>
            )}
            {countryData.nationalDay && (
              <div className="flex items-baseline justify-between gap-4 border-b border-gray-100 pb-3 last:border-0 last:pb-0 dark:border-gray-800">
                <span className="text-sm text-gray-500 dark:text-gray-400">{t('countryDetail.nationalDay')}</span>
                <span className="text-end font-medium text-gray-900 dark:text-gray-100">{countryData.nationalDay}</span>
              </div>
            )}
        </div>
      </div>
    </div>

    {/* Add Visit Form Modal */}
      {showAddVisitForm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50 !mt-0">
          <div className="bg-white dark:bg-gray-800 rounded-lg p-6 w-full max-w-md">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100">{t('countryDetail.addVisit')}</h2>
              <button
                onClick={() => setShowAddVisitForm(false)}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-400"
              >
                <X className="h-6 w-6" />
              </button>
            </div>
            
            <form onSubmit={handleAddVisit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  {t('countryDetail.visitDate')}
                </label>
                <input
                  type="date"
                  required
                  value={visitFormData.visitDate}
                  onChange={(e) => setVisitFormData({...visitFormData, visitDate: e.target.value})}
                  className="input-field"
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  {t('countryDetail.duration')}
                </label>
                <input
                  type="number"
                  value={visitFormData.duration}
                  onChange={(e) => setVisitFormData({...visitFormData, duration: e.target.value})}
                  className="input-field"
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  {t('countryDetail.rating')}
                </label>
                <select
                  value={visitFormData.rating}
                  onChange={(e) => setVisitFormData({...visitFormData, rating: parseInt(e.target.value)})}
                  className="input-field"
                >
                  <option value={1}>{t('countryDetail.starRating', { count: 1 })}</option>
                  <option value={2}>{t('countryDetail.starRating', { count: 2 })}</option>
                  <option value={3}>{t('countryDetail.starRating', { count: 3 })}</option>
                  <option value={4}>{t('countryDetail.starRating', { count: 4 })}</option>
                  <option value={5}>{t('countryDetail.starRating', { count: 5 })}</option>
                </select>
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  {t('countryDetail.citiesVisited')}
                </label>
                <input
                  type="text"
                  value={visitFormData.cities}
                  onChange={(e) => setVisitFormData({...visitFormData, cities: e.target.value})}
                  className="input-field"
                  placeholder={t('countryDetail.citiesPlaceholder')}
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  {t('countryDetail.activities')}
                </label>
                <input
                  type="text"
                  value={visitFormData.activities}
                  onChange={(e) => setVisitFormData({...visitFormData, activities: e.target.value})}
                  className="input-field"
                  placeholder={t('countryDetail.activitiesPlaceholder')}
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  {t('countryDetail.notes')}
                </label>
                <textarea
                  value={visitFormData.notes}
                  onChange={(e) => setVisitFormData({...visitFormData, notes: e.target.value})}
                  className="input-field"
                  rows={3}
                  placeholder={t('countryDetail.notesPlaceholder')}
                />
              </div>
              
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowAddVisitForm(false)}
                  className="btn-secondary"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={addVisitedCountryMutation.isPending}
                  className="btn-primary"
                >
                  {addVisitedCountryMutation.isPending ? t('countryDetail.adding') : t('countryDetail.addVisit')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default CountryDetail;
