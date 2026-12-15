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
const otherStyle = { fillColor: '#e5e7eb', fillOpacity: 0.2, color: '#9ca3af', weight: 1, opacity: 0.4 };

// Popup for a visited country's outline, built as DOM nodes so names are never
// read as HTML.
const visitPopup = (visit, visitedLabel) => {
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
  if (visit.visitDate) {
    const date = document.createElement('div');
    date.style.cssText = 'font-size:12px;color:#6b7280;';
    date.textContent = `${visitedLabel}${new Date(visit.visitDate).toLocaleDateString()}`;
    box.appendChild(date);
  }
  return box;
};

// Country outlines, with visited countries filled in green.
const CountryBoundaries = ({ visitedCountries }) => {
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
  const style = (feature) => (visitsByCode.has(shapeCode(feature)) ? visitedStyle : otherStyle);

  const onEachCountry = (feature, layer) => {
    const visit = visitsByCode.get(shapeCode(feature));
    if (!visit) return;
    layer.bindPopup(() => visitPopup(visit, visitedLabel));
    layer.on({
      mouseover: (e) => e.target.setStyle({ weight: 3, fillOpacity: 0.8 }),
      mouseout: (e) => e.target.setStyle(visitedStyle),
    });
  };

  return (
    <GeoJSON
      // Leaflet styles the layer once; a new key redraws it when visits or the
      // language (popup text) change.
      key={`${[...visitsByCode.keys()].sort().join(',')}|${visitedLabel}`}
      data={shapes}
      style={style}
      onEachFeature={onEachCountry}
    />
  );
};

const WorldMap = ({ visitedCountries = [], height = '600px' }) => {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const hasData = visitedCountries && visitedCountries.length > 0;

  const getMapCenter = () => {
    if (!hasData) return [20, 0];
    
    const lats = visitedCountries
      .filter(v => v.country?.geographicLocation?.coordinates?.latitude)
      .map(v => v.country.geographicLocation.coordinates.latitude);
    const lngs = visitedCountries
      .filter(v => v.country?.geographicLocation?.coordinates?.longitude)
      .map(v => v.country.geographicLocation.coordinates.longitude);
    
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
        />

        {/* Markers for visited countries */}
        {visitedCountries
          .filter(v => v.country?.geographicLocation?.coordinates)
          .map((visit, index) => {
            const coords = visit.country.geographicLocation.coordinates;
            return (
              <Marker
                key={`marker-${index}`}
                position={[coords.latitude, coords.longitude]}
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
        <div className="flex items-center">
          <div className="w-4 h-3 sm:w-5 sm:h-3 bg-[#e5e7eb] me-2 rounded-xs"></div>
          <span className="whitespace-nowrap">{t('worldMap.notVisited')}</span>
        </div>
      </div>
    </div>
  );
};

export default WorldMap;
