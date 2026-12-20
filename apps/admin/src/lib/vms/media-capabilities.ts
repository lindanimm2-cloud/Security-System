import type { ExportFormat, SegmentKind } from './types';

export const EXPORT_FORMATS = ['PDF', 'MP3', 'MP4', 'MKV', 'HEIC', 'PNG', 'AVI'] as const satisfies readonly ExportFormat[];

export type ExportMediaKind = 'report' | 'audio' | 'video' | 'still';

export const EXPORT_FORMAT_META: Record<
  ExportFormat,
  { label: string; kind: ExportMediaKind; note: string }
> = {
  PDF: { label: 'PDF', kind: 'report', note: 'Incident report with timestamps and stills' },
  MP3: { label: 'MP3', kind: 'audio', note: 'Audio track; recorder transcoding required' },
  MP4: { label: 'MP4', kind: 'video', note: 'Most widely compatible video' },
  MKV: { label: 'MKV', kind: 'video', note: 'Evidence container; recorder transcoding required' },
  HEIC: { label: 'HEIC', kind: 'still', note: 'Single frame; server encoding required' },
  PNG: { label: 'PNG', kind: 'still', note: 'Single lossless frame' },
  AVI: { label: 'AVI (legacy)', kind: 'video', note: 'Legacy recorder-compatible video' },
};

export const ANALYSIS_CAPABILITIES = {
  movementFilter: {
    available: true,
    label: 'Movement filtering',
    detail: 'Uses recorder motion segments already present on the timeline.',
  },
  voiceIsolation: {
    available: true,
    label: 'Voice focus',
    detail: 'Audition filter for playback audio; the original evidence track is unchanged.',
  },
  licencePlate: {
    available: true,
    label: 'Licence plate reading',
    detail:
      'Demo generates synthetic plates locally for UI review. Production needs an approved LPR model/provider and suitable camera placement.',
  },
  videoAnalysis: {
    available: true,
    label: 'Video analysis',
    detail:
      'Demo summarises recorder timeline metadata on this workstation. Production pixel-level VCA requires a configured analytics worker.',
  },
  lipReading: {
    available: false,
    label: 'Lip/mouth reading',
    detail: 'Research-only: accuracy, consent, bias, and evidential-use review are required.',
  },
} as const;

export function isExportFormat(value: unknown): value is ExportFormat {
  return typeof value === 'string' && (EXPORT_FORMATS as readonly string[]).includes(value);
}

export function movementOnlyHiddenKinds(enabled: boolean): SegmentKind[] {
  return enabled ? ['CONTINUOUS', 'ALARM', 'ANALYTICS', 'MANUAL'] : [];
}

export function estimateExportSizeMb(format: ExportFormat, durationMs: number): number {
  const seconds = Math.max(1, durationMs / 1000);
  switch (EXPORT_FORMAT_META[format].kind) {
    case 'report':
      return Math.max(1, Math.round(seconds / 600));
    case 'audio':
      return Math.max(1, Math.round(seconds * 0.02));
    case 'video':
      return Math.max(1, Math.round(seconds * 0.5));
    case 'still':
      return format === 'PNG' ? 3 : 2;
    default: {
      const exhaustive: never = EXPORT_FORMAT_META[format].kind;
      return exhaustive;
    }
  }
}
