'use client';

import { useMemo, useState } from 'react';
import { ANALYSIS_CAPABILITIES } from '@/lib/vms/media-capabilities';
import {
  demoLicencePlateRead,
  demoVideoAnalysisSummary,
  type DemoLicencePlateRead,
  type VideoAnalysisSummary,
} from '@/lib/vms/playback-analysis';
import { SEGMENT_META, formatClock, type RecordingSegment, type VmsCamera } from '@/lib/vms/types';

type PanelMode = 'idle' | 'lpr' | 'video';

export function PlaybackAnalysisPanel({
  camera,
  playheadMs,
  segments,
}: {
  camera: VmsCamera | null;
  playheadMs: number;
  segments: RecordingSegment[];
}) {
  const [mode, setMode] = useState<PanelMode>('idle');
  const [lprResult, setLprResult] = useState<DemoLicencePlateRead | null>(null);
  const [videoResult, setVideoResult] = useState<VideoAnalysisSummary | null>(null);

  const lip = ANALYSIS_CAPABILITIES.lipReading;

  const videoSummary = useMemo(
    () => (mode === 'video' && camera ? demoVideoAnalysisSummary(segments, playheadMs) : null),
    [mode, camera, segments, playheadMs],
  );

  function runLpr() {
    if (!camera) return;
    setMode('lpr');
    setLprResult(demoLicencePlateRead(camera.id, playheadMs));
    setVideoResult(null);
  }

  function runVideo() {
    if (!camera) return;
    setMode('video');
    const summary = demoVideoAnalysisSummary(segments, playheadMs);
    setVideoResult(summary);
    setLprResult(null);
  }

  const activeSummary = mode === 'video' ? (videoResult ?? videoSummary) : null;

  return (
    <div className="vms-analysis-readiness" aria-label="Media analysis">
      <strong>Analysis</strong>
      <span className="vms-ok">Movement filtering ready</span>
      <button
        type="button"
        className={`btn btn-sm ${mode === 'lpr' ? 'btn-primary' : 'btn-ghost'}`}
        disabled={!camera}
        title={ANALYSIS_CAPABILITIES.licencePlate.detail}
        onClick={runLpr}
      >
        {ANALYSIS_CAPABILITIES.licencePlate.label}
      </button>
      <button
        type="button"
        className={`btn btn-sm ${mode === 'video' ? 'btn-primary' : 'btn-ghost'}`}
        disabled={!camera}
        title={ANALYSIS_CAPABILITIES.videoAnalysis.detail}
        onClick={runVideo}
      >
        {ANALYSIS_CAPABILITIES.videoAnalysis.label}
      </button>
      <button type="button" className="btn btn-ghost btn-sm" disabled title={lip.detail}>
        {lip.label} · unavailable
      </button>
      {!camera ? <span className="vms-muted">Select an active camera to run analysis.</span> : null}

      {lprResult ? (
        <div className="vms-analysis-card" role="status">
          <p className="vms-analysis-card__title">Licence plate read (demo)</p>
          <p className="vms-analysis-card__plate">{lprResult.plate}</p>
          <p className="vms-muted">
            {lprResult.region} · confidence {Math.round(lprResult.confidence * 100)}% ·{' '}
            {formatClock(lprResult.timestampMs)}
          </p>
          <p className="vms-analysis-card__note">{lprResult.disclaimer}</p>
        </div>
      ) : null}

      {activeSummary ? (
        <div className="vms-analysis-card" role="status">
          <p className="vms-analysis-card__title">Video analyser (metadata)</p>
          <p className="vms-muted">
            Window {formatClock(activeSummary.windowStartMs)} – {formatClock(activeSummary.windowEndMs)} ·{' '}
            {activeSummary.motionSeconds}s motion
          </p>
          <ul className="vms-analysis-card__counts">
            {(Object.keys(activeSummary.counts) as Array<keyof typeof activeSummary.counts>).map((kind) =>
              activeSummary.counts[kind] > 0 ? (
                <li key={kind}>
                  <span className={`vms-swatch vms-seg-tone--${SEGMENT_META[kind].tone}`} aria-hidden />
                  {SEGMENT_META[kind].label}: {activeSummary.counts[kind]}
                </li>
              ) : null,
            )}
          </ul>
          {activeSummary.highlights.length > 0 ? (
            <ul className="vms-analysis-card__events">
              {activeSummary.highlights.map((ev) => (
                <li key={`${ev.kind}-${ev.start}`}>
                  {SEGMENT_META[ev.kind].label}: {formatClock(new Date(ev.start).getTime())}
                  {ev.label ? ` · ${ev.label}` : ''}
                </li>
              ))}
            </ul>
          ) : (
            <p className="vms-muted">No motion, alarm, or analytics markers in this window.</p>
          )}
          <p className="vms-analysis-card__note">{activeSummary.disclaimer}</p>
        </div>
      ) : null}
    </div>
  );
}