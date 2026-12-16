'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ProtectionFileDoc, useProtectionDocContext } from '@/components/portal/ProtectionFileDoc';
import { buildDetailedProtectionDoc, ALL_PROTECTION_DOC_SLUGS, DOC_TYPE_LABEL } from '@/lib/protection-docs';
import { searchProtectionDocs } from '@/lib/protection-doc-search';
import { downloadProtectionDocPdf } from '@/lib/protection-doc-pdf';

const BLURB: Record<string, string> = {
  terms: 'Terms for the app, monitoring and response services',
  privacy: 'How we collect, use, store and share personal information',
  devices: 'Devices registered to your account',
  membership: 'Your plan, member number, start date and services',
  'home-installation': 'Installed equipment by zone, cameras, installer and warranty',
  'vehicle-fitment': 'Tracking unit serial, fitment date and features',
};

/** Client documents in the protection-file style, each with a Download PDF button. */
export function ClientDocumentsList() {
  const ctx = useProtectionDocContext();
  const [busy, setBusy] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const q = query.trim();
  const hits = ctx && q ? searchProtectionDocs(q, ctx) : [];
  const docs = ctx ? ALL_PROTECTION_DOC_SLUGS.map((slug) => buildDetailedProtectionDoc(slug, ctx)).filter(Boolean) : [];

  async function download(slug: string) {
    if (!ctx) return;
    const doc = buildDetailedProtectionDoc(slug, ctx);
    if (!doc) return;
    setBusy(slug);
    try {
      await downloadProtectionDocPdf(doc);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="cdocs">
      <div className="cdocs__search" role="search">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search all documents, incl. evidence vault"
          aria-label="Search documents"
          data-doc-search
        />
        {q ? <button type="button" onClick={() => setQuery('')} aria-label="Clear search">×</button> : null}
      </div>
      {q ? (
        <div className="cdocs__results" data-doc-results>
          <p className="text-muted cdocs__count">{hits.length} result{hits.length === 1 ? '' : 's'} for “{q}”</p>
          <ul className="cdocs__list">
            {hits.map((h) => (
              <li key={h.slug} className="cdocs__row cdocs__row--hit">
                <Link href={h.href} className="cdocs__main">
                  <span className="cdocs__type" data-doc-type>{h.typeLabel}</span>
                  <strong>{h.title}</strong>
                  <span>{h.snippet}</span>
                  <small>{h.fileId} · PDF · A4</small>
                </Link>
                <div className="cdocs__actions">
                  <Link href={h.href} className="cdocs__view">Open</Link>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : (
      <ul className="cdocs__list">
        {docs.map((doc) => (
          <li key={doc!.slug} className="cdocs__row">
            <span className="cdocs__icon" aria-hidden>
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
                <path d="M14 3v5h5M9 13h6M9 17h4" />
              </svg>
            </span>
            <Link href={`/portal/documents/${doc!.slug}/view`} className="cdocs__main">
              <span className="cdocs__type">{DOC_TYPE_LABEL[doc!.slug]}</span>
              <strong>{doc!.name}</strong>
              <span>{BLURB[doc!.slug]}</span>
              <small>{doc!.fileId} · PDF · A4</small>
            </Link>
            <div className="cdocs__actions">
              <Link href={`/portal/documents/${doc!.slug}/view`} className="cdocs__view">View</Link>
              <button type="button" className="cdocs__pdf" onClick={() => void download(doc!.slug)} disabled={busy === doc!.slug}>
                {busy === doc!.slug ? 'Preparing…' : 'Download PDF'}
              </button>
            </div>
          </li>
        ))}
        {!ctx ? <li className="text-muted">Loading documents…</li> : null}
      </ul>
      )}
    </div>
  );
}