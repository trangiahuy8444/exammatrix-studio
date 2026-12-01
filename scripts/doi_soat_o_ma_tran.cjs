#!/usr/bin/env node
// Đọc bản sao lưu đã làm sạch và chỉ in số liệu, mã câu, mã PPCT.
const fs = require('node:fs');
const C = require('../public/core.js');
const E = require('../public/static-exam-engine.js');
const KG = require('../public/knowledge-graph.js');
const Matrix = require('../public/matrices.js');

const norm = value => String(value ?? '').normalize('NFC').trim().toLowerCase().replace(/\s+/g,' ');
const subject = value => norm(value || 'Tin học');
const lessonKey = value => norm(value).replace(/^bài\s*/,'b').replace(/\s+/g,'').replace(/^b0+(\d)/,'b$1');
const levelKey = value => ({'nhận biết':'biết','thông hiểu':'hiểu','vận dụng thấp':'vận dụng',vd:'vận dụng',vdc:'vận dụng cao'}[norm(value)] || norm(value));
const statuses = ['Biết','Hiểu','Vận dụng','Vận dụng cao'];
const isText = value => typeof value === 'string' && Boolean(value.trim());

function legacyTechnical(q) {
  if (![q.id,q.question,q.learning_outcome].every(isText) || !statuses.includes(q.level)) return false;
  if (q.type === 'MC') return q.options?.length === 4 && q.options.every(isText) &&
    new Set(q.options.map(norm)).size === 4 && Number.isInteger(q.correct) && q.correct >= 0 && q.correct < 4;
  if (q.type === 'YN') return q.statements?.length === 4 &&
    q.statements.every(s => isText(s?.text) && typeof s.correct === 'boolean') &&
    new Set(q.statements.map(s=>norm(s.text))).size === 4;
  if (q.type === 'SHORT') return ['short_answer','correct_answer','answer'].some(k=>isText(q[k])||
    typeof q[k] === 'number' && Number.isFinite(q[k]));
  return q.type === 'ES' && q.rubric?.length > 0 && q.rubric.every(r=>isText(r?.criterion)&&
    (typeof r.points==='number'||isText(r.points))&&Number.isFinite(Number(r.points))&&Number(r.points)>0);
}

function distinct(questions, key) {
  const ids = new Set(), keys = new Set();
  return questions.filter(q=>{
    const value=key(q);
    if(ids.has(q.id)||keys.has(value))return false;
    ids.add(q.id); keys.add(value); return true;
  });
}

