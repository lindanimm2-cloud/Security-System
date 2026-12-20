export const VMS_EXPORT_FORMATS = ['PDF', 'MP3', 'MP4', 'MKV', 'HEIC', 'PNG', 'AVI'] as const;
export type VmsExportFormat = (typeof VMS_EXPORT_FORMATS)[number];

export function parseVmsExportFormat(value: unknown): VmsExportFormat {
  if (typeof value !== 'string' || !(VMS_EXPORT_FORMATS as readonly string[]).includes(value)) {
    throw new Error('Unsupported export format');
  }
  return value as VmsExportFormat;
}

export function estimateVmsExportSizeMb(format: VmsExportFormat, durationMs: number): number {
  const seconds = Math.max(1, durationMs / 1000);
  switch (format) {
    case 'PDF':
      return Math.max(1, Math.round(seconds / 600));
    case 'MP3':
      return Math.max(1, Math.round(seconds * 0.02));
    case 'MP4':
    case 'MKV':
    case 'AVI':
      return Math.max(1, Math.round(seconds * 0.5));
    case 'HEIC':
      return 2;
    case 'PNG':
      return 3;
    default: {
      const exhaustive: never = format;
      return exhaustive;
    }
  }
}
