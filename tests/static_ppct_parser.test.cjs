// Bộ đọc PPCT dùng chung (public/ppct-parser.js). Tệp Word/Excel được dựng ngay trong kiểm thử
// (nội dung tự soạn), mô phỏng đúng cấu trúc KHDH Phụ lục 1 của tổ: ô gộp dọc ở cột Tuần và YCCĐ,
// dòng Học kì/Chủ đề gộp ngang, YCCĐ nhiều đoạn, cột năng lực số; và tệp "Tiết theo PPCT".
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../public/ppct-parser.js');
const T = require('../public/table-file-helper.js');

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

const HDR = ['Tuần', 'Bài học', 'Số tiết', 'PPCT', 'Yêu cầu cần đạt', 'Phát triển năng lực số & AI', 'Ghi chú'];
const KHDH_MAU = [
  HDR,
  [{ t: 'Học kì 1: 18 tuần × 2 = 36 tiết', span: 7 }],
  ['', { t: 'Chủ đề 1. Máy tính và xã hội tri thức', span: 6 }],
  ['1 (01/09-12/09)', 'Bài 1. Thông tin và xử lí thông tin', '2', '1, 2', '- Phân biệt được thông tin và dữ liệu.\n- Chuyển đổi giữa các đơn vị lưu trữ dữ liệu.', '1.1.NC1a', ''],
  [{ t: '8 (26/10-30/10)', vm: 'restart' }, 'Bài 11. Ứng xử trên môi trường số (tt)', '1', '15', '- Nêu được vấn đề đạo đức khi giao tiếp qua mạng.', '', ''],
  [{ vm: 'continue' }, { t: 'Chủ đề 4. Ứng dụng tin học', span: 6 }],
  [{ vm: 'continue' }, 'Bài 12. Phần mềm thiết kế đồ họa', '1', '16', { t: '- Biết khái niệm thiết kế đồ họa.\n- Sử dụng được phần mềm vẽ hình đơn giản, phục vụ các', vm: 'restart' }, { t: '3.1.NC1a\n5.2.NC1b', vm: 'restart' }, ''],
  ['9 (02/11-07/11)', 'Bài 12. Phần mềm thiết kế đồ họa (tt)', '1', '17', { vm: 'continue' }, { vm: 'continue' }, ''],
  [{ t: '10 (09/11-14/11)', vm: 'restart' }, 'Bài 13. Bổ sung các đối tượng đồ họa', '1', '18', '- Biết tạo và điều chỉnh đối tượng đồ họa.', '', ''],
  [{ vm: 'continue' }, 'Kiểm tra giữa HK1', '1', '19', '', '', ''],
  ['11', 'Ôn tập', '1', '20', 'Hệ thống kiến thức đã học.', '', ''],
  [{ t: 'Học kì 2: 17 tuần × 2 = 34 tiết', span: 7 }],
  ['20', 'Bài 8a. Làm việc với danh sách dạng liệt kê', '2', '21, 22', '- Tạo được danh sách dạng liệt kê.', '', ''],
  ['21', 'Kiểm tra HK2', '1', '23', '', '', '']
];
const CHUYEN_DE = [
  ['STT', 'Tên bài dạy', 'Số tiết', 'Yêu cầu cần đạt', 'Phát triển năng lực số'],
  ['1', 'Chuyên đề 1: Thực hành làm việc với tệp văn bản', '4', '- Biết nguyên lí hoạt động của hệ soạn thảo văn bản.', '2.1.NC1a']
];

