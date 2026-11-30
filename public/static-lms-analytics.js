/* Chỉ số học vụ từ bản đề khóa và kết quả AHS-LMS. */
(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.window || root).BankLmsAnalytics = api;
})(globalThis, function() {
  'use strict';

  const MIN_SAMPLE = 20;
  const EPSILON = 1e-8;
  const norm = value => String(value ?? '').normalize('NFC').trim().replace(/\s+/g, ' ');
  const family = exam => exam.parent_exam_id || exam.id;
  const subject = exam => exam.subject_name || 'Tin học';
  const locked = exam => ['locked', 'published'].includes(exam.status);
  const avg = values => values.reduce((sum, n) => sum + n, 0) / values.length;
  const full = (score, max) => Math.abs(score - max) <= EPSILON;

  function fingerprint(q) {
    const mc = (q.options || []).map((text, i) => [norm(text), i === q.correct]).map(value=>JSON.stringify(value)).sort();
    const tf = (q.statements || []).map(st => [norm(st.text), st.correct === true]).map(value=>JSON.stringify(value)).sort();
    const rubric = (q.rubric || []).map(row => [norm(row.criterion), Number(row.points)]).map(value=>JSON.stringify(value)).sort();
    return JSON.stringify([q.type, norm(q.question), q.lesson_code, norm(q.learning_outcome), q.learning_outcome_id || '',
      q.level, q.grade === undefined ? '' : Number(q.grade), subject(q), mc, tf, norm(q.short_answer ?? q.correct_answer ?? q.answer), rubric]);
  }

  function outcomeOf(q) {
    const label = norm(q.learning_outcome);
    if (!label) return null;
    const id = q.learning_outcome_id || JSON.stringify([q.lesson_code || '', label.toLocaleLowerCase('vi')]);
    return { id, label };
  }

  function matchesFamily(exam, item) {
    return family(exam) === family(item) && Number(exam.grade) === Number(item.grade) && subject(exam) === subject(item);
  }

  function observed(exam, session, fn) {
    const qs = exam.questions || [];
    const maxes = qs.map(q => Number(q.points));
    const maxTotal = maxes.reduce((sum, max) => sum + max, 0);
    if (!qs.length || maxes.some(max => !Number.isFinite(max) || max <= 0)) return;
    for (const row of session.students || []) {
      const points = row.scores;
      if (!Array.isArray(points) || points.length !== qs.length ||
          points.some((score, i) => !Number.isFinite(score) || score < 0 || score - maxes[i] > EPSILON)) continue;
      const total = points.reduce((sum, score) => sum + score, 0);
      fn(row.studentId, qs.map((q, i) => ({
        q, max:maxes[i], earned:points[i],
        rest:maxTotal === maxes[i] ? null : (total - points[i]) / (maxTotal - maxes[i])
      })));
    }
  }

  function metrics(records, q) {
    const n = records.length;
    const fullRate = avg(records.map(r => Number(full(r.earned, r.max))));
    const scoreRate = avg(records.map(r => r.earned / r.max));
    let discrimination = null;
    const ranked = records.filter(record => record.rest !== null).sort((a,b) => a.rest - b.rest);
    if (ranked.length >= MIN_SAMPLE) {
      const k = Math.floor(ranked.length * .27);
      if (ranked[k].rest - ranked[k - 1].rest > EPSILON &&
          ranked[ranked.length - k].rest - ranked[ranked.length - k - 1].rest > EPSILON) {
        const credit = r => Number(full(r.earned, r.max));
        discrimination = avg(ranked.slice(-k).map(credit)) - avg(ranked.slice(0,k).map(credit));
      } else {
        // Giữ nguyên nhóm đồng điểm nếu hai ngưỡng phân tách được; không chia ngẫu nhiên.
        const low = ranked.filter(r=>r.rest <= ranked[k-1].rest + EPSILON);
        const high = ranked.filter(r=>r.rest >= ranked[ranked.length-k].rest - EPSILON);
        if (low[low.length-1].rest + EPSILON < high[0].rest) {
          const credit = r => Number(full(r.earned, r.max));
          discrimination = avg(high.map(credit)) - avg(low.map(credit));
        }
      }
    }
    let flag = '';
    if (n >= MIN_SAMPLE) {
      if (discrimination !== null && discrimination < 0) flag = 'Nhóm điểm thấp đạt tối đa nhiều hơn nhóm điểm cao';
      else if (['Biết','Nhận biết'].includes(q.level) && fullRate < .35) flag = 'Câu mức Biết có tỷ lệ đạt tối đa thấp';
      else if (['Vận dụng','Vận dụng cao'].includes(q.level) && fullRate > .9) flag = 'Câu mức Vận dụng có tỷ lệ đạt tối đa cao';
    }
    return { n, fullRate, scoreRate, discrimination, flag, verified:n >= MIN_SAMPLE && discrimination !== null && discrimination >= .2 && !flag };
  }

  function distractors(item, segments) {
    if (item.type !== 'MC' || !Array.isArray(item.options)) return null;
    const options = item.options.map(norm);
    if (options.length !== 4 || new Set(options).size !== 4) return null;
    const counts = [0,0,0,0];
    let blank = 0, total = 0;
    for (const { exam, session } of segments) {
      const q = exam.questions.find(record=>record.id === item.id);
      if (!q || !(session.students || []).length) continue;
      const recorded = session.optionTotals?.find(entry=>entry.questionId === item.id);
      if (!recorded || fingerprint(q) !== fingerprint(item)) return null;
      for (const [i,value] of q.options.entries()) counts[options.indexOf(norm(value))] += recorded.counts[i];
      blank += recorded.blank;
      total += session.students.length;
    }
    return total ? {counts, blank, total, correctIndex:item.correct} : null;
  }

  function analyzeSession(exam, exams, sessionId, {threshold = .7} = {}) {
    if (!Number.isFinite(threshold) || threshold < 0 || threshold > 1) throw Error('Ngưỡng đạt phải trong khoảng 0–100%.');
    const segments = exams.filter(e=>locked(e) && matchesFamily(exam,e)).flatMap(record =>
      (record.lms_results || []).filter(s=>s.sessionId === sessionId).map(session=>({exam:record, session})));
    const students = new Set(), items = new Map(), outcomes = new Map(), unmapped = new Set();
    for (const { exam:record, session } of segments) {
      observed(record, session, (studentId, responses) => {
        if (students.has(studentId)) return;
        students.add(studentId);
        for (const response of responses) {
          const { q, earned, max } = response;
          const code = JSON.stringify([q.id, fingerprint(q)]);
          if (!items.has(code)) items.set(code,{q,responses:[]});
          items.get(code).responses.push(response);
          const outcome = outcomeOf(q);
          if (!outcome) { unmapped.add(q.id); continue; }
          if (!outcomes.has(outcome.id)) outcomes.set(outcome.id,{...outcome,students:new Map()});
          const group = outcomes.get(outcome.id).students;
          const score = group.get(studentId) || {earned:0,max:0};
          score.earned += earned;
          score.max += max;
          group.set(studentId,score);
        }
      });
    }
    const rows = [...outcomes.values()].map(({id,label,students:group})=>{
      const needsSupport = [...group.entries()].filter(([,score])=>score.earned / score.max + EPSILON < threshold).map(([key])=>key)
        .sort((a,b)=>a.localeCompare(b,'vi',{numeric:true}));
      return {id,label,assessed:group.size,met:group.size-needsSupport.length,needsSupport};
    }).sort((a,b)=>(a.met/a.assessed)-(b.met/b.assessed) || a.label.localeCompare(b.label,'vi'));
    return {title:exam.title,subject:subject(exam),grade:Number(exam.grade),sessionId,threshold,totalStudents:students.size,unmapped:unmapped.size,
      outcomes:rows, items:[...items.values()].map(({q,responses})=>({
        id:q.id,sourceFingerprint:fingerprint(q),level:q.level,question:q.question,options:q.options,...metrics(responses,q),
        distractors:distractors(q,segments)
      }))};
  }

  function questionEvidence(exams, scope = {}) {
    const versions = new Map();
    const records = exams.filter(exam=>locked(exam) && (!scope.subject || subject(exam)===scope.subject) &&
      (!scope.grade || scope.grade==='all' || Number(exam.grade)===Number(scope.grade))).sort((a,b)=>
      String(b.locked_at || b.created_at || '').localeCompare(String(a.locked_at || a.created_at || '')));
    for (const exam of records) {
      for (const session of exam.lms_results || []) {
        observed(exam,session,(studentId,responses)=>{
          for (const response of responses) {
            const {q}=response;
            if (!versions.has(q.id)) versions.set(q.id,new Map());
            const groups=versions.get(q.id), key=fingerprint(q);
            if (!groups.has(key)) groups.set(key,{q,responses:new Map()});
            const group=groups.get(key);
            if (!group.responses.has(studentId)) group.responses.set(studentId,response);
          }
        });
      }
    }
    return new Map([...versions].map(([id,groups])=>{
      const byFingerprint = new Map([...groups].map(([key,group])=>[
        key,metrics([...group.responses.values()],group.q)
      ]));
      const [key,result] = [...byFingerprint].sort((a,b)=>b[1].n-a[1].n)[0];
      return [id,{...result,fingerprints:new Set([key]),byFingerprint}];
    }));
  }

  function practiceQuestion(q) {
    const points=Number(q.max_score || q.points || 1);
    if (!norm(q.question) || !Number.isFinite(points) || points <= 0 || points > 10) return null;
    const item={id:q.id,type:q.type,text:q.question,points};
    if (q.type==='MC' && q.options?.length===4 && Number.isInteger(q.correct) && q.correct>=0 && q.correct<4)
      return {...item,options:q.options.slice(),correctIndex:q.correct};
    if (q.type==='YN' && q.statements?.length===4 && q.statements.every(s=>typeof s.correct==='boolean'))
      return {...item,options:q.statements.map(s=>s.text),truths:q.statements.map(s=>s.correct)};
    const short=norm(q.short_answer ?? q.correct_answer ?? q.answer);
    if (q.type==='SHORT' && short) return {...item,acceptedAnswers:[short]};
    if (q.type==='ES' && q.rubric?.length) return {...item,rubric:q.rubric.map(r=>({criterion:r.criterion,points:Number(r.points)}))};
    return null;
  }

  function createPractice(exam, exams, bank, report, studentId = '', {limit = 20} = {}) {
    const weak=report.outcomes.filter(r=>studentId ? r.needsSupport.includes(studentId) : r.needsSupport.length > 0);
    const used = exams.filter(e=>locked(e)&&subject(e)===subject(exam)).flatMap(e=>e.questions || []);
    const usedIds = new Set(used.map(q=>q.id));
    const usedStems = new Set(used.map(q=>norm(q.question).toLocaleLowerCase('vi')));
    const candidates = new Map();
    for (const q of bank) {
      const outcome=outcomeOf(q), stem=norm(q.question).toLocaleLowerCase('vi');
      if (q.review_status!=='approved' || Number(q.grade)!==Number(exam.grade) || subject(q)!==subject(exam) ||
          !outcome || usedIds.has(q.id) || usedStems.has(stem)) continue;
      const item=practiceQuestion(q);
      if (!item || candidates.has(outcome.id)) continue;
      usedStems.add(stem);
      candidates.set(outcome.id,item);
    }
    const questions=weak.map(r=>candidates.get(r.id)).filter(Boolean).slice(0,limit);
    return {format:'exammatrix-ahs-practice',version:1,title:('Luyện lại · '+norm(exam.title)).slice(0,200),
      subject:subject(exam),grade:Number(exam.grade),questions};
  }

  return { MIN_SAMPLE, fingerprint, analyzeSession, questionEvidence, createPractice };
});
