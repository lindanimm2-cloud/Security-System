'use client';
import type { ReactNode } from 'react';
import Link from 'next/link';

import { useEffect, useState } from 'react';
import { CONSENT_VERSION, POLICY_VERSION } from '@/lib/device-security';
import { isOwnerPersonalProfile } from '@/lib/owner-personal';
import {
  buildDetailedProtectionDoc,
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
      .get<ApiResponse<{ id: string; type: string; title: string | null; status: string; createdAt: string; media: { fileName: string }[] }[]>>('/client/incidents/evidence')
      .then((r) => {
        base.evidence = (r?.data ?? [])
          .filter((i) => (i.media ?? []).length > 0)
          .map((i) => ({ id: i.id, type: i.type, title: i.title, status: i.status, createdAt: i.createdAt, files: i.media.map((m) => m.fileName) }));
      })
      .catch(() => undefined)
      .then(() => clientApi.get<ApiResponse<Device[]>>('/client/security/devices'))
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
  const doc = ctx ? buildDetailedProtectionDoc(slug, ctx) : null;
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
        {doc.detail.status ? (
          <p className="pfile__status">
            <span className="pfile__status-label">{doc.detail.status.label}</span>
            <span className={`pfile__pill pfile__pill--${doc.detail.status.pill.tone}`}>{doc.detail.status.pill.label}</span>
            {doc.detail.status.note ? <span className="pfile__status-note">{doc.detail.status.note}</span> : null}
          </p>
        ) : null}
        <nav className="pfile__index" aria-label="Document index">
          <p className="pfile__index-kicker">Index</p>
          <ol>
            {doc.sections.map((s, i) => (
              <li key={s.title}>
                <a href={`#sec-${i + 1}`}>
                  <span>{String(i + 1).padStart(2, '0')}</span> {s.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>
      </header>
      <div className="sec-doc__body">
        {doc.sections.map((s, i) => (
          <section className="sec-article pfile__sec" id={`sec-${i + 1}`} key={s.title}>
            <header className="sec-article__head">
              <span>{String(i + 1).padStart(2, '0')}</span>
              <h2>{s.title}</h2>
              {(doc.detail.pills?.[i] ?? []).map((pl) => (
                <span key={pl.label} className={`pfile__pill pfile__pill--${pl.tone}`}>{pl.label}</span>
              ))}
            </header>
            <div className="sec-article__copy">
              {doc.detail.rows?.[i]?.length ? (
                <dl className="pfile__rows">
                  {doc.detail.rows[i].map((r) => (
                    <div key={r.label + r.value}>
                      <dt>{r.label}</dt>
                      <dd>
                        <span>{r.value}</span>
                        {r.pill ? <span className={`pfile__pill pfile__pill--${r.pill.tone}`}>{r.pill.label}</span> : null}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : null}
              {doc.detail.steps?.[i]?.length ? (
                <ol className="pfile__steps">
                  {doc.detail.steps[i].map((st, si) => (
                    <li key={st.title}>
                      <em>{String(si + 1).padStart(2, '0')}</em>
                      <div><strong>{st.title}</strong><p>{st.text}</p></div>
                    </li>
                  ))}
                </ol>
              ) : null}
              {doc.detail.contacts?.[i]?.length ? (
                <ul className="pfile__contacts">
                  {doc.detail.contacts[i].map((c) => (
                    <li key={c.name}><strong>{c.name}</strong><span>{c.role}</span><small>{c.detail}</small></li>
                  ))}
                </ul>
              ) : null}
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
      <section className="pfile__sign" aria-label={doc.detail.signature.heading}>
        <h2>{doc.detail.signature.heading}</h2>
        <p>{doc.detail.signature.statement}</p>
        <div className="pfile__sign-grid">
          {doc.detail.signature.parties.map((pt) => (
            <div key={pt.role}>
              <span className="pfile__sign-line" aria-hidden />
              <strong>{pt.name}</strong>
              <span>{pt.role}</span>
              <small>Date: {pt.date}</small>
            </div>
          ))}
        </div>
      </section>
      {doc.detail.related?.length ? (
        <p className="pfile-page__links pfile__related">
          {doc.detail.related.map((r) => (
            <Link key={r.slug} href={`/portal/documents/${r.slug}/view`}>{r.label} →</Link>
          ))}
        </p>
      ) : null}
      <footer className="sec-doc__end">
        <p>End of file{doc.footer ? ` · ${doc.footer}` : ''}</p>
      </footer>
    </article>
  );
}
