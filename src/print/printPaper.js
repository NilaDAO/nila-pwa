// Print a paper from the app (14 Dec, executive decision): a form filled with data from the chain, printed by the
// browser (Print / Save as PDF on a phone). Built in a hidden iframe, so the app's own styles never reach the paper;
// no node, works offline. The agreement text is a placeholder until the insurer's fields or counsel's draft are in.
import QRCode from 'qrcode';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** paper: { title, subtitle, rows: [[label, value]], text: [paragraphs], qr: string (encoded as a QR), qrCaption,
 *  signatures: [who] (a blank line each, with name and date), footer, drawing: an SVG string (trusted: made in the app), images: [[photo URL, caption]], stamp: the label of an empty box for a stamp }. */
// One paper or a list of them (14 Dec): a list prints as one document, a page each.
export async function printPaper(input) {
  const papers = Array.isArray(input) ? input : [input];
  const pages = await Promise.all(papers.map(page));
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(papers[0]?.title)}</title><style>
    @page { size: A4; margin: 10mm; }
    body { font-family: Inter, Arial, sans-serif; color: #111; font-size: 11pt; line-height: 1.35; margin: 0; }
    h1 { font-size: 18pt; margin: 0 0 2pt; } .sub { color: #555; margin: 0 0 8pt; }
    table { border-collapse: collapse; width: 100%; margin: 0 0 8pt; }
    td { border-bottom: 1px solid #ccc; padding: 3pt 4pt; vertical-align: top; } td:first-child { color: #555; width: 38%; }
    p { margin: 0 0 6pt; } .qr { text-align: center; margin: 6pt 0; } .qr img { width: 70mm; height: 70mm; image-rendering: pixelated; }
    .cap { font-family: monospace; font-size: 9pt; word-break: break-all; color: #333; }
    .signs { display: grid; grid-template-columns: 1fr 1fr; gap: 28pt 24pt; margin-top: 28pt; }
    .sign { border-top: 1px solid #111; padding-top: 4pt; font-size: 10pt; color: #333; }
    .foot { margin-top: 8pt; font-size: 9pt; color: #777; }
    .page { break-inside: avoid; } .stamp { margin: 14pt 0 0 auto; width: 45mm; height: 35mm; border: 1px dashed #777; display: flex; align-items: flex-end; justify-content: center; padding-bottom: 4pt; box-sizing: border-box; font-size: 9pt; color: #555; text-align: center; } .page + .page { break-before: page; }
    .drawing { margin: 4pt 0 6pt; } .photos { display: flex; gap: 8pt; margin: 6pt 0; } .photo { flex: 1; text-align: center; } .photo img { max-width: 100%; max-height: 60mm; } .drawing svg { max-height: 110mm; } .qr img { width: 50mm; height: 50mm; }
  </style></head><body>${pages.join('')}</body></html>`;
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  Object.assign(frame.style, { position: 'fixed', right: 0, bottom: 0, width: 0, height: 0, border: 0 });
  document.body.appendChild(frame);
  const doc = frame.contentWindow.document;
  doc.open(); doc.write(html); doc.close();
  await Promise.all([...doc.images].map((img) => (img.complete ? null : new Promise((ok) => { img.onload = ok; img.onerror = ok; }))));
  frame.contentWindow.focus();
  frame.contentWindow.print();
  setTimeout(() => frame.remove(), 60_000);
}

async function page(paper) {
  const qr = paper.qr ? await QRCode.toDataURL(paper.qr, { width: 600, margin: 1, errorCorrectionLevel: 'M' }) : '';
  return `<section class="page">
    <h1>${esc(paper.title)}</h1>${paper.subtitle ? `<p class="sub">${esc(paper.subtitle)}</p>` : ''}
    ${paper.rows?.length ? `<table>${paper.rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table>` : ''}
    ${(paper.text || []).map((t) => `<p>${esc(t)}</p>`).join('')}
    ${paper.drawing ? `<div class="drawing">${paper.drawing}</div>` : ''}
    ${(paper.images || []).length ? `<div class="photos">${paper.images.map(([url, cap]) => `<div class="photo"><img src="${esc(url)}" alt=""><div class="cap">${esc(cap || '')}</div></div>`).join('')}</div>` : ''}
    ${qr ? `<div class="qr"><img src="${qr}" alt=""><div class="cap">${esc(paper.qrCaption ?? paper.qr)}</div></div>` : ''}
    ${paper.signatures?.length ? `<div class="signs">${paper.signatures.map((w) => `<div><div style="height:36pt"></div><div class="sign">${esc(w)} — name, signature, date</div></div>`).join('')}</div>` : ''}
    ${paper.stamp ? `<div class="stamp">${esc(paper.stamp)}</div>` : ''}
    <div class="foot">${esc(paper.footer || `Printed ${new Date().toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })} from the Nila app.`)}</div>
  </section>`;
}
