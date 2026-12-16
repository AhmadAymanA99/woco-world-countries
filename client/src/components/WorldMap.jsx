import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MapContainer, TileLayer, Marker, Popup, GeoJSON } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';
import { Link } from 'react-router-dom';
import { useTheme } from '../contexts/ThemeContext';
import { countryPath } from '../utils/countryPath';
import { localizeName } from '../utils/format';
import { loadWorldShapes, shapeCode } from '../utils/worldShapes';

// Leaflet looks for its default marker images next to its CSS, which a bundler
// moves; point it at the copies Vite ships instead.
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

const visitedStyle = { fillColor: '#10b981', fillOpacity: 0.6, color: '#059669', weight: 2, opacity: 0.8 };
const wishStyle = { fillColor: '#fcd34d', fillOpacity: 0.7, color: '#d97706', weight: 2, opacity: 0.9 };
const otherStyle = { fillColor: '#e5e7eb', fillOpacity: 0.2, color: '#9ca3af', weight: 1, opacity: 0.4 };

// Popup for a visited or wishlist country's outline, built as DOM nodes so
// names are never read as HTML. `note` replaces the visit date for the wishlist.
const visitPopup = (visit, visitedLabel, note) => {
  const box = document.createElement('div');
  box.style.textAlign = 'center';
  const name = visit.country?.name || '';
  if (visit.country?.flag) {
    const img = document.createElement('img');
    img.src = visit.country.flag;
    img.alt = name;
    img.style.cssText = 'width:32px;height:24px;object-fit:cover;border-radius:4px;margin:0 auto 8px;display:block;';
    box.appendChild(img);
  }
  const title = document.createElement('div');
  title.style.cssText = 'font-weight:600;color:#059669;margin-bottom:4px;';
  title.textContent = name;
  box.appendChild(title);
  if (note || visit.visitDate) {
    const date = document.createElement('div');
    date.style.cssText = 'font-size:12px;color:#6b7280;';
    date.textContent = note || `${visitedLabel}${new Date(visit.visitDate).toLocaleDateString()}`;
    box.appendChild(date);
  }
  return box;
};

// Country outlines, with visited countries filled in green and wishlist ones in amber.
const CountryBoundaries = ({ visitedCountries, wishByCode }) => {
  const { t } = useTranslation();
  const [shapes, setShapes] = useState(null);

  useEffect(() => {
    let active = true;
    loadWorldShapes()
      .then((data) => { if (active) setShapes(data); })
      .catch((error) => console.warn('Could not load country outlines; showing markers only.', error));
    return () => { active = false; };
  }, []);

  // Visits by ISO code, e.g. { JP: visit }.
  const visitsByCode = useMemo(() => {
    const byCode = new Map();
    for (const visit of visitedCountries) {
      const code = visit.country?.code?.toUpperCase();
      if (code && !byCode.has(code)) byCode.set(code, visit);
    }
    return byCode;
  }, [visitedCountries]);

  if (!shapes) return null;

  const visitedLabel = t('worldMap.visitedLabel');
  const wishLabel = t('worldMap.wishlist');
  const styleOf = (code) => (visitsByCode.has(code) ? visitedStyle : wishByCode.has(code) ? wishStyle : otherStyle);
  const style = (feature) => styleOf(shapeCode(feature));

  const onEachCountry = (feature, layer) => {
    const code = shapeCode(feature);
    const visit = visitsByCode.get(code);
    const wish = !visit && wishByCode.get(code);
    if (!visit && !wish) return;
    layer.bindPopup(() => (visit ? visitPopup(visit, visitedLabel) : visitPopup({ country: wish }, visitedLabel, wishLabel)));
    layer.on({
      mouseover: (e) => e.target.setStyle({ weight: 3, fillOpacity: 0.8 }),
      mouseout: (e) => e.target.setStyle(styleOf(code)),
    });
  };

  return (
    <GeoJSON
      // Leaflet styles the layer once; a new key redraws it when visits or the
      // language (popup text) change.
      key={`${[...visitsByCode.keys()].sort().join(',')}|${[...wishByCode.keys()].sort().join(',')}|${visitedLabel}`}
      data={shapes}
      style={style}
      onEachFeature={onEachCountry}
    />
  );
};

