'use client';

import Link from 'next/link';
import { useParams, usePathname } from 'next/navigation';
import { useState } from 'react';
import { PortalLayout } from '@/components/portal/PortalLayout';
import { ProtectionFileDoc, useProtectionDocContext } from '@/components/portal/ProtectionFileDoc';
import { buildDetailedProtectionDoc } from '@/lib/protection-docs';
import { downloadProtectionDocPdf } from '@/lib/protection-doc-pdf';

function ProtectionDocumentContent() {
  const params = useParams();
  const pathname = usePathname() ?? '';
  // Owner copies render under /owner/p/documents/<doc>/view, where the route param is "slug".
  const fromPath = pathname.match(/\/documents\/([^/]+)\/view\/?$/)?.[1];
  const slug = decodeURIComponent(fromPath ?? String(params.kind ?? ''));
  const ctx = useProtectionDocContext();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  async function download() {
    if (!ctx) return;
    const doc = buildDetailedProtectionDoc(slug, ctx);
    if (!doc) return;
    setBusy(true);
    setMsg('');
    try {
      await downloadProtectionDocPdf(doc);
      setMsg('PDF downloaded.');
    } catch {
      setMsg('Could not create the PDF. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page-content sec-page pfile-page">
      <div className="pfile-page__bar">
        <Link href="/portal/documents" className="pfile-page__back">← Documents</Link>
        <button type="button" className="btn-primary pfile-page__download" onClick={() => void download()} disabled={!ctx || busy}>
          {busy ? 'Preparing PDF…' : 'Download PDF'}
        </button>
      </div>
      {msg ? <p className="text-muted pfile-page__msg" role="status">{msg}</p> : null}
      <ProtectionFileDoc slug={slug} />
    </div>
  );
}

export default function ProtectionDocumentPage() {
  return (
    <PortalLayout>
      <ProtectionDocumentContent />
    </PortalLayout>
  );
}
