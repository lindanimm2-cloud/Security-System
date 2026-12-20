import type { RecordingSegment, SegmentKind } from './types';

function seeded(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type DemoLicencePlateRead = {
  plate: string;
  confidence: number;
  region: string;
  cameraId: string;
  timestampMs: number;
  simulated: true;
  disclaimer: string;
};

/** Deterministic synthetic plate for demo UI — not evidential ANPR. */
export function demoLicencePlateRead(cameraId: string, timestampMs: number): DemoLicencePlateRead {
  const rand = seeded(`${cameraId}:${Math.floor(timestampMs / 30_000)}`);
  const letters = 'ABCDEFGHJKLMNPRSTUVWXYZ';
  const l1 = letters[Math.floor(rand() * letters.length)]!;
  const l2 = letters[Math.floor(rand() * letters.length)]!;
  const num = String(Math.floor(100 + rand() * 899));
  const suffix = ['GP', 'WC', 'KZN', 'EC', 'FS'][Math.floor(rand() * 5)]!;
  const plate = `${l1}${l2} ${num} ${suffix}`;
  const confidence = Math.round((0.62 + rand() * 0.32) * 100) / 100;
  return {
    plate,
    confidence,
    region: `ZA-${suffix}`,
    cameraId,
    timestampMs,
    simulated: true,
    disclaimer:
      'Pitch demo: plate text is generated locally for layout review. Connect an approved LPR provider for live reads.',
  };
}

export type VideoAnalysisSummary = {
  windowStartMs: number;
  windowEndMs: number;
  counts: Record<SegmentKind, number>;
  motionSeconds: number;
  highlights: Array<{ kind: SegmentKind; start: string; end: string; label?: string }>;
  metadataOnly: true;
  disclaimer: string;
};

function segmentMs(seg: RecordingSegment) {
  return Math.max(0, new Date(seg.end).getTime() - new Date(seg.start).getTime());
}

export function demoVideoAnalysisSummary(
  segments: RecordingSegment[],
  playheadMs: number,
  windowMs = 30 * 60_000,
): VideoAnalysisSummary {
  const half = windowMs / 2;
  const windowStartMs = playheadMs - half;
  const windowEndMs = playheadMs + half;

  const kinds: SegmentKind[] = ['CONTINUOUS', 'MOTION', 'ALARM', 'ANALYTICS', 'MANUAL'];
  const counts = Object.fromEntries(kinds.map((k) => [k, 0])) as Record<SegmentKind, number>;

  let motionSeconds = 0;
  const highlights: VideoAnalysisSummary['highlights'] = [];

  for (const seg of segments) {
    const start = new Date(seg.start).getTime();
    const end = new Date(seg.end).getTime();
    if (end <= windowStartMs || start >= windowEndMs) continue;
    counts[seg.kind] += 1;
    if (seg.kind === 'MOTION') motionSeconds += segmentMs(seg) / 1000;
    if (seg.kind === 'MOTION' || seg.kind === 'ALARM' || seg.kind === 'ANALYTICS') {
      highlights.push({
        kind: seg.kind,
        start: seg.start,
        end: seg.end,
        label: seg.label,
      });
    }
  }

  highlights.sort((a, b) => a.start.localeCompare(b.start));
  const trimmed = highlights.slice(0, 6);

  return {
    windowStartMs,
    windowEndMs,
    counts,
    motionSeconds: Math.round(motionSeconds),
    highlights: trimmed,
    metadataOnly: true,
    disclaimer:
      'Summarises recorder timeline metadata on this workstation. Pixel-level video analytics requires a configured worker; demo mode does not upload frames.',
  };
}