const test = require('node:test');
const assert = require('node:assert/strict');
const workflow = require('../public/static-exam-workflow.js');
const bridge = require('../public/static-ahs-bridge.js');

const mc = { id:'Q1', type:'MC', question:'Câu minh họa?', points:2, options:['A','B','C','D'], correct:1, option_explanations:['Nhiễu','Đáp án','Nhiễu','Nhiễu'] };
const yn = { id:'Q2', type:'YN', question:'Chọn đúng hoặc sai.', points:3, statements:[true,false,true,true].map((correct,i)=>({text:'Ý '+i,correct})) };
const short = { id:'Q3', type:'SHORT', question:'Nhập kết quả.', points:1, short_answer:'42' };
const essay = { id:'Q4', type:'ES', question:'Giải thích nhận định.', points:4, rubric:[{criterion:'Lập luận',points:0.25},{criterion:'Kết luận',points:0.75}] };
async function locked(id, extra = {}) {
  const record = {id, title:'Đề minh họa', exam_code:'101', subject_name:'Tin học', grade:9, duration:45, exam_type:'GK1',
    status:'locked', questions:[mc,yn,short,essay], scoring_policy:{yn_table:{0:'0',1:'0.1',2:'0.25',3:'0.75',4:'1'}}, ...extra};
  return {...record,approved_hash:await workflow.contentHash(record)};
}
const options = {subject:'Tin học', workflow};
const input = (results, extra={}) => ({format:'ahs-exammatrix-results',version:1,examId:'EX',sessionId:'CA-1',results,...extra});
const row = (studentId, variantId='EX')=>({studentId,variantId,name:'Họ tên không lưu',items:[
  {questionId:'Q1',sourceId:'Q1',earnedPoints:2,correct:true},
  {questionId:'Q2',sourceId:'Q2',earnedPoints:0.75,correct:false},
  {questionId:'Q3',sourceId:'Q3',earnedPoints:0,correct:false},
  {questionId:'Q4',sourceId:'Q4',earnedPoints:4,correct:true}
]});

test('Xuất mã đã khóa, dùng đúng thứ tự hoán vị và tách đáp án khỏi nội dung câu', async () => {
  const root = await locked('EX');
  const a = await locked('EX-A',{parent_exam_id:'EX',questions:[essay,short,yn,{...mc,options:['B','D','C','A'],correct:0}]});
  const b = await locked('EX-B',{parent_exam_id:'EX',exam_code:'102'});
  const draft = { ...b, id:'EX-D', exam_code:'103', status:'drafting' };
  const transfer = await bridge.createExamTransfer(root,[root,a,b,draft],options);
  assert.deepEqual(transfer.variants.map(x=>[x.id,x.code]),[['EX-A','101'],['EX-B','102']]);
  assert.deepEqual(transfer.ynCoefficients,[0,0.1,0.25,0.75,1]);
  assert.deepEqual(transfer.variants[0].questions.at(-1),{id:'Q1',sourceId:'Q1',type:'MC',text:mc.question,points:2,options:['B','D','C','A']});
  assert.deepEqual(transfer.answerKeys[0].answers,[
    {questionId:'Q4',rubric:[{criterion:'Lập luận',points:1},{criterion:'Kết luận',points:3}]},
    {questionId:'Q3',acceptedAnswers:['42']},
    {questionId:'Q2',truths:[true,false,true,true]},
    {questionId:'Q1',correctIndex:0}
  ]);
  assert.equal(transfer.examId,'EX');
  assert.equal(transfer.rounding,'half_up_1dp');
  assert.doesNotMatch(JSON.stringify(transfer.variants),/correct|rubric|explanation|acceptedAnswers/);
});

test('Chặn xuất đề chưa khóa, bản chụp thay đổi và mã đề lặp', async () => {
  const root = await locked('EX');
  await assert.rejects(bridge.createExamTransfer({...root,status:'drafting'},[root],options),/đã khóa/);
  await assert.rejects(bridge.createExamTransfer({...root,title:'Khác'},[root],options),/sau khi khóa/);
  const a = await locked('EX-A',{parent_exam_id:'EX'});
  const b = await locked('EX-B',{parent_exam_id:'EX'});
  await assert.rejects(bridge.createExamTransfer(root,[root,a,b],options),/trùng/);
});

test('Nhập từng nhóm học sinh tăng dần, giữ nguyên mã câu và dấu khóa, không lưu họ tên', async () => {
  const root = await locked('EX');
  const a = await locked('EX-A',{parent_exam_id:'EX'});
  const records = [root,a];
  const first = await bridge.importResults(root,records,input([row('0001')]),options);
  const second = await bridge.importResults(first.exams[0],first.exams,input([row('0002','EX-A')]),options);
  const repeated = await bridge.importResults(second.exams[0],second.exams,input([row('0001')]),options);
  assert.equal(repeated.changed,false);
  assert.deepEqual(second.exams.map(e=>e.lms_results[0].students[0].studentId),['0001','0002']);
  assert.ok(second.exams.every(e=>!JSON.stringify(e.lms_results).includes('Họ tên không lưu')));
  assert.equal(await workflow.contentHash(second.exams[0]),root.approved_hash);
  assert.equal(await workflow.contentHash(second.exams[1]),a.approved_hash);
  assert.deepEqual(second.exams[0].lms_results[0].students[0].scores,[2,0.75,0,4]);
  assert.equal(root.lms_results,undefined);
});

