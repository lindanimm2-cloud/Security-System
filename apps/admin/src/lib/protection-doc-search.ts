import {
  ALL_PROTECTION_DOC_SLUGS,
  buildDetailedProtectionDoc,
  DOC_TAGS,
  DOC_TYPE_LABEL,
  type ProtectionDocContext,
} from '@/lib/protection-docs';

export type DocSearchHit = {
  slug: string;
  href: string;
  title: string;
  fileId: string;
  typeLabel: string;
  snippet: string;
  tags: string[];
};

function sectionText(doc: NonNullable<ReturnType<typeof buildDetailedProtectionDoc>>) {
  const parts: string[] = [];
  for (const [i, s] of doc.sections.entries()) {
    parts.push(s.title, ...(s.paragraphs ?? []), ...(s.bullets ?? []));
    for (const f of s.facts ?? []) parts.push(f.label, f.value);
    if (s.table) parts.push(...s.table.headers, ...s.table.rows.flat());
    for (const r of doc.detail.rows?.[i] ?? []) parts.push(r.label, r.value, r.pill?.label ?? '');
    for (const st of doc.detail.steps?.[i] ?? []) parts.push(st.title, st.text);
    for (const c of doc.detail.contacts?.[i] ?? []) parts.push(c.name, c.role, c.detail);
  }
  return parts.filter(Boolean);
}

/** Search every protection-file document: title, file number, section text and tags. */
export function searchProtectionDocs(query: string, ctx: ProtectionDocContext): DocSearchHit[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  const hits: DocSearchHit[] = [];
  for (const slug of ALL_PROTECTION_DOC_SLUGS) {
    const doc = buildDetailedProtectionDoc(slug, ctx);
    if (!doc) continue;
    const tags = DOC_TAGS[slug] ?? [];
    const texts = sectionText(doc);
    const hay = [doc.title, doc.name, doc.fileId, doc.summary, DOC_TYPE_LABEL[slug] ?? '', ...tags, ...texts].join(' \n ').toLowerCase();
    if (!terms.every((t) => hay.includes(t))) continue;
    const match = texts.find((t) => terms.some((q) => t.toLowerCase().includes(q))) ?? doc.summary;
    hits.push({
      slug,
      href: `/portal/documents/${slug}/view`,
      title: doc.name,
      fileId: doc.fileId,
      typeLabel: DOC_TYPE_LABEL[slug] ?? 'Document',
      snippet: match.length > 140 ? `${match.slice(0, 137)}…` : match,
      tags,
    });
  }
  return hits;
}
