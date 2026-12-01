const test=require('node:test');
const assert=require('node:assert/strict');
const api=require('../public/static-api.js');
const engine=require('../public/static-exam-engine.js');
const workflow=require('../public/static-exam-workflow.js');
const {fixture}=require('./static_api.test.cjs');
const env={engine,workflow};
const payload={grade:9,exam_type:'GK1',matrix_id:'M1',title:'Đề lớp 9',flexible:true,seed:'yccd-9'};

test('đề linh hoạt vẫn chọn các câu khớp YCCĐ khi đề cương chỉ có câu lệch',async()=>{
 const data=fixture();
 data.matrices[0].status='locked';
 data.bank.ppct.lessons[0].outcomes.push('Phân loại dữ liệu');
 const [q1,q2]=data.bank.questions;
 q1.learning_outcome=q2.learning_outcome='Phân loại dữ liệu';
 data.revisions=[{id:'R1',grade:9,subject_name:'Tin học',title:'Đề cương',questions:[q1,q2]}];
 const {response:{exam}}=await api.handle('/api/exams/generate',{...payload,revision_id:'R1',similarity_percent:100},data,env);
 assert.deepEqual(exam.questions.map(q=>q.id).sort(),['Q3','Q4']);
 assert.equal(exam.verification.legacy.errors.some(e=>e.code==='matrix_cell'),false);
 assert.equal(exam.verification.legacy.errors.some(e=>e.code==='revision_criterion'),true);
});

test('bản nháp có câu thiếu YCCĐ giữ nguyên và báo rõ YCCĐ của ô, đề cương là lỗi riêng',async()=>{
 const data=fixture();
 data.matrices[0].status='locked';
 data.bank.questions=data.bank.questions.slice(0,2).map(q=>({...q,learning_outcome:'',review_status:'approved'}));
 const {response:{exam}}=await api.handle('/api/exams/generate',payload,data,env);
 assert.equal(exam.questions.every(q=>!q.learning_outcome),true);
 const errors=exam.verification.legacy.errors;
 const mismatch=errors.find(e=>e.code==='matrix_cell');
 assert.equal(mismatch.outcome_mismatches.length,2);
 assert.equal(mismatch.outcome_mismatches[0].expected,'Nhận biết dữ liệu');
 assert.equal(mismatch.outcome_mismatches[0].actual,'');
 assert.ok(errors.some(e=>e.code==='revision'));
});

test('chốt ô có YCCĐ lấy từ ngân hàng theo đúng mã và chữ thay vì gán vào YCCĐ đầu bài',async()=>{
 const data=fixture(), matrix=data.matrices[0], lesson=data.bank.ppct.lessons[0];
 lesson.outcomes.push('Phân loại dữ liệu');
 lesson.outcome_ids=['B1-YC1','B1-YC2'];
 const req=matrix.requirements[0];
 req.text=lesson.outcomes[1];
 req.ppct_outcome_index=null;
 data.bank.questions.slice(2).forEach(q=>{q.learning_outcome='Cách ghi cũ';q.learning_outcome_id='B1-YC2';});
 const lock=await api.handle('/api/matrices/lock',{id:matrix.id,expected_revision:matrix.revision,
  confirmation:{confirmed_by:'Giáo viên mẫu',external_agreement:true}},data,env);
 assert.equal(lock.response.matrix.requirements[0].ppct_outcome_index,1);
 const {response:{exam}}=await api.handle('/api/exams/generate',{...payload,flexible:false},lock.data,env);
 assert.deepEqual(exam.questions.map(q=>q.id).sort(),['Q3','Q4']);
 assert.equal(exam.verification.legacy.errors.some(e=>e.code==='matrix_cell'),false);
});

// Đề cương linh hoạt phải ưu tiên câu đúng YCCĐ của ô (như lúc tạo đề), nếu không đề tạo ra sẽ
// thiếu câu thuộc đề cương dù ngân hàng đủ câu. Trước đây kết quả phụ thuộc mã câu sinh ngẫu nhiên.
test('đề cương linh hoạt lấy câu đúng YCCĐ trước câu lệch, với mọi mã câu và mã ngẫu nhiên',async()=>{
 for(const salt of ['a','b','c','d','e','f','g','h']){
  const data=fixture();
  data.matrices[0].status='locked';
  data.bank.ppct.lessons[0].outcomes.push('Phân loại dữ liệu');
  data.bank.questions=data.bank.questions.slice(0,2).map(q=>({...q,id:q.id+salt}));
  for(const k of [1,2,3])data.bank.questions.push({...data.bank.questions[0],id:'LECH-'+salt+k,question:'Câu lệch YCCĐ '+k+' '+salt,learning_outcome:'Phân loại dữ liệu'});
  const {response}=await api.handle('/api/revisions/propose',{...payload,type_counts:{MC:2},seed:'seed-'+salt},data,env);
  assert.deepEqual(response.question_ids.slice().sort(),['Q1'+salt,'Q2'+salt].sort(),salt);
 }
});

test('báo thiếu theo đúng mã YCCĐ và lý do dù nhiều câu đã duyệt cùng bài/dạng/mức độ',()=>{
 const data=fixture(), matrix=data.matrices[0], lesson=data.bank.ppct.lessons[0];
 matrix.status='locked';
 lesson.lesson_code=matrix.lessons[0].lesson_code=matrix.requirements[0].lesson_code='B6';
 lesson.outcomes=['YCCĐ cũ ở vị trí đầu','YCCĐ cần kiểm tra'];
 lesson.outcome_ids=['B6-YC1','B6-YC2'];
 matrix.requirements[0].ppct_outcome_id='B6-YC2';
 matrix.requirements[0].text='YCCĐ cần kiểm tra';
 const qs=data.bank.questions;
 qs.forEach(q=>{q.lesson_code='B6';q.learning_outcome='YCCĐ cũ ở vị trí đầu';});
 qs[0].learning_outcome_id='B6-YC2';
 qs[1].learning_outcome_id='B6-YC2';
 qs[1].options=['A','A','B','C'];
 const {cells}=engine.plan(data,{grade:9,exam_type:'GK1',matrix_id:'M1',subject_name:'Tin học',exam_readiness:true});
 assert.equal(cells[0].available,1);
 assert.equal(cells[0].need,2);
 assert.deepEqual(cells[0].outcomes,['YCCĐ cần kiểm tra']);
 assert.deepEqual(cells[0].availability_details,{
  approved_same_axis:4,matching_outcome:2,technical_excluded:1,duplicate_excluded:0
 });
});
