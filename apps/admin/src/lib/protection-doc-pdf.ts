'use client';

import { downloadHtmlAsA4Pdf } from '@/lib/document-pdf';
import { CONSENT_VERSION, POLICY_VERSION } from '@/lib/device-security';
import type { ProtectionDoc, ProtectionDocDetail, DocPill } from '@/lib/protection-docs';

type AnyDoc = ProtectionDoc & { detail?: ProtectionDocDetail };
const pill = (p?: DocPill) => (p ? `<span class="pf__pill pf__pill--${p.tone}">${esc(p.label)}</span>` : '');

function esc(v: string) {
  return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const CSS = `
  * { box-sizing: border-box; }
  body { margin: 0; font-family: "Segoe UI", Arial, sans-serif; color: #15171b; background: #fff; }
  .pf { position: relative; width: 700px; padding: 26px 30px 30px; background: #fff; overflow: hidden; border-left: 5px solid #9ca3af; }
  .pf__wm { position: absolute; right: 10px; top: 70px; font-size: 150px; font-weight: 900; letter-spacing: .08em; color: rgba(17,24,39,.045); transform: rotate(-16deg); }
  .pf > *:not(.pf__wm) { position: relative; z-index: 1; }
  .pf__stamp { display: inline-block; border: 1px solid #d97706; color: #b45309; background: #fffbeb; padding: 2px 7px; font-size: 11px; letter-spacing: .14em; text-transform: uppercase; font-weight: 700; transform: rotate(-1deg); }
  .pf__kicker { margin: 12px 0 2px; font-size: 11px; letter-spacing: .16em; text-transform: uppercase; color: #4b5563; font-weight: 700; }
  .pf h1 { margin: 0 0 8px; font-size: 30px; line-height: 1.15; }
  .pf__summary { margin: 0 0 14px; color: #4b5563; font-size: 13px; }
  .pf__meta { display: grid; grid-template-columns: repeat(4, 1fr); border-top: 1px solid #d1d5db; border-bottom: 1px solid #d1d5db; margin: 0 0 6px; }
  .pf__meta div { padding: 8px 8px 8px 0; }
  .pf__meta dt { font-size: 10px; letter-spacing: .12em; text-transform: uppercase; color: #6b7280; }
  .pf__meta dd { margin: 2px 0 0; font-size: 13px; font-weight: 650; }
  .pf__sec { border-top: 1px solid #e5e7eb; padding: 14px 0 6px; margin-top: 10px; break-inside: avoid; }
  .pf__head { display: flex; gap: 12px; align-items: baseline; margin-bottom: 6px; }
  .pf__head span { font-size: 12px; font-weight: 800; color: #15803d; letter-spacing: .08em; }
  .pf__head h2 { margin: 0; font-size: 16px; }
  .pf p { margin: 0 0 6px; font-size: 12.5px; line-height: 1.5; }
  .pf ul { margin: 0 0 6px; padding-left: 18px; font-size: 12.5px; line-height: 1.5; }
  .pf li { margin-bottom: 3px; }
  .pf__facts { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 18px; margin: 4px 0 6px; }
  .pf__facts div { display: flex; justify-content: space-between; gap: 10px; border-bottom: 1px dotted #d1d5db; padding: 3px 0; font-size: 12.5px; }
  .pf__facts dt { color: #6b7280; }
  .pf__facts dd { margin: 0; font-weight: 650; text-align: right; }
  .pf table { width: 100%; border-collapse: collapse; font-size: 12px; margin: 4px 0 6px; }
  .pf th, .pf td { border-bottom: 1px solid #e5e7eb; padding: 5px 6px; text-align: left; }
  .pf th { font-size: 10.5px; text-transform: uppercase; letter-spacing: .08em; color: #6b7280; }
  .pf__end { margin-top: 18px; border-top: 1px solid #d1d5db; padding-top: 8px; font-size: 11px; color: #6b7280; }

  .pf__pill { display: inline-block; padding: 1px 7px; border-radius: 999px; font-size: 10px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; border: 1px solid #d1d5db; color: #374151; background: #f3f4f6; vertical-align: middle; }
  .pf__pill--ok { color: #15803d; background: #f0fdf4; border-color: #86efac; }
  .pf__pill--warn { color: #b45309; background: #fffbeb; border-color: #fcd34d; }
  .pf__pill--bad { color: #b91c1c; background: #fef2f2; border-color: #fca5a5; }
  .pf__pill--info { color: #1d4ed8; background: #eff6ff; border-color: #bfdbfe; }
  .pf__status { margin: 10px 0 4px; font-size: 12px; }
  .pf__status > span:first-child { text-transform: uppercase; letter-spacing: .1em; font-size: 10px; color: #6b7280; margin-right: 6px; }
  .pf__status small { color: #4b5563; margin-left: 6px; }
  .pf__index { margin: 10px 0 4px; padding: 8px 12px; border: 1px solid #e5e7eb; border-radius: 6px; background: #fafafa; }
  .pf__index p { margin: 0 0 4px; font-size: 10px; letter-spacing: .14em; text-transform: uppercase; color: #6b7280; font-weight: 700; }
  .pf__index ol { margin: 0; padding-left: 20px; columns: 2; font-size: 12px; }
  .pf__rows { margin: 4px 0 8px; }
  .pf__rows div { display: flex; justify-content: space-between; gap: 12px; padding: 4px 0; border-bottom: 1px dotted #d1d5db; font-size: 12px; }
  .pf__rows dt { color: #4b5563; }
  .pf__rows dd { margin: 0; font-weight: 650; text-align: right; }
  .pf__steps { list-style: none; margin: 4px 0 8px; padding: 0; }
  .pf__steps li { display: flex; gap: 10px; margin-bottom: 5px; }
  .pf__steps em { font-style: normal; font-weight: 800; color: #15803d; font-size: 11px; padding-top: 1px; }
  .pf__steps strong { font-size: 12.5px; }
  .pf__steps p { margin: 1px 0 0; }
  .pf__contacts { list-style: none; margin: 4px 0 8px; padding: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
  .pf__contacts li { border: 1px solid #e5e7eb; border-radius: 6px; padding: 6px 8px; display: grid; font-size: 12px; }
  .pf__contacts span, .pf__contacts small { color: #6b7280; }
  .pf__sign { margin-top: 18px; border-top: 1px solid #d1d5db; padding-top: 10px; }
  .pf__sign h2 { margin: 0 0 4px; font-size: 15px; }
  .pf__sign-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-top: 26px; }
  .pf__sign-grid div { display: grid; font-size: 12px; }
  .pf__sign-line { border-top: 1px solid #111827; margin-bottom: 4px; }
  .pf__sign-grid span, .pf__sign-grid small { color: #6b7280; }
  .pf__related { font-size: 11.5px; color: #4b5563; margin-top: 10px; }
`;

export function buildProtectionDocHtml(doc: AnyDoc): string {
  const sections = doc.sections
    .map((s, i) => {
      const facts = s.facts?.length
        ? `<dl class="pf__facts">${s.facts.map((f) => `<div><dt>${esc(f.label)}</dt><dd>${esc(f.value)}</dd></div>`).join('')}</dl>`
        : '';
      const paras = (s.paragraphs ?? []).map((p) => `<p>${esc(p)}</p>`).join('');
      const bullets = s.bullets?.length ? `<ul>${s.bullets.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>` : '';
      const table = s.table
        ? `<table><thead><tr>${s.table.headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${s.table.rows
            .map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`)
            .join('')}</tbody></table>`
        : '';
      const d = (doc as AnyDoc).detail;
      const pills = (d?.pills?.[i] ?? []).map(pill).join('');
      const rows = d?.rows?.[i]?.length
        ? `<dl class="pf__rows">${d.rows[i].map((r) => `<div><dt>${esc(r.label)}</dt><dd>${esc(r.value)} ${pill(r.pill)}</dd></div>`).join('')}</dl>`
        : '';
      const steps = d?.steps?.[i]?.length
        ? `<ol class="pf__steps">${d.steps[i].map((st, si) => `<li><em>${String(si + 1).padStart(2, '0')}</em><div><strong>${esc(st.title)}</strong><p>${esc(st.text)}</p></div></li>`).join('')}</ol>`
        : '';
      const contacts = d?.contacts?.[i]?.length
        ? `<ul class="pf__contacts">${d.contacts[i].map((c) => `<li><strong>${esc(c.name)}</strong><span>${esc(c.role)}</span><small>${esc(c.detail)}</small></li>`).join('')}</ul>`
        : '';
      return `<section class="pf__sec"><div class="pf__head"><span>${String(i + 1).padStart(2, '0')}</span><h2>${esc(s.title)}</h2>${pills}</div>${facts}${rows}${paras}${steps}${bullets}${table}${contacts}</section>`;
    })
    .join('');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(doc.title)}</title><style>${CSS}</style></head><body>
  <article class="pf">
    <div class="pf__wm">4DS</div>
    <div class="pf__stamp">Restricted · Client</div>
    <p class="pf__kicker">${esc(doc.kicker)}</p>
    <h1>${esc(doc.title)}</h1>
    <p class="pf__summary">${esc(doc.summary)}</p>
    <dl class="pf__meta">
      <div><dt>File</dt><dd>${esc(doc.fileId)}</dd></div>
      <div><dt>Policy</dt><dd>v${esc(POLICY_VERSION)}</dd></div>
      <div><dt>Consent</dt><dd>${esc(CONSENT_VERSION)}</dd></div>
      <div><dt>${esc(doc.dateLabel)}</dt><dd>${esc(doc.date)}</dd></div>
    </dl>
    ${
      doc.detail?.status
        ? `<p class="pf__status"><span>${esc(doc.detail.status.label)}</span> ${pill(doc.detail.status.pill)} <small>${esc(doc.detail.status.note ?? '')}</small></p>`
        : ''
    }
    ${
      doc.detail
        ? `<div class="pf__index"><p>Index</p><ol>${doc.sections.map((x) => `<li>${esc(x.title)}</li>`).join('')}</ol></div>`
        : ''
    }
    ${sections}
    ${
      doc.detail
        ? `<section class="pf__sign"><h2>${esc(doc.detail.signature.heading)}</h2><p>${esc(doc.detail.signature.statement)}</p><div class="pf__sign-grid">${doc.detail.signature.parties
            .map((pt) => `<div><span class="pf__sign-line"></span><strong>${esc(pt.name)}</strong><span>${esc(pt.role)}</span><small>Date: ${esc(pt.date)}</small></div>`)
            .join('')}</div></section>`
        : ''
    }
    ${doc.detail?.related?.length ? `<p class="pf__related">Related documents: ${doc.detail.related.map((r) => esc(r.label)).join(' · ')}</p>` : ''}
    <p class="pf__end">End of file · ${esc(doc.footer ?? '4DS client protection file.')}</p>
  </article></body></html>`;
}

export async function downloadProtectionDocPdf(doc: AnyDoc) {
  await downloadHtmlAsA4Pdf(buildProtectionDocHtml(doc), `${doc.fileId}.pdf`);
}
