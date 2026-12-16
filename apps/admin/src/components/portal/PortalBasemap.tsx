'use client';

import { useState } from 'react';
import { TileLayer, useMapEvents } from 'react-leaflet';
import { MapBasemap } from '@/components/maps/MapBasemap';

const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services';
const OSM_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

/**
 * Client live map basemap. Uses the shared Esri canvas basemap; if those tiles
 * fail to load (blocked network / key issues), falls back to Esri World Street
 * Map, then to free OpenStreetMap tiles, so streets always render.
 */
export function PortalBasemap({ style = 'road' }: { style?: 'road' | 'sat' | 'hybrid' }) {
  const [fallback, setFallback] = useState<0 | 1 | 2>(0);
  if (fallback === 0) {
    return (
      <div style={{ display: 'contents' }}>
        <MapBasemap key={style} light style={style} />
        <TileErrorWatch onError={() => setFallback(1)} />
      </div>
    );
  }
  if (fallback === 1 && style === 'road') {
    return (
      <TileLayer
        attribution={`Tiles &copy; Esri`}
        url={`${ESRI}/World_Street_Map/MapServer/tile/{z}/{y}/{x}`}
        maxZoom={19}
        eventHandlers={{ tileerror: () => setFallback(2) }}
      />
    );
  }
  if (fallback === 1) {
    return (
      <TileLayer
        attribution="Tiles &copy; Esri"
        url={`${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`}
        maxZoom={19}
        eventHandlers={{ tileerror: () => setFallback(2) }}
      />
    );
  }
  return <TileLayer attribution={OSM_ATTR} url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19} />;
}

function TileErrorWatch({ onError }: { onError: () => void }) {
  const [count, setCount] = useState(0);
  useMapEvents({
    tileerror: () => {
      setCount((c) => {
        if (c + 1 >= 3) onError();
        return c + 1;
      });
    },
  });
  void count;
  return null;
}
