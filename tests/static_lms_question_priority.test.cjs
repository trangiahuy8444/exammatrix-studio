'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const KG = require('../public/knowledge-graph.js');
const engine = require('../public/static-exam-engine.js');

const scope = { subject_name: 'Tin học', grade: 9 };
const lesson = { ...scope, lesson_code: 'B1', outcomes: ['Phân biệt dữ liệu và thông tin'] };
function question(id) {
  return { ...scope, id, lesson_code: 'B1', level: 'Hiểu', type: 'MC', learning_outcome: lesson.outcomes[0],
    question: `Câu minh họa ${id}`, options: ['A', 'B', 'C', 'D'], correct: 0, review_status: 'approved' };
}
function priorExam(id, q, count = 24) {
  return { ...scope, id, status: 'locked', exam_type: 'GK1',
    questions: [{ ...q, points: 5 }, { ...question('ANCHOR'), points: 5 }],
    lms_results: [{ sessionId: id, students: Array.from({length: count}, (_, i) => ({
      studentId: String(30000 + i), scores: [i >= Math.floor(count * 0.4) ? 5 : 0, i >= Math.floor(count * 0.4) ? 5 : 0]
    })) }] };
}
const payload = { ...scope, title: 'Đề minh họa', exam_type: 'GK1', seed: 'lms-2026',
  blueprint: [{ lesson_code: 'B1', level: 'Hiểu', type: 'MC', count: 1, points_per_question: 10 }] };
const workspace = (questions, exams) => ({ bank: { questions, ppct: { lessons: [lesson] } }, exams });

test('Đồ thị gắn số liệu theo đúng phiên bản câu hỏi, giữ nguyên đồ thị bản chụp và không lộ mã học sinh', () => {
  const current = question('CURRENT');
  const edited = question('EDITED');
  const exams = [priorExam('CA-1', current), priorExam('CA-2', { ...edited, question: 'Lời dẫn phiên bản cũ' })];
  const graph = KG.buildGraph(workspace([current, edited], exams), {subject: scope.subject_name});
  const performance = graph.node(KG.ids.cau(current.id)).props.lms_performance;
  assert.equal(performance.n, 24);
  assert.ok(Number.isFinite(performance.scoreRate));
  assert.equal('lms_performance' in graph.node(KG.ids.cau(edited.id)).props, false);
  assert.doesNotMatch(JSON.stringify(graph.toJSON()), /studentId|30000|fingerprints|lms_results/);
  assert.equal('lms_performance' in KG.buildGraphForExam(exams[0]).node(KG.ids.cau(current.id)).props, false);
});

test('Chỉ ưu tiên khi bật và dữ liệu thuộc đúng nội dung câu vẫn được duyệt', () => {
  const questions = [question('Q-A'), question('Q-B')];
  const baseline = engine.generateExam(workspace(questions, []), payload);
  const target = questions.find(q => q.id !== baseline.questions[0].id);
  const exam = priorExam('CA-1', target);
  const withResults = workspace(questions, [exam]);
  assert.equal(engine.generateExam(withResults, payload).questions[0].id, baseline.questions[0].id);
  const withPreference = { ...payload, prefer_verified: true };
  assert.equal(engine.generateExam(withResults, withPreference).questions[0].id, target.id);
  const alternate = questions.find(q => q.id === baseline.questions[0].id);
  const revision = { ...scope, id: 'R1', title: 'Đề cương minh họa', questions: [alternate] };
  assert.equal(engine.generateExam({ ...withResults, revisions: [revision] },
    { ...withPreference, revision_id: revision.id, similarity_percent: 100 }).questions[0].id, alternate.id);

  const edited = { ...target, question: target.question + ' sửa lại' };
  assert.equal(engine.verifiedQuestionRank([exam], {subject: scope.subject_name, grade: scope.grade})(edited), 0);
  assert.equal(engine.generateExam(workspace(questions.map(q => q === target ? { ...q, review_status: 'draft' } : q), [exam]), withPreference).questions[0].id, baseline.questions[0].id);
  assert.equal(engine.generateExam(withResults, { ...withPreference, question_ids: [baseline.questions[0].id] }).questions[0].id, baseline.questions[0].id);
});

test('Một số ít kết quả mới không mượn số lượt từ nội dung cũ; môn và khối là phạm vi riêng', () => {
  const current = question('CURRENT');
  const rank = engine.verifiedQuestionRank([
    priorExam('CA-OLD', { ...current, question: 'Lời dẫn cũ' }),
    priorExam('CA-NEW', current, 2),
    { ...priorExam('CA-MON-KHAC', current), subject_name: 'Toán' },
    { ...priorExam('CA-KHOI-KHAC', current), grade: 8 }
  ], {subject: scope.subject_name, grade: scope.grade});
  assert.equal(rank(current), 0);
});

test('Gợi ý ô ma trận ưu tiên bản đã kiểm chứng sau khi đảo phương án; câu có chỉ số xấu được gắn cảnh báo', () => {
  const first = question('Q-A');
  const verified = question('Q-Z');
  const shuffled = { ...verified, options: [...verified.options].reverse(), correct: 3 };
  const problematicExam = priorExam('CA-LOW', first);
  for (const row of problematicExam.lms_results[0].students) row.scores[0] = 5 - row.scores[0];
  const exams = [priorExam('CA-SHUFFLE', shuffled), problematicExam];
  const questions = [first, verified];
  const graph = KG.buildGraph(workspace(questions, exams), { subject: scope.subject_name });
  const cell = { ...scope, type: verified.type, level: verified.level, lesson_code: verified.lesson_code,
    learning_outcome: verified.learning_outcome };
  assert.deepEqual(KG.suggestForCell(graph, questions, cell).map(q => q.question_id), [first.id, verified.id]);
  const prioritized = KG.suggestForCell(graph, questions, { ...cell, prefer_verified: true });
  assert.deepEqual(prioritized.map(q => q.question_id), [verified.id, first.id]);
  assert.equal(prioritized[0].lms_performance.verified, true);
  assert.ok(KG.validateGraph(graph).some(issue => issue.code === 'chi_so_cau_can_xem_lai' && issue.question_id === first.id));
});
