// Nhập ma trận của giáo viên khác: đọc Word (bố cục ma trận + đặc tả theo CV 7991) ngay trên trình duyệt,
// ghép bài và YCCĐ với PPCT, giáo viên xác nhận trước khi lưu. Nội dung tự soạn, mô phỏng cấu trúc thật.
const test = require('node:test');
const assert = require('node:assert/strict');
const { docx } = require('./ooxml_fixture.cjs');
const M = require('../public/matrix-import.js');
const C = require('../public/core.js');

const PPCT = [
  { grade: 10, subject_name: 'Tin học', lesson_code: 'B1', lesson_name_source: 'Bài 1. Thông tin và xử lí thông tin', section: 'core', outcomes: ['Phân biệt được thông tin và dữ liệu.', 'Chuyển đổi giữa các đơn vị lưu trữ dữ liệu.'] },
  { grade: 10, subject_name: 'Tin học', lesson_code: 'B7', lesson_name_source: 'Bài 7. Thực hành sử dụng thiết bị thông dụng', section: 'core', outcomes: ['Biết được thiết bị số cá nhân thông dụng thường có những gì.', 'Khai thác sử dụng một số ứng dụng trên điện thoại thông minh.'] },
  { grade: 10, subject_name: 'Tin học', lesson_code: 'B8', lesson_name_source: 'Bài 8. Mạng máy tính trong cuộc sống hiện đại', section: 'core', outcomes: ['Hiểu được sự khác biệt giữa mạng LAN và Internet.'] }
];

const span = (t, n) => ({ t, span: n });
const MATRIX = [
  ['TT', 'Chương/ chủ đề', 'Nội dung/đơn vị kiến thức', span('Mức độ đánh giá', 9), 'Tỉ lệ % điểm'],
  [{ vm: 'continue' }, { vm: 'continue' }, { vm: 'continue' }, span('TNKQ-NLC', 3), span('TNKQ-ĐS', 3), span('Tự luận', 3), ''],
  [{ vm: 'continue' }, { vm: 'continue' }, { vm: 'continue' }, 'Biết', 'Hiểu', 'VD', 'Biết', 'Hiểu', 'VD', 'Biết', 'Hiểu', 'VD', ''],
  [{ t: '1', vm: 'restart' }, { t: 'Chủ đề 1. Máy tính và xã hội tri thức', vm: 'restart' }, '1. Thông tin và xử lí thông tin', '2 (1, 2)', '1 (3)', '', '', '', '', '', '', '2 (1a, 1b)', ''],
  [{ vm: 'continue' }, { vm: 'continue' }, '3. Thực hành sử dụng thiết bị thông dụng', '', '1 (4)', '', '2 (1a, 1b)', '1 (1c)', '1 (1d)', '', '', '', ''],
  ['2', 'Chủ đề 2. Mạng máy tính và internet', '1. Mạng máy tính trong cuộc sống hiện đại', '1 (5)', '', '', '', '', '', '', '', '', ''],
  [span('Tổng số câu', 3), '3 câu', '2 câu', '', '2 ý', '1 ý', '1 ý', '', '', '2 ý', '']
];
const SPEC = [
  ['TT', 'Chương/ chủ đề', 'Nội dung/đơn vị kiến thức', 'Yêu cầu cần đạt', 'Số câu'],
  ['1', 'Chủ đề 1', '1. Thông tin và xử lí thông tin', 'Nhận biết\n– Phân biệt được thông tin và dữ liệu (Câu 1).\n– Biết đơn vị đo dung lượng (Câu 2). Thông hiểu\n– Hiểu được ưu điểm của thiết bị số (Câu 3). Vận dụng\n– Giải thích tình huống lưu trữ thông tin (Câu 1 Tự luận).', '(NLa)'],
  ['', 'Chủ đề 1', '3. Thực hành sử dụng thiết bị thông dụng', 'Nhận biết:\n- Biết được một số ứng dụng trên điện thoại thông minh (Câu 1 Đúng/Sai: ý a, b). Thông hiểu:\n- Hiểu lợi ích lưu trữ đám mây (Câu 4; Câu 1 Đúng/Sai: ý c). Vận dụng\n- Áp dụng lưu trữ dữ liệu trên Internet (Câu 1 Đúng/Sai: ý d).', '(NLa)'],
  ['2', 'Chủ đề 2', '1. Mạng máy tính trong cuộc sống hiện đại', 'Nhận biết\n– Biết được mạng LAN và Internet (Câu 5).', '(NLb)']
];

