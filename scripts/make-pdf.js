// Собирает многостраничный PDF из JPEG-файлов.
// Использование: node make-pdf.js "out.pdf" "1.jpg" "2.jpg" ...
// Страница = размер изображения, переведённый в пункты при 96 dpi.

const fs = require('fs');
const path = require('path');

const [, , outPath, ...inputs] = process.argv;
if (!outPath || inputs.length === 0) {
  console.error('usage: node make-pdf.js out.pdf img1.jpg [img2.jpg ...]');
  process.exit(1);
}

function jpegSize(buf) {
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xff) { i++; continue; }
    const marker = buf[i + 1];
    if (marker === 0xd8 || marker === 0xd9) { i += 2; continue; }
    const len = buf.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    }
    i += 2 + len;
  }
  throw new Error('JPEG size not found');
}

const images = inputs.map((p) => {
  const data = fs.readFileSync(p);
  const { width, height } = jpegSize(data);
  return { name: path.basename(p), data, width, height };
});

const objects = [];
function addObject(body) {
  objects.push(body);
  return objects.length;
}

// 1: catalog, 2: pages — заполняются после страниц
addObject(null);
addObject(null);

const pageIds = [];
const contentIds = [];
const imageIds = [];

for (const img of images) {
  const pageW = +(img.width * 72 / 96).toFixed(2);
  const pageH = +(img.height * 72 / 96).toFixed(2);
  const content = `q\n${pageW} 0 0 ${pageH} 0 0 cm\n/Im0 Do\nQ\n`;
  const cid = addObject({ dict: '/Length ' + Buffer.byteLength(content), stream: Buffer.from(content, 'latin1') });
  contentIds.push(cid);
  const iid = addObject({
    dict: `/Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} ` +
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.data.length}`,
    stream: img.data,
  });
  imageIds.push(iid);
  const pid = addObject({
    dict: `/Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] ` +
      `/Resources << /XObject << /Im0 ${iid} 0 R >> >> /Contents ${cid} 0 R`,
  });
  pageIds.push(pid);
}

objects[0] = { dict: '/Type /Catalog /Pages 2 0 R' };
objects[1] = { dict: `/Type /Pages /Count ${pageIds.length} /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}]` };

const chunks = [];
let offset = 0;
const offsets = [];
function push(buf) { chunks.push(buf); offset += buf.length; }

push(Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n', 'latin1'));
objects.forEach((obj, idx) => {
  const id = idx + 1;
  offsets[id] = offset;
  push(Buffer.from(`${id} 0 obj\n<< ${obj.dict} >>\n`, 'latin1'));
  if (obj.stream) {
    push(Buffer.from('stream\n', 'latin1'));
    push(obj.stream);
    push(Buffer.from('\nendstream\n', 'latin1'));
  }
  push(Buffer.from('endobj\n', 'latin1'));
});

const xrefStart = offset;
let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
for (let id = 1; id <= objects.length; id++) {
  xref += String(offsets[id]).padStart(10, '0') + ' 00000 n \n';
}
xref += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
push(Buffer.from(xref, 'latin1'));

fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
fs.writeFileSync(outPath, Buffer.concat(chunks));
console.log(`PDF: ${outPath} | pages: ${images.length} | ${(Buffer.concat(chunks).length / 1024).toFixed(0)} KB`);
