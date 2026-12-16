'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useMemo, useState } from 'react';
import { ErrorAlert } from '@/components/ErrorAlert';
import { LoadingSpinner } from '@/components/LoadingSpinner';
import { NxBars, NxIcon, useNxToast, type NxIconName } from '@/components/nexus/ui';
import { PortalSosLauncher } from '@/components/portal/PortalSosLauncher';
import { HomeSecurityPanel } from '@/components/portal/HomeSecurityPanel';
import { DashboardLiveCctv } from '@/components/portal/DashboardLiveCctv';
import type { PortalLiveAsset } from '@/components/portal/PortalLiveSheet';
import { useApi } from '@/hooks/useApi';
import { clientApi, type ApiResponse } from '@/lib/api-client';
import { demoTelemetryFor } from '@/lib/demo-telemetry';
import {
  DEMO_EQUIPMENT,
  DEMO_VEHICLES,
  WEEK_DAYS,
  dashcamEventLabel,
  demoDashcamEvents,
} from '@/lib/nexus-demo/fleet';
import { alarmStatusLabel, isArmedStatus } from '@/lib/sa-alarm';

type Overview = {
  user: { firstName: string; trackingEnabled: boolean; address: string | null; lastKnownLat?: number | null; lastKnownLng?: number | null };
  stats?: { contactCount: number; familyCount: number; activeIncidents: number; unreadNotifications: number };
  subscription?: { planName: string; status: string; memberId: string } | null;
  vehicles?: {
    id: string;
    registration: string;
    make: string;
    model: string;
    lastKnownLat?: number | null;
    lastKnownLng?: number | null;
    speed?: number | null;
    theftRecovery?: boolean;
    doorsLocked?: boolean;
    immobiliserOn?: boolean;
  }[];
  properties?: {
    id: string;
    name: string;
    alarmStatus: string;
    alarmLinked: boolean;
    zoneHealth?: { total: number; active: number; fault: number; alert: number; disabled: number };
  }[];
  family?: { id: string; name: string; trackingEnabled: boolean; lastKnownLat?: number | null; lastKnownLng?: number | null }[];
  recentIncidents?: { id: string; type: string; status: string; title: string; isSilent: boolean; time: string }[];
  recentActivity?: { title: string; detail: string; time: string }[];
};

const MiniMap = dynamic(() => import('@/components/portal/PortalLiveMapCanvas'), {
  ssr: false,
  loading: () => <div className="nx-empty">Loading map…</div>,
});