test('Word ma trận: số câu, số thứ tự, Đ/S 4 ý, tự luận nhiều ý, tổng 10 điểm', async () => {
  const r = await M.readMatrixDocx(docx([MATRIX, SPEC]), { grade: 10, filename: 'KHOI 10 - MA TRAN GIUA KI 1.docx' });
  const m = r.matrix;
  assert.equal(m.exam_type, 'GK1');
  assert.deepEqual(m.slots.map(s => `${s.kind}${s.number}:${s.parts.map(p => p.label).join('')}`), ['MC1:', 'MC2:', 'MC3:', 'MC4:', 'MC5:', 'YN1:abcd', 'ES1:ab']);
  const yn = m.slots.find(s => s.kind === 'YN');
  assert.deepEqual(yn.parts.map(p => m.requirements.find(q => q.id === p.requirement_id).level), ['Biết', 'Biết', 'Hiểu', 'Vận dụng']);
  // TN 0,25/câu (5 câu), Đ/S 0,25/ý (4 ý) = 2,25 điểm; 7,75 điểm còn lại không chia đều cho 2 ý tự luận theo bội 0,25 → phải báo để giáo viên chỉnh.
  const total = m.slots.reduce((n, s) => n + s.parts.reduce((a, p) => a + p.points, 0), 0);
  assert.notEqual(total, 10);
  assert.ok(r.issues.some(i => i.code === 'diem'));
  assert.ok(m.requirements.every(q => q.text), 'mọi yêu cầu có chữ từ bản đặc tả');
  const mc4 = m.slots.find(s => s.kind === 'MC' && s.number === 4);
  assert.equal(m.requirements.find(q => q.id === mc4.parts[0].requirement_id).text, 'Hiểu lợi ích lưu trữ đám mây.');
  assert.deepEqual(r.issues.filter(i => i.code !== 'diem'), []);
});

test('Ghép bài theo tên khi ma trận đánh số trong chủ đề ("3. Thực hành…" là Bài 7, không phải Bài 3)', async () => {
  const { matrix } = await M.readMatrixDocx(docx([MATRIX, SPEC]), { grade: 10 });
  const rc = C.reconcileMatrixImport(matrix, PPCT, { grade: 10, subject: 'Tin học' });
  assert.deepEqual(rc.lessons.map(l => l.lesson_code), ['B1', 'B7', 'B8']);
  assert.ok(rc.matrix.requirements.every(q => ['B1', 'B7', 'B8'].includes(q.lesson_code)));
  assert.equal(C.matchMatrixLesson('Chủ đề 1 & 2 (Bài 1 đến Bài 11)', PPCT).how, 'nhieu_bai', 'dòng gộp nhiều bài không tự gán');
  assert.equal(C.matchMatrixLesson('CĐ1 - Bài 7. Thực hành', PPCT).lesson_code, 'B7');
});

