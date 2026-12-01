// Đối chiếu nội dung câu với YCCĐ được gắn (chỉ cảnh báo). Mẫu tự viết, không dùng dữ liệu giáo viên.
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../public/core.js');
const codes=(q,o)=>C.outcomeFitWarnings(q,o).map(w=>w.code);
const KNOW='Nêu được những kiến thức đã thu nhận từ việc khai thác một vài phần mềm mô phỏng.';
test('câu hỏi phím tắt, lệnh, mục hoặc từ khóa tìm kiếm gắn YCCĐ kiến thức bị cảnh báo',()=>{
 assert.deepEqual(codes({type:'MC',question:'Trong phần mềm hình học, tổ hợp phím nào mở công cụ tính toán?'},KNOW),['yccd_lech_thao_tac']);
 assert.deepEqual(codes({type:'MC',question:'Để đo độ dài đoạn thẳng đã chọn, em chọn lệnh nào?'},KNOW),['yccd_lech_thao_tac']);
 assert.deepEqual(codes({type:'MC',question:'Để mở mô phỏng, em chọn lĩnh vực nào trong mục Các mô phỏng?'},KNOW),['yccd_lech_thao_tac']);
 assert.deepEqual(codes({type:'MC',question:'Để tìm phần mềm mô phỏng pha màu trên Internet, em dùng từ khoá nào?'},'Nêu được ví dụ phần mềm mô phỏng.'),['yccd_lech_thao_tac']);
 assert.deepEqual(codes({type:'MC',question:'Phần mềm nào là phần mềm mô phỏng?',options:['A','B','Ctrl + C','D']},KNOW),['yccd_lech_thao_tac']);
 assert.match(C.outcomeFitWarnings({type:'MC',question:'Tổ hợp phím nào sao chép?'},KNOW)[0].message,/phím tắt.*Nêu được những kiến thức/);
});
test('không cảnh báo khi YCCĐ là kĩ năng thao tác, lập trình hoặc câu hỏi đúng kiến thức',()=>{
 assert.deepEqual(codes({type:'MC',question:'Em chọn lệnh nào để chèn video?'},'Sử dụng được bài trình chiếu.'),[]);
 assert.deepEqual(codes({type:'MC',question:'Lệnh nào sau đây là hàm thiết kế sẵn của Python?'},'Biết được chương trình con là hàm.'),[]);
 assert.deepEqual(codes({type:'MC',question:'Từ nào sau đây là từ khoá của Python?'},'Phân biệt được biến và từ khoá.'),[]);
 assert.deepEqual(codes({type:'MC',question:'Khi em nhấn nút chuyển kênh trên điều khiển, ti vi đổi kênh. Điều này cho thấy gì?'},'Nhận biết được thiết bị có bộ xử lí.'),[]);
 assert.deepEqual(codes({type:'MC',question:'Pin mặt trời chuyển hoá năng lượng ánh sáng thành dạng năng lượng nào?'},KNOW),[]);
 assert.deepEqual(codes({type:'MC',question:'Tổ hợp phím nào sao chép?'},''),[],'không có YCCĐ thì không kết luận');
});
test('câu tự luận ghi Vận dụng nhưng chỉ yêu cầu nêu, kể bị cảnh báo; ý a nêu, ý b vận dụng chỉ ghi chú',()=>{
 assert.deepEqual(codes({type:'ES',level:'Vận dụng',question:'Em hãy nêu bốn hành vi vi phạm pháp luật trên mạng.'},'Nêu được hành vi vi phạm.'),['yccd_muc_do_tu_luan']);
 assert.deepEqual(codes({type:'ES',level:'Vận dụng',question:'Về IoT:\na) Nêu khái niệm IoT.\nb) Kể tên hai lợi ích.'},'Nêu được công nghệ.'),['yccd_muc_do_tu_luan']);
 const mixed=C.outcomeFitWarnings({type:'ES',level:'Vận dụng',question:'Em muốn đính kèm tiểu sử vào sơ đồ tư duy.\na) Nêu hai cách đính kèm.\nb) So sánh ưu điểm của hai cách.'},'Tạo được sơ đồ tư duy.');
 assert.deepEqual(mixed.map(w=>[w.code,w.severity]),[['yccd_muc_do_tung_y','info']]);
 assert.deepEqual(codes({type:'ES',level:'Vận dụng',question:'Bạn An nhận tin nhắn lừa đảo.\na) Vì sao đây là lừa đảo?\nb) Em sẽ làm gì?'},'Nêu được hành vi.'),[]);
 assert.deepEqual(codes({type:'ES',level:'Hiểu',question:'Em hãy nêu bốn lợi ích.'},'Nêu được lợi ích.'),[]);
});
test('kiểm định đề trên Pages trả về cảnh báo kèm số câu theo từng phần, không đổi kết luận',async()=>{
 const api=require('../public/static-api.js'),{fixture}=require('./static_api.test.cjs');
 const env={engine:require('../public/static-exam-engine.js'),workflow:require('../public/static-exam-workflow.js'),subject:'Tin học'};
 const run=async patch=>{const d=fixture();d.matrices[0].status='locked';patch(d);const r=await api.handle('/api/exams/generate',{title:'Đề',grade:9,exam_type:'GK1',matrix_id:'M1'},d,env);return r.data.exams[0].verification;};
 const clean=await run(()=>{});
 const flagged=await run(d=>{const q=d.bank.questions.find(q=>q.type==='MC');q.question='Trong phần mềm, tổ hợp phím nào mở công cụ tính toán?';q.learning_outcome=q.learning_outcome||'Nêu được lợi ích.';});
 assert.deepEqual(clean.outcome_fit_warnings,[]);
 const w=flagged.outcome_fit_warnings.find(x=>x.code==='yccd_lech_thao_tac');
 assert.ok(w);assert.equal(w.kind,'MC');assert.equal(typeof w.number,'number');assert.ok(w.question_id);
 assert.equal(flagged.passed,clean.passed,'cảnh báo không làm đổi kết luận kiểm định');
});
