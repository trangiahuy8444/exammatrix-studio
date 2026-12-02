// Đề cương đếm theo điểm (quyết định giáo viên 01/12/2026, docs/BOI_CANH.md mục 4): mỗi đề có đúng 9 điểm
// lấy từ đề cương và 1 điểm năng lực ngoài đề cương; học thuộc đề cương được tối đa 9 điểm.
const test = require('node:test');
const assert = require('node:assert/strict');
const api = require('../public/static-api.js');
const engine = require('../public/static-exam-engine.js');
const workflow = require('../public/static-exam-workflow.js');
const C = require('../public/core.js');
const env = { engine, workflow };

const OUT = 'Nhận biết dữ liệu';
const mc = i => ({ id: `MC${i}`, grade: 9, subject_name: 'Tin học', type: 'MC', level: 'Biết', lesson_code: 'B1', learning_outcome: OUT, question: `Câu trắc nghiệm số ${i} về dữ liệu?`, options: ['A', 'B', 'C', 'D'], correct: 0, review_status: 'approved' });
const es = i => ({ id: `ES${i}`, grade: 9, subject_name: 'Tin học', type: 'ES', level: 'Vận dụng', lesson_code: 'B1', learning_outcome: OUT, question: `Câu tự luận số ${i}: giải thích tình huống dữ liệu.`, rubric: [{ criterion: 'Ý 1', points: 0.5 }, { criterion: 'Ý 2', points: 0.5 }], equivalent_answer_policy: 'Tương đương', review_status: 'approved' });

function fixture({ mcCount = 40, esCount = 3 } = {}) {
  const questions = [...Array.from({ length: mcCount }, (_, i) => mc(i + 1)), ...Array.from({ length: esCount }, (_, i) => es(i + 1))];
  const slots = [
    ...Array.from({ length: 36 }, (_, i) => ({ id: `S${i + 1}`, kind: 'MC', number: i + 1, scoring: { mode: 'sum_parts' }, parts: [{ id: `P${i + 1}`, requirement_id: 'R1', points: 0.25 }] })),
    { id: 'S37', kind: 'ES', number: 1, scoring: { mode: 'sum_parts' }, parts: [{ id: 'P37', requirement_id: 'R2', points: 1 }] }
  ];
  const matrix = { id: 'M1', family_id: 'F1', title: 'Ma trận 9 + 1', grade: 9, subject_name: 'Tin học', exam_type: 'GK1', status: 'locked', revision: 1, version: 1,
    mode: 'authored', profile: 'THCS', school_year: '2026-2027', owner_name: 'GV', campus: 'Cao Thắng', duration: 45, total_points: 10, indicator_catalog: [], reconciliation: { confirmed: true, issues: [] },
    lessons: [{ lesson_code: 'B1', title: 'Dữ liệu', topic: 'Dữ liệu' }],
    requirements: [{ id: 'R1', lesson_code: 'B1', level: 'Biết', text: OUT, ppct_outcome_index: 0, competency: 'NLa' }, { id: 'R2', lesson_code: 'B1', level: 'Vận dụng', text: OUT, ppct_outcome_index: 0, competency: 'NLa' }],
    slots };
  return { bank: { questions, ppct: { lessons: [{ grade: 9, subject_name: 'Tin học', lesson_code: 'B1', lesson_name: 'Dữ liệu', outcomes: [OUT] }] } }, matrices: [matrix], revisions: [], exams: [] };
}
const revisionOf = (data, ids) => api.handle('/api/revisions/save', { title: 'Đề cương', grade: 9, question_ids: ids }, data, env);

test('Chọn phần năng lực: đúng 1 điểm, ít câu nhất, ưu tiên tự luận/vận dụng', () => {
  const items = [
    ...Array.from({ length: 6 }, (_, i) => ({ idx: i, points: 0.25, level: 'Biết', kind: 'MC' })),
    { idx: 10, points: 1, level: 'Vận dụng', kind: 'ES' },
    { idx: 11, points: 1, level: 'Hiểu', kind: 'YN' }
  ];
  assert.deepEqual(C.pickAbilitySlots(items, 1), [10]);
  assert.deepEqual(C.pickAbilitySlots(items, 1, { keepEsInRevision: true }), [11], 'bật keepEsInRevision thì bỏ qua ES');
  assert.deepEqual(C.pickAbilitySlots(items.slice(0, 6), 1).length, 4, 'không có câu 1 điểm thì ghép 4 câu 0,25');
  assert.equal(C.pickAbilitySlots(items.slice(0, 3), 1), null, 'không ghép đủ 1 điểm thì báo, không làm tròn');
});

for (const flexible of [false, true]) {
  test(`Giữ Tự luận 100% trong Đề cương (${flexible ? 'linh hoạt' : 'chặt'}): 1 điểm ngoài ĐC dồn sang 4 câu TN`, async () => {
    let data = fixture({ mcCount: 40, esCount: 3 });
    let r = await revisionOf(data, [...Array.from({ length: 32 }, (_, i) => `MC${i + 1}`), 'ES1', 'ES2']); data = r.data;
    const rev = r.response.revision;
    r = await api.handle('/api/exams/generate', { title: 'Đề TL 100% + phân loại TN', grade: 9, subject_name: 'Tin học', exam_type: 'GK1', duration: 45, matrix_id: 'M1', revision_id: rev.id, seed: 'keep-es', similarity_mode: 'points', ability_points: 1, keep_es_in_revision: true, flexible }, data, env);
    const exam = r.response.exam;
    const inRev = new Set(rev.questions.map(q => q.id));
    const outside = exam.questions.filter(q => !inRev.has(q.id));
    assert.equal(outside.length, 4);
    assert.ok(outside.every(q => q.type === 'MC'));
    assert.equal(outside.reduce((n, q) => n + q.points, 0), 1);
    assert.ok(exam.questions.filter(q => q.type === 'ES').every(q => inRev.has(q.id)));
  });
}

