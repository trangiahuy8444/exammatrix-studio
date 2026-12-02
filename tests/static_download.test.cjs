const test=require('node:test'),assert=require('node:assert/strict'),{spawnSync}=require('node:child_process');
const D=require('../public/static-download.js'),api=require('../public/static-api.js'),{fixture}=require('./static_api.test.cjs');
const env={engine:require('../public/static-exam-engine.js'),workflow:require('../public/static-exam-workflow.js'),subject:'Tin học'};
async function makeData(){let d=fixture();d.matrices[0].status='locked';let r=await api.handle('/api/revisions/save',{title:'Ôn tập',grade:9,question_ids:d.bank.questions.map(q=>q.id)},d,env);d=r.data;
 r=await api.handle('/api/exams/generate',{title:'Đề minh họa',grade:9,exam_type:'GK1',matrix_id:'M1',revision_id:r.response.revision.id},d,env);return r.data;}
function inspect(bytes,nested=false){const p=spawnSync('python3',['-c',`import sys,io,zipfile,json,xml.etree.ElementTree as E
z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()));assert z.testzip() is None
out={}
for n in z.namelist():
 b=z.read(n)
 if n.endswith('.docx'):
  d=zipfile.ZipFile(io.BytesIO(b));assert d.testzip() is None;out[n]=d.read('word/document.xml').decode()
 else:out[n]=b.decode() if not n.endswith('.png') else 'image'
print(json.dumps(out,ensure_ascii=False))`],{input:bytes,encoding:null});assert.equal(p.status,0,p.stderr.toString());return JSON.parse(p.stdout.toString());}
test('Pages downloads true DOCX, safe student JSON and genuine bundle',async()=>{
 const d=await makeData(),e=d.exams[0],url=`/api/exams/${e.id}`;
 const doc=await D.createDownload(url+'/export?format=docx&answers=0',d);assert.match(doc.filename,/\.docx$/);
 // L5: tên tệp dễ đọc (môn, khối, kì, mã đề), không còn mã kỹ thuật EXAM-…
 assert.ok(!doc.filename.includes(e.id),doc.filename);assert.match(doc.filename,/^De_hoc_sinh_.*Khoi_\d+/);
 const xml=inspect(doc.bytes)['word/document.xml'];assert.ok(!xml.includes('Đáp án đúng'));assert.ok(xml.includes('BẢN NHÁP'));
 const json=JSON.parse(new TextDecoder().decode((await D.createDownload(url+'/export?format=json&answers=0',d)).bytes));
 assert.equal(json.questions[0].correct,undefined);assert.equal(json.matrix_snapshot,undefined);assert.equal(json.revision_snapshot,undefined);
 const before=JSON.stringify(d),bundle=await D.createDownload(url+'/bundle.zip?format=docx',d);const files=inspect(bundle.bytes);
 assert.ok(Object.keys(files).some(n=>n.startsWith('De_hoc_sinh_')));assert.ok(Object.keys(files).some(n=>n.startsWith('Dap_an_')));assert.ok(files['Ma_tran_va_dac_ta.docx']);
 assert.match(files['Bao_cao_dong_goi_ho_so.txt'],/PDF|logo/);assert.equal(JSON.stringify(d),before);
});
test('unsupported formats, missing IDs and answer permissions fail explicitly',async()=>{
 const d=await makeData(),base=`/api/exams/${d.exams[0].id}`;
 await assert.rejects(D.createDownload(base+'/export?format=pdf',d),/Word|PDF/);
 await assert.rejects(D.createDownload(base+'/export?format=docx&answers=1',d,{canViewAnswers:false}),/quyền/);
 await assert.rejects(D.createDownload(base+'/bundle.zip?format=docx',d,{canViewAnswers:false}),/quyền/);
 await assert.rejects(D.createDownload('/api/exams/missing/export?format=docx',d),/tìm thấy/);
 await assert.rejects(D.createDownload(base+'/export?format=docx&target=lms',d),/LMS/);
});
test('static permute options-only is Latin-balanced and bundle includes master answer grid',async()=>{
 let d=fixture();
 const lo=d.bank.questions[0].learning_outcome;
 const bankQs=Array.from({length:28},(_,i)=>({id:`LAT_MC_${i}`,type:'MC',grade:9,subject_name:'Tin học',lesson_code:'B1',level:'Biết',learning_outcome:lo,question:`Câu ${i+1}?`,options:[`Đúng ${i}`,`Sai A ${i}`,`Sai B ${i}`,`Sai C ${i}`],correct:0,option_explanations:['','','',''],max_score:1,review_status:'approved'}));
 const esQ={id:'LAT_ES_0',type:'ES',grade:9,subject_name:'Tin học',lesson_code:'B1',level:'Biết',learning_outcome:lo,question:'Câu tự luận?',rubric:[{criterion:'Ý thứ nhất đúng',points:0.5},{criterion:'Ý thứ hai đúng',points:0.5}],max_score:1,review_status:'approved'};
 d.bank.questions=[...bankQs,esQ];
 const slots=[...Array.from({length:28},(_,i)=>({id:`LS_${i}`,number:i+1,kind:'MC',scoring:{mode:'sum_parts'},parts:[{id:`LP_${i}`,label:'',requirement_id:'R1',points:0.25}]})),{id:'LS_ES',number:1,kind:'ES',scoring:{mode:'sum_parts'},parts:[{id:'LP_ES',label:'',requirement_id:'R1',points:3}]}];
 d.matrices=[{...d.matrices[0],id:'MX_LATIN',status:'locked',slots}];
 let r=await api.handle('/api/revisions/save',{title:'Ôn tập 28',grade:9,question_ids:d.bank.questions.map(q=>q.id)},d,env);d=r.data;
 r=await api.handle('/api/exams/generate',{title:'Đề chuẩn 28 MC',grade:9,exam_type:'GK1',matrix_id:'MX_LATIN',revision_id:r.response.revision.id},d,env);d=r.data;
 const exId=r.response.exam.id;
 const res=await api.handle('/api/exams/permute',{id:exId,codes:['101','102','103','104'],num_variants:4,shuffle_questions:false,shuffle_options:true,seed:'latin-static'},d,env);
 const made=res.response.result.exams;
 assert.equal(made.length,4);
 for(let slot=0;slot<28;slot++){
  const letters=made.map(ex=>'ABCD'[ex.questions[slot].correct]);
  assert.equal(new Set(letters).size,4,`Câu ${slot+1} bị trùng chữ cái: ${letters}`);
 }
 for(const ex of made){
  const counts={A:0,B:0,C:0,D:0};
  ex.questions.filter(q=>q.type==='MC').forEach(q=>{counts['ABCD'[q.correct]]++;});
  assert.deepEqual(counts,{A:7,B:7,C:7,D:7});
 }
 const bundle=await D.createDownload(`/api/exams/${exId}/bundle.zip?format=docx`,res.data);
 const files=inspect(bundle.bytes);
 assert.ok(files['Bo_4_Ma_De_Gop_In.docx'],'bundle must include combined print-ready DOCX');
 assert.ok(files['Bang_dap_an_tong_hop_cac_ma_de.docx'],'bundle must include master answer grid');
 assert.match(files['Bang_dap_an_tong_hop_cac_ma_de.docx'],/BẢNG ĐÁP ÁN TỔNG HỢP CÁC MÃ ĐỀ/);
 assert.match(files['Bang_dap_an_tong_hop_cac_ma_de.docx'],/Mã 104/);
 assert.match(files['Bang_dap_an_tong_hop_cac_ma_de.docx'],/HƯỚNG DẪN CHẤM TỰ LUẬN/);

 const combined=await D.createDownload(`/api/exams/${exId}/combined-codes.docx`,res.data,{canViewAnswers:false});
 assert.match(combined.filename,/^Bo_4_Ma_De_.*\.docx$/);
 const cXml=inspect(combined.bytes)['word/document.xml'];
 assert.match(cXml,/Mã đề: 101/);
 assert.match(cXml,/Mã đề: 104/);
 assert.doesNotMatch(cXml,/ĐÁP ÁN VÀ HƯỚNG DẪN CHẤM|Ý thứ nhất đúng/);

 await assert.rejects(D.createDownload(`/api/exams/${exId}/answer-grid.docx`,res.data,{canViewAnswers:false}),/quyền/);
 const gridOnly=await D.createDownload(`/api/exams/${exId}/answer-grid.docx`,res.data,{canViewAnswers:true});
 assert.match(gridOnly.filename,/^Bang_dap_an_tong_hop_.*\.docx$/);
 const gXml=inspect(gridOnly.bytes)['word/document.xml'];
 assert.match(gXml,/BẢNG ĐÁP ÁN TỔNG HỢP CÁC MÃ ĐỀ/);
});
