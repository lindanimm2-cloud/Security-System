'use client';

import Link from 'next/link';
import { PortalLayout } from '@/components/portal/PortalLayout';
import { ClientDocumentsList } from '@/components/portal/ClientDocumentsList';

function DocumentsContent() {
  return (
    <div className="page-content sec-page">
      <div className="sec-doc">
        <article className="sec-doc__folio">
          <header className="sec-doc__mast">
            <div className="sec-doc__stamp">Restricted · Client</div>
            <p className="sec-kicker">Client protection file</p>
            <h1>Documents</h1>
            <p className="sec-doc__summary">
              Your agreements, notices, records and certificates. Open any document to read it, or download it as an A4 PDF.
            </p>
          </header>
          <div className="sec-doc__body">
            <ClientDocumentsList />
            <p className="pfile-page__links">
              <Link href="/portal/policies">Policies &amp; regulations →</Link>
              <Link href="/portal/billing">Billing &amp; documents →</Link>
            </p>
          </div>
        </article>
      </div>
    </div>
  );
}

export default function DocumentsPage() {
  return (
    <PortalLayout>
      <DocumentsContent />
    </PortalLayout>
  );
}
