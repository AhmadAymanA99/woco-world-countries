import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Filter, MapPin, Mountain, Star } from 'lucide-react';
import { MapContainer, Marker, Popup, TileLayer } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import ImageWithErrorHandling from './ImageWithErrorHandling';
import AttractionModal from './AttractionModal';
import { fmtNum } from '../../utils/format';

// Leaflet's default marker icons don't survive bundling; point them at the CDN.
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
});

const hasCoords = (a) => a.coordinates?.latitude && a.coordinates?.longitude;

// The country's attractions: a category filter, a map or list view, and a
// details modal. CountryDetail keys it by country, so its state starts fresh
// for each one.
const AttractionsSection = ({ country }) => {
  const { t } = useTranslation();
  const attractions = country.touristAttractions || [];

  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedAttraction, setSelectedAttraction] = useState(null);
  // Map or list: the map by default when some attraction has coordinates,
  // until the visitor picks one.
  const [mapPick, setMapView] = useState(null);
  const mapView = mapPick ?? attractions.some(hasCoords);

  const [imageErrors, setImageErrors] = useState(new Set());

  // Photos that haven't failed to load, in the shape react-image-gallery wants.
  // Falls back to the old single imageUrl field.
  const getAttractionImages = (attraction) => {
    const images = (attraction.images || [])
      .filter(img => !imageErrors.has(img.url))
      .map(img => ({ original: img.url, thumbnail: img.url, description: img.caption || attraction.name, credit: img.credit, sourceUrl: img.sourceUrl }));
    if (images.length === 0 && attraction.imageUrl && !imageErrors.has(attraction.imageUrl)) {
      images.push({ original: attraction.imageUrl, thumbnail: attraction.imageUrl, description: attraction.name });
    }
    return images;
  };

  const handleImageError = (imageUrl) => {
    setImageErrors(prev => new Set([...prev, imageUrl]));
  };

  if (attractions.length === 0) return null;

  const filteredAttractions = selectedCategory === 'all'
    ? attractions
    : attractions.filter(a => a.category === selectedCategory);
  const attractionsWithCoords = filteredAttractions.filter(hasCoords);
  const categories = [...new Set(attractions.map(a => a.category).filter(Boolean))];

  const getMapCenter = () => {
    if (attractionsWithCoords.length === 0) {
      const c = country.geographicLocation?.coordinates;
      return c ? [c.latitude, c.longitude] : [0, 0];
    }
    const avgLat = attractionsWithCoords.reduce((sum, a) => sum + a.coordinates.latitude, 0) / attractionsWithCoords.length;
    const avgLng = attractionsWithCoords.reduce((sum, a) => sum + a.coordinates.longitude, 0) / attractionsWithCoords.length;
    return [avgLat, avgLng];
  };

  const toggleClass = (active) => `px-3 py-1 rounded-sm text-sm transition-colors ${
    active ? 'bg-white dark:bg-gray-700 shadow-xs dark:shadow-gray-900/50 text-gray-900 dark:text-gray-100' : 'text-gray-600 dark:text-gray-400'
  }`;

  return (
    <div className="space-y-6">
      <div className="card">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between mb-6">
          <h2 className="mb-4 flex items-center gap-2.5 text-2xl text-gray-900 md:mb-0 dark:text-white">
            <Mountain className="h-5 w-5 text-primary-600 dark:text-primary-400" />
            {t('countryDetail.touristAttractions')} ({fmtNum(attractions.length)})
          </h2>

          <div className="flex items-center gap-4">
            {categories.length > 0 && (
              <div className="flex items-center gap-2">
                <Filter className="h-4 w-4 text-gray-600 dark:text-gray-400" aria-hidden="true" />
                <select
                  aria-label={t('countryDetail.filterByCategory')}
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
              <button onClick={() => setMapView(true)} className={toggleClass(mapView)}>
                {t('countryDetail.map')}
              </button>
              <button onClick={() => setMapView(false)} className={toggleClass(!mapView)}>
                {t('countryDetail.listView')}
              </button>
            </div>
          </div>
        </div>

        {mapView ? (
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
                    eventHandlers={{ click: () => setSelectedAttraction(attraction) }}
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
        ) : filteredAttractions.length > 0 ? (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredAttractions.map((attraction, index) => (
              <AttractionCard
                key={index}
                attraction={attraction}
                images={getAttractionImages(attraction)}
                onOpen={() => setSelectedAttraction(attraction)}
                onImageError={handleImageError}
              />
            ))}
          </div>
        ) : (
          <div className="text-center py-8">
            <p className="text-gray-600 dark:text-gray-400">{t('countryDetail.noAttractions')}</p>
          </div>
        )}
      </div>

      {selectedAttraction && (
        <AttractionModal
          attraction={selectedAttraction}
          images={getAttractionImages(selectedAttraction).filter(img => img.original)}
          onClose={() => setSelectedAttraction(null)}
        />
      )}
    </div>
  );
};

const AttractionCard = ({ attraction, images, onOpen, onImageError }) => {
  const { t } = useTranslation();

  return (
    <div className="border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden hover:shadow-lg dark:hover:shadow-gray-900/50 transition-shadow">
      {images.length > 0 && (
        <div className="relative h-48">
          <ImageWithErrorHandling
            key={images[0].original}
            src={images[0].original}
            alt={attraction.name}
            className="w-full h-full object-cover cursor-pointer"
            onClick={onOpen}
            onError={() => onImageError(images[0].original)}
            title={images[0].credit ? t('countryDetail.photoCredit', { credit: images[0].credit }) : undefined}
          />
          {images.length > 1 && (
            <div className="absolute bottom-2 end-2 bg-black/60 text-white px-2 py-1 rounded-sm text-xs">
              {t('countryDetail.moreImages', { count: fmtNum(images.length - 1) })}
            </div>
          )}
        </div>
      )}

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
              onClick={onOpen}
              className="text-xs text-primary-600 dark:text-primary-400 hover:text-primary-700 font-medium"
            >
              {t('countryDetail.viewPhotos', { count: fmtNum(images.length) })}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default AttractionsSection;
