'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const KG = require('../public/knowledge-graph.js');

const lesson = { grade: 9, subject_name: 'Tin học', lesson_code: 'B1', lesson_name: 'Thông tin số', outcomes: ['Nhận biết thông tin số', 'Phân biệt nguồn tin'], outcome_ids: ['YC1', 'YC2'] };
const req = (id, fields = {}) => ({ id, lesson_code: 'B1', level: 'Biết', outcome_mode: 'any', ...fields });
const slot = (id, kind, requirements) => ({ id, number: Number(id.slice(1)), kind, parts: requirements.map(requirement_id => ({ requirement_id })) });
const matrix = (id, fields = {}) => ({ id, title: `Đề ${id}`, grade: 9, subject_name: 'Tin học', exam_type: 'GK1', status: 'draft', requirements: [req('R1')], slots: [slot('S1', 'MC', ['R1'])], ...fields });
const q = (id, review_status, fields = {}) => ({ id, grade: 9, subject_name: 'Tin học', lesson_code: 'B1', level: 'Biết', type: 'MC', review_status, learning_outcome: lesson.outcomes[0], question:id,options:['A','B','C','D'],correct:0,statements:['Ý A','Ý B','Ý C','Ý D'].map(text=>({text,correct:true})), ...fields });
const scope = { grade: 9, subject: 'Tin học', period: 'GK1' };
const data = (matrices, questions = [], lessons = [lesson]) => ({ bank: { ppct: { lessons }, questions }, matrices });

test('Sức khỏe ngân hàng lọc theo môn, khối, kỳ và không lấy ma trận lưu trữ', () => {
  const input = data([matrix('GK1'), matrix('KHOI-8', { grade: 8 }), matrix('CK1', { exam_type: 'CK1' }), matrix('TOAN', { subject_name: 'Toán' }), matrix('LUU-TRU', { status: 'archived' })], [q('A', 'approved'), q('B', 'approved', { grade: 8 }), q('C', 'approved', { subject_name: 'Toán' })]);
  const result = KG.bankHealth(input, scope);
  assert.deepEqual(result.map(m => m.id), ['GK1']);
  assert.equal(result[0].cells[0].approved, 1);
  assert.equal(result[0].cells[0].action, null);
  assert.deepEqual(KG.bankHealth(input, { ...scope, grade: 'all' }).map(m => m.id), ['KHOI-8', 'GK1']);
});

test('Mỗi câu Đúng/Sai có bốn ý nhưng chỉ cần một câu hỏi; câu đã lưu trữ không được đếm', () => {
  const m = matrix('M', { slots: [slot('S1', 'YN', ['R1', 'R1', 'R1', 'R1']), slot('S2', 'MC', ['R1'])] });
  const input = data([m], [q('A', 'content_checked', { type: 'YN' }), q('B', 'draft', { type: 'YN' }), q('C', 'archived', { type: 'YN' }), q('D', 'needs_review', { level: 'Hiểu' })]);
  const result = KG.bankHealth(input, scope)[0];
  const yn = result.cells.find(c => c.kind === 'YN');
  assert.deepEqual([yn.need, yn.approved, yn.other, yn.short, yn.action], [1, 0, 2, 1, 'review']);
  assert.deepEqual(yn.filters, { status: 'unapproved', grade: '9', lesson: 'B1', type: 'YN', level: 'Biết', origin: '', outcome: undefined });
  const mc = result.cells.find(c => c.kind === 'MC');
  assert.deepEqual([mc.need, mc.approved, mc.other, mc.short, mc.action], [1, 0, 0, 1, 'write']);
});

test('Ma trận có YCCĐ cụ thể đếm và lọc theo mã hiện hành sau khi thay chữ hoặc đổi thứ tự', () => {
  const m = matrix('M', { requirements: [req('R1', { outcome_mode: 'exact', ppct_outcome_id: 'YC2', ppct_outcome_index: 0 }), req('R2', { outcome_mode: 'exact', ppct_outcome_id: 'YC1', ppct_outcome_index: 1 })], slots: [slot('S1', 'MC', ['R1']), slot('S2', 'MC', ['R2'])] });
  const input = data([m], [q('A', 'approved'), q('B', 'draft', { learning_outcome_id: 'YC2', learning_outcome: 'Chữ YCCĐ cũ' })]);
  const [fixed, enough] = KG.bankHealth(input, scope)[0].cells;
  assert.deepEqual([fixed.outcome_id, fixed.outcome, fixed.outcome_index, fixed.approved, fixed.other, fixed.action], ['YC2', lesson.outcomes[1], 1, 0, 1, 'review']);
  assert.deepEqual([fixed.filters.outcome_id, fixed.filters.outcome], ['YC2', lesson.outcomes[1]]);
  assert.deepEqual([enough.outcome_id, enough.approved, enough.action], ['YC1', 1, null]);
});

test('Báo rõ vị trí thiếu PPCT hoặc câu nhiều ý không quy về cùng ô', () => {
  const m = matrix('M', { requirements: [req('R1'), req('R2', { lesson_code: 'B2' })], slots: [slot('S1', 'MC', ['R2']), slot('S2', 'YN', ['R1', 'R2', 'R1', 'R2'])] });
  const result = KG.bankHealth(data([m]), scope)[0];
  assert.equal(result.cells.length, 0);
  assert.equal(result.issues.length, 2);
  assert.match(result.issues[0], /PPCT/);
  assert.match(result.issues[1], /nhiều ý/);
});
