'use client';

/**
 * Render a branded document (HTML string) to an A4 PDF in the browser and download it,
 * with no external PDF library: each page is drawn by the browser itself (SVG
 * <foreignObject> containing the document HTML), rasterised to JPEG, and embedded in a
 * minimal PDF with A4 page boxes (595.28 x 841.89 pt).
 */
const A4_W_MM = 210;
const A4_H_MM = 297;
const A4_W_PT = 595.28;
const A4_H_PT = 841.89;
const MARGIN_MM = 12;
const PX_PER_MM = 96 / 25.4;
const SCALE = 2;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not render the document'));
    img.src = src;
  });
}

async function renderSlice(html: string, css: string, widthPx: number, pageHpx: number, offsetPx: number): Promise<HTMLCanvasElement> {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${widthPx * SCALE}" height="${pageHpx * SCALE}">` +
    `<foreignObject x="0" y="0" width="100%" height="100%">` +
    `<div xmlns="http://www.w3.org/1999/xhtml" style="width:${widthPx}px;height:${pageHpx}px;overflow:hidden;background:#fff;transform:scale(${SCALE});transform-origin:0 0">` +
    `<style>${css.replace(/<\/style/gi, '')}</style>` +
    `<div style="transform:translateY(-${offsetPx}px)">${html}</div>` +
    `</div></foreignObject></svg>`;
  const img = await loadImage('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(widthPx * SCALE);
  canvas.height = Math.round(pageHpx * SCALE);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const bin = atob(dataUrl.split(',')[1]);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function buildPdf(pages: { jpeg: Uint8Array; w: number; h: number }[]): Blob {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const push = (data: string | Uint8Array) => {
    const bytes = typeof data === 'string' ? enc.encode(data) : data;
    parts.push(bytes);
    length += bytes.length;
  };
  const obj = (n: number, body: string, stream?: Uint8Array) => {
    offsets[n] = length;
    push(`${n} 0 obj\n${body}\n`);
    if (stream) {
      push('stream\n');
      push(stream);
      push('\nendstream\n');
    }
    push('endobj\n');
  };
  push('%PDF-1.4\n%\xff\xff\xff\xff\n');
  const count = pages.length;
  // 1 catalog, 2 pages, then per page: page, image, content
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, `<< /Type /Pages /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] /Count ${count} >>`);
  pages.forEach((p, i) => {
    const pageNo = 3 + i * 3;
    const imgNo = pageNo + 1;
    const contentNo = pageNo + 2;
    obj(
      pageNo,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4_W_PT} ${A4_H_PT}] /Resources << /XObject << /Im0 ${imgNo} 0 R >> >> /Contents ${contentNo} 0 R >>`,
    );
    obj(
      imgNo,
      `<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>`,
      p.jpeg,
    );
    const content = `q ${A4_W_PT} 0 0 ${A4_H_PT} 0 0 cm /Im0 Do Q`;
    obj(contentNo, `<< /Length ${content.length} >>`, enc.encode(content));
  });
  const xref = length;
  const total = 2 + count * 3;
  let table = `xref\n0 ${total + 1}\n0000000000 65535 f \n`;
  for (let n = 1; n <= total; n++) table += `${String(offsets[n]).padStart(10, '0')} 00000 n \n`;
  push(table);
  push(`trailer\n<< /Size ${total + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts as BlobPart[], { type: 'application/pdf' });
}

export async function downloadHtmlAsA4Pdf(html: string, filename: string): Promise<void> {
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  // Inline stylesheets and images so the SVG render is self-contained.
  let css = Array.from(parsed.querySelectorAll('style')).map((s) => s.textContent ?? '').join('\n');
  for (const img of Array.from(parsed.querySelectorAll('img'))) {
    const src = img.getAttribute('src');
    if (!src || src.startsWith('data:')) continue;
    try {
      const res = await fetch(new URL(src, window.location.href).href);
      const blob = await res.blob();
      const data = await new Promise<string>((resolve) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result));
        r.readAsDataURL(blob);
      });
      img.setAttribute('src', data);
    } catch {
      /* leave as is */
    }
  }
  parsed.querySelectorAll('script, .bd-toolbar').forEach((el) => el.remove());
  css += `
    html, body { background: #fff !important; margin: 0 !important; padding: 0 !important; }
    .bd-toolbar { display: none !important; }
    .bd-sheet {
      width: ${A4_W_MM - 2 * MARGIN_MM}mm !important;
      max-width: none !important;
      margin: 0 auto !important;
      padding: 0 !important;
      border: 0 !important;
      border-radius: 0 !important;
      box-shadow: none !important;
    }
    .bd-letterhead, .bd-title-row, .bd-parties, .bd-meta, .bd-footer { }`;
  // foreignObject content must be well-formed XML: serialise as XHTML.
  const xhtml = new XMLSerializer();
  const bodyHtml = Array.from(parsed.body.childNodes).map((n) => xhtml.serializeToString(n)).join('');

  // Measure the document height in a hidden iframe laid out at A4 content width.
  const contentWpx = (A4_W_MM - 2 * MARGIN_MM) * PX_PER_MM;
  const pageContentHpx = (A4_H_MM - 2 * MARGIN_MM) * PX_PER_MM;
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.cssText = `position:fixed;left:-10000px;top:0;width:${Math.ceil(contentWpx)}px;height:1200px;border:0;opacity:0;pointer-events:none;`;
  document.body.appendChild(iframe);
  let docHpx = pageContentHpx;
  try {
    const doc = iframe.contentDocument!;
    doc.open();
    doc.write(`<!DOCTYPE html><html><head><style>${css}</style></head><body>${bodyHtml}</body></html>`);
    doc.close();
    await new Promise((r) => setTimeout(r, 200));
    const sheet = (doc.querySelector('.bd-sheet') as HTMLElement | null) ?? doc.body;
    docHpx = Math.max(sheet.getBoundingClientRect().height, sheet.scrollHeight);
  } finally {
    iframe.remove();
  }

  const marginPx = MARGIN_MM * PX_PER_MM;
  const pageWpx = A4_W_MM * PX_PER_MM;
  const pageHpx = A4_H_MM * PX_PER_MM;
  const pages: { jpeg: Uint8Array; w: number; h: number }[] = [];
  const pageCount = Math.max(1, Math.ceil(docHpx / pageContentHpx - 0.01));
  for (let i = 0; i < pageCount; i++) {
    // Draw the content slice inside the A4 page with margins.
    const slice =
      `<div style="position:relative;width:${pageWpx}px;height:${pageHpx}px;background:#fff;overflow:hidden">` +
      `<div style="position:absolute;left:${marginPx}px;top:${marginPx}px;width:${contentWpx}px;height:${pageContentHpx}px;overflow:hidden">` +
      `<div style="transform:translateY(-${i * pageContentHpx}px);width:${contentWpx}px">${bodyHtml}</div>` +
      `</div></div>`;
    const canvas = await renderSlice(slice, css, pageWpx, pageHpx, 0);
    pages.push({ jpeg: dataUrlToBytes(canvas.toDataURL('image/jpeg', 0.92)), w: canvas.width, h: canvas.height });
  }
  const blob = buildPdf(pages);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
