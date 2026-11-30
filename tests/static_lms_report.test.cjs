const test = require('node:test');
const assert = require('node:assert/strict');
const {createDownload} = require('../public/static-lms-report.js');

function entries(bytes) {
  const file = Buffer.from(bytes);
  const parts = new Map();
  let offset = 0;
  while (file.readUInt32LE(offset) === 0x04034b50) {
    const size = file.readUInt32LE(offset + 18);
    const nameSize = file.readUInt16LE(offset + 26);
    const nameStart = offset + 30;
    const dataStart = nameStart + nameSize + file.readUInt16LE(offset + 28);
    const name = file.toString('utf8', nameStart, nameStart + nameSize);
    parts.set(name, file.toString('utf8', dataStart, dataStart + size));
    offset = dataStart + size;
  }
  return parts;
}

const sample = {
  title:'Giữa học kì I & kiểm tra <mẫu>', subject:'Tin học', grade:9, sessionId:'EX-MẪU/01',
  threshold:0.65, totalStudents:4, unmapped:1,
  outcomes:[
    { label:'Giải thích & vận dụng <thuật toán>', assessed:4, met:3, needsSupport:['000042'] },
    { label:'Nhận biết cấu trúc lặp', assessed:0, met:0, needsSupport:[] }
  ]
};

test('Xuất DOCX dùng giấy A4 ngang, Times New Roman, bảng hẹp và tiêu đề lặp', () => {
  const file = createDownload(sample);
  assert.equal(file.mime,'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  assert.match(file.filename,/^Bao_cao_YCCD_Tin_hoc_Khoi_9_EX_MAU_01\.docx$/);
  const parts = entries(file.bytes);
  assert.ok(parts.has('[Content_Types].xml'));
  assert.ok(parts.has('word/_rels/document.xml.rels'));
  assert.ok([...parts.keys()].every(path => !path.includes('media/')));
  const doc = parts.get('word/document.xml');
  assert.match(doc,/<w:pStyle w:val="Title"/);
  assert.match(doc,/<w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/);
  assert.match(doc,/<w:pgMar w:top="567"[^>]*w:bottom="567"/);
  assert.equal((doc.match(/<w:tblHeader\/>/g)||[]).length,2);
  const widths = [...doc.matchAll(/<w:tblW w:w="(\d+)" w:type="dxa"/g)].map(m=>Number(m[1]));
  assert.deepEqual(widths,[13600,13600]);
  assert.ok(widths.every(width=>width * 2.54 / 1440 <= 24));
  assert.match(parts.get('word/styles.xml'),/w:ascii="Times New Roman"/);
  assert.match(parts.get('word/footer1.xml'),/PAGE[\s\S]+NUMPAGES/);
});

test('Số liệu, ngưỡng, ghi chú và mã LMS được thể hiện chính xác và thoát XML', () => {
  const doc = entries(createDownload({...sample,sessionId:'EX-MAU:class:9-20'}).bytes).get('word/document.xml');
  assert.match(doc,/Giữa học kì I &amp; kiểm tra &lt;mẫu&gt;/);
  assert.match(doc,/Giải thích &amp; vận dụng &lt;thuật toán&gt;/);
  assert.match(doc,/Lớp 9\/20 · Mã ca EX-MAU:class:9-20/);
  assert.match(doc,/65%/);
  assert.match(doc,/75%/);
  assert.match(doc,/Có 1 câu chưa gắn yêu cầu cần đạt/);
  assert.match(doc,/000042/);
  assert.match(doc,/Chưa có dữ liệu/);
  assert.doesNotMatch(doc,/<thuật toán>|NaN/);
});

test('Chặn số liệu không thể hiện đúng report và vẫn xuất được ca chưa có YCCĐ', () => {
  assert.throws(()=>createDownload({...sample,threshold:65}),/Ngưỡng đạt/);
  assert.throws(()=>createDownload({...sample,outcomes:[{...sample.outcomes[0],met:5}]}),/Số liệu/);
  const doc = entries(createDownload({...sample,outcomes:[]}).bytes).get('word/document.xml');
  assert.match(doc,/Chưa có kết quả theo yêu cầu cần đạt/);
  assert.doesNotMatch(doc,/<w:tbl>/);
});
