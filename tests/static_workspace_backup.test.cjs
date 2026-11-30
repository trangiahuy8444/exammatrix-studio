const assert = require('node:assert/strict');
const { test } = require('node:test');
const backup = require('../public/static-workspace-backup.js');

function entries(zip) {
  const bytes = Buffer.from(zip);
  const out = new Map();
  let at = 0;
  while (bytes.readUInt32LE(at) === 0x04034b50) {
    const size = bytes.readUInt32LE(at + 18);
    const nameSize = bytes.readUInt16LE(at + 26);
    const dataAt = at + 30 + nameSize + bytes.readUInt16LE(at + 28);
    out.set(bytes.toString('utf8', at + 30, at + 30 + nameSize), bytes.subarray(dataAt, dataAt + size));
    at = dataAt + size;
  }
  return out;
}

test('gói sao lưu có JSON khôi phục trọn workspace và bảng câu hỏi mọi môn', () => {
  const data = {
    bank: { questions: [
      { id:'q1', subject_name:'Tin học', grade:8, question:'=1+1 & <2', type:'MC', correct:0 },
      { id:'q2', subject_name:'Vật lí', grade:10, question:'Chọn phát biểu đúng', type:'YN', statements:[{ text:'Nước', correct:true }] }
    ], ppct:{ lessons:[{ grade:8 }] }, competency_catalogs:[{ id:'cat' }] },
    exams:[{ id:'exam' }], matrices:[{ id:'matrix' }], revisions:[{ id:'revision' }],
    assessment_plans:[{ id:'plan' }], kttx:[{ id:'tx' }], profile:{ active_grades:[8,10] },
    _sync:{ pending:true }, unexpectedToken:'không xuất'
  };
  const files = entries(backup.createArchive(data, new Date('2026-11-30T00:00:00Z')));
  const json = JSON.parse(files.get('Sao_luu_ExamMatrix.json'));
  assert.deepEqual(backup.restoreData(json), Object.fromEntries(Object.entries(data).slice(0, 7)));
  const workbook = entries(files.get('Ngan_hang_cau_hoi.xlsx'));
  const sheet = workbook.get('xl/worksheets/sheet1.xml').toString();
  assert.match(sheet, /t="inlineStr"/);
  assert.match(sheet, /=1\+1 &amp; &lt;2/);
  assert.match(sheet, /Vật lí/);
  assert.doesNotMatch(sheet, /<f>/);
});

test('đọc bản sao lưu trước đây và giữ phần thiếu để trình khôi phục áp dụng mặc định', () => {
  const previous = { app:'ExamMatrix Studio', bank:{ questions:[] }, exams:[] };
  assert.deepEqual(backup.restoreData(previous), { bank:{ questions:[] }, exams:[] });
  assert.throws(() => backup.restoreData({ bank:{ questions:{} } }), /định dạng/);
});
