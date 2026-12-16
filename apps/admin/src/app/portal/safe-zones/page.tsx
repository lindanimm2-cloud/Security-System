'use client';

import { ErrorAlert } from '@/components/ErrorAlert';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { LoadingSpinner } from '@/components/LoadingSpinner';
import { PortalLayout } from '@/components/portal/PortalLayout';
import { useApi } from '@/hooks/useApi';
import { clientApi, type ApiResponse } from '@/lib/api-client';

type ZoneKind = 'home' | 'school' | 'work' | 'other';

type SafeZone = {
  id: string;
  name: string;
  lat: string;
  lng: string;
  radiusM: number;
  address?: string | null;
  kind?: ZoneKind | string | null;
  notifyEnter?: boolean;
  notifyExit?: boolean;
};

/** Alias demo addresses for autofill (no real street addresses). */
const ALIAS_ADDRESSES: { label: string; kind: ZoneKind; lat: number; lng: number }[] = [
  { label: '12 Jacaranda Close, Sunnyvale Estate', kind: 'home', lat: -29.7262, lng: 31.0646 },
  { label: '7 Protea Lane, Hillview Estate', kind: 'home', lat: -29.7318, lng: 31.0702 },
  { label: 'Sunnyvale Primary School, School Road, Sunnyvale', kind: 'school', lat: -29.7221, lng: 31.0603 },
  { label: 'Hillview High School, Acacia Avenue, Hillview', kind: 'school', lat: -29.7355, lng: 31.0731 },
  { label: 'Riverside Office Park, Block C, Riverside', kind: 'work', lat: -29.7402, lng: 31.0558 },
  { label: 'Lakeside Business Centre, Lake Road, Lakeside', kind: 'work', lat: -29.7441, lng: 31.0499 },
  { label: 'Sunnyvale Shopping Centre, Main Road, Sunnyvale', kind: 'other', lat: -29.7248, lng: 31.0688 },
  { label: 'Hillview Mall, Market Street, Hillview', kind: 'other', lat: -29.7377, lng: 31.0766 },
];

const KINDS: { value: ZoneKind; label: string }[] = [
  { value: 'home', label: 'Home' },
  { value: 'school', label: 'School' },
  { value: 'work', label: 'Work' },
  { value: 'other', label: 'Other' },
];

const RADIUS_PRESETS = [100, 250, 500, 1000];

function radiusLabel(m: number) {
  return m >= 1000 ? `${(m / 1000).toFixed(m % 1000 ? 1 : 0)} km` : `${m} m`;
}

function KindIcon({ kind, size = 20 }: { kind?: string | null; size?: number }) {
  const k = (kind ?? 'other') as ZoneKind;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {k === 'home' ? (
        <>
          <path d="m3 11 9-8 9 8" />
          <path d="M5 10v10h14V10" />
        </>
      ) : k === 'school' ? (
        <>
          <path d="M12 3v4" />
          <path d="M4 21V10l8-4 8 4v11" />
          <path d="M9 21v-5h6v5" />
        </>
      ) : k === 'work' ? (
        <>
          <rect x="3" y="7" width="18" height="13" rx="2" />
          <path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2" />
        </>
      ) : (
        <>
          <path d="M12 21s6.5-5.6 6.5-10.5a6.5 6.5 0 1 0-13 0C5.5 15.4 12 21 12 21z" />
          <circle cx="12" cy="10.5" r="2.3" />
        </>
      )}
    </svg>
  );
}

type Draft = {
  id: string | null;
  name: string;
  address: string;
  lat: number;
  lng: number;
  radiusM: number;
  kind: ZoneKind;
  notifyEnter: boolean;
  notifyExit: boolean;
};

const EMPTY: Draft = {
  id: null,
  name: '',
  address: '',
  lat: ALIAS_ADDRESSES[0].lat,
  lng: ALIAS_ADDRESSES[0].lng,
  radiusM: 250,
  kind: 'home',
  notifyEnter: true,
  notifyExit: true,
};

function guessKind(z: SafeZone): ZoneKind {
  if (z.kind && ['home', 'school', 'work', 'other'].includes(String(z.kind))) return z.kind as ZoneKind;
  const n = z.name.toLowerCase();
  if (n.includes('home')) return 'home';
  if (n.includes('school')) return 'school';
  if (n.includes('office') || n.includes('work')) return 'work';
  return 'other';
}

export default function SafeZonesPage() {
  return (
    <PortalLayout>
      <SafeZonesContent />
    </PortalLayout>
  );
}

