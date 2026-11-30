/* Trao đổi bài đã khóa và kết quả theo từng câu giữa ExamMatrix và AHS-LMS. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.window || root).BankAhsBridge = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const EXAM_FORMAT = 'exammatrix-ahs-exam';
  const RESULTS_FORMAT = 'ahs-exammatrix-results';
  const VERSION = 1;
  const GRADES = [8, 9, 10];
  const KINDS = ['MC', 'YN', 'SHORT', 'ES'];
  const DEFAULT_YN = [0, 0.1, 0.25, 0.5, 1];
  const RESULT_FILE_LIMIT = 4 * 1024 * 1024;
  const EXAM_DOCUMENT_LIMIT = 650 * 1024;
  const EXAM_FILE_LIMIT = 5 * 1024 * 1024;
  const TRANSFER_VARIANT_LIMIT = 600000;
  const ID = /^[A-Za-z0-9_.:-]{1,160}$/;
  const MAX_VARIANTS = 6;
  const MAX_QUESTIONS = 150;
  const MAX_RESULTS = 5000;
  const EPSILON = 1e-8;
  const encoder = new TextEncoder();
  const bytesOf = (value, pretty = false) => encoder.encode(JSON.stringify(value, null, pretty ? 2 : 0)).length;
  const isId = value => typeof value === 'string' && ID.test(value);
  const isFullCredit = (earnedPoints, maxPoints) => Math.abs(earnedPoints - maxPoints) <= EPSILON;
  const isLocked = exam => ['locked', 'published'].includes(exam?.status);
  const familyOf = exam => exam.parent_exam_id || exam.id;
  const isText = (value, max = 20000) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;
  function fail(message) { throw new Error(message); }

  function sameFamily(exam, other, subject) {
    return other && familyOf(exam) === familyOf(other) && other.grade === exam.grade &&
      (other.subject_name || 'Tin học') === subject;
  }

  async function checkLocked(exam, { workflow, subject }) {
    if (!isLocked(exam)) fail('Chỉ trao đổi với AHS-LMS từ đề đã khóa hoặc phát hành.');
    if (!isId(exam.id) || !isId(familyOf(exam)) || (exam.subject_name || 'Tin học') !== subject) {
      fail('Mã đề hoặc môn học không khớp với hồ sơ đang mở.');
    }
    if (!GRADES.includes(exam.grade)) fail('Cầu nối AHS-LMS hỗ trợ các khối 8, 9 và 10.');
    if (!exam.approved_hash || await workflow.contentHash(exam) !== exam.approved_hash) {
      fail('Thiếu dấu khóa hoặc nội dung đề đã thay đổi sau khi khóa.');
    }
    if (!Array.isArray(exam.questions) || !exam.questions.length || exam.questions.length > MAX_QUESTIONS) {
      fail('Số câu trong mã đề vượt phạm vi AHS-LMS hỗ trợ.');
    }
  }

  function scoringOf(exam) {
    const table = exam.scoring_policy?.yn_table;
    if (!table) return DEFAULT_YN;
    const values = DEFAULT_YN.map((_, index) => Number(table[index]));
    if (values[0] !== 0 || values[4] !== 1 || values.some((n, i) => !Number.isFinite(n) || i > 0 && n < values[i - 1])) {
      fail('Bảng hệ số Đúng/Sai của đề không hợp lệ.');
    }
    return values;
  }

  function makeQuestion(q) {
    const points = Number(q.points);
    if (!isId(q.id) || !isText(q.question, 30000) || !KINDS.includes(q.type) || !Number.isFinite(points) || points <= 0 || points > 10) {
      fail('Đề có câu hỏi thiếu mã, nội dung hoặc điểm hợp lệ.');
    }
    const question = { id:q.id, sourceId:q.id, type:q.type, text:q.question, points };
    const answer = { questionId:q.id };

    if (q.type === 'MC') {
      if (!Array.isArray(q.options) || q.options.length !== 4 || !q.options.every(text => isText(text)) ||
          !Number.isInteger(q.correct) || q.correct < 0 || q.correct > 3) fail('Câu nhiều lựa chọn thiếu phương án hoặc đáp án.');
      question.options = [...q.options];
      answer.correctIndex = q.correct;
    } else if (q.type === 'YN') {
      if (!Array.isArray(q.statements) || q.statements.length !== 4 ||
          !q.statements.every(s => isText(s?.text) && typeof s.correct === 'boolean')) fail('Câu Đúng/Sai thiếu mệnh đề hoặc đáp án.');
      question.options = q.statements.map(s => s.text);
      answer.truths = q.statements.map(s => s.correct);
    } else if (q.type === 'SHORT') {
      const shortAnswer = [q.short_answer, q.correct_answer, q.answer]
        .map(value => typeof value === 'number' && Number.isFinite(value) ? String(value) : value)
        .find(value => isText(value, 500));
      if (!shortAnswer) fail('Câu trả lời ngắn thiếu đáp án hoặc đáp án vượt 500 ký tự.');
      answer.acceptedAnswers = [shortAnswer.trim()];
    } else {
      if (!Array.isArray(q.rubric) || !q.rubric.length || q.rubric.length > 50 ||
          !q.rubric.every(r => isText(r?.criterion, 4000) && Number.isFinite(Number(r.points)) && Number(r.points) > 0)) {
        fail('Câu tự luận thiếu hướng dẫn chấm hợp lệ.');
      }
      const total = q.rubric.reduce((sum, item) => sum + Number(item.points), 0);
      answer.rubric = q.rubric.map(item => ({ criterion:item.criterion, points:Number((points * (Number(item.points) / total)).toPrecision(10)) }));
    }
    return { question, answer };
  }

  function roundingOf(exam) {
    const rule = exam.scoring_policy?.rounding || (exam.exam_type === 'TX' ? 'half_up_integer' : 'half_up_1dp');
    if (!['half_up_integer','half_up_1dp'].includes(rule)) fail('Quy tắc làm tròn điểm của đề không hợp lệ.');
    return rule;
  }

  function selectVariants(exam, exams, subject) {
    const shuffled = exams.filter(item => item?.parent_exam_id === familyOf(exam) && sameFamily(exam, item, subject) && isLocked(item));
    return shuffled.length ? shuffled : [exam];
  }

  async function createExamTransfer(exam, exams, options) {
    await checkLocked(exam, options);
    const root = exams.find(item => item?.id === familyOf(exam) && sameFamily(exam, item, options.subject));
    const selected = selectVariants(exam, exams, options.subject);
    if (selected.length > MAX_VARIANTS) fail('Gói AHS-LMS hỗ trợ tối đa 6 mã đề đã khóa.');
    const durationMinutes = Number(exam.duration);
    const title = (root || exam).title;
    if (!Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 240 || !isText(title, 250) || !isText(options.subject, 250)) {
      fail('Tiêu đề hoặc thời lượng làm bài không hợp lệ.');
    }
    const ynCoefficients = scoringOf(exam);
    const rounding = roundingOf(exam);
    let reference = '';
    const variants = [], answerKeys = [], knownCodes = new Set();
    const ordered = selected.slice().sort((a,b) => String(a.exam_code || '101').localeCompare(String(b.exam_code || '101'), 'vi', { numeric:true }));
    for (const item of ordered) {
      if (item !== exam) await checkLocked(item, options);
      const code = String(item.exam_code || '101');
      if (!/^\d{3,6}$/.test(code) || knownCodes.has(code)) fail('Mã đề thiếu, sai định dạng hoặc trùng nhau.');
      knownCodes.add(code);
      if (Number(item.duration) !== durationMinutes || roundingOf(item) !== rounding || scoringOf(item).some((n,i) => Math.abs(n - ynCoefficients[i]) > EPSILON)) {
        fail('Các mã đề cùng gói cần có chung thời lượng và quy tắc tính điểm.');
      }
      const pairs = item.questions.map(makeQuestion);
      const questions = pairs.map(pair => pair.question);
      if (new Set(questions.map(q=>q.id)).size !== questions.length) fail('Mã câu hỏi bị trùng trong mã đề.');
      if (Math.abs(questions.reduce((sum, q) => sum + q.points, 0) - 10) > EPSILON) fail('Tổng điểm mỗi mã đề phải bằng 10.');
      const inventory = JSON.stringify(questions.map(q => JSON.stringify([q.sourceId, q.type, q.points])).sort());
      if (reference && reference !== inventory) fail('Các mã đề cùng gói phải có cùng mã câu nguồn, dạng và điểm.');
      reference = inventory;
      const answers = pairs.map(pair => pair.answer);
      if (bytesOf({ questions, answers }) > TRANSFER_VARIANT_LIMIT) fail('Một mã đề vượt dung lượng AHS-LMS hỗ trợ.');
      variants.push({ id:item.id, code, questions });
      answerKeys.push({ variantId:item.id, answers });
    }
    const payload = { format:EXAM_FORMAT, version:VERSION, examId:familyOf(exam), title,
      subject:options.subject, grade:exam.grade, durationMinutes, rounding, ynCoefficients:[...ynCoefficients], variants, answerKeys };
    if (bytesOf(payload, true) > EXAM_FILE_LIMIT) fail('Gói đề vượt 5 MiB, dung lượng AHS-LMS hỗ trợ.');
    return payload;
  }

  function studentResult(row, questions) {
    if (!Array.isArray(row.items) || row.items.length !== questions.size) fail('Kết quả thiếu điểm của một hoặc nhiều câu.');
    const scores = Array(questions.size);
    for (const item of row.items) {
      const entry = questions.get(item?.questionId);
      if (!entry || item.sourceId !== entry.q.id || scores[entry.position] !== undefined) {
        fail('Mã câu hoặc mã câu nguồn không khớp với đề đã khóa.');
      }
      const max = Number(entry.q.points);
      if (typeof item.earnedPoints !== 'number' || !Number.isFinite(item.earnedPoints) ||
          item.earnedPoints < 0 || item.earnedPoints > max + EPSILON ||
          item.correct !== isFullCredit(item.earnedPoints, max)) {
        fail('Kết quả có điểm câu hoặc trạng thái đúng/sai không hợp lệ.');
      }
      scores[entry.position] = item.earnedPoints;
    }
    // Snapshot đã khóa xác định thứ tự câu. Không lặp lại mã câu cho mỗi học sinh.
    return { studentId:row.studentId, scores };
  }

  async function importResults(exam, exams, payload, options) {
    if (!payload || payload.format !== RESULTS_FORMAT || payload.version !== VERSION ||
        !Array.isArray(payload.results) || !payload.results.length || payload.results.length > MAX_RESULTS) {
      fail('Tệp kết quả AHS-LMS rỗng hoặc không đúng định dạng hỗ trợ.');
    }
    if (payload.examId !== familyOf(exam)) fail('Tệp kết quả không thuộc bộ đề đang mở.');
    const sessionId = payload.sessionId ?? payload.examId;
    if (!isId(sessionId)) fail('Tệp kết quả thiếu mã ca hợp lệ.');
    const family = exams.filter(item => sameFamily(exam, item, options.subject));
    const variants = new Map(family.map(item => [item.id, item]));
    const touched = new Map();
    const studentIds = new Set();
    for (const row of payload.results) {
      if (typeof row?.studentId !== 'string' || !/^\d{1,30}$/.test(row.studentId)) fail('Tệp có mã học sinh không hợp lệ.');
      if (studentIds.has(row.studentId)) fail('Mã học sinh bị trùng trong cùng tệp kết quả.');
      studentIds.add(row.studentId);
      const record = variants.get(row.variantId);
      if (!record) fail('Tệp kết quả có mã đề không thuộc bộ đề đang mở.');
      if (!touched.has(record.id)) {
        await checkLocked(record, options);
        touched.set(record.id, { results: [], questions:new Map(record.questions.map((q, position) => [q.id, { q, position }])) });
      }
      const group = touched.get(record.id);
      group.results.push(studentResult(row, group.questions));
    }

    const summaries = new Map();
    if (payload.optionTotals !== undefined) {
      if (!Array.isArray(payload.optionTotals) || payload.optionTotals.length > MAX_VARIANTS) fail('Thống kê phương án không đúng định dạng.');
      for (const summary of payload.optionTotals) {
        const group = touched.get(summary?.variantId);
        if (!group || group.results.length < 5 || summaries.has(summary.variantId) || !Array.isArray(summary.questions) ||
            summary.questions.length > group.questions.size) fail('Thống kê phương án không khớp mã đề.');
        const seen = new Set();
        const totals = summary.questions.map(entry => {
          const item = group.questions.get(entry?.questionId);
          const counts = entry?.counts;
          if (!item || item.q.type !== 'MC' || seen.has(entry.questionId) || !Array.isArray(counts) || counts.length !== 4 ||
              !counts.concat(entry.blank).every(n => Number.isSafeInteger(n) && n >= 0) ||
              counts.reduce((sum,n)=>sum+n,entry.blank) !== group.results.length) fail('Số lượt chọn phương án không khớp số bài.');
          seen.add(entry.questionId);
          return {questionId:entry.questionId,counts:[...counts],blank:entry.blank};
        });
        if (totals.length) summaries.set(summary.variantId,totals.sort((a,b)=>a.questionId.localeCompare(b.questionId)));
      }
    }

    const replacements = new Map();
    for (const record of family) {
      const group = touched.get(record.id);
      const sessions = record.lms_results || [];
      const prior = sessions.find(session => session.sessionId === sessionId);
      if (!group && !prior?.students?.some(row => studentIds.has(row.studentId))) continue;

      // Một mã học sinh chỉ xuất hiện một lần mỗi ca, kể cả khi lần nhập sau đổi mã đề.
      const rows = new Map((prior?.students || []).filter(row => !studentIds.has(row.studentId)).map(row => [row.studentId, row]));
      for (const row of group?.results || []) rows.set(row.studentId, row);
      const students = [...rows.values()].sort((a,b) => a.studentId.localeCompare(b.studentId, 'vi', { numeric:true }));
      const sameScores = JSON.stringify(students) === JSON.stringify(prior?.students);
      const fullSummary = group?.results.length === students.length ? summaries.get(record.id) : undefined;
      const optionTotals = fullSummary || (sameScores ? prior?.optionTotals : undefined);
      if (sameScores && JSON.stringify(optionTotals) === JSON.stringify(prior?.optionTotals)) continue;
      const nextSessions = sessions.filter(session => session.sessionId !== sessionId);
      if (students.length) nextSessions.push({ sessionId, students, ...(optionTotals ? {optionTotals} : {}) });
      const replacement = { ...record, lms_results:nextSessions };
      if (bytesOf(replacement) > EXAM_DOCUMENT_LIMIT) {
        fail('Kết quả vượt dung lượng lưu trữ của mã đề này. Hãy giữ tệp kết quả gốc từ AHS-LMS.');
      }
      replacements.set(record.id, replacement);
    }
    return { exams:exams.map(record => replacements.get(record.id) || record),
      changed:replacements.size > 0, studentCount:studentIds.size, sessionId };
  }

  return Object.freeze({ createExamTransfer, importResults, isLocked, sameFamily, selectVariants, isFullCredit, scoringOf, RESULT_FILE_LIMIT });
});
