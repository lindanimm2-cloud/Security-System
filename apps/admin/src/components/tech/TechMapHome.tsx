'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BasemapSwitcher, useBasemapStyle } from '@/components/maps/BasemapSwitcher';
import { playNotificationChime } from '@/lib/alert-feedback';
import { FAMILY_HOME, distanceM } from '@/lib/family-map-data';
import { deviceMapsUrl } from '@/lib/live-panic-store';
import type { TechMapJob } from './TechLiveMapCanvas';

const TechMap = dynamic(() => import('./TechLiveMapCanvas'), {
  ssr: false,
  loading: () => <div className="portal-live__loading">Loading job map…</div>,
});

const INITIAL_JOBS: TechMapJob[] = [
  { id: 'job-1', siteName: 'Sunnyvale Residence', address: '12 Jacaranda Close, Sunnyvale Estate', jobType: 'CCTV 4-channel install', status: 'in_progress', lat: FAMILY_HOME.lat + 0.0024, lng: FAMILY_HOME.lng - 0.0028 },
  { id: 'job-2', siteName: 'Hillview Estate', address: '7 Protea Lane, Hillview Estate', jobType: 'Alarm sensor service', status: 'pending', lat: FAMILY_HOME.lat + 0.0092, lng: FAMILY_HOME.lng + 0.0052 },
  { id: 'job-3', siteName: 'Riverside Office Park', address: 'Block C, Riverside Office Park', jobType: 'Vehicle tracker fitment', status: 'pending', lat: FAMILY_HOME.lat - 0.0085, lng: FAMILY_HOME.lng + 0.0078 },
  { id: 'job-4', siteName: 'Sunnyvale Centre', address: 'Main Road, Sunnyvale', jobType: 'Gate access controller check', status: 'pending', lat: FAMILY_HOME.lat + 0.0014, lng: FAMILY_HOME.lng - 0.0124 },
];

const JOBS_KEY = '4ds-tech-map-jobs-v1';

type JobPhoto = { dataUrl: string; time: string };