test('Từ chối ca, mã đề và mã câu bất nhất hoặc điểm vượt thang', async () => {
  const root = await locked('EX');
  const cases = [
    [input([row('0001')],{examId:'OTHER'}),/không thuộc/],
    [input([row('0001','OTHER')]),/mã đề/],
    [input([row('0001'),row('0001')]),/trùng/],
    [input([{...row('0001'),items:[{...row('0001').items[0],sourceId:'Q2'},...row('0001').items.slice(1)]}]),/mã câu/],
    [input([{...row('0001'),items:[{...row('0001').items[0],earnedPoints:10},...row('0001').items.slice(1)]}]),/điểm/i],
    [input([{...row('0001'),items:[{...row('0001').items[0],correct:false},...row('0001').items.slice(1)]}]),/đúng\/sai/i]
  ];
  for (const [payload, pattern] of cases) await assert.rejects(bridge.importResults(root,[root],payload,options),pattern);
});

test('API lưu kết quả trong tài khoản giáo viên và đọc lại được từ Firestore', async () => {
  const simulation = require('../acceptance/2026-11-24-mo-phong-9-mon/mo-phong.cjs');
  const account = { ...simulation.ACCOUNTS[0], uid:'synthetic-ahs-bridge' };
  const first = simulation.openTab(account);
  const root = await locked('EX',{grade:account.grade,subject_name:account.subject});
  await assert.rejects(first.call('/api/exams/ahs-export',{id:root.id}),/giáo viên/);
  await first.window.FirebaseClient.loadFromCloudV2(first.window.FirebaseState.user);
  await first.window.FirebaseClient.replaceWorkspaceData({
    bank:{questions:[],ppct:{lessons:[]}}, exams:[root], revisions:[], matrices:[]
  });
  const { transfer } = await first.call('/api/exams/ahs-export',{id:root.id});
  assert.equal(transfer.examId,root.id);
  first.window.store.canViewAnswers=false;
  await assert.rejects(first.call('/api/exams/ahs-results',{id:root.id,resultFile:input([row('0001')])}),/giáo viên/);
  first.window.store.canViewAnswers=true;
  const applied = await first.call('/api/exams/ahs-results',{id:root.id,resultFile:input([row('0001')])});
  assert.equal(applied.changed,true);
  const second = simulation.openTab(account);
  await second.window.FirebaseClient.loadFromCloudV2(second.window.FirebaseState.user);
  const [exam] = second.window.FirebaseState.currentData.exams;
  assert.deepEqual(JSON.parse(JSON.stringify(exam.lms_results)),
    [{sessionId:'CA-1',students:[{studentId:'0001',scores:[2,0.75,0,4]}]}]);
  const clone = await second.call('/api/exams/duplicate',{id:root.id});
  assert.equal(clone.exam.lms_results,undefined);
  const updated = await second.call('/api/exams/transition',{id:root.id,action:'new_revision'});
  assert.equal(updated.exam.lms_results,undefined);
});

test('Lưu điểm gọn và đúng thứ tự câu khi nhận 146 bài nộp × 31 câu', async () => {
  const points = 10 / 31;
  const questions = Array.from({length:31},(_,i)=>({...mc,id:'Q'+(i+1),points}));
  const root = await locked('EX',{questions});
  const results = Array.from({length:146},(_,i)=>({
    studentId:String(10000+i),variantId:'EX',
    items:questions.map((q,j)=>({questionId:q.id,sourceId:q.id,earnedPoints:j % 2 ? points : 0,correct:j % 2 === 1})).reverse()
  }));
  const imported=await bridge.importResults(root,[root],input(results),options);
  const [session]=imported.exams[0].lms_results;
  assert.equal(session.students.length,146);
  assert.deepEqual(session.students[0].scores,questions.map((_,j)=>j % 2 ? points : 0));
  assert.ok(Buffer.byteLength(JSON.stringify(session))<100000);
});

test('Không đưa dữ liệu kết quả vào tệp đề JSON dùng để chia sẻ', async () => {
  const download = require('../public/static-download.js');
  const root = await locked('EX');
  const imported = await bridge.importResults(root,[root],input([row('0001')]),options);
  for (const answers of ['0','1']) {
    const file=await download.createDownload('/api/exams/EX/export?format=json&answers='+answers,{exams:imported.exams},{subject:'Tin học'});
    const json=Buffer.from(file.bytes).toString();
    assert.doesNotMatch(json,/lms_results|0001/);
    assert.ok(JSON.parse(json).questions.length);
  }
});

test('Tổng hợp lựa chọn gắn với toàn bộ học sinh của mã đề, dữ liệu thêm từng phần không giữ tổng cũ', async () => {
  const root = await locked('EX');
  const rows = ['0001','0002','0003','0004','0005'].map(id=>row(id));
  const counts = [{ variantId:'EX', questions:[{questionId:'Q1',counts:[0,5,0,0],blank:0}] }];
  const first = await bridge.importResults(root,[root],input(rows,{optionTotals:counts}),options);
  assert.deepEqual(first.exams[0].lms_results[0].optionTotals,counts[0].questions);
  const again = await bridge.importResults(first.exams[0],first.exams,input(rows,{optionTotals:counts}),options);
  assert.equal(again.changed,false);
  const second = await bridge.importResults(first.exams[0],first.exams,input([row('0006')]),options);
  assert.equal(second.exams[0].lms_results[0].optionTotals,undefined);
  await assert.rejects(bridge.importResults(root,[root],input(rows,{
    optionTotals:[{variantId:'EX',questions:[{questionId:'Q1',counts:[0,9,0,0],blank:0}]}]
  }),options),/không khớp số bài/);
});
