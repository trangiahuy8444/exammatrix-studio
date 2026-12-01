// Dựng tệp Word/Excel tối giản trong kiểm thử (nội dung tự soạn), dùng chung cho các bộ kiểm thử nhập tệp.
function crc32(buf) {
  let c = 0xffffffff;
  for (const x of buf) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ ((c & 1) ? 0xedb88320 : 0); }
  return (c ^ 0xffffffff) >>> 0;
}
function zip(files) {
  const enc = new TextEncoder(), locals = [], centrals = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const n = enc.encode(name), d = enc.encode(text), crc = crc32(d);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(d.length, 18); lh.writeUInt32LE(d.length, 22); lh.writeUInt16LE(n.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(d.length, 20); ch.writeUInt32LE(d.length, 24); ch.writeUInt16LE(n.length, 28); ch.writeUInt32LE(offset, 42);
    locals.push(lh, n, d); centrals.push(ch, n);
    offset += 30 + n.length + d.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(Object.keys(files).length, 8); end.writeUInt16LE(Object.keys(files).length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...locals, cd, end]));
}
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
// Ô Word: chuỗi (mỗi '\n' là một đoạn) hoặc { t, vm: 'restart'|'continue', span }.
function tc(c) {
  const o = typeof c === 'string' ? { t: c } : c;
  const pr = (o.span ? `<w:gridSpan w:val="${o.span}"/>` : '') + (o.vm === 'restart' ? '<w:vMerge w:val="restart"/>' : o.vm === 'continue' ? '<w:vMerge/>' : '');
  const paras = String(o.t || '').split('\n').map(p => `<w:p><w:r><w:t xml:space="preserve">${esc(p)}</w:t></w:r></w:p>`).join('');
  return `<w:tc><w:tcPr>${pr}</w:tcPr>${paras || '<w:p/>'}</w:tc>`;
}
function docx(tables) {
  const body = tables.map(rows => `<w:tbl>${rows.map(r => `<w:tr>${r.map(tc).join('')}</w:tr>`).join('')}</w:tbl>`).join('<w:p/>');
  return zip({ 'word/document.xml': `<?xml version="1.0"?><w:document xmlns:w="w"><w:body>${body}</w:body></w:document>` });
}

module.exports = { zip, docx, tc, esc };
