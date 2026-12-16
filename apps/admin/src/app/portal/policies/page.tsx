'use client';

import Link from 'next/link';
import { useState } from 'react';
import { PortalLayout } from '@/components/portal/PortalLayout';
import { ProtectionFileDoc, useProtectionDocContext } from '@/components/portal/ProtectionFileDoc';
import { buildDetailedProtectionDoc } from '@/lib/protection-docs';
import { downloadProtectionDocPdf } from '@/lib/protection-doc-pdf';

/** Policies & regulations in the detailed protection-file style, with an A4 PDF download. */
function PoliciesContent() {
  const ctx = useProtectionDocContext();
  const [busy, setBusy] = useState(false);

  async function download() {
    if (!ctx) return;
    const doc = buildDetailedProtectionDoc('policies', ctx);
    if (!doc) return;
    setBusy(true);
    try {
      await downloadProtectionDocPdf(doc);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page-content sec-page pfile-page policies-page">
      <div className="pfile-page__bar">
        <Link href="/portal/documents" className="pfile-page__back">← Documents</Link>
        <button type="button" className="btn-primary pfile-page__download" onClick={() => void download()} disabled={!ctx || busy}>
          {busy ? 'Preparing PDF…' : 'Download PDF'}
        </button>
      </div>
      <ProtectionFileDoc slug="policies" />
    </div>
  );
}

export default function PoliciesPage() {
  return (
    <PortalLayout>
      <PoliciesContent />
    </PortalLayout>
  );
}
