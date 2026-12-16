'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ErrorAlert } from '@/components/ErrorAlert';
import { LoadingSpinner } from '@/components/LoadingSpinner';
import { IncidentKernelPanels } from '@/components/incident/IncidentKernelPanels';
import { OpsDialog } from '@/components/ops/OpsDialog';
import { PortalLayout } from '@/components/portal/PortalLayout';
import { useApi } from '@/hooks/useApi';
import { clientApi, type ApiResponse } from '@/lib/api-client';
import { ListSearch } from '@/components/ui/ListSearch';
import { matchesSearch } from '@/lib/list-search';
import { EmptyState } from '@/components/ui/EmptyState';

type Incident = {
  id: string;
  type: string;
  status: string;
  priority: string;
  title: string | null;
  isSilent: boolean;
  address: string | null;
  createdAt: string;
  media?: { id: string; fileName: string }[];
  hasResponse?: boolean;
};

function formatStatus(value: string) {
  const key = value.toUpperCase();
  const labels: Record<string, string> = {
    OPEN: 'Open',
    ACTIVE: 'In progress',
    DISPATCHED: 'Response underway',
    ASSIGNED: 'Responder assigned',
    EN_ROUTE: 'On the way',
    ON_SCENE: 'On scene',
    RESOLVED: 'All clear',
    COMPLETED: 'Complete',
    CANCELLED: 'Cancelled',
  };
  return labels[key] ?? value.replace(/_/g, ' ').toLowerCase();
}

export default function IncidentsPage() {
  return (
    <PortalLayout>
      <IncidentsContent />
    </PortalLayout>
  );
}

function IncidentsContent() {
  const [openId, setOpenId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState<HistoryKind>('all');
  const { data, loading, error, reload } = useApi(
    () => clientApi.get<ApiResponse<Incident[]>>('/client/incidents'),
    [],
  );

  const incidents = data?.data ?? [];
  const filtered = useMemo(
    () =>
      incidents.filter((i) => kind === 'all' || historyKind(i.type) === kind).filter((i) =>
        matchesSearch(
          search,
          i.id,
          i.type,
          i.status,
          i.priority,
          i.title,
          i.address,
          i.isSilent ? 'silent' : '',
        ),
      ),
    [incidents, search, kind],
  );

  if (loading) return <LoadingSpinner label="Loading alerts..." fullScreen />;
  if (error) return <ErrorAlert error={error} onRetry={reload} />;

  const selected = filtered.find((i) => i.id === openId) ?? incidents.find((i) => i.id === openId) ?? null;

  return (
    <div className="page-content tracker-dark-cards hist">
      <div className="page-header">
        <div>
          <h1>Response history</h1>
          <p className="text-muted">Alerts, who responded, and how it ended.</p>
        </div>
      </div>
      <div className="list-search-bar">
        <ListSearch
          value={search}
          onChange={setSearch}
          placeholder="Search alerts, location, status…"
          resultCount={filtered.length}
          totalCount={incidents.length}
        />
      </div>
      <div className="hist__filters" role="tablist" aria-label="Filter history">
        {HISTORY_FILTERS.map((f) => {
          const n = f.key === 'all' ? incidents.length : incidents.filter((i) => historyKind(i.type) === f.key).length;
          return (
            <button
              key={f.key}
              type="button"
              role="tab"
              aria-selected={kind === f.key}
              className={`hist__filter${kind === f.key ? ' is-on' : ''}`}
              onClick={() => setKind(f.key)}
            >
              {f.label}
              <b>{n}</b>
            </button>
          );
        })}
      </div>
      <div className="hist__list">
        {filtered.length === 0 ? (
          <EmptyState
            title={search.trim() || kind !== 'all' ? 'No matches' : 'No alerts yet'}
            body={
              search.trim() || kind !== 'all'
                ? 'Try a different type, status, or address.'
                : 'When you request help, it will show up here.'
            }
          />
        ) : (
          filtered.map((i) => {
            const k = historyKind(i.type);
            return (
              <button key={i.id} type="button" className={`hist__card hist__card--${k}`} onClick={() => setOpenId(i.id)} data-history-card>
                <span className="hist__ic" aria-hidden>
                  <HistoryIcon kind={k} />
                </span>
                <span className="hist__body">
                  <span className="hist__top">
                    <strong title={i.title ?? undefined}>{i.title ?? formatStatus(i.type)}</strong>
                    <span className={`hist__chip hist__chip--${statusTone(i.status)}`}>{formatStatus(i.status)}</span>
                  </span>
                  <span className="hist__loc" title={i.address ?? ''}>
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                      <path d="M12 21s6.5-5.6 6.5-10.5a6.5 6.5 0 1 0-13 0C5.5 15.4 12 21 12 21z" />
                      <circle cx="12" cy="10.5" r="2.3" />
                    </svg>
                    {i.address ?? 'Location not recorded'}
                  </span>
                  <span className="hist__meta">
                    <time dateTime={i.createdAt} title={new Date(i.createdAt).toLocaleString('en-ZA')}>
                      {relativeTime(i.createdAt)}
                    </time>
                    {i.isSilent ? <span className="hist__tag">Silent</span> : null}
                    {i.media && i.media.length > 0 ? <span className="hist__tag">{i.media.length} evidence</span> : null}
                    {i.hasResponse ? <span className="hist__tag">Response assigned</span> : null}
                  </span>
                  <span className="hist__more">
                    View details
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d="m9 6 6 6-6 6" />
                    </svg>
                  </span>
                </span>
              </button>
            );
          })
        )}
      </div>

      {selected ? (
        <OpsDialog
          title={selected.title ?? formatStatus(selected.type)}
          subtitle={`${formatStatus(selected.type)} · ${formatStatus(selected.status)}`}
          onClose={() => setOpenId(null)}
          wide
        >
          <IncidentHistoryDetail incident={selected} />
        </OpsDialog>
      ) : null}
    </div>
  );
}

function VoiceCallEntries({ incidentId }: { incidentId: string }) {
  const [entries, setEntries] = useState<{ id: string; text: string; createdAt: string }[]>([]);
  useEffect(() => {
    try {
      const all = JSON.parse(localStorage.getItem('4ds-voice-call-timeline-v1') ?? '{}') as Record<
        string,
        { id: string; text: string; createdAt: string }[]
      >;
      const own = all[incidentId] ?? [];
      // Demo panics are logged under the alert raised in this session; show the latest call if this alert has none.
      const latest = Object.values(all).sort(
        (a, b) => new Date(b[b.length - 1]?.createdAt ?? 0).getTime() - new Date(a[a.length - 1]?.createdAt ?? 0).getTime(),
      )[0];
      setEntries(own.length ? own : latest ?? []);
    } catch {
      setEntries([]);
    }
  }, [incidentId]);
  if (!entries.length) return null;
  return (
    <div className="incident-history-detail__calls" data-call-history>
      <p className="dash-ops__eyebrow">Voice calls with control room</p>
      <ul>
        {entries.map((e) => (
          <li key={e.id}>
            <time>{new Date(e.createdAt).toLocaleTimeString('en-ZA', { hour: '2-digit', minute: '2-digit' })}</time>{' '}
            {e.text}
          </li>
        ))}
      </ul>
    </div>
  );
}

function IncidentHistoryDetail({ incident }: { incident: Incident }) {
  return (
    <div className="incident-history-detail">
      <dl className="incident-history-detail__meta">
        <div>
          <dt>Status</dt>
          <dd>{formatStatus(incident.status)}</dd>
        </div>
        <div>
          <dt>Priority</dt>
          <dd>{formatStatus(incident.priority)}</dd>
        </div>
        <div>
          <dt>Location</dt>
          <dd>{incident.address ?? '—'}</dd>
        </div>
        <div>
          <dt>Reported</dt>
          <dd>{new Date(incident.createdAt).toLocaleString()}</dd>
        </div>
      </dl>
      {incident.isSilent ? (
        <p className="text-muted incident-history-detail__note">Silent alert — discreet response.</p>
      ) : null}
      {incident.hasResponse ? (
        <p className="text-muted incident-history-detail__note">Response team assigned.</p>
      ) : null}
      {incident.media && incident.media.length > 0 ? (
        <Link href="/portal/evidence" className="link-sm">
          View {incident.media.length} evidence file{incident.media.length === 1 ? '' : 's'}
        </Link>
      ) : null}
      <VoiceCallEntries incidentId={incident.id} />
      <IncidentKernelPanels incidentId={incident.id} portal="client" />
    </div>
  );
}

type HistoryKind = 'all' | 'panic' | 'alarm' | 'medical' | 'vehicle';

const HISTORY_FILTERS: { key: HistoryKind; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'panic', label: 'Panic' },
  { key: 'alarm', label: 'Alarm' },
  { key: 'medical', label: 'Medical' },
  { key: 'vehicle', label: 'Vehicle' },
];

