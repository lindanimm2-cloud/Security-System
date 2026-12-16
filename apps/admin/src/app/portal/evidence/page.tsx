'use client';

import { ErrorAlert } from '@/components/ErrorAlert';
import Link from 'next/link';
import { LoadingSpinner } from '@/components/LoadingSpinner';
import { PortalLayout } from '@/components/portal/PortalLayout';
import { useApi } from '@/hooks/useApi';
import { clientApi, type ApiResponse } from '@/lib/api-client';
import { resolveMediaUrl } from '@/lib/media-url';

type MediaFile = { id: string; fileName: string; fileType: string; fileUrl: string; fileSize?: number | null; size?: number | null };

type EvidenceItem = {
  id: string;
  type: string;
  title: string | null;
  status: string;
  createdAt: string;
  media: MediaFile[];
};

const TYPE_LABEL: Record<string, string> = {
  'image/jpeg': 'JPEG image',
  'image/png': 'PNG image',
  'image/webp': 'WebP image',
  'video/mp4': 'MP4 video',
  'audio/mpeg': 'MP3 audio',
  'application/pdf': 'PDF document',
};

function typeLabel(t: string) {
  if (TYPE_LABEL[t]) return TYPE_LABEL[t];
  const [kind, sub] = t.split('/');
  const k = kind === 'image' ? 'Image' : kind === 'video' ? 'Video' : kind === 'audio' ? 'Audio' : 'Document';
  return sub ? `${k} · ${sub.toUpperCase()}` : t;
}

function sizeLabel(bytes?: number | null) {
  if (!bytes || bytes <= 0) return null;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function whenLabel(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const date = d.toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' });
  const time = d.toLocaleTimeString('en-ZA', { hour: '2-digit', minute: '2-digit' });
  return `${date} · ${time}`;
}

function statusLabel(s: string) {
  const t = s.replace(/_/g, ' ').toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function statusTone(s: string) {
  const u = s.toUpperCase();
  if (/RESOLVED|CLOSED|COMPLETED/.test(u)) return 'ok';
  if (/CANCEL/.test(u)) return 'muted';
  return 'active';
}

function FileIcon({ type }: { type: string }) {
  const kind = type.split('/')[0];
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {kind === 'image' ? (
        <>
          <rect x="3" y="4" width="18" height="16" rx="3" />
          <circle cx="9" cy="10" r="1.8" />
          <path d="m21 16-5-5-9 9" />
        </>
      ) : kind === 'video' ? (
        <>
          <rect x="3" y="5" width="13" height="14" rx="3" />
          <path d="m16 10 5-3v10l-5-3" />
        </>
      ) : (
        <>
          <path d="M7 3h7l5 5v13H7z" />
          <path d="M14 3v5h5" />
          <path d="M10 13h6M10 17h6" />
        </>
      )}
    </svg>
  );
}

export default function EvidencePage() {
  return (
    <PortalLayout>
      <EvidenceContent />
    </PortalLayout>
  );
}

function EvidenceContent() {
  const { data, loading, error, reload } = useApi(
    () => clientApi.get<ApiResponse<EvidenceItem[]>>('/client/incidents/evidence'),
    [],
  );

  if (loading) return <LoadingSpinner label="Loading evidence vault..." fullScreen />;
  if (error) return <ErrorAlert error={error} onRetry={reload} />;

  const incidents = data!.data;
  const withMedia = incidents.filter((i) => i.media.length > 0);
  const fileCount = withMedia.reduce((n, i) => n + i.media.length, 0);

  return (
    <div className="page-content evault">
      <div className="page-header">
        <div>
          <h1>Evidence vault</h1>
          <p className="text-muted">Secure storage for photos, videos, documents, and evidence.</p>
        </div>
        <Link href="/portal/documents/evidence/view" className="btn-secondary evault__file" data-evidence-file>
          Evidence vault file · PDF
        </Link>
      </div>

      {withMedia.length === 0 ? (
        <div className="empty-state">No evidence files stored yet.</div>
      ) : (
        <>
          <p className="evault__summary">
            {withMedia.length} incident{withMedia.length === 1 ? '' : 's'} · {fileCount} file{fileCount === 1 ? '' : 's'}
          </p>
          <div className="evault__list">
            {withMedia.map((inc) => (
              <article key={inc.id} className="portal-card evault__card">
                <header className="evault__head">
                  <div className="evault__title">
                    <strong>{inc.title ?? inc.type}</strong>
                    <time dateTime={inc.createdAt}>{whenLabel(inc.createdAt)}</time>
                  </div>
                  <span className={`evault__chip evault__chip--${statusTone(inc.status)}`}>
                    <i aria-hidden />
                    {statusLabel(inc.status)}
                  </span>
                </header>
                <ul className="evault__files">
                  {inc.media.map((m) => {
                    const openUrl = resolveMediaUrl(m.fileUrl);
                    const size = sizeLabel(m.fileSize ?? m.size);
                    return (
                      <li key={m.id} className="evault__file">
                        <span className="evault__thumb" aria-hidden>
                          <FileIcon type={m.fileType} />
                        </span>
                        <span className="evault__meta">
                          <strong title={m.fileName}>{m.fileName}</strong>
                          <small>
                            {typeLabel(m.fileType)}
                            {size ? ` · ${size}` : ''}
                          </small>
                        </span>
                        {openUrl ? (
                          <a href={openUrl} className="evault__open" target="_blank" rel="noopener noreferrer" download={m.fileName}>
                            Open
                          </a>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
                <Link href="/portal/incidents" className="evault__incident">
                  View incident →
                </Link>
              </article>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
