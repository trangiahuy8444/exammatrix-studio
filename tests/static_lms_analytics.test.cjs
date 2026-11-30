const {test}=require('node:test');
const assert=require('node:assert/strict');
const A=require('../public/static-lms-analytics.js');
const q={id:'Q1',type:'MC',points:4,grade:9,subject_name:'Tin học',lesson_code:'B1',learning_outcome:'Nhận biết',learning_outcome_id:'Y1',
 question:'Ví dụ?',options:['A','B','C','D'],correct:0,level:'Biết'};
const q2={...q,id:'Q2',points:6,learning_outcome:'Vận dụng',learning_outcome_id:'Y2',question:'Bài khác?'};
const e={id:'E1',status:'locked',subject_name:'Tin học',grade:9,title:'Đề mẫu',questions:[q,q2],lms_results:[{sessionId:'C1',
 students:Array.from({length:20},(_,i)=>({studentId:String(i),scores:i<10?[4,6]:[0,0]}))}]};
test('tách phương án khi dữ liệu đủ, tính phân biệt theo điểm phần còn lại và mức đạt YCCĐ',()=>{
 const r=A.analyzeSession(e,[e],'C1',{threshold:.7});
 assert.equal(r.totalStudents,20); assert.equal(r.items[0].fullRate,.5);
 assert.equal(r.items[0].discrimination,1); assert.equal(r.items[0].distractors,null);
 assert.equal(r.outcomes[0].met,10);
 assert.equal(r.outcomes[0].needsSupport.length,10);
});
test('độ phân biệt thiếu mẫu hoặc bằng điểm là chưa đủ căn cứ, luyện bằng câu khác cùng YCCĐ',()=>{
 const short={...e,lms_results:[{sessionId:'C1',students:[{studentId:'99',scores:[0,6]}]}]};
 const r=A.analyzeSession(short,[short],'C1');
 assert.equal(r.items[0].discrimination,null);
 const alt={...q,id:'ALT',question:'Câu mới',review_status:'approved'};
 const practice=A.createPractice(short,[short],[q,alt],r,'99',{});
 assert.deepEqual(practice.questions.map(x=>x.id),['ALT']);
 assert.ok(!JSON.stringify(practice).includes('99'));
});

test('gộp lượt chọn theo nội dung phương án khi các mã đổi thứ tự và chỉ hiện khi đủ dữ liệu',()=>{
 const makeRows=(start,count,sessionId,counts)=>({sessionId,
  students:Array.from({length:count},(_,i)=>({studentId:String(start+i),scores:[0,0]})),
  ...(counts?{optionTotals:[{questionId:'Q1',counts,blank:0}]}:{})});
 const base={...e,lms_results:[makeRows(1,5,'C1',[0,3,2,0])]};
 const variant={...e,id:'E1-102',parent_exam_id:'E1',questions:[{...q,options:['D','B','A','C'],correct:2},q2],
  lms_results:[makeRows(6,5,'C1',[0,1,0,4])]};
 const result=A.analyzeSession(base,[base,variant],'C1');
 assert.equal(result.items.length,2);
 assert.deepEqual(result.items[0].distractors,{counts:[0,4,6,0],blank:0,total:10,correctIndex:0});
 variant.lms_results=[makeRows(6,5,'C1')];
 assert.equal(A.analyzeSession(base,[base,variant],'C1').items[0].distractors,null);
});
