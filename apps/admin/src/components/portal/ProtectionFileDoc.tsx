'use client';
import type { ReactNode } from 'react';

import { useEffect, useState } from 'react';
import { CONSENT_VERSION, POLICY_VERSION } from '@/lib/device-security';
import { isOwnerPersonalProfile } from '@/lib/owner-personal';
import {
  buildProtectionDoc,
  CLIENT_HOME_ALIAS,
  OWNER_HOME_ALIAS_DOC,
  type ProtectionDocContext,
} from '@/lib/protection-docs';
import { clientApi, type ApiResponse } from '@/lib/api-client';

type Device = { name: string; publicId: string; status: string; isPrimary: boolean; osName: string | null; osVersion: string | null };

/** Load the account context (owner vs client, registered devices) for protection-file documents. */
export function useProtectionDocContext() {
  const [ctx, setCtx] = useState<ProtectionDocContext | null>(null);
  useEffect(() => {
    let alive = true;
    const owner = isOwnerPersonalProfile();
    const base: ProtectionDocContext = {
      owner,
      holder: owner ? 'Demo Owner' : 'Demo Client',
      homeAddress: owner ? OWNER_HOME_ALIAS_DOC : CLIENT_HOME_ALIAS,
      devices: [],
    };
    clientApi
      .get<ApiResponse<Device[]>>('/client/security/devices')
      .then((r) => {
        if (!alive) return;
        setCtx({
          ...base,
          devices: (r?.data ?? []).map((d) => ({
            name: d.name,
            publicId: d.publicId,
            status: d.status,
            isPrimary: d.isPrimary,
            os: [d.osName, d.osVersion].filter(Boolean).join(' '),
          })),
        });
      })
      .catch(() => alive && setCtx(base));
    return () => {
      alive = false;
    };
  }, []);
  return ctx;
}

/** On-screen protection-file document in the Trusted devices "protection file" style. */
export function ProtectionFileDoc({ slug, actions }: { slug: string; actions?: ReactNode }) {
  const ctx = useProtectionDocContext();
  const doc = ctx ? buildProtectionDoc(slug, ctx) : null;
  if (!ctx) return <p className="text-muted">Loading document…</p>;
  if (!doc) return <p className="alert">Document not found.</p>;
  return (
    <article className="sec-doc__folio pfile">
      <header className="sec-doc__mast">
        <div className="sec-doc__stamp">Restricted · Client</div>
        <p className="sec-kicker">{doc.kicker}</p>
        <h1>{doc.title}</h1>
        <p className="sec-doc__summary">{doc.summary}</p>
        <dl className="sec-doc__meta pfile__meta">
          <div><dt>File</dt><dd>{doc.fileId}</dd></div>
          <div><dt>Policy</dt><dd>v{POLICY_VERSION}</dd></div>
          <div><dt>Consent</dt><dd>{CONSENT_VERSION}</dd></div>
          <div><dt>{doc.dateLabel}</dt><dd>{doc.date}</dd></div>
        </dl>
        {actions ? <div className="pfile__actions">{actions}</div> : null}
      </header>
      <div className="sec-doc__body">
        {doc.sections.map((s, i) => (
          <section className="sec-article pfile__sec" id={`sec-${i + 1}`} key={s.title}>
            <header className="sec-article__head">
              <span>{String(i + 1).padStart(2, '0')}</span>
              <h2>{s.title}</h2>
            </header>
            <div className="sec-article__copy">
              {s.facts?.length ? (
                <dl className="pfile__facts">
                  {s.facts.map((f) => (
                    <div key={f.label}><dt>{f.label}</dt><dd>{f.value}</dd></div>
                  ))}
                </dl>
              ) : null}
              {(s.paragraphs ?? []).map((p) => <p key={p}>{p}</p>)}
              {s.bullets?.length ? <ul className="pfile__list">{s.bullets.map((b) => <li key={b}>{b}</li>)}</ul> : null}
              {s.table ? (
                <div className="pfile__tablewrap">
                  <table className="pfile__table">
                    <thead><tr>{s.table.headers.map((h) => <th key={h}>{h}</th>)}</tr></thead>
                    <tbody>{s.table.rows.map((r, ri) => <tr key={ri}>{r.map((c, ci) => <td key={ci}>{c}</td>)}</tr>)}</tbody>
                  </table>
                </div>
              ) : null}
            </div>
          </section>
        ))}
      </div>
      <footer className="sec-doc__end">
        <p>End of file{doc.footer ? ` · ${doc.footer}` : ''}</p>
      </footer>
    </article>
  );
}
