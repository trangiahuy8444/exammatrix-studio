// Nhóm câu do giáo viên tự gom: cùng bài, mức độ, dạng; lập đề cương bốc ngẫu nhiên k câu trong nhóm.
const test = require('node:test');
const assert = require('node:assert/strict');
const api = require('../public/static-api.js');
const engine = require('../public/static-exam-engine.js');
const workflow = require('../public/static-exam-workflow.js');
const C = require('../public/core.js');
const V = require('../public/cloud-storage-v2.js');
const env = { engine, workflow };

const OUT = 'Nhận biết dữ liệu';
const mc = (i, extra = {}) => ({ id: `Q${i}`, grade: 9, subject_name: 'Tin học', type: 'MC', level: 'Biết', lesson_code: 'B1', learning_outcome: OUT, question: `Câu trắc nghiệm số ${i}?`, options: ['A', 'B', 'C', 'D'], correct: 0, review_status: 'approved', ...extra });
function fixture() {
  const questions = Array.from({ length: 12 }, (_, i) => mc(i + 1));
  questions.push(mc(20, { level: 'Hiểu' }));
  const matrix = { id: 'M1', family_id: 'F1', title: 'Ma trận', grade: 9, subject_name: 'Tin học', exam_type: 'GK1', status: 'locked', revision: 1, version: 1,
    mode: 'authored', profile: 'THCS', school_year: '2026-2027', owner_name: 'GV', campus: 'CT', duration: 45, total_points: 10, indicator_catalog: [], reconciliation: { confirmed: true, issues: [] },
    lessons: [{ lesson_code: 'B1', title: 'Dữ liệu', topic: 'Dữ liệu' }],
    requirements: [{ id: 'R1', lesson_code: 'B1', level: 'Biết', text: OUT, ppct_outcome_index: 0, competency: 'NLa' }],
    slots: [{ id: 'S1', kind: 'MC', number: 1, scoring: { mode: 'sum_parts' }, parts: [{ id: 'P1', requirement_id: 'R1', points: 5 }] }, { id: 'S2', kind: 'MC', number: 2, scoring: { mode: 'sum_parts' }, parts: [{ id: 'P2', requirement_id: 'R1', points: 5 }] }] };
  return { bank: { questions, ppct: { lessons: [{ grade: 9, subject_name: 'Tin học', lesson_code: 'B1', lesson_name: 'Dữ liệu', outcomes: [OUT] }] } }, matrices: [matrix], revisions: [], exams: [] };
}

test('Nhóm hợp lệ khi cùng bài, mức độ, dạng; khác mức độ hoặc quá ít câu thì báo', () => {
  const qs = fixture().bank.questions;
  assert.equal(C.validateQuestionGroup({ name: 'Câu tính toán', question_ids: ['Q1', 'Q2', 'Q3'] }, qs).ok, true);
  const mixed = C.validateQuestionGroup({ name: 'Lẫn', question_ids: ['Q1', 'Q20'] }, qs);
  assert.equal(mixed.ok, false);
  assert.match(mixed.errors.join(' '), /cùng khối, môn, bài, mức độ và dạng/);
  assert.match(C.validateQuestionGroup({ name: '', question_ids: ['Q1'] }, qs).errors.join(' '), /đặt tên.*ít nhất 2/);
});

test('Lưu, đổi tên và xóa nhóm qua static-api; không trùng tên trong khối', async () => {
  let data = fixture();
  let r = await api.handle('/api/question-groups/save', { group: { name: 'Nhóm A', question_ids: ['Q1', 'Q2', 'Q3', 'Q4'] } }, data, env); data = r.data;
  const g = r.response.group;
  assert.deepEqual([g.lesson_code, g.level, g.kind, g.grade], ['B1', 'Biết', 'MC', 9]);
  await assert.rejects(api.handle('/api/question-groups/save', { group: { name: 'nhóm a', question_ids: ['Q5', 'Q6'] } }, data, env), /cùng tên/);
  r = await api.handle('/api/question-groups/save', { group: { ...g, name: 'Nhóm A mới' } }, data, env); data = r.data;
  assert.equal(data.bank.question_groups.length, 1);
  assert.equal(data.bank.question_groups[0].name, 'Nhóm A mới');
  r = await api.handle('/api/question-groups/delete', { id: g.id }, data, env); data = r.data;
  assert.deepEqual(data.bank.question_groups, []);
});