test('Word KHDH: ô gộp dọc không làm mất dòng (tiết kiểm tra, dòng đầu bài)', async () => {
  const r = await P.parseFile({ name: 'TIN 10 - KHDH.docx', bytes: docx([KHDH_MAU, CHUYEN_DE]) });
  assert.equal(r.kind, 'khdh');
  assert.equal(r.grade, 10);
  const codes = r.lessons.map(l => l.lesson_code);
  assert.deepEqual(codes, ['B1', 'B11', 'B12', 'B13', 'KTGK1', 'OT_HK1', 'B8a', 'KTCK2', 'CD1']);
  const tiet = r.lessons.flatMap(l => l.occurrences.flatMap(o => o.periods)).sort((a, b) => a - b);
  assert.deepEqual(tiet, [1, 2, 15, 16, 17, 18, 19, 20, 21, 22, 23]);
  assert.deepEqual(r.issues, []);
});

test('Word KHDH: mỗi đoạn là một YCCĐ, giữ dấu chấm, đoạn không gạch nối vào YCCĐ trước', async () => {
  const r = await P.parseFile({ name: 'TIN 10.docx', bytes: docx([KHDH_MAU]) });
  const b1 = r.lessons.find(l => l.lesson_code === 'B1');
  assert.deepEqual(b1.outcomes, ['Phân biệt được thông tin và dữ liệu.', 'Chuyển đổi giữa các đơn vị lưu trữ dữ liệu.']);
  const b12 = r.lessons.find(l => l.lesson_code === 'B12');
  assert.deepEqual(b12.outcomes, ['Biết khái niệm thiết kế đồ họa.', 'Sử dụng được phần mềm vẽ hình đơn giản, phục vụ các']);
  assert.equal(b12.occurrences.length, 2, 'dòng (tt) là lần dạy thứ hai của cùng bài');
  assert.ok(!b12.outcomes.some(o => /NC1/.test(o)), 'mã năng lực số không lọt vào YCCĐ');
  assert.deepEqual(b12.digital_competencies, ['3.1.NC1a', '5.2.NC1b']);
  assert.equal(b12.topic, 'Chủ đề 4. Ứng dụng tin học');
});

test('Word KHDH: "Chủ đề" là chủ đề, chỉ bảng chuyên đề mới là chuyên đề lựa chọn', async () => {
  const r = await P.parseFile({ name: 'TIN 10.docx', bytes: docx([KHDH_MAU, CHUYEN_DE]) });
  for (const l of r.lessons.filter(l => /^B/.test(l.lesson_code))) assert.equal(l.section, 'core', l.lesson_code);
  const cd = r.lessons.find(l => l.lesson_code === 'CD1');
  assert.equal(cd.section, 'elective_topic');
  assert.equal(cd.lesson_name, 'Chuyên đề 1: Thực hành làm việc với tệp văn bản');
  assert.equal(r.lessons.find(l => l.lesson_code === 'KTGK1').section, 'assessment');
  assert.equal(r.lessons.find(l => l.lesson_code === 'KTCK2').section, 'assessment');
  assert.equal(r.lessons.find(l => l.lesson_code === 'OT_HK1').section, 'review');
});

test('Word KHDH: YCCĐ dính liền "….- …" vẫn tách đúng và giữ dấu chấm', () => {
  assert.deepEqual(P.splitOutcomes(['- Phân biệt được thông tin.- Chuyển đổi đơn vị.']), ['Phân biệt được thông tin.', 'Chuyển đổi đơn vị.']);
  assert.equal(P.outcomeKey('Phân biệt được thông tin và dữ liệu.'), P.outcomeKey('  phân biệt được thông tin và dữ liệu '));
});

