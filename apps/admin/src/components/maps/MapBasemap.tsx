'use client';

import { TileLayer } from 'react-leaflet';

/** Esri canvas tiles. CARTO's free CDN stamps "API KEY REQUIRED" across the map. */
const TILES = {
  dark: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
  darkLabels:
    'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
  light:
    'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
  lightLabels:
    'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
  sat: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  satLabels:
    'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
  attribution: 'Tiles &copy; Esri',
} as const;

export function MapBasemap({
  light = false,
  style = 'auto',
}: {
  light?: boolean;
  /** Override: road uses light/dark canvas; sat uses imagery. */
  style?: 'auto' | 'road' | 'sat';
}) {
  const mode = style === 'sat' ? 'sat' : style === 'road' ? (light ? 'light' : 'dark') : light ? 'light' : 'dark';
  const base = mode === 'sat' ? TILES.sat : mode === 'light' ? TILES.light : TILES.dark;
  const labels = mode === 'sat' ? TILES.satLabels : mode === 'light' ? TILES.lightLabels : TILES.darkLabels;

  return (
    <>
      <TileLayer attribution={TILES.attribution} url={base} maxZoom={19} maxNativeZoom={mode === 'sat' ? 19 : 16} />
      <TileLayer url={labels} maxZoom={19} maxNativeZoom={mode === 'sat' ? 19 : 16} />
    </>
  );
}