for (const flexible of [false, true]) {
  test(`Tạo đề ${flexible ? 'linh hoạt' : 'chặt'}: đúng 9 điểm từ đề cương, câu tự luận 1 điểm ngoài đề cương`, async () => {
    let data = fixture();
    let r = await revisionOf(data, [...Array.from({ length: 38 }, (_, i) => `MC${i + 1}`), 'ES1']); data = r.data;
    const rev = r.response.revision;
    r = await api.handle('/api/exams/generate', { title: 'Đề 9 + 1', grade: 9, subject_name: 'Tin học', exam_type: 'GK1', duration: 45, matrix_id: 'M1', revision_id: rev.id, seed: 's1', similarity_mode: 'points', ability_points: 1, flexible }, data, env);
    const exam = r.response.exam;
    const inRev = new Set(rev.questions.map(q => q.id));
    const outside = exam.questions.filter(q => !inRev.has(q.id));
    assert.deepEqual(outside.map(q => q.type), ['ES']);
    assert.equal(outside.reduce((n, q) => n + q.points, 0), 1);
    assert.equal(exam.similarity_mode, 'points');
    assert.equal(exam.ability_points, 1);
    const rc = exam.revision_check || exam.verification?.revision_criterion || exam.verification?.legacy?.revision_criterion;
    assert.ok(rc, 'đề có báo cáo đối chiếu đề cương');
    assert.equal(rc.mode, 'theo_diem');
    assert.equal(rc.revision_points, 9);
    assert.equal(rc.required_points, 9);
    assert.equal(rc.passed, true);
    const rules = require('../public/knowledge-rules.js').checkExam(data, exam, { revision: rev });
    assert.ok(!JSON.stringify(rules).includes('R-DIEM-DE-CUONG'), 'kho luật không báo sai khi đúng 9 điểm');
  });
}

test('Ngân hàng không còn câu ngoài đề cương đủ 1 điểm: báo rõ, không tạo đề sai', async () => {
  let data = fixture({ mcCount: 37, esCount: 2 });
  let r = await revisionOf(data, [...Array.from({ length: 37 }, (_, i) => `MC${i + 1}`), 'ES1', 'ES2']); data = r.data;
  await assert.rejects(api.handle('/api/exams/generate', { title: 'Thiếu', grade: 9, subject_name: 'Tin học', exam_type: 'GK1', duration: 45, matrix_id: 'M1', revision_id: r.response.revision.id, seed: 's', similarity_mode: 'points', ability_points: 1 }, data, env), /1 điểm/);
});

test('Kho luật: phần đề cương khác 9 điểm thì chặn duyệt và nói rõ số điểm', () => {
  const data = fixture();
  const qs = data.bank.questions;
  const rev = { id: 'REV1', grade: 9, subject_name: 'Tin học', questions: qs.slice(0, 36) };
  const exam = { id: 'E1', grade: 9, subject_name: 'Tin học', exam_type: 'GK1', similarity_mode: 'points', ability_points: 1, revision_id: 'REV1', revision_snapshot: rev,
    questions: [...qs.slice(0, 36).map(q => ({ ...q, points: 0.25 })), { ...qs[40], points: 1 }] };
  const ok = require('../public/knowledge-rules.js').checkExam(data, exam, { revision: rev });
  assert.ok(!JSON.stringify(ok).includes('R-DIEM-DE-CUONG'));
  const bad = { ...exam, questions: [...qs.slice(0, 32).map(q => ({ ...q, points: 0.25 })), ...qs.slice(36, 40).map(q => ({ ...q, points: 0.25 })), { ...qs[40], points: 1 }] };
  const res = JSON.stringify(require('../public/knowledge-rules.js').checkExam(data, bad, { revision: rev }));
  assert.ok(res.includes('R-DIEM-DE-CUONG'));
  assert.ok(res.includes('Phần lấy từ đề cương đang là 8 điểm; cần đúng 9 điểm'));
});

test('Nhóm câu trong ngân hàng: bài × mức độ × dạng, đếm câu đã duyệt và chưa duyệt, theo thứ tự PPCT', () => {
  const qs = [
    { id: 'a', grade: 9, subject_name: 'Tin học', lesson_code: 'B2', level: 'Biết', type: 'MC', review_status: 'approved' },
    { id: 'b', grade: 9, subject_name: 'Tin học', lesson_code: 'B2', level: 'Biết', type: 'MC', review_status: 'draft' },
    { id: 'c', grade: 9, subject_name: 'Tin học', lesson_code: 'B10a', level: 'Vận dụng', type: 'ES', review_status: 'approved' },
    { id: 'd', grade: 9, subject_name: 'Tin học', lesson_code: 'B2', level: 'Biết', type: 'MC', review_status: 'archived' },
    { id: 'e', grade: 8, subject_name: 'Tin học', lesson_code: 'B2', level: 'Biết', type: 'MC', review_status: 'approved' }
  ];
  const groups = C.questionGroups(qs, { grade: 9, lessons: [{ lesson_code: 'B10a' }, { lesson_code: 'B2' }] });
  assert.deepEqual(groups.map(g => [g.key, g.approved, g.other]), [['B10a|ES|Vận dụng', 1, 0], ['B2|MC|Biết', 1, 1]]);
});