function xlsx(sheets, relOrder) {
  const files = {};
  const wb = sheets.map((s, i) => `<sheet name="${s.name}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('');
  files['xl/workbook.xml'] = `<workbook xmlns:r="r"><sheets>${wb}</sheets></workbook>`;
  const order = relOrder || sheets.map((_, i) => i);
  files['xl/_rels/workbook.xml.rels'] = `<Relationships>${order.map(i => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>`;
  sheets.forEach((s, i) => {
    const rows = s.rows.map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => `<c r="${String.fromCharCode(65 + ci)}${ri + 1}" t="inlineStr"><is><t>${esc(v)}</t></is></c>`).join('')}</row>`).join('');
    files[`xl/worksheets/sheet${i + 1}.xml`] = `<worksheet><sheetData>${rows}</sheetData></worksheet>`;
  });
  return zip(files);
}
const TIET = [
  ['STT', 'Tên khối', 'Tên môn học', 'Tiết theo PPCT', 'Tên bài dạy', 'Thứ tự', 'Học kỳ'],
  ['1', 'Khối 10', 'Tin học', '1', 'CĐ1 - Bài 1. Thông tin và xử lí thông tin', '1', '1'],
  ['2', 'Khối 10', 'Tin học', '2', 'CĐ1 - Bài 1. Thông tin và xử lí thông tin', '2', '1'],
  ['3', 'Khối 10', 'Tin học', '3', 'CĐ1 - Bài 2. Vai trò của thiết bị thông minh ', '3', '1'],
  ['4', 'Khối 10', 'Tin học', '4', 'Kiểm tra giữa học kì 1', '4', '1'],
  ['5', 'Khối 10', 'Tin học', '5', 'Ôn tập', '5', '1'],
  ['6', 'Khối 10', 'Tin học', '6', 'Kiểm tra học kì 1', '6', '1']
];
const DM = [['STT', 'Tên môn học'], ['1', 'Âm nhạc'], ['2', 'Mỹ thuật'], ['3', 'Tin học']];

test('Excel "Tiết theo PPCT" của tổ: đọc đúng trang dữ liệu dù quan hệ DM_MonHoc đứng trước', async () => {
  const bytes = xlsx([{ name: 'Sheet1', rows: TIET }, { name: 'DM_Khoi', rows: [['STT', 'Tên Khối'], ['1', 'Khối 10']] }, { name: 'DM_MonHoc', rows: DM }], [2, 1, 0]);
  const r = await P.parseFile({ name: 'FileMauNhapTietPPCT Tin 10 Hk1.xlsx', bytes });
  assert.equal(r.kind, 'tiet');
  assert.equal(r.sheet, 'Sheet1');
  assert.equal(r.grade, 10);
  assert.deepEqual(r.lessons.map(l => l.lesson_code), ['B1', 'B2', 'KTGK1', 'OT_HK1', 'KTCK1']);
  assert.deepEqual(r.lessons[0].occurrences.map(o => o.ppct_raw), ['1', '2']);
  assert.equal(r.lessons[0].section, 'core', '"CĐ1 -" là chủ đề 1, không phải chuyên đề');
  assert.equal(r.lessons[0].topic, 'Chủ đề 1');
  assert.equal(r.lessons[1].lesson_name, 'Bài 2. Vai trò của thiết bị thông minh', 'bỏ khoảng trắng thừa');
  assert.ok(r.lessons.every(l => l.outcomes.length === 0), 'tệp tiết không có YCCĐ, không tự bịa YCCĐ');
  // Bộ đọc bảng chung (nhập câu hỏi, ma trận) cũng phải lấy đúng trang đầu theo workbook.xml.
  const rows = await T.parseXlsxBytes(bytes).catch(e => (/DOMParser/.test(e.message) ? null : Promise.reject(e)));
  if (rows) assert.equal(rows[0][3], 'Tiết theo PPCT');
});

test('Markdown/CSV dùng chung quy tắc: mã bài theo số bài, không đánh số tuần tự', async () => {
  const md = '| Tuần | Bài học | Số tiết | PPCT | Yêu cầu cần đạt |\n|---|---|---|---|---|\n| 1 | Bài 5. Bảng tính | 2 | 1, 2 | - Nhập được dữ liệu.<br>- Dùng được công thức. |\n| 2 | Bài 5. Bảng tính (tt) | 1 | 3 | |';
  const r = await P.parseFile({ name: 'tin8.md', text: md }, { grade: 8 });
  assert.deepEqual(r.lessons.map(l => l.lesson_code), ['B5']);
  assert.deepEqual(r.lessons[0].outcomes, ['Nhập được dữ liệu.', 'Dùng được công thức.']);
  assert.equal(r.lessons[0].occurrences.length, 2);
});