function historyKind(type: string): Exclude<HistoryKind, 'all'> | 'other' {
  const t = type.toUpperCase();
  if (/MEDICAL|AMBULANCE|HEALTH/.test(t)) return 'medical';
  if (/VEHICLE|THEFT|HIJACK|STOLEN|CAR|ROADSIDE|ACCIDENT/.test(t)) return 'vehicle';
  if (/ALARM|INTRUSION|FIRE|BURGLAR|ZONE/.test(t)) return 'alarm';
  if (/PANIC|SOS|DURESS|SILENT/.test(t)) return 'panic';
  return 'other';
}

function statusTone(status: string) {
  const u = status.toUpperCase();
  if (/RESOLVED|COMPLETED|CLOSED/.test(u)) return 'ok';
  if (/CANCEL/.test(u)) return 'muted';
  if (/OPEN|ACTIVE|DISPATCH|ASSIGN|ROUTE|SCENE|PROGRESS/.test(u)) return 'active';
  return 'muted';
}

function relativeTime(iso: string) {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return iso;
  const diff = Date.now() - t;
  const m = Math.round(diff / 60000);
  if (m < 1) return 'Just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  if (d === 1) return 'Yesterday';
  if (d < 7) return `${d} days ago`;
  return new Date(iso).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' });
}

function HistoryIcon({ kind }: { kind: ReturnType<typeof historyKind> }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {kind === 'medical' ? (
        <path d="M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7z" />
      ) : kind === 'vehicle' ? (
        <>
          <path d="M5 16v-4l2-5h10l2 5v4" />
          <path d="M3 16h18v3H3z" />
          <circle cx="7" cy="19" r="1.2" />
          <circle cx="17" cy="19" r="1.2" />
        </>
      ) : kind === 'alarm' ? (
        <>
          <path d="M12 3l7.5 3v5.5c0 4.6-3.1 8-7.5 9.5-4.4-1.5-7.5-4.9-7.5-9.5V6z" />
          <path d="M12 8v4M12 15.5v.5" />
        </>
      ) : (
        <>
          <circle cx="12" cy="12" r="3" />
          <path d="M6.3 6.3a8 8 0 0 0 0 11.4M17.7 6.3a8 8 0 0 1 0 11.4" />
        </>
      )}
    </svg>
  );
}
