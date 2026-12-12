// Склеивает одностраничные PDF (экспорт Figma) в один файл по порядку слайдов.
// Использование: node merge-pdf.js "out.pdf" "<папка с pdf>"

const fs = require('fs');
const path = require('path');
const { PDFDocument } = require('pdf-lib');

const [, , outPath, srcDir] = process.argv;
if (!outPath || !srcDir) {
  console.error('usage: node merge-pdf.js out.pdf <dir>');
  process.exit(1);
}

const files = fs
  .readdirSync(srcDir)
  .filter((f) => f.toLowerCase().endsWith('.pdf'))
  .map((f) => {
    const m = f.match(/slide\s*(\d+)/i);
    return { f, n: m ? Number(m[1]) : 999 };
  })
  .sort((a, b) => a.n - b.n);

if (!files.length) {
  console.error('нет PDF в папке');
  process.exit(1);
}

(async () => {
  const out = await PDFDocument.create();
  for (const { f, n } of files) {
    const src = await PDFDocument.load(fs.readFileSync(path.join(srcDir, f)));
    const pages = await out.copyPages(src, src.getPageIndices());
    pages.forEach((p) => out.addPage(p));
    const s = src.getPage(0).getSize();
    console.log(`+ ${n}: ${f} (${Math.round(s.width)}x${Math.round(s.height)} pt)`);
  }
  out.setTitle('YouTube webinar presentation');
  const bytes = await out.save();
  fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
  fs.writeFileSync(outPath, bytes);
  console.log(`PDF: ${outPath} | pages: ${out.getPageCount()} | ${(bytes.length / 1024 / 1024).toFixed(1)} MB`);
})().catch((e) => {
  console.error('ERROR', e.message);
  process.exit(1);
});