// Tệp KHDH thật của tổ: chỉ chạy trên máy giáo viên (CI không có thư mục Drive).
const KHDH_DIR = path.join(__dirname, '..', '..', '02_Ke_hoach_giao_duc_KHDH', '01_KHDH_To_bo_mon_Phu_luc_1');
test('KHDH thật Tin 8/9/10: đủ tiết, đủ 4 tiết kiểm tra, không dòng nào bị bỏ', { skip: !fs.existsSync(KHDH_DIR) && 'không có thư mục KHDH (CI)' }, async () => {
  const want = { 8: 35, 9: 35, 10: 70 };
  for (const g of [8, 9, 10]) {
    const f = fs.readdirSync(KHDH_DIR).find(n => new RegExp(`^TIN ${g} - .*\\.docx$`).test(n));
    const r = await P.parseFile({ name: f, bytes: fs.readFileSync(path.join(KHDH_DIR, f)) });
    const tiet = new Set(r.lessons.flatMap(l => l.occurrences.flatMap(o => o.periods)));
    assert.equal(tiet.size, want[g], `Tin ${g}`);
    for (const c of ['KTGK1', 'KTCK1', 'KTGK2', 'KTCK2']) assert.ok(r.lessons.some(l => l.lesson_code === c), `Tin ${g} thiếu ${c}`);
    assert.deepEqual(r.issues, [], `Tin ${g}`);
    for (const l of r.lessons) assert.ok(!l.outcomes.some(o => /\d\.\d\.NC|\d+\.C\d\.\d/.test(o)), `Tin ${g} ${l.lesson_code} có mã NLS trong YCCĐ`);
    const warn = require('../public/core.js').ppctIntegrity(r.lessons, { grade: g }).alerts.filter(a => a.level === 'warn');
    assert.deepEqual(warn.map(a => a.text), [], `Tin ${g}: KHDH thật phải sạch cảnh báo (đủ tiết, 4 tiết kiểm tra đúng tuần 10/16/26/31)`);
  }
});

// ---------------------------------------------------------------------------
// Nhập là hợp nhất có so sánh (core.ppctImportPlan / ppctTietCompare)
// ---------------------------------------------------------------------------
const C = require('../public/core.js');
const lesson = (code, outcomes, ppct = '1, 2', extra = {}) => ({ grade: 10, subject_name: 'Tin học', lesson_code: code, lesson_name_source: `Bài ${code.slice(1)}. Tên ${code}`, topic_source: 'Chủ đề 1', section: 'core', occurrences: [{ ppct_raw: ppct }], outcomes, digital_competencies: [], ...extra });

test('Nhập lại cùng nội dung: không có thay đổi, mã YCCĐ giữ nguyên dù khác dấu chấm cuối', () => {
  const first = C.ppctImportPlan([], [lesson('B1', ['Phân biệt được thông tin và dữ liệu.', 'Chuyển đổi đơn vị.'])]);
  const saved = first.lessons.map(({ status, changes, ...l }) => l);
  const again = C.ppctImportPlan(saved, [lesson('B1', ['Phân biệt được thông tin và dữ liệu', 'Chuyển đổi đơn vị.'])]);
  assert.deepEqual(again.summary, { new: 0, changed: 0, unchanged: 1, conflict: 0 });
  assert.deepEqual(again.lessons[0].outcome_ids, saved[0].outcome_ids);
});

