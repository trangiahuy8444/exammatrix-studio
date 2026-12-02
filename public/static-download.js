/* Tạo tệp thật từ snapshot; không gửi nội dung đề lên dịch vụ bên ngoài. */
(function(root,factory){
 if(typeof module==='object'&&module.exports)module.exports=factory(require('./static-exam-export.js'),require('./static-exam-workflow.js'));
 else root.BankStaticDownload=factory(root.BankStaticExport,root.BankStaticWorkflow);
})(typeof window!=='undefined'?window:globalThis,function(exporter,workflow){
 'use strict';
 const encode=value=>new TextEncoder().encode(value),clone=x=>JSON.parse(JSON.stringify(x));
 const name=value=>String(value).replace(/[^\p{L}\p{N}._-]/gu,'_').slice(0,100);
 // Tên tệp dễ đọc cho giáo viên: môn, khối, kì, mã đề (không còn mã kỹ thuật EXAM-… / REV-…).
 const ascii=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D');
 const readable=record=>{const parts=[record.subject_name,record.grade?'Khoi_'+record.grade:'',record.exam_type,record.exam_code?'Ma_'+record.exam_code:''].filter(Boolean).map(x=>ascii(x).replace(/[^A-Za-z0-9]+/g,'_').replace(/^_|_$/g,''));return parts.filter(Boolean).join('_')||name(record.id);};
 const DOCX='application/vnd.openxmlformats-officedocument.wordprocessingml.document';
 function fail(message){throw Error(message);}
 function find(list,id){const r=(list||[]).find(r=>r.id===id);if(!r)fail('Không tìm thấy hồ sơ cần xuất trong không gian hiện tại.');return r;}
 function studentRecord(record){
  const fields=['id','type','question','options','points','slot_number','lesson_code','learning_outcome','level'];
  return {title:record.title,grade:record.grade,subject_name:record.subject_name,duration:record.duration,exam_code:record.exam_code,
   questions:record.questions.map(q=>{const out=Object.fromEntries(fields.filter(k=>q[k]!==undefined).map(k=>[k,clone(q[k])]));if(q.type==='YN')out.statements=(q.statements||[]).map(s=>({label:s.label,text:s.text}));return out;})};
 }
 // Logo đầu trang đề cương: lấy từ options.logo (kiểm thử) hoặc tải tệp tĩnh của trang (trình duyệt).
 async function schoolLogo(options){
  if(options.logo instanceof Uint8Array)return options.logo;
  if(options.logo===null||typeof fetch!=='function'||typeof location==='undefined')return null;
  try{const res=await fetch('./assets/logo_asian_banner.png');return res.ok?new Uint8Array(await res.arrayBuffer()):null;}catch{return null;}
 }
 // Mục A của đề cương: danh sách bài theo PPCT, sắp theo thứ tự trong PPCT.
 function revisionLessons(rev,data,matrix){
  if(Array.isArray(rev.lessons)&&rev.lessons.length)return rev.lessons;
  if(Array.isArray(matrix?.lessons)&&matrix.lessons.length)return matrix.lessons;
  const ppct=(data.bank?.ppct?.lessons)||[],codes=[...new Set((rev.questions||[]).map(q=>q.lesson_code).filter(Boolean))];
  const pick=code=>ppct.findIndex(l=>l.lesson_code===code&&(!rev.grade||Number(l.grade)===Number(rev.grade))&&(l.subject_name||'Tin học')===(rev.subject_name||'Tin học'));
  return codes.map(code=>({code,i:pick(code)})).sort((a,b)=>(a.i<0?1e9:a.i)-(b.i<0?1e9:b.i)).map(({code,i})=>{const l=ppct[i]||{};
   const q=(rev.questions||[]).find(x=>x.lesson_code===code)||{};
   return {lesson_code:code,title:l.title||l.lesson_name_source||l.lesson_name||q.lesson_name||code,topic:l.topic||l.topic_source||l.topic_name||q.topic_source||''};});
 }
 function withYear(record,data){
  if(record.school_year)return record;
  const m=record.matrix_snapshot||(data.matrices||[]).find(x=>x.id===record.matrix_id)||(data.exams||[]).map(e=>e.revision_id===record.id&&(e.matrix_snapshot||(data.matrices||[]).find(x=>x.id===e.matrix_id))).find(Boolean);
  return m?.school_year?{...record,school_year:m.school_year}:record;
 }
 async function assertIntegrity(record){
  if(['locked','published'].includes(record.status)&&record.questions&&record.approved_hash&&await workflow.contentHash(record)!==record.approved_hash)
   fail('Nội dung đề đã thay đổi sau khi khóa. Không xuất hồ sơ; hãy kiểm tra và duyệt lại phiên bản mới.');
  if(['locked','published'].includes(record.status)&&record.questions&&record.exam_type&&!record.approved_hash)
   fail('Đề cũ thiếu dấu kiểm chứng lúc khóa. Hãy tạo bản chỉnh sửa và duyệt lại trước khi xuất.');
 }
 function resolveFamilyMembers(record,data){
  const family=record.parent_exam_id||record.id;
  const members=(data.exams||[]).filter(e=>e.id===record.id||e.parent_exam_id===family||e.id===family);
  const variants=members.filter(e=>e.parent_exam_id);
  const picked=variants.length>=2?variants:members;
  return picked.slice().sort((a,b)=>String(a.exam_code||'').localeCompare(String(b.exam_code||''),'vi',{numeric:true}));
 }
 async function createDownload(path,input,options={}){
  const data=clone(input),url=new URL(path,'https://pages.local'),match=/^\/api\/(exams|revisions|matrices)\/([^/]+)\/(export|bundle\.zip|combined-codes\.docx|answer-grid\.docx)$/.exec(url.pathname);
  if(!match)fail('Liên kết tải này chưa được hỗ trợ trên Pages.');
  const [,kind,rawId,action]=match,id=decodeURIComponent(rawId),record=find(data[kind],id),format=url.searchParams.get('format')||'docx';
  const answers=url.searchParams.get('answers')==='1',revision=kind==='revisions',warnings=[];
  if(kind!=='matrices'&&(!Array.isArray(record.questions)||!record.questions.length))fail('Hồ sơ chưa có câu hỏi thực tế; không thể xuất đề trống. Hãy tạo lại theo ma trận đã kiểm định.');
  if(options.subject&&(record.subject_name||'Tin học')!==options.subject)fail('Hồ sơ thuộc môn khác. Hãy chuyển đúng môn trước khi tải.');
  if((answers||action==='bundle.zip'||action==='answer-grid.docx'||url.searchParams.get('target')==='lms')&&options.canViewAnswers===false)fail('Tài khoản này không có quyền tải đáp án.');
  if(format==='pdf')fail('Bản Pages chưa chuyển Word sang PDF. Hãy tải DOCX rồi dùng Microsoft Word xuất PDF theo quy trình của trường.');
  if(url.searchParams.get('target')==='lms')fail('Bản Pages chưa kiểm chứng tệp Word LMS cho đủ các dạng câu. Hãy dùng bản máy chủ để xuất LMS.');
  if(format!=='docx'&&format!=='json')fail('Bản Pages hiện hỗ trợ DOCX và JSON. Định dạng này cần bản máy chủ.');
  if(kind!=='matrices'&&(!Array.isArray(record.questions)||!record.questions.length))fail('Hồ sơ chưa có snapshot câu hỏi để xuất.');
  if(kind==='exams')await assertIntegrity(record);
  const prefix=(revision?'De_cuong_':kind==='matrices'?'Ma_tran_':answers?'Dap_an_':'De_hoc_sinh_')+readable(record);
  if(action==='combined-codes.docx'){
   if(kind!=='exams')fail('Chỉ hỗ trợ gộp mã đề cho hồ sơ đề kiểm tra.');
   const gridMembers=resolveFamilyMembers(record,data).map(e=>withYear(e,data));
   for(const e of gridMembers)await assertIntegrity(e);
   if(typeof exporter.combinedExamsBytes!=='function')fail('Trình xuất chưa hỗ trợ gộp nhiều mã đề.');
   return {bytes:exporter.combinedExamsBytes(gridMembers),mime:DOCX,filename:`Bo_${gridMembers.length}_Ma_De_${readable(record)}.docx`,warnings};
  }
  if(action==='answer-grid.docx'){
   if(kind!=='exams')fail('Chỉ hỗ trợ bảng đáp án tổng hợp cho hồ sơ đề kiểm tra.');
   const gridMembers=resolveFamilyMembers(record,data).map(e=>withYear(e,data));
   for(const e of gridMembers)await assertIntegrity(e);
   if(typeof exporter.answerGridBytes!=='function')fail('Trình xuất chưa hỗ trợ bảng đáp án tổng hợp.');
   return {bytes:exporter.answerGridBytes(gridMembers,{title:record.title,subject_name:record.subject_name,grade:record.grade,exam_type:record.exam_type,school_year:withYear(record,data).school_year}),mime:DOCX,filename:`Bang_dap_an_tong_hop_${readable(record)}.docx`,warnings};
  }
  if(action==='bundle.zip'){
   if(kind!=='exams'||format!=='docx')fail('Gói hồ sơ Pages chỉ hỗ trợ bộ đề Word DOCX.');
   const entries=[],family=record.parent_exam_id||record.id;
   const members=data.exams.filter(e=>e.id===record.id||e.parent_exam_id===family||e.id===family);
   const codeCount=members.reduce((m,e)=>m.set(e.exam_code||e.id,(m.get(e.exam_code||e.id)||0)+1),new Map());
   for(const e of members){await assertIntegrity(e);const raw=e.exam_code||e.id,code=name(raw)+(codeCount.get(raw)>1?'_'+name(e.id):'');
    entries.push({name:'De_hoc_sinh_Ma_'+code+'.docx',data:exporter.documentBytes(withYear(e,data))});
    entries.push({name:'Dap_an_Ma_'+code+'.docx',data:exporter.documentBytes(withYear(e,data),{answers:true})});
   }
   if(members.length>1){
    const gridMembers=resolveFamilyMembers(record,data).map(e=>withYear(e,data));
    if(typeof exporter.combinedExamsBytes==='function'){
     entries.push({name:`Bo_${gridMembers.length}_Ma_De_Gop_In.docx`,data:exporter.combinedExamsBytes(gridMembers)});
    }
    if(typeof exporter.answerGridBytes==='function'){
     entries.push({name:'Bang_dap_an_tong_hop_cac_ma_de.docx',data:exporter.answerGridBytes(gridMembers,{title:record.title,subject_name:record.subject_name,grade:record.grade,exam_type:record.exam_type,school_year:withYear(record,data).school_year})});
    }
   }
   const rev=record.revision_snapshot||data.revisions.find(r=>r.id===record.revision_id);
   if(rev){const scope=record.matrix_snapshot||data.matrices.find(m=>m.id===record.matrix_id),logo=await schoolLogo(options);
    const doc={...withYear(rev,data),school_year:rev.school_year||record.school_year||scope?.school_year,lessons:revisionLessons(rev,data,scope),exam_type:rev.exam_type||record.exam_type};
    entries.push({name:'De_cuong_on_tap.docx',data:exporter.documentBytes(doc,{revision:true,logo})});warnings.push(...exporter.exportWarnings({revision:true,logo}));}
   else warnings.push('Thiếu đề cương liên kết.');
   const matrix=record.matrix_snapshot||data.matrices.find(m=>m.id===record.matrix_id);
   if(matrix)entries.push({name:'Ma_tran_va_dac_ta.docx',data:exporter.matrixBytes(matrix)});else warnings.push('Đề dùng phân bố tự thiết lập, không có hồ sơ ma trận/đặc tả riêng.');
   warnings.push('Chưa kèm PDF chuyển từ Microsoft Word, tệp LMS hoặc bảng đối chiếu mã đề.','Bản xuất kỹ thuật cần giáo viên kiểm bố cục, ngắt trang và đối chiếu mẫu trường trước khi nộp.');
   if(members.some(e=>!['locked','published'].includes(e.status)))warnings.push('Gói có đề BẢN NHÁP chưa được duyệt phát hành.');
   entries.push({name:'Bao_cao_dong_goi_ho_so.txt',data:'GÓI HỒ SƠ WORD — '+members.length+' đề/mã\n'+warnings.join('\n')});
   return {bytes:exporter.zipFiles(entries),mime:'application/zip',filename:'Ho_so_'+name(record.id)+'.zip',warnings};
  }
  if(format==='json'){
   const {lms_results,...document}=record;
   const payload=answers||kind==='matrices'?document:studentRecord(document);
   return {bytes:encode(JSON.stringify(payload,null,2)),mime:'application/json;charset=utf-8',filename:prefix+'.json',warnings};
  }
  let bytes;
  if(kind==='matrices')bytes=exporter.matrixBytes(record);
  else if(revision){
   const logo=await schoolLogo(options),matrix=(data.matrices||[]).find(m=>m.id===record.matrix_id)||(data.exams||[]).map(e=>e.revision_id===record.id&&(e.matrix_snapshot||(data.matrices||[]).find(m=>m.id===e.matrix_id))).find(Boolean);
   warnings.push(...exporter.exportWarnings({revision:true,logo}));
   bytes=exporter.documentBytes({...withYear(record,data),lessons:revisionLessons(record,data,matrix)},{answers,revision,logo});
  }else bytes=exporter.documentBytes(withYear(record,data),{answers});
  return {bytes,mime:DOCX,filename:prefix+'.docx',warnings};
 }
 return {createDownload};
});
