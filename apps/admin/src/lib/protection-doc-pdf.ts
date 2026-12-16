'use client';

import { downloadHtmlAsA4Pdf } from '@/lib/document-pdf';
import { CONSENT_VERSION, POLICY_VERSION } from '@/lib/device-security';
import type { ProtectionDoc } from '@/lib/protection-docs';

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
`;

export function buildProtectionDocHtml(doc: ProtectionDoc): string {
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
      return `<section class="pf__sec"><div class="pf__head"><span>${String(i + 1).padStart(2, '0')}</span><h2>${esc(s.title)}</h2></div>${facts}${paras}${bullets}${table}</section>`;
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
    ${sections}
    <p class="pf__end">End of file · ${esc(doc.footer ?? '4DS client protection file.')}</p>
  </article></body></html>`;
}

export async function downloadProtectionDocPdf(doc: ProtectionDoc) {
  await downloadHtmlAsA4Pdf(buildProtectionDocHtml(doc), `${doc.fileId}.pdf`);
}