test('Bỏ YCCĐ đang có câu hỏi dùng: báo xung đột; keepUsed giữ lại YCCĐ đó, không để câu hỏi mồ côi', () => {
  const base = C.ppctImportPlan([], [lesson('B1', ['YCCĐ một.', 'YCCĐ hai.'])]).lessons.map(({ status, changes, ...l }) => l);
  const idHai = base[0].outcome_ids[1];
  const questions = [{ grade: 10, subject_name: 'Tin học', lesson_code: 'B1', learning_outcome_id: idHai, learning_outcome: 'YCCĐ hai.', review_status: 'approved' }];
  const incoming = [lesson('B1', ['YCCĐ một.', 'YCCĐ ba hoàn toàn mới về mạng máy tính.'])];
  const plan = C.ppctImportPlan(base, incoming, { questions });
  assert.equal(plan.lessons[0].status, 'conflict');
  assert.match(plan.lessons[0].conflict.outcomes[0], /YCCĐ hai\. \(1 câu hỏi, 0 ma trận\)/);
  const kept = C.ppctImportPlan(base, incoming, { questions, keepUsed: true }).lessons[0];
  assert.ok(kept.outcome_ids.includes(idHai));
  assert.ok(kept.outcomes.includes('YCCĐ hai.'));
});

test('Bài có trong PPCT mà không có trong tệp được giữ; tệp không có YCCĐ không xóa YCCĐ đang có', () => {
  const base = C.ppctImportPlan([], [lesson('B1', ['A một.']), lesson('B2', ['B hai.'])]).lessons.map(({ status, changes, ...l }) => l);
  const plan = C.ppctImportPlan(base, [lesson('B1', [], '1, 2, 3')]);
  assert.deepEqual(plan.absent, ['B2']);
  assert.deepEqual(plan.lessons[0].outcomes, ['A một.']);
  assert.equal(plan.lessons[0].changes.find(c => c.field === 'Tiết PPCT').new, '1, 2, 3');
});

test('Đối chiếu tệp "Tiết theo PPCT": chỉ báo tiết khác bài, khác tên, thiếu', () => {
  const have = [lesson('B1', ['x.'], '1, 2'), lesson('B2', ['y.'], '3, 4')];
  const file = [lesson('B1', [], '1, 2'), lesson('B2', [], '3'), { ...lesson('B3', [], '4'), lesson_name_source: 'Bài 3. Khác' }];
  const r = C.ppctTietCompare(have, file);
  assert.equal(r.total, 4);
  assert.equal(r.matched, 3);
  assert.deepEqual(r.rows.filter(x => x.state !== 'khop').map(x => [x.period, x.state]), [[4, 'khac_bai']]);
});

test('Xuất tệp "Tiết theo PPCT" đúng mẫu tổ: đọc lại ra đúng bài, đúng học kì, cột văn bản', async () => {
  const X = require('../public/static-exam-export.js');
  const r = await P.parseFile({ name: 'TIN 10.docx', bytes: docx([KHDH_MAU]) });
  const bytes = P.buildTietXlsx(r.lessons, { grade: 10, subject: 'Tin học', semester: 1 }, X.zipFiles);
  const back = await P.parseFile({ name: 'xuat.xlsx', bytes });
  assert.equal(back.kind, 'tiet');
  assert.equal(back.sheet, 'Sheet1');
  assert.deepEqual(back.lessons.map(l => l.lesson_code), ['B1', 'B11', 'B12', 'B13', 'KTGK1', 'OT_HK1']);
  const rows = P.tietRows(r.lessons, { grade: 10, semester: 1 });
  assert.deepEqual(rows[0], ['1', 'Khối 10', 'Tin học', '1', 'CĐ1 - Bài 1. Thông tin và xử lí thông tin', '1', '1']);
  assert.ok(rows.some(x => x[4] === 'Kiểm tra giữa học kì 1'));
  assert.ok(P.tietRows(r.lessons, { grade: 10, semester: 2 }).every(x => x[6] === '2'));
  const sheets = await P.readXlsxSheets(bytes);
  assert.deepEqual(sheets.map(s => s.name), ['Sheet1', 'DM_Khoi', 'DM_MonHoc', 'Huong_Dan']);
  assert.throws(() => P.buildTietXlsx([], { grade: 10, semester: 1 }, X.zipFiles), /chưa có tiết/);
});
