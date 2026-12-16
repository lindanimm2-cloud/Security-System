'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { DEMO_CLIP_POSTER, DEMO_VEHICLES, dashcamEventLabel, demoDashcamEvents, mapsLink, type DemoDashcamEvent } from '@/lib/nexus-demo/fleet';
import { NxIcon, useNxToast } from './ui';

const SEV: Record<DemoDashcamEvent['severity'], string> = { high: 'nx-chip--danger', medium: 'nx-chip--warn', low: '' };
const SNAPS = ['/demo/dashcam/snap-1.jpg', '/demo/dashcam/snap-2.jpg', '/demo/dashcam/snap-3.jpg', '/demo/dashcam/snap-4.jpg'];

export function DashcamReview() {
  const [events, setEvents] = useState<DemoDashcamEvent[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'open' | 'high'>('open');
  const [mode, setMode] = useState<'clip' | 'live'>('clip');
  const [photos, setPhotos] = useState<{ url: string; at: string }[]>([]);
  const vid = useRef<HTMLVideoElement>(null);
  const { show, node } = useNxToast();
  useEffect(() => setEvents(demoDashcamEvents()), []);
  const photoNow = () => {
    const v = vid.current;
    if (!v || !v.videoWidth) return show('Camera not ready yet');
    const c = document.createElement('canvas');
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext('2d')?.drawImage(v, 0, 0);
    const at = new Date().toLocaleTimeString('en-ZA', { hour12: false });
    setPhotos((x) => [{ url: c.toDataURL('image/jpeg', 0.85), at }, ...x].slice(0, 4));
    show('Photo captured from camera');
  };
  const list = useMemo(
    () => events.filter((e) => (filter === 'open' ? !e.reviewed : filter === 'high' ? e.severity === 'high' : true)),
    [events, filter],
  );
  const ev = events.find((e) => e.id === sel) ?? list[0] ?? events[0];
  const veh = ev ? DEMO_VEHICLES.find((v) => v.id === ev.vehicleId) : undefined;

  const mark = (id: string, reviewed: boolean) => {
    setEvents((all) => all.map((e) => (e.id === id ? { ...e, reviewed } : e)));
    show(reviewed ? 'Marked as reviewed' : 'Re-opened');
  };
  const share = async () => {
    if (!ev || !veh) return;
    const r = await fetch('/api/reports/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ channel: 'whatsapp', path: '/api/reports/fleet?kind=dashcam', filename: `4DS-dashcam-${veh.registration}.pdf`, title: `${dashcamEventLabel(ev.type)} · ${veh.registration}` }),
    }).then((x) => x.json() as Promise<{ ok: boolean; to?: string }>).catch(() => ({ ok: false, to: '' }));
    show(r.ok ? `Event sent on WhatsApp to ${r.to}` : 'Could not send');
  };

  return (
    <div className="nx-dash">
      <section className="nx-card nx-dash__list">
        <div className="nx-card__head">
          <div>
            <h2 className="nx-card__title">Events</h2>
            <p className="nx-card__sub">{events.filter((e) => !e.reviewed).length} awaiting review · last 24 h</p>
          </div>
          <div className="nx-seg" role="group" aria-label="Filter">
            {(['open', 'high', 'all'] as const).map((f) => (
              <button key={f} type="button" className={filter === f ? 'is-on' : ''} onClick={() => setFilter(f)}>
                {f === 'open' ? 'To review' : f === 'high' ? 'High' : 'All'}
              </button>
            ))}
          </div>
        </div>
        <ul className="nx-dash__events">
          {list.map((e) => {
            const v = DEMO_VEHICLES.find((x) => x.id === e.vehicleId);
            return (
              <li key={e.id}>
                <button type="button" className={e.id === ev?.id ? 'is-on' : ''} onClick={() => setSel(e.id)}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img className="nx-dash__thumb" src={e.posterUrl || DEMO_CLIP_POSTER} alt="" />
                  <span className="nx-dash__ev-main">
                    <b>{dashcamEventLabel(e.type)}</b>
                    <small>
                      {v?.registration} · {new Date(e.atIso).toLocaleTimeString('en-ZA', { hour: '2-digit', minute: '2-digit', hour12: false })} · {e.speedKph} km/h
                    </small>
                  </span>
                  <span className={`nx-chip ${SEV[e.severity]}`}>{e.reviewed ? 'Reviewed' : e.severity}</span>
                </button>
              </li>
            );
          })}
          {!list.length ? <li className="nx-empty">Nothing left to review.</li> : null}
        </ul>
      </section>
      {ev && veh ? (
        <section className="nx-dash__main">
          <div className="nx-card nx-dash__viewer">
            <div className="nx-dash__modes">
              <div className="nx-seg" role="group" aria-label="Camera view">
                <button type="button" className={mode === 'clip' ? 'is-on' : ''} onClick={() => setMode('clip')}>
                  <NxIcon name="play" /> Event clip
                </button>
                <button type="button" className={mode === 'live' ? 'is-on' : ''} onClick={() => setMode('live')}>
                  <NxIcon name="video" /> Watch live
                </button>
              </div>
              <button type="button" className="btn btn-sm btn-secondary" onClick={photoNow}>
                <NxIcon name="camera" /> Photo now
              </button>
            </div>
            <div className="nx-dash__player">
              <video ref={vid} key={ev.id + mode} src={ev.clipUrl} poster={ev.posterUrl || DEMO_CLIP_POSTER} controls={mode === 'clip'} playsInline muted autoPlay loop />
              <div className="nx-dash__badge">
                {mode === 'live' ? (
                  <span className="nx-chip nx-chip--danger">● LIVE · CH1 front (demo stream)</span>
                ) : (
                  <span className={`nx-chip ${SEV[ev.severity]}`}>AI · {dashcamEventLabel(ev.type)}</span>
                )}
              </div>
            </div>
            <div className="nx-dash__meta">
              <div>
                <h2 className="nx-card__title">
                  {veh.name} · {veh.registration}
                </h2>
                <p className="nx-card__sub">
                  {veh.driver} · {new Date(ev.atIso).toLocaleString('en-ZA', { hour12: false })} · {ev.address}
                </p>
              </div>
              <div className="nx-dash__actions">
                <button type="button" className="btn btn-sm btn-primary" onClick={() => mark(ev.id, !ev.reviewed)}>
                  <NxIcon name="check" /> {ev.reviewed ? 'Re-open' : 'Mark reviewed'}
                </button>
                <a className="btn btn-sm btn-secondary" href={ev.clipUrl} download>
                  <NxIcon name="download" /> Download clip
                </a>
                <button type="button" className="btn btn-sm btn-secondary" onClick={() => void share()}>
                  <NxIcon name="whatsapp" /> WhatsApp
                </button>
                <a className="btn btn-sm btn-ghost" href={mapsLink(veh.lat, veh.lng)} target="_blank" rel="noreferrer">
                  <NxIcon name="pin" /> Map
                </a>
              </div>
            </div>
          </div>
          <div className="nx-card">
            <h3 className="nx-card__title">Snapshots</h3>
            <div className="nx-dash__snaps" style={{ marginTop: 10 }}>
              {photos.map((p) => (
                <figure key={p.url.slice(-24)}>
                  <a href={p.url} download={`4DS-photo-${veh.registration}-${p.at.replace(/:/g, '')}.jpg`} title="Download photo">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.url} alt={`Photo ${p.at}`} />
                  </a>
                  <figcaption>Photo · {p.at}</figcaption>
                </figure>
              ))}
              {SNAPS.map((s, k) => (
                <figure key={s}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={s} alt={`Snapshot ${k + 1}`} />
                  <figcaption>{['−4 s', '−0.5 s', '+1 s', '+3 s'][k]}</figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>
      ) : null}
      {node}
    </div>
  );
}
