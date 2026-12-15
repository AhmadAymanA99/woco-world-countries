import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Clock, DollarSign, ExternalLink, Globe, MapPin, Mountain, Star, X } from 'lucide-react';
import ImageGallery from 'react-image-gallery';
import 'react-image-gallery/styles/image-gallery.css';
import { MapContainer, Marker, Popup, TileLayer } from 'react-leaflet';
import { fmtNum } from '../../utils/format';

const Detail = ({ icon: Icon, label, children }) => (
  <div className="flex items-start gap-2">
    <Icon className="h-5 w-5 text-gray-400 mt-0.5" />
    <div>
      <p className="text-sm font-medium text-gray-700 dark:text-gray-300">{label}</p>
      {children}
    </div>
  </div>
);

// Full details of one attraction: photo gallery, facts and a small map.
// `images` are the attraction's photos that haven't failed to load.
const AttractionModal = ({ attraction, images, onClose }) => {
  const { t } = useTranslation();
  const coords = attraction.coordinates;
  const [slide, setSlide] = useState(0);
  const shown = images[slide] || images[0];

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 !mt-0" style={{ zIndex: 9999 }} onClick={onClose}>
      <div className="bg-white dark:bg-gray-800 rounded-lg max-w-4xl w-full max-h-[90vh] overflow-y-auto" style={{ zIndex: 10000 }} onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 p-4 flex justify-between items-center z-10">
          <h2 className="text-2xl font-bold text-gray-900 dark:text-gray-100">{attraction.name}</h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-400"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        <div className="p-6">
          {images.length > 0 && (
            <div className="mb-6">
              <ImageGallery
                items={images}
                showPlayButton={false}
                showFullscreenButton={true}
                onSlide={setSlide}
              />
              {shown?.credit && (
                <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
                  {shown.sourceUrl ? (
                    <a href={shown.sourceUrl} target="_blank" rel="noopener noreferrer" className="hover:underline">
                      {t('countryDetail.photoCredit', { credit: shown.credit })}
                    </a>
                  ) : t('countryDetail.photoCredit', { credit: shown.credit })}
                </p>
              )}
            </div>
          )}

          <div className="space-y-4">
            {attraction.description && (
              <p className="text-gray-700 dark:text-gray-300 leading-relaxed">{attraction.description}</p>
            )}

            <div className="grid md:grid-cols-2 gap-4">
              {attraction.location && (
                <Detail icon={MapPin} label={t('countryDetail.location')}>
                  <p className="text-gray-600 dark:text-gray-400">{attraction.location}</p>
                  {coords && (
                    <a
                      href={`https://www.google.com/maps?q=${coords.latitude},${coords.longitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary-600 dark:text-primary-400 hover:underline text-sm flex items-center gap-1 mt-1"
                    >
                      <span>{t('countryDetail.openInGoogleMaps')}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </Detail>
              )}

              {attraction.category && (
                <Detail icon={Mountain} label={t('countryDetail.category')}>
                  <p className="text-gray-600 dark:text-gray-400 capitalize">{attraction.category}</p>
                </Detail>
              )}

              {attraction.openingHours && (
                <Detail icon={Clock} label={t('countryDetail.openingHours')}>
                  <p className="text-gray-600 dark:text-gray-400">{attraction.openingHours}</p>
                </Detail>
              )}

              {attraction.admissionFee && (
                <Detail icon={DollarSign} label={t('countryDetail.admissionFee')}>
                  <p className="text-gray-600 dark:text-gray-400">{attraction.admissionFee}</p>
                </Detail>
              )}

              {attraction.rating && (
                <Detail icon={Star} label={t('countryDetail.rating')}>
                  <div className="flex items-center gap-1">
                    <Star className="h-4 w-4 text-yellow-400 fill-current" />
                    <span className="text-gray-600 dark:text-gray-400">{fmtNum(attraction.rating)}/5</span>
                  </div>
                </Detail>
              )}

              {attraction.website && (
                <Detail icon={Globe} label={t('countryDetail.website')}>
                  <a
                    href={attraction.website}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary-600 dark:text-primary-400 hover:underline text-sm flex items-center gap-1"
                  >
                    <span>{t('countryDetail.visitWebsite')}</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </Detail>
              )}
            </div>

            {coords && (
              <div className="mt-6" style={{ height: '300px' }}>
                <MapContainer
                  center={[coords.latitude, coords.longitude]}
                  zoom={13}
                  style={{ height: '100%', width: '100%' }}
                  scrollWheelZoom={true}
                >
                  <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  />
                  <Marker position={[coords.latitude, coords.longitude]}>
                    <Popup>
                      <div className="text-center">
                        <h3 className="font-semibold">{attraction.name}</h3>
                        {attraction.location && (
                          <p className="text-sm text-gray-600 dark:text-gray-400">{attraction.location}</p>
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
  );
};

export default AttractionModal;