function audit(data, matrix) {
  const ppct=data.bank.ppct, bank=data.bank.questions.filter(Boolean);
  const reqs=new Map(matrix.requirements.map(req=>[req.id,req]));
  const groups=new Map();
  const exact=E.shortfall(matrix,bank,ppct);
  const health=KG.bankHealth(data,{subject:matrix.subject_name,grade:matrix.grade}).find(item=>item.id===matrix.id);
  for(const slot of matrix.slots) {
    const requirements=slot.parts.map(p=>reqs.get(p.requirement_id));
    const r=requirements[0];
    if(!r||requirements.some(item=>!item))continue;
    const lesson=ppct.lessons.find(l=>l.grade===matrix.grade&&subject(l.subject_name)===subject(matrix.subject_name)&&l.lesson_code===r.lesson_code);
    const outcome=C.matrixRequirementOutcome(lesson,r);
    const cell={...r,grade:matrix.grade,subject_name:matrix.subject_name,type:slot.kind,need:0};
    const key=JSON.stringify([r.lesson_code,slot.kind,r.level,r.outcome_mode==='any'?'*':outcome?.id||r.ppct_outcome_id||r.text,requirements.map(x=>[x.lesson_code,x.level,x.outcome_mode,x.ppct_outcome_id,x.ppct_outcome_index])]);
    if(!groups.has(key))groups.set(key,{cell,lesson,outcome,requirements,slot_numbers:[],slots:[]});
    const group=groups.get(key);
    group.cell.need++; group.slot_numbers.push(slot.number); group.slots.push(slot);
  }
  const cells=[...groups.values()].map(({cell,lesson,outcome,requirements,slot_numbers,slots})=>{
    const sameCourse=q=>q.grade===cell.grade&&subject(q.subject_name)===subject(cell.subject_name);
    const approved=q=>q.review_status==='approved';
    const axis=q=>sameCourse(q)&&q.type===cell.type&&q.lesson_code===cell.lesson_code&&q.level===cell.level;
    const normalizedAxis=q=>Number(q.grade)===cell.grade&&subject(q.subject_name)===subject(cell.subject_name)&&
      norm(q.type)===norm(cell.type)&&lessonKey(q.lesson_code)===lessonKey(cell.lesson_code)&&levelKey(q.level)===levelKey(cell.level);
    const candidates=bank.filter(q=>approved(q)&&axis(q));
    const matches=q=>requirements.every(r=>{
      const l=ppct.lessons.find(item=>item.grade===cell.grade&&subject(item.subject_name)===subject(cell.subject_name)&&item.lesson_code===r.lesson_code);
      return l&&q.lesson_code===r.lesson_code&&q.level===r.level&&E.matchesMatrixOutcome(q,r,l);
    });
    const legacyUnique=distinct(candidates.filter(q=>matches(q)&&legacyTechnical(q)),q=>norm(q.question));
    const common=C.cellEligibility?.(cell,bank,ppct);
    const selected=new Set((common?.eligible||legacyUnique).map(q=>q.id));
    function rejection(q) {
      if(!approved(q))return 'chua_duyet';
      if(!sameCourse(q))return 'sai_khoi_mon';
      if(q.type!==cell.type)return 'sai_dang';
      if(q.lesson_code!==cell.lesson_code)return 'sai_bai';
      if(q.level!==cell.level)return 'sai_muc_do';
      if(!matches(q)) {
        const qOutcome=C.resolveOutcome(lesson,{id:q.learning_outcome_id,text:q.learning_outcome});
        return qOutcome ? 'le_yccd' : q.learning_outcome_id ? 'khong_khop_ma_yccd' : 'khong_khop_chu_yccd';
      }
      if(!legacyTechnical(q))return 'thieu_noi_dung_ky_thuat';
      return 'trung_loi_dan_hoac_ma_cau';
    }
    const rawBank=bank.filter(q=>q.review_status!=='archived'&&Number(q.grade)===cell.grade&&
      subject(q.subject_name)===subject(cell.subject_name)&&norm(q.lesson_code)===norm(cell.lesson_code)&&isText(q.learning_outcome));
    const legacyFill=rawBank.filter(q=>approved(q)&&q.type===cell.type&&levelKey(q.level)===levelKey(cell.level));
    const flex=bank.filter(q=>normalizedAxis(q)&&q.review_status!=='archived'&&isText(q.id)&&isText(q.question)&&
      (q.type!=='MC'||q.options?.length>=2&&Number.isInteger(Number(q.correct))&&Number(q.correct)>=0&&Number(q.correct)<q.options.length));
    const graphCell=health?.cells.find(item=>item.lesson_code===cell.lesson_code&&item.kind===cell.type&&item.level===cell.level&&
      item.outcome_id===(cell.outcome_mode==='any'?undefined:outcome?.id));
    const shortage=exact.cells.find(row=>row.lesson_code===cell.lesson_code&&row.kind===cell.type&&row.level===cell.level&&
      row.any_outcome===(cell.outcome_mode==='any')&&(row.any_outcome||row.outcome===outcome?.text));
    const n=selected.size;
    // Các bộ đếm cũ được mô phỏng theo tiêu chí riêng. Sau khi hội tụ, mỗi màn hình gọi chung cellEligibility.
    const counts=common ? {
      luoi_2d:Matrix.gridEligibility({...matrix,slots},cell.lesson_code,{type:cell.type,level:cell.level},bank,ppct),
      bang_2:Matrix.specEligibility(cell,bank,ppct).counts.eligible,
      suc_khoe:graphCell?.approved??null,
      de_cuong:C.cellEligibility(cell,bank,ppct).counts.eligible,
      cell_matches:C.matrixCellCoverage([{...cell,count:cell.need}],[],bank,1,ppct).cells[0].available,
      bo_chon:E.slotEligibility(matrix,slots[0],bank,ppct).counts.eligible,
      bao_thieu:shortage?.approved??null,
      linh_hoat_mac_dinh:E.slotEligibility(matrix,slots[0],bank,ppct).counts.eligible,
      kiem_dinh:bank.filter(q=>selected.has(q.id)&&E.slotEligibility(matrix,slots[0],[q],ppct).counts.eligible).length
    } : {
      luoi_2d:bank.filter(q=>approved(q)&&Number(q.grade)===cell.grade&&subject(q.subject_name)===subject(cell.subject_name)&&
        norm(q.lesson_code)===norm(cell.lesson_code)&&q.type===cell.type&&(cell.type==='YN'||levelKey(q.level)===levelKey(cell.level))).length,
      bang_2:(legacyFill.length?legacyFill:rawBank.filter(q=>q.type===cell.type&&levelKey(q.level)===levelKey(cell.level)).length?
        rawBank.filter(q=>q.type===cell.type&&levelKey(q.level)===levelKey(cell.level)):rawBank).length,
      suc_khoe:graphCell?.approved??null,
      de_cuong:distinct(flex,q=>norm(q.question)).length,
      cell_matches:bank.filter(q=>sameCourse(q)&&C.cellMatches({...cell,outcomes:cell.outcome_mode==='any'?[]:[outcome?.text]},q)).length,
      bo_chon:n, bao_thieu:shortage?.approved??null,
      linh_hoat_mac_dinh:distinct(flex,q=>norm(q.question)).length, kiem_dinh:n
    };
    return { bai:cell.lesson_code,dang:cell.type,muc_do:cell.level,ma_yccd:cell.outcome_mode==='any'?'*':outcome?.id??null,
      ma_yccd_da_luu:cell.ppct_outcome_id??null,chi_so_da_luu:cell.ppct_outcome_index??null,chi_so_doi_chieu:outcome?.index??null,
      phan_muc:lesson?.section??null,phan_loai:C.ppctLessonSection(lesson),nhan_chu_de:!!(lesson?.topic_source||lesson?.topic||'').match(/^chủ đề(?:\s|$)/i),
      can:cell.need,vi_tri:slot_numbers,counts,
      ...(common?{linh_hoat_chi_noi_yccd:E.slotEligibility(matrix,slots[0],bank,ppct,{flexible:true}).counts.eligible}:{}),dung_duoc:[...selected],
      bi_loai:common?.rejected??bank.filter(q=>!selected.has(q.id)).map(q=>({id:q.id,reason:rejection(q)})) };
  });
  const validation=E.validateMatrix(matrix,ppct);
  return {ma_tran:matrix.id,khoi:matrix.grade,ky:matrix.exam_type,trang_thai:matrix.status,
    so_cau:matrix.slots.length,ma_loi_khoa:[...new Set(validation.errors.map(error=>error.code))],cells};
}

if (require.main===module) {
  try {
    const [path,id]=process.argv.slice(2);
    if(!path||!id)throw Error('Cách dùng: node scripts/doi_soat_o_ma_tran.cjs <JSON đã làm sạch> <mã ma trận>.');
    const backup=JSON.parse(fs.readFileSync(path,'utf8'));
    const data=backup.data||backup;
    if(JSON.stringify(data, (key,value)=>{
      if(/^(?:lms_results|.*email.*)$/i.test(key))throw Error('Tệp còn trường nhạy cảm. Hãy làm sạch trước khi chạy.');
      return value;
    }).length===0)throw Error('Tệp trống.');
    const matrix=data.matrices?.find(m=>m.id===id);
    if(!matrix)throw Error('Không tìm thấy mã ma trận trong bản sao lưu.');
    console.log(JSON.stringify(audit(data,matrix),null,2));
  } catch(error) {
    console.error(error.message);
    process.exitCode=1;
  }
}
module.exports={audit};
