'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useApi } from '@/hooks/useApi';
import { clientApi, type ApiResponse } from '@/lib/api-client';
import { CctvLiveFeed, type CctvCamera } from './CctvLiveFeed';

type Site = { id: string; name: string; cameras: CctvCamera[]; cameraCount: number; onlineCameras: number };

/** Compact live CCTV preview with channel pills, embedded in the Home sheet on the Live map. */
export function HomeSheetCctv({ camerasHref, propertyId }: { camerasHref: string; propertyId?: string }) {
  const { data } = useApi(() => clientApi.get<ApiResponse<Site[]>>('/client/surveillance/sites'), []);
  const sites = data?.data ?? [];
  const site = useMemo(() => sites.find((s) => s.id === propertyId && s.cameras?.length) ?? sites.find((s) => s.cameras?.length) ?? null, [sites, propertyId]);
  const [pick, setPick] = useState<string | null>(null);
  if (!site) return null;
  const cams = site.cameras;
  const cam = cams.find((c) => c.id === pick) ?? cams.find((c) => /front|gate/i.test(c.name)) ?? cams[0];
  return (
    <div className="hsec__sec hsheet-cctv" data-home-sheet-cctv>
      <div className="hsheet-cctv__head">
        <p className="hsec__kicker">
          Live CCTV <small>{site.onlineCameras}/{site.cameraCount} online</small>
        </p>
        <Link href={camerasHref} className="hsheet-cctv__expand" aria-label="Open full Cameras">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5" />
          </svg>
          Expand
        </Link>
      </div>
      <div className="hsheet-cctv__feed">
        <CctvLiveFeed camera={cam} href={camerasHref} featured />
      </div>
      <div className="hsheet-cctv__pills" role="tablist" aria-label="Camera channels">
        {cams.slice(0, 6).map((c) => (
          <button
            key={c.id}
            type="button"
            role="tab"
            aria-selected={c.id === cam.id}
            className={`hsheet-cctv__pill${c.id === cam.id ? ' is-on' : ''}`}
            onClick={() => setPick(c.id)}
          >
            {c.name}
          </button>
        ))}
      </div>
    </div>
  );
}