for (const flexible of [false, true]) {
  test(`Đề cương ${flexible ? 'linh hoạt' : 'chặt'}: bốc đúng k câu trong nhóm, giữ nguyên số câu của ô`, async () => {
    let data = fixture();
    let r = await api.handle('/api/question-groups/save', { group: { name: 'Nhóm khó', question_ids: ['Q9', 'Q10', 'Q11', 'Q12'] } }, data, env); data = r.data;
    const gid = r.response.group.id;
    const base = { grade: 9, exam_type: 'GK1', matrix_id: 'M1', subject_name: 'Tin học', flexible, seed: 'x' };
    const key = (await api.handle('/api/revisions/propose', base, data, env)).response.cells[0].key;
    const plain = (await api.handle('/api/revisions/propose', { ...base, counts: { [key]: 5 } }, data, env)).response;
    const withGroup = (await api.handle('/api/revisions/propose', { ...base, counts: { [key]: 5 }, group_counts: { [gid]: 2 } }, data, env)).response;
    assert.equal(withGroup.question_ids.length, plain.question_ids.length, 'số câu của ô không đổi');
    const fromGroup = withGroup.question_ids.filter(id => ['Q9', 'Q10', 'Q11', 'Q12'].includes(id));
    assert.ok(fromGroup.length >= 2, `có ít nhất 2 câu của nhóm (có ${fromGroup.length})`);
    assert.equal(new Set(withGroup.question_ids).size, withGroup.question_ids.length, 'không trùng câu');
    const cell = withGroup.cells.find(c => c.groups);
    assert.deepEqual(cell.groups.map(x => [x.name, x.requested]), [['Nhóm khó', 2]]);
    const other = (await api.handle('/api/revisions/propose', { ...base, counts: { [key]: 5 }, group_counts: { [gid]: 2 }, seed: 'y' }, data, env)).response;
    assert.ok(other.question_ids.filter(id => ['Q9', 'Q10', 'Q11', 'Q12'].includes(id)).length >= 2);
  });
}

test('Nhóm còn ít câu đã duyệt hơn số đặt: báo rõ, không bịa câu', () => {
  const qs = fixture().bank.questions.map(q => ['Q11', 'Q12'].includes(q.id) ? { ...q, review_status: 'draft' } : q);
  const groups = [{ id: 'G1', name: 'Nhóm khó', lesson_code: 'B1', level: 'Biết', kind: 'MC', question_ids: ['Q10', 'Q11', 'Q12'] }];
  const out = C.applyQuestionGroupCounts({ cells: [{ lesson_code: 'B1', type: 'MC', level: 'Biết', requested: 3, question_ids: ['Q1', 'Q2', 'Q3'] }] }, groups, { G1: 3 }, qs, { seed: 's' });
  assert.deepEqual(out.question_ids, ['Q1', 'Q2', 'Q10']);
  assert.match(out.warnings.join(' '), /chỉ còn 1 câu đã duyệt/);
});

test('Nhóm câu và lịch sử nhập PPCT được giữ khi lưu đám mây theo khối', () => {
  const ws = { bank: { questions: [mc(1)], ppct: { lessons: [{ grade: 9, subject_name: 'Tin học', lesson_code: 'B1' }], cleared_grades: [], history: [{ grade: 9, subject_name: 'Tin học', at: 't', lessons: [] }] }, question_groups: [{ id: 'G1', grade: 9, subject_name: 'Tin học', name: 'N', question_ids: ['Q1', 'Q2'] }] }, exams: [], revisions: [], matrices: [] };
  const back = V.assembleWorkspaceFromSlices(V.splitWorkspaceIntoSlices(ws));
  assert.deepEqual(back.bank.question_groups.map(g => g.id), ['G1']);
  assert.equal(back.bank.ppct.history.length, 1);
});

for (const flexible of [false, true]) {
  test(`Tạo bộ đề ${flexible ? 'linh hoạt' : 'chặt'} tự lập đề cương: dùng số câu bốc theo nhóm`, async () => {
    let data = fixture();
    let r = await api.handle('/api/question-groups/save', { group: { name: 'Nhóm khó', question_ids: ['Q9', 'Q10', 'Q11', 'Q12'] } }, data, env); data = r.data;
    const gid = r.response.group.id;
    const base = { grade: 9, exam_type: 'GK1', matrix_id: 'M1', subject_name: 'Tin học', flexible, seed: 'b' };
    const key = (await api.handle('/api/revisions/propose', base, data, env)).response.cells[0].key;
    r = await api.handle('/api/exams/generate-set', { ...base, title: 'Bộ đề', duration: 45, exam_count: 2, similarity_mode: 'min', similarity_percent: 90, revision_counts: { [key]: 4 }, group_counts: { [gid]: 3 } }, data, env);
    const rev = r.response.revision;
    const ids = (rev.question_ids || rev.questions.map(q => q.id));
    assert.equal(ids.length, 4, 'số câu đề cương của ô không đổi');
    assert.ok(ids.filter(id => ['Q9', 'Q10', 'Q11', 'Q12'].includes(id)).length >= 3, `đề cương có ít nhất 3 câu của nhóm: ${ids}`);
    assert.equal(r.response.exams.length, 2);
  });
}

test('Bản nháp tạo đề giữ chế độ "theo điểm" (mặc định) và số câu bốc theo nhóm', () => {
  const ctx = { grades: [9], lessons: [], revisions: [], matrices: [], templates: [] };
  assert.equal(C.cleanExamDraft({ grade: 9 }, ctx).similarity_mode, 'points');
  assert.equal(C.cleanExamDraft({ grade: 9, similarity_mode: 'exact' }, ctx).similarity_mode, 'exact');
  assert.deepEqual(C.cleanExamDraft({ grade: 9, set_group_counts: { 'GRP-1': 2, bad: -1 } }, ctx).set_group_counts, { 'GRP-1': 2 });
});
