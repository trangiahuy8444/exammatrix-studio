'use strict';
const fs=require('node:fs');
const vm=require('node:vm');
const Matrix=require('../public/matrices.js');
const test=require('node:test');
const assert=require('node:assert/strict');
const C=require('../public/core.js');
const E=require('../public/static-exam-engine.js');
const API=require('../public/static-api.js');
const W=require('../public/static-exam-workflow.js');
const KG=require('../public/knowledge-graph.js');
const {fixture}=require('./static_api.test.cjs');
const env={engine:E,workflow:W};
function cases(){
 const data=fixture(),m=data.matrices[0],req=m.requirements[0],l=data.bank.ppct.lessons[0];
 m.status='locked';
 l.outcomes.push('YCCĐ khác');
 l.outcome_ids=['B1-YC1','B1-YC2'];
 req.ppct_outcome_id='B1-YC1';
 const base={...data.bank.questions[0],learning_outcome_id:'B1-YC1'};
 const build=(id,patch)=>({...base,id,question:'Câu '+id,...patch});
 data.bank.questions=[
  build('ok',{}),build('ok2',{learning_outcome:'Cách ghi cũ'}),
  build('status',{review_status:'draft'}),build('course',{grade:8}),build('subject',{subject_name:'Toán'}),
  build('type',{type:'ES'}),build('lesson',{lesson_code:'B2'}),build('level',{level:'Hiểu'}),
  build('outcome',{learning_outcome_id:'B1-YC2'}),
  build('bad_id',{learning_outcome_id:'missing',learning_outcome:''}),
  build('bad_text',{learning_outcome_id:'',learning_outcome:'YCCĐ không có trong PPCT'}),
  build('tech',{correct:8}),
  build('duplicate',{question:'Câu ok'})
 ];
 return {data,m,cell:{...req,grade:m.grade,subject_name:m.subject_name,type:'MC',need:2}};
}
test('hàm lọc nêu lý do theo thứ tự và linh hoạt chỉ nới YCCĐ',()=>{
 const {data,cell}=cases(),{questions,ppct}=data.bank;
 const a=C.cellEligibility(cell,questions,ppct);
 assert.deepEqual(a.eligible.map(q=>q.id),['ok','ok2']);
 assert.deepEqual(a.rejected.map(q=>q.reason),[
  'chua_duyet','sai_khoi_mon','sai_khoi_mon','sai_dang','sai_bai','sai_muc_do',
  'le_yccd','khong_khop_ma_yccd','khong_khop_chu_yccd','thieu_noi_dung_ky_thuat','trung_cau'
 ]);
 const flexible=C.cellEligibility(cell,questions,ppct,{flexible:true});
 assert.deepEqual(flexible.eligible.map(q=>q.id),['ok','ok2','outcome','bad_id','bad_text']);
 assert.deepEqual(flexible.rejected.map(q=>q.reason),a.rejected.map(q=>q.reason).filter(reason=>!reason.includes('yccd')));
});
test('các tuyến tạo đề và đối soát cùng bộ ứng viên trên ma trận',async()=>{
 const {data,m,cell}=cases(),{questions,ppct}=data.bank;
 const approved=C.cellEligibility(cell,questions,ppct).counts.eligible;
 const count=E.candidates(m,questions,ppct).slots[0].candidates.length;
 const short=E.shortfall(m,questions,ppct).cells[0].approved;
 const health=KG.bankHealth(data,{grade:9})[0].cells[0].approved;
 const graph=KG.matrixCells(KG.buildGraph(data),m.id)[0].approved;
 const coverage=C.matrixCellCoverage([{...cell,count:2}],[],questions,1,ppct).cells[0].available;
 const fromApi=(await API.handle('/api/matrices/M1/candidates',undefined,data,env)).response;
 const app=fs.readFileSync(require.resolve('../public/app.js'),'utf8');
 const sandbox={C,subject:()=>m.subject_name,questions:()=>questions,store:{bank:data.bank}};
 vm.createContext(sandbox);
 vm.runInContext(app.slice(app.indexOf('function examCellEligibility('),app.indexOf('function revisionMatrixPanel('))+
   app.slice(app.indexOf('function flexCountForCell('),app.indexOf('// Ô ma trận do')),sandbox);
 const grid=Matrix.gridEligibility(m,'B1','MC_B',questions,ppct);
 const spec=Matrix.specEligibility(cell,questions,ppct).counts.eligible;
 const revision=sandbox.revAvailByType(9,[cell],'MC',false);
 const strictApi=fromApi.slots[0].candidates.length;
 const flexExact=fromApi.flexible_slots[0].exact_outcome_ids.length;
 const verify=E.slotEligibility(m,m.slots[0],questions,ppct).counts.eligible;
 assert.deepEqual([grid,spec,health,revision,coverage,count,short,flexExact,verify],Array(9).fill(approved));
 assert.equal(graph,approved);
 assert.equal(strictApi,approved);
 assert.equal(sandbox.flexCountForCell(9,'B1','MC','Biết'),5);
 assert.deepEqual(fromApi.flexible_slots[0].candidates.map(q=>q.id).sort(),['bad_id','bad_text','ok','ok2','outcome']);
 const flexibleRejected=new Set(C.cellEligibility(cell,questions,ppct,{flexible:true}).rejected.map(q=>q.id));
 assert.ok(fromApi.flexible_slots[0].candidates.every(q=>!flexibleRejected.has(q.id)));
 const generated=(await API.handle('/api/exams/generate',{title:'Kiểm thử',matrix_id:'M1',grade:9,exam_type:'GK1',flexible:true},data,env)).response.exam;
 assert.deepEqual(generated.questions.map(q=>q.id).sort(),['ok','ok2']);
 assert.ok(!E.verifyExam(data,generated).errors.some(error=>['technical','matrix_cell'].includes(error.code)));
 const wrong={...generated,questions:[{...generated.questions[0],review_status:'draft'},generated.questions[1]]};
 assert.ok(E.verifyExam(data,wrong).errors.some(error=>error.code==='matrix_cell'));
 const rejected=new Set(C.cellEligibility(cell,questions,ppct).rejected.map(q=>q.id));
 assert.equal(generated.questions.some(q=>rejected.has(q.id)),false);
});
