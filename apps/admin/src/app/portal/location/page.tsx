'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { LoadingSpinner } from '@/components/LoadingSpinner';
import { PortalLayout } from '@/components/portal/PortalLayout';
import { clientApi, type ApiResponse } from '@/lib/api-client';
import { useApi } from '@/hooks/useApi';
import type { FamilyMapMember, FamilyMapZone } from '@/components/portal/FamilyTrackingMap';
import { familyAgo, familyMapMembers, familyMapZones, type FamilyApiMember, type SafeZoneApi } from '@/lib/family-map-data';

const FamilyMap = dynamic(() => import('@/components/portal/FamilyTrackingMap'), {
  ssr: false,
  loading: () => <div className="fam-map__loading">Loading map…</div>,
});

type FamilyMember = FamilyApiMember;
type SafeZone = SafeZoneApi;

const HOME = { lat: -29.7262, lng: 31.0646 };

export default function LocationPage() {
  return (
    <PortalLayout>
      <LocationContent />
    </PortalLayout>
  );
}

function LocationContent() {
  const [loading, setLoading] = useState(false);
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [error, setError] = useState('');
  const { data: famData } = useApi(() => clientApi.get<ApiResponse<{ members: FamilyMember[] }>>('/client/family'), []);
  const { data: zoneData } = useApi(() => clientApi.get<ApiResponse<SafeZone[]>>('/client/safe-zones'), []);
  const members = famData?.data?.members ?? [];
  const me = location ?? HOME;
  const mapMembers = useMemo<FamilyMapMember[]>(() => familyMapMembers(members, me), [members, me.lat, me.lng]);
  const mapZones = useMemo<FamilyMapZone[]>(() => familyMapZones(zoneData?.data ?? []), [zoneData]);

  async function shareLocation() {
    setLoading(true);
    setError('');
    if (!navigator.geolocation) {
      setError('Geolocation not supported. Using demo coordinates.');
      const res = await clientApi.post<{ data: { lat: number; lng: number } }>('/client/tracking', {
        lat: -29.8587,
        lng: 31.0218,
      });
      setLocation(res.data);
      setLoading(false);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const res = await clientApi.post<{ data: { lat: number; lng: number } }>('/client/tracking', {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
        setLocation(res.data);
        setLoading(false);
      },
      async () => {
        const res = await clientApi.post<{ data: { lat: number; lng: number } }>('/client/tracking', {
          lat: -29.8587,
          lng: 31.0218,
        });
        setLocation(res.data);
        setError('Could not access GPS. Demo location saved.');
        setLoading(false);
      },
    );
  }

  return (
    <div className="page-content">
      <div className="page-header">
        <div>
          <h1>Family Tracking</h1>
          <p className="text-muted">
            <Link href="/portal/family" className="interactive-text">Family safety</Link>
            {' · '}
            <Link href="/portal/safe-zones" className="interactive-text">Safe zones</Link>
          </p>
        </div>
      </div>
      <div className="feature-card">
        <p>Share your live GPS position with dispatch and family members.</p>
        <button type="button" className="btn-primary" onClick={shareLocation} disabled={loading}>
          {loading ? <LoadingSpinner label="" size="sm" /> : 'Update My Location'}
        </button>
        {error && <p className="alert alert--warning">{error}</p>}
        {location && (
          <div className="location-result">
            <strong>Location shared</strong>
            <span>Lat: {location.lat.toFixed(4)}, Lng: {location.lng.toFixed(4)}</span>
          </div>
        )}
      </div>

      <section className="portal-card fam-map" aria-label="Family map">
        <div className="fam-map__canvas">
          <FamilyMap members={mapMembers} zones={mapZones} />
        </div>
        <div className="fam-map__legend">
          <span><i className="fam-map__dot fam-map__dot--me" />You</span>
          <span><i className="fam-map__dot" />Family</span>
          <span><i className="fam-map__ring" />Safe zone</span>
        </div>
      </section>

      <section className="portal-card fam-list" aria-label="Family members">
        <h2>Family members</h2>
        <ul>
          {members.map((m, idx) => {
            const label = m.nickname ?? m.name;
            const seen = m.trackingEnabled ? familyAgo(m.lastLocationAt, 4 + idx * 11) : null;
            return (
              <li key={m.id} className="fam-list__row">
                <span className={`fam-list__avatar${m.trackingEnabled ? '' : ' is-off'}`} aria-hidden>
                  {label.split(/\s+/).map((p) => p[0] ?? '').join('').slice(0, 2).toUpperCase()}
                </span>
                <span className="fam-list__meta">
                  <strong>{label}</strong>
                  <small>{m.relationship ?? 'Family member'}</small>
                </span>
                <span className={`fam-list__seen${m.trackingEnabled ? '' : ' is-off'}`}>
                  {seen ? `Last seen ${seen}` : 'Tracking off'}
                </span>
              </li>
            );
          })}
          {members.length === 0 ? <li className="text-muted">No family members linked yet.</li> : null}
        </ul>
      </section>
    </div>
  );
}