test('Ghép YCCĐ: khớp thì gán mã; không chắc thì để trống và chờ giáo viên, không gán YCCĐ đầu tiên', async () => {
  const { matrix } = await M.readMatrixDocx(docx([MATRIX, SPEC]), { grade: 10 });
  const rc = C.reconcileMatrixImport(matrix, PPCT, { grade: 10, subject: 'Tin học' });
  const by = t => rc.matrix.requirements.find(q => q.text.startsWith(t));
  const exact = by('Phân biệt được thông tin');
  assert.equal(exact.match.status, 'khop');
  assert.equal(exact.ppct_outcome_index, 0);
  const near = by('Biết được mạng LAN');
  assert.equal(near.match.status, 'gan');
  assert.equal(near.ppct_outcome_index, null, 'gần khớp chưa được gán khi giáo viên chưa xác nhận');
  assert.equal(near.match.suggested_index, 0);
  const none = by('Hiểu được ưu điểm');
  assert.equal(none.match.status, 'khong');
  assert.equal(none.ppct_outcome_index, null);
  assert.equal(none.source_text, 'Hiểu được ưu điểm của thiết bị số.', 'giữ câu chữ gốc');
  assert.ok(rc.summary.pending > 0);
});

test('Áp dụng lựa chọn của giáo viên: một YCCĐ, mọi YCCĐ của bài, hoặc ngoài KHDH', async () => {
  const { matrix } = await M.readMatrixDocx(docx([MATRIX, SPEC]), { grade: 10 });
  const rc = C.reconcileMatrixImport(matrix, PPCT, { grade: 10 });
  const [a, b, c] = rc.matrix.requirements.filter(q => !q.match.confirmed);
  const out = C.applyMatrixOutcomeChoices(rc.matrix, PPCT, { [a.id]: '0', [b.id]: 'any', [c.id]: 'outside' });
  const get = id => out.matrix.requirements.find(q => q.id === id);
  assert.equal(get(a.id).ppct_outcome_index, 0);
  assert.ok(get(a.id).ppct_outcome_id);
  assert.equal(get(b.id).outcome_mode, 'any');
  assert.equal(get(c.id).outside_khdh, true);
  assert.ok(out.pending.length > 0, 'các dòng chưa chọn vẫn được báo là chưa xác nhận');
});

test('Đọc số câu trong đặc tả: "Câu 7; Câu 1 Đúng/Sai: ý c", "Câu 1 Tự luận", "Câu 1a, 1b"', () => {
  assert.deepEqual(M.parseRefs('7; Câu 1 Đúng/Sai: ý c'), [{ kind: null, num: 7, part: null }, { kind: 'YN', num: 1, part: 'c' }]);
  assert.deepEqual(M.parseRefs('1 Tự luận'), [{ kind: 'ES', num: 1, part: null }]);
  assert.deepEqual(M.parseRefs('1a, 1b'), [{ kind: null, num: 1, part: 'a' }, { kind: null, num: 1, part: 'b' }]);
  assert.deepEqual(M.parseCount('6 (1.50 đ)'), { n: 6, refs: [] }, 'điểm trong ngoặc không phải số câu');
});

test('Bản ma trận sau khi xác nhận được nhận qua static-api, không lỗi YCCĐ nguồn ở các dòng đã chọn', async () => {
  const api = require('../public/static-api.js');
  const engine = require('../public/static-exam-engine.js');
  const workflow = require('../public/static-exam-workflow.js');
  const { fixture } = require('./static_api.test.cjs');
  const data = fixture();
  data.bank.ppct.lessons.push(...PPCT);
  const { matrix } = await M.readMatrixDocx(docx([MATRIX, SPEC]), { grade: 10 });
  const rc = C.reconcileMatrixImport(matrix, data.bank.ppct.lessons, { grade: 10, subject: 'Tin học' });
  const choices = Object.fromEntries(rc.requirements.filter(r => !r.confirmed).map(r => [r.id, r.status === 'gan' ? String(r.suggested) : 'any']));
  const out = C.applyMatrixOutcomeChoices(rc.matrix, data.bank.ppct.lessons, choices);
  assert.deepEqual(out.pending, []);
  const { response } = await api.handle('/api/matrices/import-package', { package: { format: 'asian-school-matrix', schema_version: 1, matrix: out.matrix } }, data, { engine, workflow });
  assert.equal(response.matrix.status, 'draft');
  assert.deepEqual(response.validation.errors.filter(e => e.code === 'outcome' || e.code === 'lesson').map(e => e.message), []);
});