const WorldMap = ({ visitedCountries = [], wishlist = [], height = '600px' }) => {
  const { t } = useTranslation();
  const { theme } = useTheme();

  // Wishlist countries not visited yet: a visit wins.
  const wishByCode = useMemo(() => {
    const visited = new Set(visitedCountries.map((v) => v.country?.code?.toUpperCase()));
    const byCode = new Map();
    for (const country of wishlist) {
      const code = country?.code?.toUpperCase();
      if (code && !visited.has(code)) byCode.set(code, country);
    }
    return byCode;
  }, [visitedCountries, wishlist]);
  const wished = [...wishByCode.values()];
  const hasData = visitedCountries.length > 0 || wished.length > 0;

  const getMapCenter = () => {
    if (!hasData) return [20, 0];

    // Centre on the visits, or on the wishlist before any visits.
    const places = visitedCountries.length ? visitedCountries.map((v) => v.country) : wished;
    const lats = places
      .filter(c => c?.geographicLocation?.coordinates?.latitude)
      .map(c => c.geographicLocation.coordinates.latitude);
    const lngs = places
      .filter(c => c?.geographicLocation?.coordinates?.longitude)
      .map(c => c.geographicLocation.coordinates.longitude);
    
    if (lats.length === 0) return [20, 0];
    
    return [
      lats.reduce((a, b) => a + b, 0) / lats.length,
      lngs.reduce((a, b) => a + b, 0) / lngs.length
    ];
  };

  if (!hasData) {
    return (
      <div className="card text-center" style={{ height }}>
        <div className="py-12">
          <p className="text-gray-600 dark:text-gray-400">{t('worldMap.noVisitedOnMap')}</p>
        </div>
      </div>
    );
  }

  const center = getMapCenter();

  return (
    <div className="card p-0 overflow-hidden relative" style={{ height }}>
      <MapContainer
        center={center}
        zoom={hasData ? 3 : 2}
        style={{ height: '100%', width: '100%' }}
        scrollWheelZoom={true}
        worldCopyJump={true}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url={theme === 'dark' ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png' : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'}
        />
        
        {/* Country boundaries layer */}
        <CountryBoundaries
          visitedCountries={visitedCountries}
          wishByCode={wishByCode}
        />

        {/* Rings for wishlist countries */}
        {wished
          .filter((country) => country.geographicLocation?.coordinates)
          .map((country) => {
            const coords = country.geographicLocation.coordinates;
            return (
              <Marker
                key={`wish-${country.code}`}
                position={[coords.latitude, coords.longitude]}
                title={t('worldGlobe.wishTitle', { name: localizeName(country.name) })}
                icon={L.divIcon({
                  className: 'custom-country-marker wishlist-marker',
                  // A diamond, so wishlist countries differ from visits by shape as well as colour.
                  html: `<div style="
                    width: 15px;
                    height: 15px;
                    margin: 2.5px;
                    background: white;
                    border: 3px solid #d97706;
                    border-radius: 2px;
                    transform: rotate(45deg);
                    box-shadow: 0 2px 4px rgba(0,0,0,0.3);
                  "></div>`,
                  iconSize: [20, 20],
                  iconAnchor: [10, 10]
                })}
              >
                <Popup>
                  <div className="text-center">
                    <img src={country.flag} alt="" className="w-8 h-6 mx-auto mb-2 object-cover rounded-sm" />
                    <Link to={countryPath(country)} className="font-semibold text-primary-600 dark:text-primary-400 hover:underline">
                      {localizeName(country.name)}
                    </Link>
                    <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">{t('worldMap.wishlist')}</p>
                  </div>
                </Popup>
              </Marker>
            );
          })}

        {/* Markers for visited countries */}
        {visitedCountries
          .filter(v => v.country?.geographicLocation?.coordinates)
          .map((visit, index) => {
            const coords = visit.country.geographicLocation.coordinates;
            return (
              <Marker
                key={`marker-${index}`}
                position={[coords.latitude, coords.longitude]}
                title={localizeName(visit.country.name)}
                icon={L.divIcon({
                  className: 'custom-country-marker',
                  html: `<div style="
                    width: 20px;
                    height: 20px;
                    background: #10b981;
                    border: 3px solid white;
                    border-radius: 50%;
                    box-shadow: 0 2px 4px rgba(0,0,0,0.3);
                  "></div>`,
                  iconSize: [20, 20],
                  iconAnchor: [10, 10]
                })}
              >
                <Popup>
                  <div className="text-center">
                    <img 
                      src={visit.country.flag} 
                      alt={visit.country.name} 
                      className="w-8 h-6 mx-auto mb-2 object-cover rounded-sm"
                    />
                    <Link 
                      to={countryPath(visit.country)}
                      className="font-semibold text-primary-600 dark:text-primary-400 hover:underline"
                    >
                      {visit.country.name}
                    </Link>
                    {visit.visitDate && (
                      <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                        {t('worldMap.visitedLabel')}{new Date(visit.visitDate).toLocaleDateString()}
                      </p>
                    )}
                  </div>
                </Popup>
              </Marker>
            );
          })}
      </MapContainer>
      
      {/* Legend */}
      <div className="absolute bottom-2 end-2 sm:bottom-4 sm:end-4 bg-white dark:bg-gray-800 px-3 py-2 rounded-lg shadow-lg dark:shadow-gray-900/50 text-xs sm:text-sm z-10">
        <div className="flex items-center mb-1.5">
          <div className="w-4 h-3 sm:w-5 sm:h-3 bg-[#10b981] me-2 rounded-xs"></div>
          <span className="whitespace-nowrap">{t('worldMap.visited')}</span>
        </div>
        {wished.length > 0 && (
          <div className="flex items-center mb-1.5">
            <div className="mx-[3px] me-[11px] h-2.5 w-2.5 rotate-45 border-2 border-[#d97706] bg-[#fcd34d] sm:mx-[5px] sm:me-[13px]"></div>
            <span className="whitespace-nowrap">{t('worldMap.wishlist')}</span>
          </div>
        )}
        <div className="flex items-center">
          <div className="w-4 h-3 sm:w-5 sm:h-3 bg-[#e5e7eb] me-2 rounded-xs"></div>
          <span className="whitespace-nowrap">{t('worldMap.notVisited')}</span>
        </div>
      </div>
    </div>
  );
};

export default WorldMap;