const normReg = (r: string) => r.replace(/[\s-]/g, '').toUpperCase();

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export function PortalHomeOverview({ dashboard = false }: { dashboard?: boolean } = {}) {
  const pathname = usePathname() ?? '';
  const ownerView = pathname.startsWith('/owner/');
  const { data, loading, error, reload } = useApi(() => clientApi.get<ApiResponse<Overview>>('/client/overview'), []);
  const toast = useNxToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const ov = data?.data;

  const vehicles = ov?.vehicles ?? [];
  const properties = ov?.properties ?? [];
  const family = ov?.family ?? [];
  const home = properties[0];
  const armed = home ? isArmedStatus(home.alarmStatus) : false;
  const primaryVehicle = vehicles[0];

  // Fleet analytics for the client's vehicles (demo telemetry keyed by registration).
  const tele = useMemo(
    () => vehicles.map((v) => DEMO_VEHICLES.find((d) => normReg(d.registration) === normReg(v.registration))).filter(Boolean) as typeof DEMO_VEHICLES,
    [vehicles],
  );
  const weekKm = WEEK_DAYS.map((_, d) => tele.reduce((s, v) => s + v.weekKm[d], 0));
  const totalKm = weekKm.reduce((a, b) => a + b, 0);
  const score = tele.length ? Math.round(tele.reduce((s, v) => s + v.safetyScore, 0) / tele.length) : 92;
  const equipment = DEMO_EQUIPMENT.filter((e) => !e.indoor).slice(0, 2);
  const openIncidents = (ov?.recentIncidents ?? []).filter((i) => i.status === 'OPEN').length;
  const alarmWeek = [1, 0, 2, 1, 0, 3, 1];

  const assets = useMemo<PortalLiveAsset[]>(() => {
    const list: PortalLiveAsset[] = [];
    for (const v of vehicles) {
      list.push({
        id: v.id,
        kind: 'vehicle',
        label: `${v.make} ${v.model}`.trim() || v.registration,
        registration: v.registration,
        lat: v.lastKnownLat ?? -29.7276,
        lng: v.lastKnownLng ?? 31.0663,
        speed: v.speed ?? demoTelemetryFor(v.id).speedKph,
        online: true,
        href: `/portal/vehicles/${v.id}`,
      });
    }
    for (const f of family) {
      if (f.lastKnownLat == null || f.lastKnownLng == null) continue;
      list.push({ id: f.id, kind: 'family', label: f.name, lat: f.lastKnownLat, lng: f.lastKnownLng, speed: 0, online: f.trackingEnabled, href: '/portal/family' });
    }
    return list;
  }, [vehicles, family]);

  const dash = useMemo(() => {
    const regs = new Set(tele.map((t) => t.id));
    return demoDashcamEvents().filter((e) => regs.has(e.vehicleId)).slice(0, 3);
  }, [tele]);

  const timeline = [
    ...(ov?.recentIncidents ?? []).slice(0, 4).map((i) => ({
      key: i.id,
      icon: (i.type === 'PANIC' ? 'alert' : i.type === 'MEDICAL' ? 'shield' : 'bolt') as NxIconName,
      tone: i.status === 'OPEN' ? 'danger' : 'muted',
      title: i.isSilent ? 'Silent alert' : i.title,
      detail: `${i.type.toLowerCase()} · ${i.status.toLowerCase()}`,
      time: i.time,
      href: '/portal/incidents',
    })),
    ...dash.map((e) => ({
      key: e.id,
      icon: 'video' as NxIconName,
      tone: e.severity === 'high' ? 'warn' : 'muted',
      title: dashcamEventLabel(e.type),
      detail: `${DEMO_VEHICLES.find((v) => v.id === e.vehicleId)?.registration ?? ''} · AI dashcam`,
      time: new Date(e.atIso).toLocaleTimeString('en-ZA', { hour: '2-digit', minute: '2-digit' }),
      href: '/portal/vehicles',
    })),
    ...(ov?.recentActivity ?? []).map((a, i) => ({
      key: `act-${i}`,
      icon: 'checkCircle' as NxIconName,
      tone: 'ok',
      title: a.title,
      detail: a.detail,
      time: a.time,
      href: '/portal/updates',
    })),
  ].slice(0, 8);

  async function toggleAlarm() {
    if (!home) return;
    const next = armed ? 'DISARMED' : 'ARMED';
    setBusy('alarm');
    try {
      await clientApi.patch(`/client/properties/${home.id}/alarm`, { status: next });
      toast.show(`${home.name}: ${alarmStatusLabel(next)}`);
      void reload({ silent: true });
    } catch {
      toast.show('Could not reach the alarm panel');
    } finally {
      setBusy(null);
    }
  }

  async function lockVehicle() {
    if (!primaryVehicle) return;
    setBusy('lock');
    try {
      await clientApi.post(`/client/vehicles/${primaryVehicle.id}/remote`, { action: 'lock' });
      toast.show(`${primaryVehicle.registration} locked`);
      void reload({ silent: true });
    } catch {
      toast.show('Lock command failed');
    } finally {
      setBusy(null);
    }
  }

  async function shareLocation() {
    setBusy('share');
    try {
      const fix = await new Promise<{ lat: number; lng: number } | null>((resolve) => {
        if (!navigator.geolocation) return resolve(null);
        navigator.geolocation.getCurrentPosition(
          (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
          () => resolve(null),
          { timeout: 3500 },
        );
      });
      await clientApi.post('/client/service-requests', {
        kind: 'share-location',
        details: { durationMins: 60, ...(fix ? { lat: fix.lat, lng: fix.lng } : {}), source: 'Home' },
      });
      toast.show('Live location shared with the control room for 1 hour');
    } catch {
      toast.show('Could not share location');
    } finally {
      setBusy(null);
    }
  }

  if (loading && !ov) return <LoadingSpinner label="Loading home…" fullScreen />;
  if (error) return <ErrorAlert error={error} onRetry={reload} />;

  const protectedCount = vehicles.length + properties.length + family.length + equipment.length;

  return (
    <div className="nx nx-home">
      <header className="nx-head">
        <div>
          <span className="nx-eyebrow">{dashboard ? 'Dashboard' : 'Home'}</span>
          <h1>
            {greeting()}, {ov?.user.firstName || 'there'}
          </h1>
          <p>
            {protectedCount} assets protected · {ov?.subscription?.planName ?? '4DS Protect'}
          </p>
        </div>
        <div className="nx-head__actions">
          <span className={`nx-chip ${openIncidents ? 'nx-chip--danger' : 'nx-chip--ok'}`}>
            <span className="nx-dot" /> {openIncidents ? `${openIncidents} active alert${openIncidents > 1 ? 's' : ''}` : 'All protected'}
          </span>
          {home ? (
            <span className={`nx-chip ${armed ? 'nx-chip--ok' : ''}`}>
              <NxIcon name="shield" size={12} /> Home {armed ? 'armed' : 'disarmed'}
            </span>
          ) : null}
          <Link href="/portal/live" className="btn btn-sm btn-secondary">
            <NxIcon name="pin" /> Live map
          </Link>
        </div>
      </header>

      <div className="nx-grid nx-grid--kpi">
        <Kpi icon="shield" label="Protected assets" value={String(protectedCount)} sub={`${vehicles.length} vehicles · ${properties.length} home · ${family.length} family`} />
        <Kpi icon="route" label="Distance this week" value={`${totalKm.toLocaleString('en-ZA')} km`} sub={`${tele.length} tracked vehicle${tele.length === 1 ? '' : 's'}`} />
        <Kpi icon="check" label="Driver safety" value={`${score}/100`} sub={score >= 85 ? 'Excellent driving' : 'Room to improve'} tone={score >= 85 ? 'up' : 'down'} />
        <Kpi icon="alert" label="Alarm activity" value={`${alarmWeek.reduce((a, b) => a + b, 0)} events`} sub="Last 7 days" />
      </div>

      {dashboard ? (
        <div className="nx-grid nx-grid--2 nx-dash-alarm">
          <HomeSecurityPanel
            title="Alarm"
            camerasHref={ownerView ? '/owner/cameras' : '/portal/cameras'}
            layoutHref={ownerView ? '/owner/home#house-3d' : '/portal/home-security#house-3d'}
          />
          <section className="nx-card nx-dash-cctv">
            <DashboardLiveCctv embedded kind="home" />
          </section>
        </div>
      ) : null}

      <div className="nx-grid nx-grid--side">
        <section className="nx-card nx-card--flush nx-home__map">
          <div className="nx-home__map-canvas">
            {assets.length ? (
              <MiniMap assets={assets} selectedId={selected ?? assets[0]?.id ?? null} onSelect={setSelected} />
            ) : (
              <div className="nx-empty">No tracked assets yet.</div>
            )}
          </div>
          <div className="nx-home__map-bar">
            <span className="nx-chip nx-chip--ok">
              <span className="nx-dot" /> Live
            </span>
            <span className="nx-card__sub" style={{ margin: 0 }}>
              {assets.length} on map
            </span>
            <Link href="/portal/live" className="btn btn-sm btn-secondary" style={{ marginLeft: 'auto' }}>
              Open full map
            </Link>
          </div>
        </section>

        <section className="nx-card">
          <div className="nx-card__head">
            <h2 className="nx-card__title">Quick actions</h2>
          </div>
          <div className="nx-home__actions">
            <PortalSosLauncher
              variant="inline"
              vehicleId={primaryVehicle?.id ?? null}
              location={assets[0] ? { lat: assets[0].lat, lng: assets[0].lng } : null}
              address={ov?.user.address ?? null}
            />
            {home ? (
              <QuickAction
                icon="shield"
                tone={armed ? 'caution' : 'secure'}
                title={armed ? 'Disarm home' : 'Arm home'}
                sub={`${home.name} · ${alarmStatusLabel(home.alarmStatus)}`}
                busy={busy === 'alarm'}
                onClick={toggleAlarm}
              />
            ) : null}
            {primaryVehicle ? (
              <QuickAction
                icon="car"
                tone="secure"
                title={primaryVehicle.doorsLocked === false ? 'Lock vehicle' : 'Vehicle locked'}
                sub={`${primaryVehicle.registration} · tap to re-lock`}
                busy={busy === 'lock'}
                onClick={lockVehicle}
              />
            ) : null}
            <QuickAction icon="pin" tone="start" title="Share my location" sub="Control room · 1 hour" busy={busy === 'share'} onClick={shareLocation} />
          </div>
        </section>
      </div>

      <div className="nx-grid nx-grid--2">
        <section className="nx-card">
          <div className="nx-card__head">
            <div>
              <h2 className="nx-card__title">Your assets</h2>
              <p className="nx-card__sub">Live status of everything 4DS protects</p>
            </div>
          </div>
          <div className="nx-list">
            {vehicles.map((v) => {
              const t = tele.find((x) => normReg(x.registration) === normReg(v.registration));
              const speed = Math.round(v.speed ?? demoTelemetryFor(v.id).speedKph);
              return (
                <AssetRow
                  key={v.id}
                  href={`/portal/vehicles/${v.id}`}
                  icon="car"
                  title={`${v.make} ${v.model}`.trim() || v.registration}
                  sub={`${v.registration} · ${speed > 0 ? `${speed} km/h` : 'Parked'} · doors ${v.doorsLocked === false ? 'unlocked' : 'locked'}`}
                  chip={v.theftRecovery ? { tone: 'danger', label: 'Recovery' } : { tone: 'ok', label: t ? `Score ${t.safetyScore}` : 'Online' }}
                />
              );
            })}
            {properties.map((p) => (
              <AssetRow
                key={p.id}
                href="/portal/home"
                icon="shield"
                title={p.name}
                sub={`${alarmStatusLabel(p.alarmStatus)}${p.zoneHealth ? ` · ${p.zoneHealth.active}/${p.zoneHealth.total} zones healthy` : ''}`}
                chip={
                  p.zoneHealth?.alert
                    ? { tone: 'warn', label: `${p.zoneHealth.alert} alert` }
                    : isArmedStatus(p.alarmStatus)
                      ? { tone: 'ok', label: 'Armed' }
                      : { tone: 'muted', label: 'Disarmed' }
                }
              />
            ))}
            {family.map((f) => (
              <AssetRow
                key={f.id}
                href="/portal/family"
                icon="user"
                title={f.name}
                sub={f.trackingEnabled ? 'Sharing location' : 'Location sharing off'}
                chip={f.trackingEnabled ? { tone: 'ok', label: 'Live' } : { tone: 'muted', label: 'Off' }}
              />
            ))}
            {equipment.map((e) => (
              <AssetRow
                key={e.id}
                href="/portal/live"
                icon="box"
                title={e.name}
                sub={`Beacon · ${e.site} · seen ${e.lastSeenMins} min ago`}
                chip={{ tone: e.battery < 30 ? 'warn' : 'muted', label: `${e.battery}% battery` }}
              />
            ))}
          </div>
        </section>

        <section className="nx-card">
          <div className="nx-card__head">
            <div>
              <h2 className="nx-card__title">Recent activity</h2>
              <p className="nx-card__sub">Alerts, responses and AI events</p>
            </div>
            <Link href="/portal/incidents" className="btn btn-sm btn-ghost">
              History
            </Link>
          </div>
          <ol className="nx-timeline">
            {timeline.length === 0 ? <li className="nx-empty">Nothing yet — all quiet.</li> : null}
            {timeline.map((t) => (
              <li key={t.key} className={`nx-timeline__item nx-timeline__item--${t.tone}`}>
                <span className="nx-timeline__icon">
                  <NxIcon name={t.icon} size={14} />
                </span>
                <Link href={t.href} className="nx-timeline__body">
                  <strong>{t.title}</strong>
                  <span>{t.detail}</span>
                </Link>
                <time>{t.time}</time>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <div className="nx-grid nx-grid--2">
        <section className="nx-card">
          <div className="nx-card__head">
            <div>
              <h2 className="nx-card__title">Distance this week</h2>
              <p className="nx-card__sub">{totalKm.toLocaleString('en-ZA')} km across your vehicles</p>
            </div>
            <span className="nx-chip">
              <NxIcon name="route" size={12} /> Trips
            </span>
          </div>
          <NxBars labels={WEEK_DAYS} values={weekKm} unit=" km" format={(v) => `${Math.round(v)}`} />
        </section>
        <section className="nx-card">
          <div className="nx-card__head">
            <div>
              <h2 className="nx-card__title">Alarm activity</h2>
              <p className="nx-card__sub">Arm/disarm and zone events · 7 days</p>
            </div>
            <Link href="/portal/home" className="btn btn-sm btn-ghost">
              Home security
            </Link>
          </div>
          <NxBars labels={WEEK_DAYS} values={alarmWeek} />
        </section>
      </div>

      <p className="nx-card__sub" style={{ textAlign: 'center' }}>
        Prefer the previous layout? <Link href="/portal?dashboard=1">Open classic dashboard</Link>
      </p>
      {toast.node}
    </div>
  );
}

function Kpi({ icon, label, value, sub, tone }: { icon: NxIconName; label: string; value: string; sub: string; tone?: 'up' | 'down' }) {
  return (
    <div className="nx-card nx-kpi">
      <span className="nx-eyebrow" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <NxIcon name={icon} size={13} /> {label}
      </span>
      <span className="nx-kpi__value">{value}</span>
      <span className={`nx-kpi__delta ${tone === 'up' ? 'is-up' : tone === 'down' ? 'is-down' : ''}`}>{sub}</span>
    </div>
  );
}

function QuickAction({
  icon,
  title,
  sub,
  tone,
  busy,
  onClick,
}: {
  icon: NxIconName;
  title: string;
  sub: string;
  tone: 'secure' | 'caution' | 'start';
  busy?: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" className={`nx-qa nx-qa--${tone}`} onClick={onClick} disabled={busy}>
      <span className="nx-qa__icon">{busy ? <span className="rc-tile__spin" /> : <NxIcon name={icon} size={18} />}</span>
      <span className="nx-qa__text">
        <strong>{title}</strong>
        <small>{sub}</small>
      </span>
    </button>
  );
}

function AssetRow({
  href,
  icon,
  title,
  sub,
  chip,
}: {
  href: string;
  icon: NxIconName;
  title: string;
  sub: string;
  chip: { tone: 'ok' | 'warn' | 'danger' | 'muted'; label: string };
}) {
  return (
    <Link href={href} className="nx-row" style={{ textDecoration: 'none' }}>
      <span className="nx-icon">
        <NxIcon name={icon} />
      </span>
      <span className="nx-row__main">
        <span className="nx-row__title" style={{ display: 'block' }}>
          {title}
        </span>
        <span className="nx-row__sub" style={{ display: 'block' }}>
          {sub}
        </span>
      </span>
      <span className={`nx-chip ${chip.tone === 'muted' ? '' : `nx-chip--${chip.tone}`}`}>{chip.label}</span>
    </Link>
  );
}
