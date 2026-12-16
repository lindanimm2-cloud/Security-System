'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ProtectionFileDoc, useProtectionDocContext } from '@/components/portal/ProtectionFileDoc';
import { buildProtectionDoc, PROTECTION_DOC_SLUGS } from '@/lib/protection-docs';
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
  const docs = ctx ? PROTECTION_DOC_SLUGS.map((slug) => buildProtectionDoc(slug, ctx)).filter(Boolean) : [];

  async function download(slug: string) {
    if (!ctx) return;
    const doc = buildProtectionDoc(slug, ctx);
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
    </div>
  );
}