function SafeZonesContent() {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [locating, setLocating] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [addrOpen, setAddrOpen] = useState(false);
  const { data, loading, error, reload } = useApi(
    () => clientApi.get<ApiResponse<SafeZone[]>>('/client/safe-zones'),
    [],
  );

  const suggestions = useMemo(() => {
    const q = (draft?.address ?? '').trim().toLowerCase();
    if (!q) return ALIAS_ADDRESSES;
    const hits = ALIAS_ADDRESSES.filter((a) => a.label.toLowerCase().includes(q));
    return hits.length ? hits : ALIAS_ADDRESSES;
  }, [draft?.address]);

  function openNew() {
    setFormError('');
    setDraft({ ...EMPTY });
  }

  function openEdit(z: SafeZone) {
    setFormError('');
    setDraft({
      id: z.id,
      name: z.name,
      address: z.address ?? '',
      lat: Number(z.lat),
      lng: Number(z.lng),
      radiusM: z.radiusM,
      kind: guessKind(z),
      notifyEnter: z.notifyEnter !== false,
      notifyExit: z.notifyExit !== false,
    });
  }

  function useCurrent() {
    if (!draft) return;
    setLocating(true);
    const done = (lat: number, lng: number, label: string) => {
      setDraft((d) => (d ? { ...d, lat, lng, address: label } : d));
      setLocating(false);
    };
    if (!navigator.geolocation) {
      done(ALIAS_ADDRESSES[0].lat, ALIAS_ADDRESSES[0].lng, 'Current location (demo)');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => done(pos.coords.latitude, pos.coords.longitude, 'Current location'),
      () => done(ALIAS_ADDRESSES[0].lat, ALIAS_ADDRESSES[0].lng, 'Current location (demo)'),
      { timeout: 6000 },
    );
  }

  async function save() {
    if (!draft) return;
    if (!draft.name.trim()) {
      setFormError('Give the zone a name.');
      return;
    }
    setSaving(true);
    setFormError('');
    const body = {
      name: draft.name.trim(),
      address: draft.address.trim() || null,
      lat: draft.lat,
      lng: draft.lng,
      radiusM: draft.radiusM,
      kind: draft.kind,
      notifyEnter: draft.notifyEnter,
      notifyExit: draft.notifyExit,
    };
    try {
      if (draft.id) await clientApi.patch(`/client/safe-zones/${draft.id}`, body);
      else await clientApi.post('/client/safe-zones', body);
      setDraft(null);
      await reload();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Could not save the zone.');
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    try {
      await clientApi.delete(`/client/safe-zones/${id}`);
      setConfirmDelete(null);
      await reload();
    } catch {
      setConfirmDelete(null);
    }
  }

  if (loading) return <LoadingSpinner label="Loading safe zones..." fullScreen />;
  if (error) return <ErrorAlert error={error} onRetry={reload} />;

  const zones = data!.data;

  return (
    <div className="page-content szp">
      <div className="page-header">
        <div>
          <h1>Safe Zones</h1>
          <p className="text-muted">Designated safe areas — get notified when family enters or leaves.</p>
        </div>
      </div>

      <section className="portal-card szp__list-card">
        <div className="szp__list-head">
          <h2>Your Safe Zones</h2>
          <span className="szp__count">{zones.length}</span>
        </div>
        {zones.length === 0 ? (
          <p className="text-muted">No safe zones configured yet.</p>
        ) : (
          <ul className="szp__list">
            {zones.map((z) => {
              const kind = guessKind(z);
              return (
                <li key={z.id} className={`szp__row szp__row--${kind}`} data-zone-row>
                  <span className="szp__ic" aria-hidden>
                    <KindIcon kind={kind} />
                  </span>
                  <span className="szp__meta">
                    <strong title={z.name}>{z.name}</strong>
                    <small title={z.address ?? ''}>{z.address || 'Address not set'}</small>
                    <span className="szp__chips">
                      <span className="szp__chip">{radiusLabel(z.radiusM)} radius</span>
                      <span className="szp__chip szp__chip--kind">{KINDS.find((k) => k.value === kind)?.label}</span>
                      {z.notifyEnter !== false ? <span className="szp__chip">Enter</span> : null}
                      {z.notifyExit !== false ? <span className="szp__chip">Exit</span> : null}
                    </span>
                  </span>
                  <span className="szp__acts">
                    {confirmDelete === z.id ? (
                      <>
                        <button type="button" className="szp__act szp__act--danger" onClick={() => void remove(z.id)} aria-label={`Confirm delete ${z.name}`}>
                          Delete
                        </button>
                        <button type="button" className="szp__act" onClick={() => setConfirmDelete(null)}>
                          Keep
                        </button>
                      </>
                    ) : (
                      <>
                        <button type="button" className="szp__act" onClick={() => openEdit(z)} aria-label={`Edit ${z.name}`}>
                          Edit
                        </button>
                        <button type="button" className="szp__act szp__act--danger" onClick={() => setConfirmDelete(z.id)} aria-label={`Delete ${z.name}`}>
                          Delete
                        </button>
                      </>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        {!draft ? (
          <button type="button" className="btn-primary szp__add" onClick={openNew} data-add-zone>
            + Add Zone
          </button>
        ) : null}
      </section>

      {draft ? (
        <section className="portal-card szp__form" data-zone-form aria-label={draft.id ? 'Edit safe zone' : 'Add safe zone'}>
          <div className="szp__form-head">
            <h2>{draft.id ? 'Edit safe zone' : 'Add safe zone'}</h2>
            <button type="button" className="szp__x" onClick={() => setDraft(null)} aria-label="Close">
              ×
            </button>
          </div>

          <label className="szp__field">
            <span>Name</span>
            <input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="e.g. School" />
          </label>

          <div className="szp__field szp__addr">
            <span>Address</span>
            <input
              value={draft.address}
              onChange={(e) => {
                setDraft({ ...draft, address: e.target.value });
                setAddrOpen(true);
              }}
              onFocus={() => setAddrOpen(true)}
              placeholder="Start typing an address"
              autoComplete="off"
              role="combobox"
              aria-expanded={addrOpen}
            />
            {addrOpen ? (
              <ul className="szp__sugg" role="listbox">
                {suggestions.map((a) => (
                  <li key={a.label}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={draft.address === a.label}
                      onClick={() => {
                        setDraft({ ...draft, address: a.label, lat: a.lat, lng: a.lng, kind: draft.name ? draft.kind : a.kind });
                        setAddrOpen(false);
                      }}
                    >
                      <KindIcon kind={a.kind} size={16} />
                      <span>{a.label}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            <button type="button" className="szp__locate" onClick={useCurrent} disabled={locating}>
              {locating ? 'Locating…' : '◎ Use my current location'}
            </button>
          </div>

          <div className="szp__field">
            <span className="szp__radius-head">
              Radius <b>{radiusLabel(draft.radiusM)}</b>
            </span>
            <input
              type="range"
              min={100}
              max={1000}
              step={50}
              value={draft.radiusM}
              onChange={(e) => setDraft({ ...draft, radiusM: Number(e.target.value) })}
              aria-label="Radius"
            />
            <div className="szp__presets" role="group" aria-label="Radius presets">
              {RADIUS_PRESETS.map((r) => (
                <button key={r} type="button" className={`szp__preset${draft.radiusM === r ? ' is-on' : ''}`} aria-pressed={draft.radiusM === r} onClick={() => setDraft({ ...draft, radiusM: r })}>
                  {radiusLabel(r)}
                </button>
              ))}
            </div>
          </div>

          <div className="szp__field">
            <span>Type</span>
            <div className="szp__kinds" role="radiogroup" aria-label="Zone type">
              {KINDS.map((k) => (
                <button key={k.value} type="button" role="radio" aria-checked={draft.kind === k.value} className={`szp__kind${draft.kind === k.value ? ' is-on' : ''}`} onClick={() => setDraft({ ...draft, kind: k.value })}>
                  <KindIcon kind={k.value} size={16} />
                  {k.label}
                </button>
              ))}
            </div>
          </div>

          <div className="szp__toggles">
            <label className="szp__toggle">
              <span>
                <strong>Notify on enter</strong>
                <small>When a family member arrives</small>
              </span>
              <input type="checkbox" role="switch" checked={draft.notifyEnter} onChange={(e) => setDraft({ ...draft, notifyEnter: e.target.checked })} />
            </label>
            <label className="szp__toggle">
              <span>
                <strong>Notify on exit</strong>
                <small>When a family member leaves</small>
              </span>
              <input type="checkbox" role="switch" checked={draft.notifyExit} onChange={(e) => setDraft({ ...draft, notifyExit: e.target.checked })} />
            </label>
          </div>

          {formError ? <p className="alert alert--error">{formError}</p> : null}

          <div className="szp__form-actions">
            <button type="button" className="btn-primary" onClick={() => void save()} disabled={saving} data-zone-save>
              {saving ? <LoadingSpinner label="" size="sm" /> : draft.id ? 'Save changes' : 'Save zone'}
            </button>
            <button type="button" className="btn-ghost" onClick={() => setDraft(null)}>
              Cancel
            </button>
          </div>
        </section>
      ) : null}

      <div className="feature-grid">
        <Link href="/portal/family" className="feature-card">
          <h3>Child Protection</h3>
          <p>Monitoring and emergency features designed for children within safe zones.</p>
          <span className="feature-action">Family safety →</span>
        </Link>
        <Link href="/portal/family" className="feature-card">
          <h3>Elderly Monitoring</h3>
          <p>Enhanced welfare features for elderly family members leaving safe areas.</p>
          <span className="feature-action">Family safety →</span>
        </Link>
      </div>
    </div>
  );
}