function fmtDist(m: number) {
  return m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`;
}

export function TechMapHome() {
  const [mapStyle, setMapStyle] = useBasemapStyle();
  const [techPos, setTechPos] = useState<{ lat: number; lng: number }>({
    lat: FAMILY_HOME.lat - 0.0012,
    lng: FAMILY_HOME.lng - 0.0008,
  });
  const [jobs, setJobs] = useState<TechMapJob[]>(INITIAL_JOBS);
  const [selectedId, setSelectedId] = useState<string | null>(INITIAL_JOBS[0].id);
  const [photos, setPhotos] = useState<Record<string, JobPhoto>>({});
  const [focusNonce, setFocusNonce] = useState(0);
  const photoRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(JOBS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as TechMapJob[];
        if (Array.isArray(parsed) && parsed.length) setJobs(parsed);
      }
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(JOBS_KEY, JSON.stringify(jobs));
    } catch {
      /* ignore */
    }
  }, [jobs]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    const id = navigator.geolocation.watchPosition(
      (pos) => setTechPos({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => {
        /* keep demo position */
      },
      { enableHighAccuracy: true, maximumAge: 10_000, timeout: 10_000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, []);

  const doneCount = jobs.filter((j) => j.status === 'done').length;
  const openJobs = useMemo(() => jobs.filter((j) => j.status !== 'done'), [jobs]);
  const closestOpen = useMemo(() => {
    if (!openJobs.length) return null;
    return [...openJobs].sort((a, b) => distanceM(techPos, a) - distanceM(techPos, b))[0];
  }, [openJobs, techPos]);

  const activeJob = useMemo(() => {
    if (selectedId) {
      const found = jobs.find((j) => j.id === selectedId);
      if (found) return found;
    }
    return closestOpen ?? jobs[0] ?? null;
  }, [selectedId, jobs, closestOpen]);

  function startJob(id: string) {
    setJobs((prev) => prev.map((j) => (j.id === id ? { ...j, status: 'in_progress' } : j)));
  }

  function completeAndNext(id: string) {
    playNotificationChime();
    const updated = jobs.map((j) => (j.id === id ? { ...j, status: 'done' as const } : j));
    setJobs(updated);
    const remaining = updated.filter((j) => j.status !== 'done');
    if (remaining.length) {
      const next = [...remaining].sort((a, b) => distanceM(techPos, a) - distanceM(techPos, b))[0];
      setSelectedId(next.id);
    }
    setFocusNonce((n) => n + 1);
  }

  function resetJobs() {
    setJobs(INITIAL_JOBS);
    setSelectedId(INITIAL_JOBS[0].id);
    setPhotos({});
    setFocusNonce((n) => n + 1);
  }

  function onPhoto(files: FileList | null) {
    if (!files?.[0] || !activeJob) return;
    const reader = new FileReader();
    reader.onload = () => {
      const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setPhotos((prev) => ({ ...prev, [activeJob.id]: { dataUrl: String(reader.result), time } }));
    };
    reader.readAsDataURL(files[0]);
  }

  const activePhoto = activeJob ? photos[activeJob.id] : undefined;

  return (
    <div className={`portal-live fmap-screen map-style--${mapStyle}`} data-tech-map>
      <div className="portal-live__top">
        <div className="portal-live-pill">
          <span className="portal-live-pill__icon" aria-hidden>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
            </svg>
          </span>
          <span className="portal-live-pill__text">
            <strong>Field Jobs</strong>
            <small>{doneCount}/{jobs.length} completed today</small>
          </span>
        </div>
        <div className="portal-live__tools">
          <Link href="/tech/jobs" className="fmap-top-btn" aria-label="All jobs">
            Jobs
          </Link>
          <BasemapSwitcher value={mapStyle} onChange={setMapStyle} className="portal-live-bm" />
        </div>
      </div>

      <div className="portal-live__map">
        <TechMap
          techPos={techPos}
          jobs={jobs}
          selectedJob={activeJob}
          mapStyle={mapStyle}
          focusNonce={focusNonce}
          onPickJob={(j) => {
            setSelectedId(j.id);
            setFocusNonce((n) => n + 1);
          }}
        />
      </div>

      <div className="portal-live-sheet fmap-sheet" data-tech-job-card>
        {openJobs.length === 0 ? (
          <div className="fmap-offshift">
            <div>
              <strong>All jobs completed</strong>
              <small>Great work — all {jobs.length} assigned site jobs are signed off.</small>
            </div>
            <button type="button" className="fmap-btn fmap-btn--primary" onClick={resetJobs}>
              Reset demo jobs
            </button>
          </div>
        ) : activeJob ? (
          <>
            <div className="fmap-sheet__head">
              <div>
                <span className={`fmap-kicker${activeJob.status === 'in_progress' ? ' fmap-kicker--blue' : activeJob.status === 'done' ? ' fmap-kicker--green' : ''}`}>
                  {activeJob.status.replace('_', ' ').toUpperCase()} · {fmtDist(distanceM(techPos, activeJob))} AWAY
                </span>
                <h3>{activeJob.siteName}</h3>
                <p className="fmap-addr">{activeJob.jobType} · {activeJob.address}</p>
              </div>
            </div>

            {activePhoto ? (
              <div className="fmap-photo-preview">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={activePhoto.dataUrl} alt="Installation proof" />
                <span>Proof photo · {activePhoto.time}</span>
              </div>
            ) : null}

            <input
              ref={photoRef}
              type="file"
              accept="image/*"
              capture="environment"
              hidden
              onChange={(e) => {
                onPhoto(e.target.files);
                e.target.value = '';
              }}
            />

            <div className="fmap-actions-row">
              <button type="button" className="fmap-btn fmap-btn--ghost" onClick={() => photoRef.current?.click()} data-tech-photo>
                {activePhoto ? 'Retake photo' : 'Photo capture'}
              </button>
              <a
                className="fmap-btn fmap-btn--maps"
                href={deviceMapsUrl(activeJob.lat, activeJob.lng)}
                target="_blank"
                rel="noopener noreferrer"
                data-tech-open-maps
              >
                Open in Maps
              </a>
              {activeJob.status === 'pending' ? (
                <button type="button" className="fmap-btn fmap-btn--primary" onClick={() => startJob(activeJob.id)} data-tech-start>
                  Start job
                </button>
              ) : (
                <button type="button" className="fmap-btn fmap-btn--primary" onClick={() => completeAndNext(activeJob.id)} data-tech-complete>
                  Complete &amp; Next
                </button>
              )}
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
