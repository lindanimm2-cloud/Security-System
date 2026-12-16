'use client';

import { useEffect } from 'react';
import { useMap } from 'react-leaflet';

/** Keeps Leaflet's size in sync when its container is laid out after mount (grid / absolute stages). */
export function InvalidateOnResize() {
  const map = useMap();
  useEffect(() => {
    const el = map.getContainer();
    const ro = new ResizeObserver(() => map.invalidateSize({ animate: false }));
    ro.observe(el);
    const t = window.setTimeout(() => map.invalidateSize({ animate: false }), 250);
    return () => {
      ro.disconnect();
      window.clearTimeout(t);
    };
  }, [map]);
  return null;
}
