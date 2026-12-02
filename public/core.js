(function(root){
  'use strict';
  const normalize=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLowerCase();
  const jsonHeaders=token=>token?{'Content-Type':'application/json','X-CSRFToken':token}:{'Content-Type':'application/json'};
  const formatStoragePrefix=scope=>'tin_doc_fmt_v2:'+(scope?encodeURIComponent(scope)+':':'');
  function courseLessons(stored,context,grade,subject,samples={}){
    if(context?.curriculum_id){
      if(subject!==context.subject_name)return [];
      return stored.filter(l=>(!grade||Number(l.grade)===Number(grade))&&contextGrades(context).includes(Number(l.grade)));
    }
    const own=stored.filter(l=>(!grade||Number(l.grade)===Number(grade))&&
      (l.subject_name===subject||(!l.subject_name&&subject==='Tin học')));
    return own.length?own:(samples[subject]?.[Number(grade)]||[]);
  }
  function filterQuestions(questions,f={}){
    const needle=normalize(f.search).trim();
    return questions.filter(q=>{
      if(f.grade && String(q.grade)!==String(f.grade))return false;
      if(f.lesson && q.lesson_code!==f.lesson)return false;
      if(f.type && q.type!==f.type)return false;
      if(f.level && q.level!==f.level)return false;
      if(f.competency && q.competency!==f.competency)return false;
      if(f.section){
        const qSec=q.ppct_section||(/^(?:CD|CĐ)\d/i.test(q.lesson_code||'')?'elective_topic':'core');
        if(qSec!==f.section)return false;
      }
      if(f.status==='active' && q.review_status==='archived')return false;
      if(f.status && !['active','all'].includes(f.status) && q.review_status!==f.status)return false;
      return !needle || normalize([q.id,q.question,q.lesson_name,q.learning_outcome,q.competency||'',...(q.options||[])].join(' ')).includes(needle);
    });
  }
  function blueprintSummary(rows){return {count:rows.reduce((n,r)=>n+Number(r.count||0),0),points:Math.round(rows.reduce((n,r)=>n+Number(r.count||0)*Number(r.points_per_question||0),0)*10000)/10000};}
  function sourceTemplateRequired(grade,period){return [8,10].includes(Number(grade))&&['GK1','CK1','GK2','CK2'].includes(period);}
  function templateBlocked(t){return Boolean(t?.unsupported);}
  // Đối chiếu ma trận khi chọn câu: mỗi ô (bài, dạng, mức độ) cần bao nhiêu câu, đã chọn bao nhiêu, ngân hàng còn bao nhiêu câu đã duyệt.
  function matrixCellCoverage(rows,selected,bank,multiplier,ppct){
    const m=Number(multiplier)||1,cells=new Map(),matched=new Set();
    for(const r of rows||[]){
      const key=JSON.stringify([r.lesson_code,r.type,r.level,r.ppct_outcome_id,r.outcomes,r.outcome_mode]);
      if(!cells.has(key))cells.set(key,{...r,need:0});
      cells.get(key).need+=Number(r.count||0)*m;
    }
    const list=[...cells.values()].map(c=>{
      const eligible=cellEligibility(c,selected,ppct).eligible;
      const inside=eligible.filter(q=>!matched.has(q.id)).slice(0,c.need);
      inside.forEach(q=>matched.add(q.id));
      const available=cellEligibility(c,bank,ppct).counts.eligible;
      return {...c,selected:inside.length,available,short:Math.max(0,c.need-inside.length),
        bankShort:Math.max(0,c.need-available)};
    });
    return {cells:list,outside:(selected||[]).length-matched.size,need:list.reduce((n,c)=>n+c.need,0),selected:matched.size};
  }
  function cellMatches(cell,q,ppct,opts){return cellEligibility(cell,[q],ppct,opts).counts.eligible===1;}
  // Chia tổng số câu đề cương cho các ô theo tỉ lệ số câu của ô (phần dư lớn nhất), không vượt số câu ngân hàng có.
    // Chia số câu đề cương cho các ô theo số câu trắc nghiệm (MC) và tự luận (ES) từng bài.
  function distributeCountsByLesson(cells, lessonCounts) {
    const out = {};
    if (!cells || !cells.length || !lessonCounts) return out;
    // Nhóm ô theo (lesson_code, type)
    const groups = {};
    cells.forEach(c => {
      const k = c.lesson_code + '::' + c.type;
      if (!groups[k]) groups[k] = [];
      groups[k].push(c);
    });
    Object.keys(groups).forEach(k => {
      const [lcode, type] = k.split('::');
      const gCells = groups[k];
      const target = Number(lessonCounts[lcode]?.[type] ?? 0);
      if (target > 0) {
        const sub = distributeCounts(gCells, target);
        Object.assign(out, sub);
      } else if (lessonCounts[lcode] && lessonCounts[lcode][type] === 0) {
        gCells.forEach(c => { out[c.key] = 0; });
      }
    });
    return out;
  }

function distributeCounts(cells,total){
    const whole=cells.reduce((n,c)=>n+Number(c.need||0),0),out={};if(!whole||!(total>0))return out;
    const raw=cells.map(c=>({c,v:total*Number(c.need||0)/whole}));raw.forEach(r=>{out[r.c.key]=Math.floor(r.v);});
    let left=total-raw.reduce((n,r)=>n+out[r.c.key],0);
    raw.slice().sort((a,b)=>(b.v-Math.floor(b.v))-(a.v-Math.floor(a.v))).forEach(r=>{if(left>0){out[r.c.key]+=1;left-=1;}});
    cells.forEach(c=>{if(c.available!==undefined)out[c.key]=Math.min(out[c.key],Number(c.available));});
    return out;
  }
  function revisionIds(questions,ids,grade){const selected=new Set(ids);return questions.filter(q=>selected.has(q.id)&&Number(q.grade)===Number(grade)&&q.review_status!=='archived').map(q=>q.id);}
  function escapeHtml(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}

  // Keep this deliberately small grammar aligned with exports._question_text_blocks.
  // HTML, inline Markdown and ordinary pipes are always literal question text.
  function questionTextBlocks(text){
    const lines=String(text??'').split('\n'),blocks=[],plain=[];
    const flush=()=>{if(plain.length){blocks.push(['text',plain.splice(0)]);}};
    const cells=line=>{
      let value=line.trim();if(!value.includes('|'))return null;
      if(value.startsWith('|'))value=value.slice(1);
      if(value.endsWith('|'))value=value.slice(0,-1);
      const row=value.split('|').map(c=>c.trim());return row.length>=2?row:null;
    };
    let i=0;
    while(i<lines.length){
      const line=lines[i];
      if(line.trimStart().startsWith('```')){
        const closing=lines.findIndex((s,j)=>j>i&&s.trim()==='```');
        if(/^\s*```[\p{L}\p{N}_.+-]*\s*$/u.test(line)&&closing>=0){
          flush();blocks.push(['code',lines.slice(i+1,closing)]);i=closing+1;
        }else{
          const stop=closing<0?lines.length:closing+1;
          plain.push(...lines.slice(i,stop));i=stop;
        }
        continue;
      }
      const header=cells(line),separator=i+1<lines.length?cells(lines[i+1]):null;
      if(header&&separator&&header.length===separator.length&&separator.every(c=>/^:?-{3,}:?$/.test(c))){
        let stop=i+2,valid=true;const rows=[header];
        while(stop<lines.length&&lines[stop].includes('|')){
          const row=cells(lines[stop]);if(!row||row.length!==header.length)valid=false;
          rows.push(row);stop++;
        }
        if(valid&&rows.length>1){flush();blocks.push(['table',rows]);}
        else plain.push(...lines.slice(i,stop));
        i=stop;continue;
      }
      plain.push(line);i++;
    }
    flush();return blocks;
  }
  function questionTextHtml(text,{editable=false}={}){
    const blocks=questionTextBlocks(text),rich=blocks.some(([kind])=>kind!=='text');
    const field=editable?' data-edit-field="question"':'';
    if(!rich)return `<span${field} style="white-space:pre-wrap">${escapeHtml(text)}</span>`;
    const cellStyle='border:1px solid #9aa9b7;padding:6px 8px;white-space:pre-wrap;overflow-wrap:anywhere';
    const html=blocks.map(([kind,content])=>{
      if(kind==='code')return `<pre style="white-space:pre-wrap;overflow-wrap:anywhere;tab-size:4;font-family:Consolas,monospace;padding:10px;border:1px solid #d5dde5;background:#f6f8fa"><code>${escapeHtml(content.join('\n'))}</code></pre>`;
      if(kind==='table')return `<table class="question-table" style="width:100%;table-layout:fixed;border-collapse:collapse;white-space:normal;margin:10px 0"><thead><tr>${content[0].map(c=>`<th style="${cellStyle}">${escapeHtml(c)}</th>`).join('')}</tr></thead><tbody>${content.slice(1).map(row=>`<tr>${row.map(c=>`<td style="${cellStyle}">${escapeHtml(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
      return `<div style="white-space:pre-wrap">${escapeHtml(content.join('\n'))}</div>`;
    }).join('');
    return `<div${field} data-question-source-preserved="true" contenteditable="false" style="white-space:normal" title="Sửa nội dung mã và bảng bằng nút Sửa câu hỏi">${html}</div>`;
  }
  function insertQuestionTemplate(text,start,end,kind){
    text=String(text??'');start=Math.max(0,Math.min(text.length,Number(start)||0));end=Math.max(start,Math.min(text.length,Number(end)||start));
    const templates={code:['```python\n    # Viết mã tại đây\n```','    # Viết mã tại đây'],table:['| Đại lượng | Giá trị |\n| --- | --- |\n| Giá trị 1 | Giá trị 2 |','Giá trị 1']};
    const entry=templates[kind];if(!entry)return {text,selectionStart:start,selectionEnd:end};
    // Insert without removing selected question text.
    const before=text.slice(0,start),after=text.slice(start);
    const prefix=before&&!before.endsWith('\n')?'\n':'';
    const suffix=after&&!after.startsWith('\n')?'\n':'';
    const value=prefix+entry[0]+suffix,selectionStart=start+prefix.length+entry[0].indexOf(entry[1]);
    return {text:before+value+after,selectionStart,selectionEnd:selectionStart+entry[1].length};
  }

  // Only form choices belong here; never persist bank records, answers or credentials.
  function examDraftKey(scope){if(!scope||(scope.curriculum&&!scope.workspace))return null;return 'bank_exam_draft_v1:'+JSON.stringify([scope.workspace||'',scope.curriculum||'',scope.subject||'',Boolean(scope.test)]);}
  function cleanExamDraft(value,context={}){
    const v=value&&typeof value==='object'&&!Array.isArray(value)?value:{};
    const number=(x,min,max,fallback)=>typeof x==='number'&&Number.isFinite(x)&&x>=min&&x<=max?x:fallback;
    const text=(x,max=500)=>typeof x==='string'?x.slice(0,max):'';
    const grade=(context.grades||[]).includes(v.grade)?v.grade:(context.grades?.[0]||8);
    const exam_type=['TX','GK1','CK1','GK2','CK2'].includes(v.exam_type)?v.exam_type:'GK1';
    const compatible=r=>Number(r.grade)===grade&&r.exam_type===exam_type;
    const revision=id=>(context.revisions||[]).some(r=>r.id===id&&Number(r.grade)===grade)?id:'';
    const matrix_id=(context.matrices||[]).some(r=>r.id===v.matrix_id&&r.status==='locked'&&compatible(r))?v.matrix_id:'';
    const template_id=!matrix_id&&(context.templates||[]).some(r=>r.id===v.template_id&&compatible(r))?v.template_id:'';
    const lessonCodes=new Set((context.lessons||[]).map(l=>l.lesson_code));
    const validOutcomes=r=>r.outcomes===undefined||(Array.isArray(r.outcomes)&&r.outcomes.every(o=>typeof o==='string'&&(context.lessons||[]).some(l=>l.lesson_code===r.lesson_code&&(l.outcomes||[]).includes(o))));
    const blueprint=(Array.isArray(v.blueprint)?v.blueprint:[]).slice(0,500).filter(r=>r&&lessonCodes.has(r.lesson_code)&&['MC','SHORT','ES'].includes(r.type)&&['Biết','Hiểu','Vận dụng','Vận dụng cao'].includes(r.level)&&Number.isInteger(r.count)&&r.count>0&&r.count<=10000&&number(r.points_per_question,.001,100,null)!==null&&validOutcomes(r)).map(r=>({lesson_code:r.lesson_code,type:r.type,level:r.level,count:r.count,points_per_question:r.points_per_question,...(r.outcomes===undefined?{}:{outcomes:[...new Set(r.outcomes)]})}));
    const set_group_counts={};if(v.set_group_counts&&typeof v.set_group_counts==='object'&&!Array.isArray(v.set_group_counts))Object.entries(v.set_group_counts).slice(0,200).forEach(([k,n])=>{if(k.length<=120&&!['__proto__','constructor','prototype'].includes(k)&&Number.isInteger(n)&&n>=0&&n<=1000)set_group_counts[k]=n;});
    const set_counts={};if(v.set_counts&&typeof v.set_counts==='object'&&!Array.isArray(v.set_counts))Object.entries(v.set_counts).slice(0,500).forEach(([k,n])=>{if(k.length<=500&&!['__proto__','constructor','prototype'].includes(k)&&Number.isInteger(n)&&n>=0&&n<=10000)set_counts[k]=n;});
    return {...(v.prefer_verified===true?{prefer_verified:true}:{}),grade,exam_type,title:text(v.title),duration:number(v.duration,1,240,45),seed:text(v.seed,200)||'2026',revision_id:revision(v.revision_id),matrix_id,template_id,blueprint,similarity_percent:number(v.similarity_percent,90,100,90),similarity_mode:['exact','min','points'].includes(v.similarity_mode)?v.similarity_mode:'points',set_count:Number.isInteger(v.set_count)?number(v.set_count,1,6,2):2,set_rev:revision(v.set_rev)||'auto',set_counts,set_group_counts};
  }
  function saveExamDraft(storage,scope,draft){
    try{
      const key=examDraftKey(scope);if(!key)return false;
      const fields=['grade','exam_type','title','duration','seed','revision_id','matrix_id','template_id','similarity_percent','similarity_mode','set_count','set_rev','set_counts','set_group_counts','prefer_verified'];
      const value=Object.fromEntries(fields.map(k=>[k,draft[k]]));
      value.blueprint=(Array.isArray(draft.blueprint)?draft.blueprint:[]).map(r=>r&&Object.fromEntries(['lesson_code','type','level','count','points_per_question','outcomes'].map(k=>[k,r[k]])));
      value.set_counts=Object.fromEntries(Object.entries(draft.set_counts||{}).slice(0,500).filter(([k,n])=>k.length<=500&&!['__proto__','constructor','prototype'].includes(k)&&Number.isInteger(n)&&n>=0&&n<=10000));
      storage.setItem(key,JSON.stringify(value));return true;
    }catch{return false;}
  }
  function loadExamDraft(storage,scope,context){try{const key=examDraftKey(scope);if(!key)return null;const raw=storage.getItem(key);if(!raw)return null;const value=JSON.parse(raw);return value&&typeof value==='object'&&!Array.isArray(value)?cleanExamDraft(value,context):null;}catch{return null;}}

  const DocFormatter={
    storagePrefix:formatStoragePrefix(typeof document!=='undefined'?document.querySelector('meta[name="workspace-scope"]')?.content:''),
    loadSaved(key){
      if(!key||typeof window==='undefined')return null;
      try{return window.localStorage.getItem(this.storagePrefix+key);}catch{return null;}
    },
    saveHtml(key,html){
      if(!key||typeof window==='undefined')return false;
      try{window.localStorage.setItem(this.storagePrefix+key,html);return true;}catch{return false;}
    },
    clearSaved(key){
      if(!key||typeof window==='undefined')return;
      try{window.localStorage.removeItem(this.storagePrefix+key);}catch{}
    },
    toolbarHtml(key,editing=false){
      const hasSaved=Boolean(this.loadSaved(key));
      return `<div class="fmt-bar" data-fmt-bar>
        <div class="fmt-row">
          <button type="button" class="fmt-toggle ${editing?'primary':''}" data-fmt-cmd="toggle-edit" title="Bật/tắt chế độ nhấp chuột vào văn bản hoặc ô bảng để sửa nội dung và căn chỉnh trực tiếp">
            ${editing?'✏️ Đang bật sửa trực tiếp (Bấm để khóa)':'✏️ Chỉnh sửa nội dung & định dạng'}
          </button>
          ${hasSaved?'<span class="badge approved" data-fmt-saved-badge>Đã lưu bản chỉnh tay</span>':''}
          <div class="fmt-group" ${editing?'':'hidden'} data-fmt-tools>
            <button type="button" data-fmt-exec="bold" title="In đậm (Cmd+B)"><strong>B</strong></button>
            <button type="button" data-fmt-exec="italic" title="In nghiêng (Cmd+I)"><em>I</em></button>
            <button type="button" data-fmt-exec="underline" title="Gạch chân (Cmd+U)"><u>U</u></button>
            <span class="fmt-sep"></span>
            <button type="button" data-fmt-align="left" title="Căn trái ô / đoạn đang chọn">⬅ Trái</button>
            <button type="button" data-fmt-align="center" title="Căn giữa (align center) ô / đoạn đang chọn">↔ Giữa</button>
            <button type="button" data-fmt-align="right" title="Căn phải ô / đoạn đang chọn">➡ Phải</button>
            <button type="button" data-fmt-align="justify" title="Căn đều 2 bên">☰ Đều</button>
            <button type="button" data-fmt-cmd="auto-center-table" title="Chuẩn hóa căn giữa tiêu đề, cột TT/STT và các cột điểm/số lượng trong toàn bộ bảng">⊞ Chuẩn căn giữa bảng</button>
            <span class="fmt-sep"></span>
            <button type="button" data-fmt-valign="top" title="Căn lề trên ô bảng">⬆ Trên</button>
            <button type="button" data-fmt-valign="middle" title="Căn chính giữa ô bảng theo chiều dọc">⇕ Giữa ô</button>
            <button type="button" data-fmt-valign="bottom" title="Căn lề dưới ô bảng">⬇ Dưới</button>
            <span class="fmt-sep"></span>
            <label class="fmt-mini-label">Cỡ chữ
              <select data-fmt-fontsize aria-label="Cỡ chữ">
                <option value="">Mặc định</option>
                <option value="11pt">11pt</option>
                <option value="12pt">12pt</option>
                <option value="13pt">13pt</option>
                <option value="14pt">14pt</option>
                <option value="16pt">16pt</option>
              </select>
            </label>
            <label class="fmt-mini-label">Giãn dòng
              <select data-fmt-lineheight aria-label="Giãn dòng">
                <option value="">Mặc định</option>
                <option value="1.2">1.2</option>
                <option value="1.35">1.35</option>
                <option value="1.5">1.5</option>
                <option value="1.65">1.65</option>
              </select>
            </label>
            <span class="fmt-sep"></span>
            <button type="button" data-fmt-col="-1.5" title="Thu hẹp cột bảng đang đặt con trỏ (-1.5%)">Cột −</button>
            <button type="button" data-fmt-col="1.5" title="Mở rộng cột bảng đang đặt con trỏ (+1.5%)">Cột +</button>
            <button type="button" data-fmt-cmd="row-add" title="Chèn thêm 1 dòng ngay bên dưới ô bảng đang chọn">+ Dòng</button>
            <button type="button" data-fmt-cmd="row-del" title="Xóa dòng bảng đang đặt con trỏ">× Xóa dòng</button>
            <span class="fmt-sep"></span>
            <button type="button" data-fmt-cmd="cell-merge-right" title="Gộp ô đang chọn với ô kế tiếp bên phải (Colspan)">⧉ Gộp ngang</button>
            <button type="button" data-fmt-cmd="cell-merge-down" title="Gộp ô đang chọn với ô bên dưới (Rowspan)">⧈ Gộp dọc</button>
            <button type="button" data-fmt-cmd="cell-split" title="Hủy gộp ô (tách về các ô đơn ban đầu)">⊞ Tách ô</button>
            <label class="fmt-mini-label">Nền ô
              <select data-fmt-bg aria-label="Màu nền ô">
                <option value="">Đổi màu ô…</option>
                <option value="#ffffff">Trắng</option>
                <option value="#eef4fa">Xanh tiêu đề</option>
                <option value="#fff9db">Vàng nhạt</option>
                <option value="#eef8f3">Xanh lá nhạt</option>
              </select>
            </label>
          </div>
          <div class="fmt-actions">
            <button type="button" class="primary" data-fmt-cmd="save" title="Lưu nội dung và định dạng đã chỉnh sửa">💾 Lưu chỉnh sửa</button>
            <button type="button" data-fmt-cmd="export-word" title="Tải tệp Word giữ nguyên định dạng và nội dung đang chỉnh trên màn hình">📄 Xuất Word bản đang chỉnh</button>
            <button type="button" data-fmt-cmd="print" title="Mở cửa sổ In / Lưu PDF đúng theo định dạng đang chỉnh">🖨️ In / PDF</button>
            <button type="button" class="quiet danger" data-fmt-cmd="reset" title="Khôi phục về nội dung và định dạng mặc định ban đầu">↺ Khôi phục gốc</button>
          </div>
        </div>
        <p class="fmt-hint" ${editing?'':'hidden'} data-fmt-hint>Mẹo: Nhấp trực tiếp vào bất kỳ ô bảng, tiêu đề hoặc phương án nào để sửa chữ. Bấm <strong>⧉ Gộp ngang</strong> hoặc <strong>⧈ Gộp dọc</strong> để gộp các ô lại với nhau (hoặc <strong>⊞ Tách ô</strong> để hủy gộp). Dùng các nút căn giữa (↔ Giữa), chỉnh độ rộng cột (Cột − / Cột +), cỡ chữ hoặc thêm/xóa dòng theo ý muốn.</p>
      </div>`;
    },
    attach(hostEl,sheetSelector,opts={}){
      if(!hostEl||typeof document==='undefined')return;
      const sheet=hostEl.querySelector(sheetSelector);if(!sheet)return;
      const key=opts.storageKey||'';
      const originalHtml=sheet.innerHTML;
      const saved=this.loadSaved(key);
      if(saved&&!opts.skipRestore){
        sheet.innerHTML=saved;
      }
      let activeCell=null,activeBlock=null,isEditing=Boolean(opts.startEditing),sourceFocused=false;
      const sourceSelector='[data-question-source-preserved="true"]';
      const inSource=element=>Boolean((element?.nodeType===3?element.parentElement:element)?.closest?.(sourceSelector));
      const containsSource=element=>inSource(element)||Boolean(element?.querySelector?.(sourceSelector));
      const protectedSelection=()=>{
        if(sourceFocused)return true;
        const selection=window.getSelection?.();
        if(inSource(selection?.anchorNode)||inSource(selection?.focusNode))return true;
        if(selection?.rangeCount&&!selection.isCollapsed){
          const range=selection.getRangeAt(0);
          return [...sheet.querySelectorAll(sourceSelector)].some(block=>range.intersectsNode(block));
        }
        return false;
      };
      const clearActiveSource=target=>{
        sourceFocused=inSource(target);
        if(!sourceFocused)return false;
        activeCell=null;activeBlock=null;
        sheet.querySelectorAll('.fmt-active-cell').forEach(x=>x.classList.remove('fmt-active-cell'));
        return true;
      };
      const explainSourceLock=()=>opts.notify?.('Sửa câu có mã hoặc bảng bằng nút “Sửa câu hỏi”.',true);
      const syncEditState=()=>{
        sheet.contentEditable=isEditing?'true':'false';
        sheet.classList.toggle('fmt-editable',isEditing);
        const toggleBtn=hostEl.querySelector('[data-fmt-cmd="toggle-edit"]');
        if(toggleBtn){
          toggleBtn.classList.toggle('primary',isEditing);
          toggleBtn.innerHTML=isEditing?'✏️ Đang bật sửa trực tiếp (Bấm để khóa)':'✏️ Chỉnh sửa nội dung & định dạng';
        }
        const tools=hostEl.querySelector('[data-fmt-tools]'),hint=hostEl.querySelector('[data-fmt-hint]');
        if(tools)tools.hidden=!isEditing;
        if(hint)hint.hidden=!isEditing;
      };
      syncEditState();

      sheet.addEventListener('focusin',ev=>{
        if(clearActiveSource(ev.target))return;
        const cell=ev.target.closest?.('td,th');if(cell&&sheet.contains(cell))activeCell=cell;
        const blk=ev.target.closest?.('td,th,p,h1,h2,h3,h4,h5,li,article');if(blk&&sheet.contains(blk))activeBlock=blk;
      });
      sheet.addEventListener('click',ev=>{
        if(clearActiveSource(ev.target))return;
        const cell=ev.target.closest?.('td,th');
        if(cell&&sheet.contains(cell)){
          sheet.querySelectorAll('.fmt-active-cell').forEach(x=>x.classList.remove('fmt-active-cell'));
          activeCell=cell;cell.classList.add('fmt-active-cell');
        }
        const blk=ev.target.closest?.('td,th,p,h1,h2,h3,h4,h5,li,article');
        if(blk&&sheet.contains(blk))activeBlock=blk;
      });

      const getTargetElements=()=>{
        const sel=window.getSelection?.();
        const found=new Set();
        if(sel&&sel.rangeCount>0&&!sel.isCollapsed){
          const range=sel.getRangeAt(0);
          sheet.querySelectorAll('td,th,p,h1,h2,h3,h4,h5,li').forEach(el=>{
            if(range.intersectsNode(el))found.add(el);
          });
        }
        if(!found.size){
          if(activeCell&&sheet.contains(activeCell))found.add(activeCell);
          else if(activeBlock&&sheet.contains(activeBlock))found.add(activeBlock);
        }
        return [...found].filter(el=>!containsSource(el));
      };

      const findColumnIndex=cell=>{
        const tr=cell.parentElement,table=cell.closest('table');
        if(!tr||!table)return -1;
        const occupied={};
        const rows=[...table.querySelectorAll('tr')];
        for(let ri=0;ri<rows.length;ri++){
          let ci=0;
          for(const c of rows[ri].children){
            while(occupied[`${ri}:${ci}`])ci++;
            if(c===cell)return ci;
            const span=Number(c.getAttribute('colspan')||1),rspan=Number(c.getAttribute('rowspan')||1);
            for(let dr=0;dr<rspan;dr++)for(let dc=0;dc<span;dc++)occupied[`${ri+dr}:${ci+dc}`]=true;
            ci+=span;
          }
        }
        return -1;
      };

      const bar=hostEl.querySelector('[data-fmt-bar]');
      if(!bar)return;
      bar.addEventListener('click',async ev=>{
        const command=ev.target.closest('[data-fmt-cmd]')?.dataset.fmtCmd;
        const mutatesSource=['[data-fmt-exec]','[data-fmt-align]','[data-fmt-valign]','[data-fmt-col]'].some(selector=>ev.target.closest(selector))||['row-add','row-del','auto-center-table','cell-merge-right','cell-merge-down','cell-split'].includes(command);
        if(mutatesSource&&protectedSelection()){ev.preventDefault();explainSourceLock();return;}
        const execBtn=ev.target.closest('[data-fmt-exec]');
        if(execBtn){
          ev.preventDefault();
          if(!isEditing){isEditing=true;syncEditState();}
          document.execCommand(execBtn.dataset.fmtExec,false,null);
          return;
        }
        const alignBtn=ev.target.closest('[data-fmt-align]');
        if(alignBtn){
          ev.preventDefault();
          if(!isEditing){isEditing=true;syncEditState();}
          const align=alignBtn.dataset.fmtAlign;
          const targets=getTargetElements();
          if(!targets.length){opts.notify?.('Hãy nhấp vào một ô bảng hoặc đoạn văn bản cần căn chỉnh.',true);return;}
          targets.forEach(el=>{
            el.setAttribute('align',align);
            el.style.textAlign=align;
            el.classList.remove('mx-center','mx-left');
            if(align==='center')el.classList.add('mx-center');
            else if(align==='left')el.classList.add('mx-left');
          });
          return;
        }
        const valignBtn=ev.target.closest('[data-fmt-valign]');
        if(valignBtn){
          ev.preventDefault();
          const v=valignBtn.dataset.fmtValign;
          const cells=getTargetElements().map(x=>x.closest('td,th')).filter(Boolean);
          const list=cells.length?cells:(activeCell?[activeCell]:[]);
          if(!list.length){opts.notify?.('Hãy nhấp vào một ô trong bảng để căn lề dọc.',true);return;}
          list.forEach(c=>{c.style.verticalAlign=v;c.style.setProperty('vertical-align',v,'important');});
          return;
        }
        const colBtn=ev.target.closest('[data-fmt-col]');
        if(colBtn){
          ev.preventDefault();
          if(!activeCell||!sheet.contains(activeCell)){opts.notify?.('Hãy nhấp vào một ô trong cột cần chỉnh độ rộng.',true);return;}
          if(inSource(activeCell)){explainSourceLock();return;}
          const table=activeCell.closest('table');if(!table)return;
          const ci=findColumnIndex(activeCell);if(ci<0)return;
          const cols=[...table.querySelectorAll('colgroup col')];
          if(!cols[ci]){opts.notify?.('Bảng này chưa có cấu hình cột.',true);return;}
          const delta=Number(colBtn.dataset.fmtCol||0);
          const cur=parseFloat(cols[ci].style.width)||10;
          const next=Math.max(2.5,Math.min(70,cur+delta));
          cols[ci].style.width=next.toFixed(2)+'%';
          return;
        }
        const cmdBtn=ev.target.closest('[data-fmt-cmd]');
        if(!cmdBtn)return;
        ev.preventDefault();
        const cmd=cmdBtn.dataset.fmtCmd;
        if(cmd==='toggle-edit'){
          isEditing=!isEditing;syncEditState();
          if(isEditing)sheet.focus();
          return;
        }
        if(cmd==='auto-center-table'){
          opts.onAutoFormat?.(sheet);
          [...sheet.querySelectorAll('th')].filter(th=>!inSource(th)).forEach(th=>{th.setAttribute('align','center');th.style.textAlign='center';th.classList.add('mx-center');});
          sheet.querySelectorAll(':scope > p, .doc-sheet-head, .doc-sheet-head h3, .doc-sheet-head p').forEach(p=>{p.setAttribute('align','center');p.style.textAlign='center';});
          opts.notify?.('Đã chuẩn hóa căn giữa tiêu đề và các cột dữ liệu trong bảng.');
          return;
        }
        if(cmd==='row-add'){
          if(!activeCell||!sheet.contains(activeCell)){opts.notify?.('Hãy nhấp vào một ô trong bảng để thêm dòng bên dưới.',true);return;}
          if(inSource(activeCell)){explainSourceLock();return;}
          const tr=activeCell.closest('tr');if(!tr)return;
          const clone=tr.cloneNode(true);
          clone.querySelectorAll('td,th').forEach(c=>{c.removeAttribute('rowspan');c.innerHTML='&nbsp;';c.classList.remove('fmt-active-cell');});
          tr.parentElement.insertBefore(clone,tr.nextSibling);
          return;
        }
        if(cmd==='row-del'){
          if(!activeCell||!sheet.contains(activeCell)){opts.notify?.('Hãy nhấp vào một ô trong dòng cần xóa.',true);return;}
          if(inSource(activeCell)){explainSourceLock();return;}
          const tr=activeCell.closest('tr');if(!tr)return;
          tr.remove();activeCell=null;
          return;
        }
        if(cmd==='cell-merge-right'){
          if(!activeCell||!sheet.contains(activeCell)){opts.notify?.('Hãy nhấp vào ô cần gộp.',true);return;}
          if(inSource(activeCell)){explainSourceLock();return;}
          const next=activeCell.nextElementSibling;
          if(!next){opts.notify?.('Không có ô bên phải liền kề để gộp.',true);return;}
          const nextText=next.innerHTML.trim();
          if(nextText && nextText!=='&nbsp;' && nextText!=='—'){
            activeCell.innerHTML += (activeCell.innerHTML.trim() ? '<br>' : '') + nextText;
          }
          const span=Number(activeCell.getAttribute('colspan')||1)+Number(next.getAttribute('colspan')||1);
          activeCell.setAttribute('colspan',span);
          next.remove();
          opts.notify?.('Đã gộp ô sang phải (colspan=' + span + ').');
          return;
        }
        if(cmd==='cell-merge-down'){
          if(!activeCell||!sheet.contains(activeCell)){opts.notify?.('Hãy nhấp vào ô cần gộp.',true);return;}
          if(inSource(activeCell)){explainSourceLock();return;}
          const tr=activeCell.closest('tr');
          const table=activeCell.closest('table');
          if(!tr||!table){opts.notify?.('Không tìm thấy bảng.',true);return;}
          const rows=[...table.querySelectorAll('tr')];
          const ri=rows.indexOf(tr);
          const rspan=Number(activeCell.getAttribute('rowspan')||1);
          const targetRowIdx=ri+rspan;
          if(targetRowIdx>=rows.length){opts.notify?.('Ô đã ở hàng cuối cùng của bảng, không thể gộp xuống.',true);return;}

          const targetCol=findColumnIndex(activeCell);
          if(targetCol<0){opts.notify?.('Không xác định được vị trí cột.',true);return;}

          const occupied={};
          let below=null;
          for(let r=0;r<=targetRowIdx;r++){
            let c=0;
            for(const cellEl of rows[r].children){
              while(occupied[`${r}:${c}`])c++;
              if(r===targetRowIdx&&c===targetCol){below=cellEl;break;}
              const sp=Number(cellEl.getAttribute('colspan')||1);
              const rsp=Number(cellEl.getAttribute('rowspan')||1);
              for(let dr=0;dr<rsp;dr++)for(let dc=0;dc<sp;dc++)occupied[`${r+dr}:${c+dc}`]=true;
              c+=sp;
            }
            if(below)break;
          }
          if(!below){opts.notify?.('Không tìm thấy ô bên dưới tương ứng để gộp.',true);return;}
          const belowText=below.innerHTML.trim();
          if(belowText && belowText!=='&nbsp;' && belowText!=='—'){
            activeCell.innerHTML += (activeCell.innerHTML.trim() ? '<br>' : '') + belowText;
          }
          const newRspan=rspan+Number(below.getAttribute('rowspan')||1);
          activeCell.setAttribute('rowspan',newRspan);
          below.remove();
          opts.notify?.('Đã gộp ô xuống dưới (rowspan=' + newRspan + ').');
          return;
        }
        if(cmd==='cell-split'){
          if(!activeCell||!sheet.contains(activeCell)){opts.notify?.('Hãy nhấp vào ô cần tách.',true);return;}
          if(inSource(activeCell)){explainSourceLock();return;}
          const cspan=Number(activeCell.getAttribute('colspan')||1);
          const rspan=Number(activeCell.getAttribute('rowspan')||1);
          if(cspan<=1&&rspan<=1){opts.notify?.('Ô này chưa được gộp (colspan=1, rowspan=1).',true);return;}
          activeCell.removeAttribute('colspan');
          activeCell.removeAttribute('rowspan');
          for(let i=1;i<cspan;i++){
            const td=document.createElement(activeCell.tagName);
            td.innerHTML='&nbsp;';
            td.className=activeCell.className;
            activeCell.parentElement.insertBefore(td,activeCell.nextSibling);
          }
          if(rspan>1){
            const table=activeCell.closest('table');
            const tr=activeCell.closest('tr');
            const rows=[...table.querySelectorAll('tr')];
            const ri=rows.indexOf(tr);
            for(let r=1;r<rspan;r++){
              const targetTr=rows[ri+r];
              if(targetTr){
                for(let i=0;i<cspan;i++){
                  const td=document.createElement(activeCell.tagName);
                  td.innerHTML='&nbsp;';
                  td.className=activeCell.className;
                  targetTr.appendChild(td);
                }
              }
            }
          }
          opts.notify?.('Đã tách ô về ô đơn.');
          return;
        }
        if(cmd==='save'){
          sheet.querySelectorAll('.fmt-active-cell').forEach(x=>x.classList.remove('fmt-active-cell'));
          if(opts.onSave&&await opts.onSave(sheet)===false)return;
          this.saveHtml(key,sheet.innerHTML);
          if(!opts.onSave)opts.notify?.('Đã lưu nội dung và định dạng chỉnh sửa của bản xem này.');
          return;
        }
        if(cmd==='reset'){
          this.clearSaved(key);
          sheet.innerHTML=originalHtml;
          opts.onAutoFormat?.(sheet);
          opts.notify?.('Đã khôi phục về nội dung và định dạng mặc định.');
          return;
        }
        if(cmd==='print'){
          this.printSheet(sheet,opts.title||'Tài liệu',opts.landscape!==false);
          return;
        }
        if(cmd==='export-word'){
          this.exportWordSheet(sheet,opts.filename||'tai_lieu_chinh_sua.doc',opts.title||'Tài liệu',opts.landscape!==false);
          return;
        }
      });

      bar.addEventListener('change',ev=>{
        if(protectedSelection()){explainSourceLock();return;}
        const fs=ev.target.closest('[data-fmt-fontsize]');
        if(fs&&fs.value){
          const targets=getTargetElements();
          if(targets.length)targets.forEach(el=>el.style.fontSize=fs.value);
          else{sheet.style.fontSize=fs.value;[...sheet.querySelectorAll('td,th')].filter(c=>!inSource(c)).forEach(c=>c.style.fontSize=fs.value);}
          fs.value='';return;
        }
        const lh=ev.target.closest('[data-fmt-lineheight]');
        if(lh&&lh.value){
          const targets=getTargetElements();
          if(targets.length)targets.forEach(el=>el.style.lineHeight=lh.value);
          else{sheet.style.lineHeight=lh.value;[...sheet.querySelectorAll('td,th,p')].filter(c=>!containsSource(c)).forEach(c=>c.style.lineHeight=lh.value);}
          lh.value='';return;
        }
        const bg=ev.target.closest('[data-fmt-bg]');
        if(bg&&bg.value){
          const cells=getTargetElements().map(x=>x.closest('td,th')).filter(Boolean);
          const list=cells.length?cells:(activeCell?[activeCell]:[]);
          list.forEach(c=>c.style.backgroundColor=bg.value);
          bg.value='';
        }
      });
    },
    buildStandaloneHtml(sheet,title='Tài liệu',landscape=true){
      const clone=sheet.cloneNode(true);
      clone.querySelectorAll('.fmt-active-cell').forEach(x=>x.classList.remove('fmt-active-cell'));
      const pageRule=landscape?'size:A4 landscape;margin:1.0cm 1.5cm':'size:A4 portrait;margin:1.5cm 2cm';
      const wordSectionRule=landscape
        ?'size:29.7cm 21.0cm;mso-page-orientation:landscape;margin:1.0cm 1.5cm'
        :'size:21.0cm 29.7cm;mso-page-orientation:portrait;margin:1.5cm 2.0cm';
      const css=`
        body{font-family:"Times New Roman",Times,serif;color:#000;margin:20px auto;max-width:${landscape?'1400px':'960px'};line-height:1.45;font-size:12pt}
        p.mx-doc-heading,.doc-sheet-head h3,h1,h2,h3{text-align:center;font-weight:700;margin:10px 0 4px}
        p.mx-doc-subhead,.doc-sheet-head p{text-align:center;margin:2px 0 10px}
        .doc-sheet-head{text-align:center;border-bottom:1px solid #333;padding-bottom:12px;margin-bottom:16px}
        table{border-collapse:collapse;width:100%;table-layout:fixed;margin:10px auto 22px}
        td,th{border:1px solid #333;padding:6px 8px;overflow-wrap:anywhere;vertical-align:middle;font-size:11pt;line-height:1.4}
        th,td.mx-center,[align="center"]{text-align:center}
        td.mx-left,[align="left"]{text-align:left}
        td.mx-req-cell{text-align:left;vertical-align:top;line-height:1.5}
        .doc-question{margin-bottom:10px}
        .doc-options{display:grid;grid-template-columns:repeat(2,1fr);gap:4px 16px;padding-left:10px}
        .answer-grid{display:grid;grid-template-columns:repeat(8,1fr);gap:6px;margin-bottom:14px}
        .answer-cell{border:1px solid #333;padding:6px;text-align:center}
        thead{display:table-header-group}
        @page{${pageRule}}
        @page WordSection1{${wordSectionRule}}
        div.WordSection1{page:WordSection1}
        @media print{body{margin:0;max-width:none}tr{break-inside:avoid}}
      `;
      const wordXml='<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom><w:DoNotOptimizeForBrowser/></w:WordDocument></xml><![endif]-->';
      return `<!doctype html><html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40" lang="vi"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>${wordXml}<style>${css}</style></head><body><div class="WordSection1">${clone.innerHTML}</div></body></html>`;
    },
    printSheet(sheet,title,landscape=true){
      const html=this.buildStandaloneHtml(sheet,title,landscape);
      const win=window.open('','_blank');
      if(!win)return;
      win.document.open();win.document.write(html);win.document.close();
      win.focus();setTimeout(()=>win.print(),250);
    },
    exportWordSheet(sheet,filename,title,landscape=true){
      const html=this.buildStandaloneHtml(sheet,title,landscape);
      const blob=new Blob(['\ufeff',html],{type:'application/msword;charset=utf-8'});
      const url=URL.createObjectURL(blob);
      const a=document.createElement('a');
      a.href=url;a.download=filename.endsWith('.doc')||filename.endsWith('.docx')?filename:(filename+'.doc');
      document.body.appendChild(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),2000);
    }
  };

  function scopedUrl(path, curriculum){
    if(!curriculum||!path.startsWith('/api/'))return path;
    const url=new URL(path,'http://local.invalid');
    url.searchParams.set('curriculum',curriculum);
    return url.pathname+url.search+url.hash;
  }
  function contextGrades(context={}){
    const grades=context.allowed_grades;
    return Array.isArray(grades)&&grades.length?grades.filter(g=>Number.isInteger(g)&&g>=1&&g<=12):[6,7,8,9,10,11,12];
  }
function syncEditedQuestionsFromSheet(sheet,record){
 const changed=[];
 if(!sheet||!record?.questions)return changed;
 sheet.querySelectorAll('[data-edit-qid]').forEach((art,qIndex)=>{
  const qid=art.dataset.editQid;
  const recQ=(record.questions||[]).find(x=>x.id===qid)||record.questions[qIndex];
  const qEl=art.querySelector('[data-edit-field="question"]');
  // A rendered table/code block has no faithful textContent round trip. Preserve
  // record source even when restoring an older saved formatter view.
  const preserveSource=qEl?.dataset?.questionSourcePreserved==='true'||questionTextBlocks(recQ?.question).some(([kind])=>kind!=='text');
  const newQText=qEl&&!preserveSource?qEl.textContent.trim():null;
  let dirty=false;
  const applyTo=target=>{
   if(!target)return;
   if(newQText&&newQText!==target.question){target.question=newQText;dirty=true;}
   if(target.type==='MC'&&Array.isArray(target.options)){
    art.querySelectorAll('[data-edit-opt]').forEach(optEl=>{
     const idx=Number(optEl.dataset.editOpt);
     const txt=optEl.textContent.trim();
     if(Number.isInteger(idx)&&txt&&txt!==target.options[idx]){target.options[idx]=txt;dirty=true;}
    });
    art.querySelectorAll('[data-edit-exp]').forEach(expEl=>{
     const idx=Number(expEl.dataset.editExp);
     const txt=expEl.textContent.trim();
     if(Number.isInteger(idx)&&Array.isArray(target.option_explanations)&&txt&&txt!==target.option_explanations[idx]){target.option_explanations[idx]=txt;dirty=true;}
    });
   }
   if(target.type==='YN'&&Array.isArray(target.statements)){
    art.querySelectorAll('[data-edit-stmt]').forEach(stEl=>{
     const idx=Number(stEl.dataset.editStmt);
     const txt=stEl.textContent.trim();
     if(Number.isInteger(idx)&&target.statements[idx]&&txt&&txt!==target.statements[idx].text){target.statements[idx].text=txt;dirty=true;}
    });
   }
   if(target.type==='ES'&&Array.isArray(target.rubric)){
    art.querySelectorAll('[data-edit-rubric]').forEach(rubEl=>{
     const idx=Number(rubEl.dataset.editRubric);
     const txt=rubEl.textContent.trim();
     if(Number.isInteger(idx)&&target.rubric[idx]&&txt&&txt!==target.rubric[idx].criterion){target.rubric[idx].criterion=txt;dirty=true;}
    });
   }
  };
  applyTo(recQ);
  if(dirty&&recQ)changed.push(recQ);
 });
 return changed;
}
  // Giải thích đủ 4 phương án; ô "Lời giải" của giáo viên ghi vào phương án đúng.
  function mcExplanations(existing,correctIndex,text){
    const out=[0,1,2,3].map(i=>String((Array.isArray(existing)&&existing[i])||''));
    if(String(text||'').trim()&&correctIndex>=0&&correctIndex<4)out[correctIndex]=String(text).trim();
    return out;
  }
  // Đáp án câu trả lời ngắn theo tên trường chuẩn short_answer (đọc được tên cũ).
  function shortAnswerOf(q){
    for(const k of ['short_answer','correct_answer','answer']){const v=q&&q[k];if(v!==undefined&&v!==null&&String(v).trim())return String(v).trim();}
    return '';
  }
  // B1: hàng đợi duyệt câu hỏi. "content_checked" là tên cũ của "chờ duyệt".
  const COGNITIVE_LEVELS=['Biết','Hiểu','Vận dụng','Vận dụng cao'];
  function levelAfterTypeChange(level,kind){return kind==='ES'&&level!=='Vận dụng cao'?'Vận dụng':level;}
  function cognitiveLevels(){return COGNITIVE_LEVELS.slice();}
  function levelOptions(value){return COGNITIVE_LEVELS.map(level=>`<option value="${escapeHtml(level)}"${level===value?' selected':''}>${escapeHtml(level)}</option>`).join('');}
  const LEVEL_ORDER=Object.fromEntries(COGNITIVE_LEVELS.map((level,index)=>[level,index]));
  function reviewStatusOf(q){const s=(q&&q.review_status)||'draft';return s==='content_checked'?'pending_review':s;}
  function reviewQueue(questions,f){
    f=f||{};const status=f.status||'pending_review';
    return (questions||[]).filter(q=>{
      const s=reviewStatusOf(q);
      if(s==='archived')return false;
      if(status==='unapproved'&&s==='approved')return false;
      if(!['all','unapproved'].includes(status)&&s!==status)return false;
      if(f.grade&&String(q.grade)!==String(f.grade))return false;
      if(f.lesson&&q.lesson_code!==f.lesson)return false;
      if(f.level&&q.level!==f.level)return false;
      if(f.type&&q.type!==f.type)return false;
      if(f.section){const qSec=q.ppct_section||(/^(?:CD|CĐ)\d/i.test(q.lesson_code||'')?'elective_topic':'core');if(qSec!==f.section)return false;}
      if(f.origin&&(q.origin||'teacher')!==f.origin)return false;
      if(f.outcome_id){
        const normalized=value=>String(value||'').normalize('NFC').trim().toLowerCase().replace(/\s+/g,' ');
        if(q.learning_outcome_id ? q.learning_outcome_id!==f.outcome_id :
          !f.outcome||normalized(q.learning_outcome)!==normalized(f.outcome))return false;
      }else if(f.outcome&&q.learning_outcome!==f.outcome)return false;
      return true;
    }).sort((a,b)=>(a.grade-b.grade)||String(a.lesson_code).localeCompare(String(b.lesson_code),'vi',{numeric:true})||
      ((LEVEL_ORDER[a.level]??9)-(LEVEL_ORDER[b.level]??9))||String(a.id).localeCompare(String(b.id)));
  }
  // B9: bộ lọc màn hình duyệt cho đúng một ô ma trận
  function reviewFiltersForCell(c){return {status:'pending_review',grade:String(c.grade),lesson:c.lesson_code,type:c.kind,level:c.level,origin:'',outcome:c.outcome};}
  function reviewKeyAction(key){return {a:'approve',r:'return',j:'next',k:'prev',e:'edit'}[String(key||'').toLowerCase()]||null;}
  function stepIndex(i,delta,length){if(!length)return 0;return Math.min(length-1,Math.max(0,i+delta));}
  function checklistMissing(checklist,items){return (items||[]).map(x=>x.key).filter(k=>!(checklist&&checklist[k]===true));}
  function reviewProgress(questions){
    const out={draft:0,pending_review:0,needs_review:0,approved:0,total:0};
    (questions||[]).forEach(q=>{const s=reviewStatusOf(q);if(s==='archived')return;if(s in out)out[s]++;out.total++;});
    return out;
  }
  // B2: vòng đời đề kiểm tra
  function examStatusOf(e){const s=(e&&e.status)||'drafting';return ['drafting','pending_approval','locked','published'].includes(s)?s:'drafting';}
  function examActions(e){return {drafting:['submit'],pending_approval:['approve','return'],locked:['publish','new_revision'],published:['new_revision']}[examStatusOf(e)];}
  function examEditable(e){return !['locked','published'].includes(examStatusOf(e));}
  // B8: số thứ tự bài KTTX tiếp theo trong cùng khối, học kì, lớp
  function nextKttxNumber(acts,grade,semester,className){return 1+Math.max(0,...(acts||[]).filter(a=>a.grade===grade&&a.semester===semester&&(a.class_name||'')===(className||'')).map(a=>a.k));}
  function convertKttxScoreTo10(score,maxScore=10){
    const s=Number(String(score??'').replace(',','.'));
    const m=Number(String(maxScore??'10').replace(',','.'));
    if(!Number.isFinite(m)||m<=0)throw new Error('Thang điểm tối đa phải lớn hơn 0.');
    if(!Number.isFinite(s)||s<0||s>m)throw new Error('Điểm phải từ 0 đến thang điểm tối đa.');
    return Math.round((s*10)/m);
  }
  // Hướng dẫn theo màn hình đang mở (giáo viên yêu cầu 28/10/2026): mỗi màn hình có mục đích, các bước và lưu ý riêng.
  const SCREEN_GUIDES={
    overview:{title:'Hồ sơ kiểm tra',purpose:'Xem mỗi kỳ kiểm tra định kì đã đủ sáu thành phần hồ sơ chưa và đi thẳng tới việc cần làm tiếp theo.',
      steps:['Mỗi dòng là một kỳ (Giữa, Cuối học kì I, II). Sáu cột: Ma trận, Đặc tả, Đề cương, Đề và mã đề, Duyệt và khóa, Phát hành.',
        'Dấu tích đỏ là đã xong; vòng tím nửa đậm là đang làm; vòng đỏ có dấu chấm than là cần sửa; vòng nét đứt là chưa làm.',
        'Bấm nút ở cột "Việc tiếp theo" để mở đúng bước của kỳ đó; thanh 6 bước ở đầu các màn hình Ma trận, Đề cương, Đề cho biết đang ở bước nào.',
        'Mở "Sức khỏe ngân hàng", chọn ma trận rồi xem số câu cần, đã duyệt, chưa duyệt và còn thiếu. Bấm "Duyệt" hoặc "Soạn câu" ở dòng cần bổ sung.',
        '"Cần xử lí trước khi duyệt" liệt kê lỗi kiểm định của các đề chưa khóa. Bấm "Mở đề" để sửa.'],
      tips:['Đề chính thức chỉ dùng câu ở trạng thái "Đã duyệt".','Chọn khối ở thanh bên trái; chọn "Tất cả khối" để xem hồ sơ mọi khối.']},
    bank:{title:'Ngân hàng câu hỏi',purpose:'Tìm, soạn, sửa và nhập câu hỏi (MC, Đúng/Sai, Trả lời ngắn, Tự luận) theo bài học và YCCĐ trong PPCT.',
      steps:['Lọc theo khối, bài học, dạng câu, mức độ, trạng thái hoặc gõ vào ô tìm kiếm (mã câu, nội dung, phương án, YCCĐ).',
        'Bấm "+ Thêm câu hỏi": chọn khối, bài, YCCĐ, mức độ, dạng câu rồi nhập nội dung và đáp án. MC cần đủ 4 phương án kèm giải thích; Đúng/Sai cần đủ 4 ý a–d; Trả lời ngắn cần đáp án; Tự luận cần 4 tiêu chí chấm, tổng 1 điểm.',
        'Bấm "Sửa" trên một câu để chỉnh. Sửa nội dung, đáp án, YCCĐ hoặc mức độ của câu đã duyệt sẽ đưa câu về "Cần sửa lại" và phải duyệt lại.',
        'Tích chọn nhiều câu rồi dùng "Thao tác hàng loạt": "Gửi duyệt", "📤 Xuất Word LMS", "Tạo đề cương từ lựa chọn" hoặc "Xóa câu đã chọn".',
        '"Nhập câu hỏi (Excel / JSON / Markdown)" để nạp câu mẫu hoặc câu tự biên soạn. "Xuất JSON" tải danh sách câu hỏi.',
        'Mở "Nhóm câu theo Bài × Mức độ × Dạng" để xem số câu từng nhóm. Muốn gom nhóm riêng: tích chọn các câu cùng bài, mức độ, dạng rồi bấm "Gom câu đã chọn thành nhóm"; khi lập đề cương có thể đặt số câu bốc ngẫu nhiên từ nhóm.'],
      tips:['Câu mới và câu do AI tạo luôn ở trạng thái nháp, không tự lên "Đã duyệt".',
        'Ứng dụng cảnh báo khi câu trùng nguyên văn với câu đã có.']},
    review:{title:'Duyệt câu hỏi',purpose:'Kiểm định từng câu theo phiếu 7 mục trước khi câu được dùng trong đề chính thức.',
      steps:['Chọn bộ lọc trạng thái, khối, bài, dạng và mức độ. Với câu mới soạn, chọn "Bản nháp", mở câu rồi bấm "Gửi duyệt".',
        'Chuyển bộ lọc sang "Chờ duyệt". Đọc toàn văn câu, đáp án, giải thích hoặc hướng dẫn chấm và YCCĐ.',
        'Tích đủ 7 mục của phiếu kiểm định rồi bấm "Duyệt (A)".',
        'Nếu chưa đạt: nhập lý do (bắt buộc) rồi bấm "Trả lại (R)". Câu đã duyệt mà phát hiện sai: nhập lý do rồi "Thu hồi duyệt, trả lại (R)".',
        'Dùng "Sau (J) ›" và "‹ Trước (K)" để chuyển câu; "Sửa (E)" để mở trình sửa câu.'],
      tips:['Phím tắt: A duyệt, R trả lại, J câu sau, K câu trước, E sửa.',
        'Dùng phiếu kiểm định để duyệt nội dung từng câu. Thao tác duyệt nhanh áp dụng cho danh sách đang lọc và tự kiểm tra điều kiện kỹ thuật.']},
    ppct:{title:'Phân phối chương trình',purpose:'Quản lí danh mục bài học và YCCĐ của từng khối — nguồn chuẩn cho câu hỏi, đề cương và ma trận.',
      steps:['Chọn khối lớp để xem danh sách bài, số tiết, tuần và YCCĐ.',
        'Để nhập PPCT, chọn tệp Word KHDH Phụ lục 1, Excel/CSV, JSON hoặc Markdown rồi bấm "Đọc và đối chiếu". Đọc bảng đối chiếu bài mới, bài thay đổi và xung đột trước khi xác nhận nhập. Nhập nhầm thì bấm "Hoàn tác lần nhập vừa rồi".',
        'Tệp "Tiết theo PPCT" của tổ (một dòng một tiết, không có YCCĐ) chỉ dùng để đối chiếu từng tiết, không ghi vào PPCT. Nút "Xuất tệp tiết PPCT HK1/HK2" tạo tệp này từ PPCT đang lưu để nộp tổ.',
        'Bấm "+ Thêm bài học PPCT" để thêm bài thủ công, hoặc "Sửa" trên một bài để chỉnh tên, chủ đề, YCCĐ.',
        '"Hồ sơ nguồn" cho biết PPCT được nhập từ tệp nào (kèm mã SHA-256).'],
      tips:['YCCĐ đang được câu hỏi sử dụng, hoặc bài đã gắn vào ma trận, không thể xóa/sửa tùy ý (ứng dụng báo xung đột).',
        'Nhập PPCT không xóa bài cũ; bài có xung đột được bỏ qua, trừ khi chọn "giữ lại YCCĐ đang dùng".',
        'Khung kiểm tra trên màn hình báo thiếu tiết, thiếu tiết kiểm tra định kỳ, YCCĐ lẫn mã năng lực số và câu hỏi mất liên kết với PPCT.']},
    'assessment-plans':{title:'Kế hoạch kiểm tra, đánh giá định kỳ',purpose:'Ghi thời lượng, thời điểm và phạm vi bài học cho các đợt đánh giá định kỳ của môn và khối đang dạy.',
      steps:['Chọn môn và khối. Xem các đợt đã lưu cùng phạm vi bài học của từng đợt.',
        'Bấm "+ Thêm đợt kiểm tra" hoặc "Nạp KHKTĐG từ tệp". Kiểm tra thời lượng, thời điểm và bài học trước khi lưu.',
        'Bấm "Lập ma trận" trên dòng đợt kiểm tra để mở ma trận với thông tin và phạm vi của đợt đó.'],
      tips:['Chuẩn bị PPCT trước để chọn được đúng bài học khi khai báo phạm vi.']},
    revisions:{title:'Đề cương ôn tập',purpose:'Chọn bộ câu hỏi công bố cho học sinh ôn tập. Đề kiểm tra phải lấy từ hoặc bám sát đề cương (mặc định đúng 9 điểm từ đề cương, 1 điểm năng lực ngoài đề cương).',
      steps:['Chọn khối, lọc câu ở ngân hàng rồi bấm "Thêm câu đang lọc của khối…" hoặc thêm từng câu.',
        'Bấm "Xem toàn bộ đang chọn" để rà lại danh sách.',
        'Nhóm câu tự gom ở Ngân hàng hiện trong khung "Nhóm câu tự gom" khi nhóm thuộc ô của ma trận đang chọn: nhập số câu bốc từ nhóm rồi bấm bốc như thường. Thẻ "Tạo bộ đề" (khi chọn tự lập đề cương) cũng có khung này.',
        'Đặt "Tên phiên bản" rồi "Lưu phiên bản đề cương". Mỗi lần lưu là một bản chụp cố định, không đổi theo ngân hàng.',
        'Muốn chỉnh bản đã lưu: mở bản đó, sửa, rồi "Cập nhật…" hoặc "Lưu thành bản mới".',
        '"📥 Import Đề cương (.docx / .json / .md)" để nhập đề cương có sẵn: câu mới được thêm vào Ngân hàng ở trạng thái Nháp, câu đã có thì dùng lại.',
        'Tạo theo số câu từng dạng: chọn nguồn (ma trận đã khóa, hoặc "Toàn bộ ngân hàng Khối…" khi chưa có ma trận), nhập số câu mỗi dạng (VD 40 trắc nghiệm, 6 tự luận), bấm "🎲 Bốc ngẫu nhiên". Số câu được chia theo tỉ lệ bài và mức độ; ô thiếu câu đã duyệt được báo rõ.',
        '"Tạo đề cương theo ma trận": chọn ma trận, sửa "Số câu đề cương" từng ô (hoặc nhập tổng rồi "Chia theo tỉ lệ"), bấm "Tự chọn…". Cột "Đã chọn" cho biết mỗi ô đang có bao nhiêu câu.',
        'Mở một đề cương đã lưu: thẻ "📊 Đối chiếu đề thi với đề cương" cho biết đề đã chọn có bao nhiêu câu trong đề cương (theo câu, theo điểm, theo YCCĐ) và liệt kê từng câu chưa có.'],
      tips:['Mục "Giới hạn kiến thức ôn tập" khi xuất có đúng 3 cột: STT, Tên chủ đề, Tên bài.',
        'Muốn tạo luôn đề cương và các đề một lần: dùng "Tạo đề tự động theo ma trận" ở màn hình Tạo đề kiểm tra.']},
    matrices:{title:'Ma trận & đặc tả',purpose:'Lập, nhập, đối chiếu và khóa ma trận – bảng đặc tả; tạo đề theo ma trận.',
      steps:['Chọn khối rồi bấm "+ Tạo ma trận mới" để tự lập, hoặc bấm "Nhập ma trận" để mở tệp Word hay gói JSON.',
        'Khi nhập ma trận của giáo viên khác (Word, Excel, Markdown, JSON), làm bước "Ghép bài và YCCĐ với PPCT": kiểm tra bài đã ghép đúng, chọn YCCĐ của KHDH cho từng dòng (hoặc "Mọi YCCĐ của bài"), đánh dấu xác nhận. Chưa xác nhận hết thì chưa lưu được. Chữ YCCĐ gốc vẫn giữ nguyên để in đặc tả.',
        'Điền tên hồ sơ, kỳ kiểm tra và thời lượng. Chọn bài học từ PPCT theo phạm vi kiểm tra.',
        'Trong Bảng 1 Ma trận 2D, nhập số câu theo bài, mức độ và dạng, rồi kiểm tra tổng điểm. Nếu dùng câu Đúng/Sai, xem lại cách tính điểm theo từng ý.',
        'Để xem ô nào chưa đủ câu đã duyệt, mở "Lịch sử thao tác & Lưu trữ hồ sơ" rồi bấm "Báo cáo thiếu câu theo ô".',
        'Bấm "Chỉ lưu bản nháp" khi còn cần chỉnh. Khi đã đối chiếu đầy đủ, xác nhận và bấm "Lưu & Chốt phiên bản này".',
        'Mở "Dùng tạo đề kiểm tra ngay" sau khi chốt hoặc dùng nút "Tạo đề thi ngay từ Ma trận 2D này" ngay tại Bảng 1. Từ đề đã tạo, dùng "Trích xuất sang Bảng 2 Đặc tả" để lấy YCCĐ cụ thể.'],
      tips:['Ma trận cũ muốn chuyển sang cách 2D: ở từng yêu cầu, chọn "Mọi YCCĐ của bài" trong ô YCCĐ nguồn.','Giữ nguyên YCCĐ, số câu, số điểm của ma trận gốc (Khối 8, 10 nhận ma trận của tổ).','Đánh số câu dạng (1, 2, 3) hoặc (1a, 1b), không dùng (C1 - C4).']},
    exams:{title:'Tạo đề kiểm tra',purpose:'Sinh đề từ ngân hàng theo ma trận và đề cương, kiểm định, duyệt – khóa, phát hành và xuất hồ sơ.',
      steps:['Điền tên đề, khối, kì kiểm tra, thời gian; chọn ma trận (ma trận đã khóa ở "Ma trận & đặc tả" hiện bảng từng ô kèm YCCĐ) và đề cương nếu đã có.',
        'Bấm "Tạo và lưu đề kiểm tra". Nếu thiếu câu, ứng dụng báo rõ ô thiếu (không tự hạ mức độ hay đổi bài).',
        'Chưa có đề cương vẫn tạo đề bình thường (chọn "Chưa gắn đề cương"); sau khi có đề, bấm "📝 Tạo & gắn Đề cương từ đề này" hoặc chọn đề cương sẵn có để hoàn tất kiểm định.',
        '"Tạo đề tự động theo ma trận": chọn số đề (1–6) và đề cương (tự lập, chỉnh số câu từng ô; hoặc bản đã lưu). Mỗi đề lấy 90% câu từ đề cương, 10% còn lại (ưu tiên Vận dụng) để phân hóa.',
        'Mở đề đã lưu, xem kết quả "Kiểm định": tổng 10 điểm, khớp từng ô ma trận, tiêu chí đề cương T ≥ 90%, bao phủ YCCĐ 100%.',
        'Vòng đời: "Gửi duyệt đề" → "Duyệt & khóa" → "Phát hành". Đề đã khóa không sửa được; muốn sửa tạo bản chỉnh sửa mới và duyệt lại.',
        'Mở đề → "🔀 Trộn mã đề": chọn số mã (2–6), tên mã, cách xáo (câu trong từng phần, phương án A–D, ý a–d câu Đúng/Sai, giữ thứ tự tự luận). Ứng dụng hiện bảng đáp án tổng hợp kèm số câu gốc; mỗi mã là bản nháp cần duyệt riêng.',
        'Mở đề → "📋 Trích xuất sang Bảng 2 Đặc tả": tạo bản "Ma trận & Đặc tả theo đề" với YCCĐ và năng lực thật của từng câu, số câu ghi cuối mỗi YCCĐ.',
        'Từ đề đã lưu, chọn tải hồ sơ Word hoặc tệp LMS theo quyền tài khoản. Mở tệp tải xuống để kiểm tra bố cục và nội dung trước khi sử dụng.'],
      tips:['Đáp án và hướng dẫn chấm chỉ tải được với tài khoản có quyền xem đáp án; mỗi lần tải đều được ghi nhật ký.',
        'Câu đã dùng trong đề phát hành gần đây được cảnh báo (không chặn).']},
    kttx:{title:'Kiểm tra thường xuyên',purpose:'Lập kế hoạch các hoạt động KTTX và theo dõi số đầu điểm ĐĐGtx cần có theo TT 22/2021, Điều 6.',
      steps:['Xem "Tổng quan đầu điểm": số đầu điểm đã chọn ghi nhận / cần có của từng khối, học kì, lớp.',
        'Điền khối, học kì, lớp (để trống = tất cả lớp), hình thức, thang điểm tối đa, ghi chú; có thể gắn một đề TX đã lưu.',
        'Bấm "Thêm hoạt động". Tên hồ sơ tự đặt theo mẫu "Tin N_Kiểm tra thường xuyên k - HK I/II".',
        'Đánh dấu hoạt động được chọn để ghi nhận đầu điểm; điểm quy đổi về thang 10 và làm tròn đến số nguyên.'],
      tips:['Khối THPT có thể ghi nhận kết quả cụm chuyên đề học tập như 1 đầu điểm ĐĐGtx (Điều 6.3).',
        'Tổng quan chỉ cảnh báo khi thiếu đầu điểm, không chặn thao tác.']},
    knowledge:{title:'Bản đồ tri thức',purpose:'Nối PPCT, yêu cầu cần đạt, năng lực, câu hỏi, đề cương và đề thành một mạng quan hệ để tìm chỗ thiếu, chỗ trùng và kiểm tra đề theo kho luật có giải thích.',
      steps:['Chọn khối, có thể nhập "Kiểm tra đến hết tuần" để biết bài nào chưa học tới.',
        'Bấm "Phân tích": xem câu mồ côi (bài hoặc YCCĐ không có trong PPCT), YCCĐ chưa có câu đã duyệt, bảng phủ YCCĐ × mức độ và các câu gần trùng.',
        'Xem thứ tự ôn theo bài tiền đề; ghi "Bài tiền đề" cho từng bài ở màn hình Phân phối chương trình.',
        'Chọn một đề đã lưu rồi bấm "Kiểm tra theo kho luật": mỗi vi phạm có nút "Vì sao?" nêu luật, chuỗi suy luận và căn cứ văn bản.'],
      tips:['Màn hình chỉ đọc, không thay đổi dữ liệu.',
        'Kho luật chạy song song với kiểm định hiện có; quyết định duyệt đề vẫn theo kiểm định hiện có.']},
  };
  const GUIDE_ILLUSTRATIONS={
    overview:'Trang Tổng quan hiển thị kỳ kiểm tra và các bước trong hồ sơ.',
    bank:'Ngân hàng câu hỏi với nút Thêm câu hỏi và bộ lọc.',
    review:'Câu hỏi chờ duyệt với đáp án và phiếu kiểm định.',
    ppct:'Màn hình PPCT với nút Thêm bài học PPCT và tùy chọn nhập tệp.',
    'assessment-plans':'Kế hoạch đánh giá định kỳ với phạm vi bài học và nút Lập ma trận.',
    revisions:'Danh sách phiên bản đề cương đã lưu của khối đang mở.',
    matrices:'Trình biên tập ma trận với thông tin kỳ kiểm tra và bảng phân bố 2D.',
    exams:'Trình tạo đề kiểm tra với thông tin đề, lựa chọn ma trận và đề cương.',
    kttx:'Tổng quan đầu điểm và biểu mẫu thêm hoạt động kiểm tra thường xuyên.',
    knowledge:'Kết quả phân tích mức độ bao phủ yêu cầu cần đạt trong bản đồ tri thức.'
  };
  // Bảng đáp án tổng hợp các mã đề (trộn đề): mỗi dòng một mã, mỗi cột một câu theo phần.
  // MC: chữ cái; Đ/S: chuỗi Đ/S theo ý a–d; TLN: đáp án; TL: "TL". Kèm số câu gốc để đối chiếu.
  // Bìa hồ sơ kỳ kiểm tra (trang Hồ sơ kiểm tra): trạng thái 6 thành phần của từng kỳ định kì, tính từ dữ liệu thật.
  // state: 'done' (đã xong), 'doing' (đang làm), 'fix' (cần sửa), 'todo' (chưa làm). Không ghi dữ liệu.
  function dossierStatus(data,opts){
    const o=opts||{},grade=Number(o.grade),subj=normalize(o.subject||'Tin học');
    const mine=r=>r&&Number(r.grade)===grade&&normalize(r.subject_name||'Tin học')===subj&&r.status!=='archived';
    const PERIODS=[['GK1','Giữa học kì I'],['CK1','Cuối học kì I'],['GK2','Giữa học kì II'],['CK2','Cuối học kì II']];
    const frozen=e=>e&&(e.status==='locked'||e.status==='published');
    const realSpec=m=>Array.isArray(m.requirements)&&m.requirements.length&&m.requirements.every(r=>r&&r.outcome_mode!=='any');
    return PERIODS.map(([code,label])=>{
      const mats=(data?.matrices||[]).filter(m=>mine(m)&&m.exam_type===code);
      const exams=(data?.exams||[]).filter(e=>mine(e)&&e.exam_type===code);
      const revIds=new Set(exams.map(e=>e.revision_id).filter(Boolean));
      const revs=(data?.revisions||[]).filter(r=>revIds.has(r.id));
      const families=new Map();exams.forEach(e=>{const f=e.parent_exam_id||e.exam_set?.id||e.id;families.set(f,(families.get(f)||0)+1);});
      const bad=exams.filter(e=>!frozen(e)&&e.verification&&e.verification.passed===false);
      const slot=(key,label,state,note)=>({key,label,state,note:note||''});
      const slots=[
        slot('matrix','Ma trận',mats.some(m=>m.status==='locked')?'done':mats.length?'doing':'todo'),
        slot('spec','Đặc tả',mats.some(m=>(m.status==='locked'&&realSpec(m))||m.spec_locked)?'done':mats.some(realSpec)?'doing':'todo'),
        slot('revision','Đề cương',revs.some(r=>r.status==='published')?'done':revs.length?'doing':'todo'),
        slot('exam','Đề và mã đề',exams.length&&Math.max(0,...families.values())>=2?'done':exams.length?'doing':'todo',exams.length?`${exams.length} đề`:''),
        slot('approve','Duyệt, khóa',exams.some(frozen)?'done':bad.length?'fix':exams.length?'doing':'todo',bad.length?`${bad.length} đề cần sửa`:''),
        slot('publish','Phát hành',exams.some(e=>e.status==='published')?'done':'todo')
      ];
      const TARGET={matrix:['matrices','Lập ma trận'],spec:['exams','Trích bảng đặc tả từ đề'],revision:['revisions','Lập đề cương'],exam:['exams','Tạo đề và trộn mã'],approve:['exams',bad.length?'Sửa đề, rồi duyệt':'Gửi duyệt đề'],publish:['exams','Phát hành']};
      const first=slots.find(x=>x.state==='fix')||slots.find(x=>x.state!=='done');
      const started=slots.some(x=>x.state!=='todo');
      const next=first?{tab:TARGET[first.key][0],label:started?TARGET[first.key][1]:'Bắt đầu'}:null;
      const issues=bad.flatMap(e=>(e.verification.errors||[]).slice(0,3).map(err=>({exam_id:e.id,text:`${e.title||'Đề'}${e.exam_code?' (mã '+e.exam_code+')':''}: ${err.message}`})));
      const duration=(mats.find(m=>m.duration)||exams.find(e=>e.duration)||{}).duration;
      return {code,label,meta:duration?`${duration} phút`:'',slots,next,issues,done:slots.filter(x=>x.state==='done').length};
    });
  }
  // Thanh 6 bước của một kỳ kiểm tra (Ma trận, Đề cương, Đề…): trạng thái từng bước lấy từ bìa hồ sơ.
  function kyStepperModel(data,opts){
    const o=opts||{},period=o.period||'GK1';
    const d=dossierStatus(data,o).find(p=>p.code===period)||dossierStatus({},o)[0];
    const by=Object.fromEntries(d.slots.map(x=>[x.key,x.state]));
    const hasPpct=(data?.ppct?.lessons||[]).some(l=>Number(l.grade)===Number(o.grade)&&normalize(l.subject_name||'Tin học')===normalize(o.subject||'Tin học'));
    const steps=[
      {key:'scope',label:'Phạm vi',tab:'ppct',state:hasPpct?'done':'todo'},
      {key:'matrix',label:'Ma trận',tab:'matrices',state:by.matrix},
      {key:'revision',label:'Đề cương',tab:'revisions',state:by.revision},
      {key:'exam',label:'Đề và mã đề',tab:'exams',state:by.exam==='done'&&by.spec==='done'?'done':by.exam},
      {key:'approve',label:'Kiểm định, duyệt',tab:'exams',state:by.approve},
      {key:'publish',label:'Phát hành',tab:'exams',state:by.publish}
    ];
    const current={matrices:'matrix',revisions:'revision',exams:'exam'}[o.tab]||null;
    return {period:d.code,label:d.label,steps:steps.map((s,i)=>({...s,n:i+1,current:s.key===current}))};
  }
  function permutationAnswerKey(exams){
    const PART={MC:'TN',YN:'Đ/S',SHORT:'TLN',ES:'TL'},ORDER=['MC','YN','SHORT','ES'];
    const list=(Array.isArray(exams)?exams:[]).filter(e=>e&&Array.isArray(e.questions));
    if(!list.length)return {columns:[],rows:[]};
    const answer=q=>{
      if(q.type==='MC')return Number.isInteger(q.correct)?'ABCD'[q.correct]||'?':'?';
      if(q.type==='YN')return (Array.isArray(q.statements)?q.statements:[]).map(s=>s&&s.correct?'Đ':'S').join('');
      if(q.type==='SHORT')return String(shortAnswerOf(q)||'?');
      return 'TL';
    };
    const sorted=e=>e.questions.slice().sort((a,b)=>ORDER.indexOf(a.type)-ORDER.indexOf(b.type)||(a.slot_number||0)-(b.slot_number||0));
    const columns=sorted(list[0]).map(q=>({type:q.type,label:(PART[q.type]||q.type)+' '+(q.slot_number||'')}));
    const rows=list.map(e=>({code:String(e.exam_code||e.id),cells:sorted(e).map(q=>({answer:answer(q),source:q.source_slot_number??q.slot_number}))}));
    return {columns,rows};
  }
  function screenGuide(tab){
    const key=Object.hasOwn(SCREEN_GUIDES,tab)?tab:'overview';
    const g=SCREEN_GUIDES[key];
    return {...g,steps:g.steps.slice(),tips:g.tips.slice(),illustration:{
      src:`assets/huong-dan/${key}.jpg`,alt:GUIDE_ILLUSTRATIONS[key],
      caption:`Dữ liệu minh họa. ${GUIDE_ILLUSTRATIONS[key]}`
    }};
  }
  const _stripCode=s=>String(s??'').replace(/```[\s\S]*?```/g,' ').replace(/`[^`]*`/g,' ');
  const _stripEmphasis=s=>s.replace(/\*\*[\s\S]*?\*\*/g,' ').replace(/<b\b[^>]*>[\s\S]*?<\/b>/gi,' ').replace(/<strong\b[^>]*>[\s\S]*?<\/strong>/gi,' ');
  const _normProse=s=>normalize(_stripCode(s)).replace(/\s+/g,' ').trim();
  const _RE_BANNED_OPT=/\b(?:tat ca(?: cac)? (?:dap an|phuong an|cau|y|phuong an tra loi)(?: tren| duoi day)?(?: deu)? (?:dung|sai)|tat ca deu (?:dung|sai)|khong co (?:phuong an|dap an|y|cau) nao(?: tren)? (?:dung|sai)|khong (?:phuong an|dap an) nao dung|ca (?:hai|ba|bon|2|3|4) (?:dap an|phuong an|y)(?: tren)? deu (?:dung|sai)|ca [a-d](?:,\s*[a-d])+(?: va [a-d])? deu (?:dung|sai)|[a-d] va [a-d] deu (?:dung|sai))\b/;
  const _RE_UNEMPH_NEG=/(?:(?:nào|gì|đáp án|phương án|phát biểu|nhận định|khẳng định|câu|ý|mệnh đề|đặc điểm|thiết bị|hàm|lệnh|thao tác|ví dụ|trường hợp)(?: sau đây| dưới đây| bên dưới| nào)?\s+(?:không (?:phải|đúng|thuộc|bao gồm|phù hợp|hợp lệ|tồn tại|có tác dụng|có chức năng)|là sai|sai)|(?:chọn|tìm|chỉ ra|xác định)\s+(?:phương án|đáp án|phát biểu|nhận định|câu|ý)\s+(?:không (?:đúng|phải)|sai)|(?:^|[\s,.;:!?("'“‘])ngoại trừ(?=$|[\s,.;:!?)"'”’]))/;
  const _RE_NEG_STEM=/\b(?:khong (?:phai|dung|thuoc|bao gom)|ngoai tru)\b|(?:nao(?: sau day| duoi day)? sai)\b/;
  const _RE_DOUBLE_NEG_STEM=/\b(?:khong (?:the|phai|bao gio|he) khong|chua (?:tung|bao gio) khong|khong (?:phai|dung|thuoc|co).*?\bngoai tru\b|\bngoai tru\b.*?\bkhong\b)\b/;
  const _RE_NEG_OPT=/^(?:khong|chua|chang)\b|\bkhong (?:the|bao gio|duoc|co|phai|dung)\b/;
  const _RE_INLINE_BLANK=/(?:_{3,}|\.{4,}|…{2,}|\(\s*\.{3,}\s*\)|\[\s*\.{3,}\s*\])\s+[A-Za-zÀ-ỹ0-9]/;
  const _RE_VAGUE_ABS=/(?:^|\b)(?:luon luon|khong bao gio|chi duy nhat|tat thay|hau het|phan lon|thong thuong|bat ki luc nao|moi truong hop)(?:\b|$)/;
  const _RE_TUYET_DOI=/\btuyet doi\b/g;
  const _RE_TUYET_DOI_SAFE=/(?:dia chi|duong dan|gia tri|sai so|tham chieu)\s+$/;
  const _RE_NUM_UNIT=/^-?\d+(?:[.,]\d+)?\s*(?:%|cm|mm|km|m|kg|g|gb|mb|kb|tb|hz|khz|mhz|ghz|bit|byte|giay|phut|gio|phan tram)$/i;
  const _RE_PURE_NUM=/^-?\d+(?:[.,]\d+)?$/;
  // Đối chiếu nội dung câu với YCCĐ được gắn (chỉ cảnh báo, không chặn duyệt/tạo đề).
  // Phát hiện hai kiểu lệch hay gặp khi nhập ngân hàng: (1) câu hỏi thao tác, phím tắt, lệnh,
  // từ khóa tìm kiếm nhưng YCCĐ yêu cầu nêu kiến thức/lợi ích/ví dụ; (2) câu tự luận ghi mức
  // Vận dụng nhưng mọi ý chỉ yêu cầu nêu, kể, liệt kê (tái hiện kiến thức).
  const _FIT_NORM=s=>String(s??'').normalize('NFC').toLocaleLowerCase('vi').replace(/\s+/g,' ').trim();
  const _FIT_KEYS=/\b(ctrl|alt|shift|enter|esc|tab|f\d{1,2})\s*\+|tổ hợp phím|phím tắt|nhấn phím|bấm phím|gõ phím/;
  // Không dùng \b cạnh chữ có dấu (\b của JavaScript chỉ hiểu chữ ASCII).
  const _E='(?=$|[\\s,.:;?!)])';
  const _FIT_UI=new RegExp('(^|\\s)(chọn|nháy|nhấp|bấm|kích|nhấn)( chuột)?( vào)? (lệnh|mục|thẻ|biểu tượng|bảng chọn|menu|công cụ)'+_E+'|(^|\\s)(lệnh|nút|mục|thẻ|bảng chọn|biểu tượng) nào'+_E+'|trong (mục|bảng chọn|menu|thẻ) |\\b(insert|file|home|edit|view|format|tools)\\s*/|\\bmenu\\b');
  const _FIT_SEARCH=/(^|\s)từ kho[áa](?=$|[\s,.:;?!)])/;
  const _FIT_DOING=/sử dụng|tạo được|thực hiện|thao tác|thực hành|tìm kiếm|khai thác được|soạn thảo|lập trình|viết được|viết chương trình|cài đặt|chỉnh sửa|định dạng|vận hành|điều khiển được|tổ chức được|trình bày được thông tin|sao lưu|biết (cách )?(tạo|dùng|viết)|lệnh|chương trình|câu lệnh|(^|\s)hàm(?=$|[\s,.;])/;
  const _FIT_RECALL=/^(em hãy |hãy )?(nêu|kể|kể tên|liệt kê|cho biết|ghi lại|phát biểu)(?=$|[\s,.:;])/;
  function outcomeFitWarnings(q,outcomeText){
    q=q||{};const out=[];
    const stem=_FIT_NORM(String(q.question??q.stem??'').replace(/```[\s\S]*?```/g,' '));
    const outcome=_FIT_NORM(outcomeText??q.learning_outcome);
    const opts=Array.isArray(q.options)?q.options.map(o=>_FIT_NORM(o&&typeof o==='object'?o.text:o)).join(' | '):'';
    if(stem&&outcome&&!_FIT_DOING.test(outcome)){
      let kind='';
      if(_FIT_KEYS.test(stem)||/\b(ctrl|alt|shift)\s*\+/.test(opts))kind='phím tắt';
      else if(_FIT_UI.test(stem))kind='thao tác, lệnh trên phần mềm';
      else if(_FIT_SEARCH.test(stem)&&/tìm|internet|google|trang web|máy tìm kiếm/.test(stem)&&!_FIT_SEARCH.test(outcome))kind='từ khóa tìm kiếm';
      if(kind)out.push({code:'yccd_lech_thao_tac',severity:'warning',
        message:'Câu hỏi về '+kind+' nhưng YCCĐ được gắn là “'+String(outcomeText??q.learning_outcome).trim()+'”. Kiểm tra lại câu có đo đúng YCCĐ này không, hoặc gắn sang YCCĐ phù hợp.'});
    }
    if(String(q.type).toUpperCase()==='ES'&&/vận dụng/i.test(String(q.level||''))){
      const lines=String(q.question??'').split('\n').map(_FIT_NORM).filter(Boolean);
      const parts=lines.filter(l=>/^[a-zđ]\)\s/.test(l)).map(l=>l.replace(/^[a-zđ]\)\s*/,''));
      const recall=l=>_FIT_RECALL.test(l);
      if(parts.length?parts.every(recall):(lines.length===1&&recall(lines[0])))
        out.push({code:'yccd_muc_do_tu_luan',severity:'warning',message:'Câu tự luận ghi mức “'+q.level+'” nhưng '+(parts.length?'mọi ý':'câu')+' chỉ yêu cầu nêu, kể hoặc liệt kê (tái hiện kiến thức). Kiểm tra lại mức độ hoặc bổ sung tình huống cần vận dụng.'});
      else if(parts.length>1&&recall(parts[0])&&!parts.every(recall))
        out.push({code:'yccd_muc_do_tung_y',severity:'info',message:'Ý a) chỉ yêu cầu nêu, kể (mức Biết/Hiểu); phần vận dụng nằm ở các ý sau. Biểu điểm nên ghi rõ điểm từng ý.'});
    }
    return out;
  }
  function questionQualityWarnings(q){
    q=q||{};
    const qtype=String(q.type||'').toUpperCase();
    const stem=String(q.question??q.stem??'').trim();
    const stemProse=_stripCode(stem);
    const stemUnemph=_stripEmphasis(stemProse);
    const stemNorm=_normProse(stem);
    const out=[];
    const warn=(code,message)=>out.push({code,severity:'warning',message});
    if(_RE_INLINE_BLANK.test(stemProse))warn('mc_inline_blank','CV 7991/6569 (1.b.5–6): Ưu tiên câu hỏi trực tiếp; nếu hoàn chỉnh câu thì không đặt chỗ trống ở đầu hoặc giữa câu dẫn.');
    if(qtype==='MC'){
      const opts=(Array.isArray(q.options)?q.options:[]).map(o=>String((o&&typeof o==='object'?o.text:o)??'').trim());
      const optsNorm=opts.map(_normProse);
      if(optsNorm.some(o=>o&&_RE_BANNED_OPT.test(o)))warn('mc_banned_option','CV 7991/6569 (1.c.7): Tránh phương án gộp hoặc loại trừ kiểu "Tất cả đều đúng", "Không có phương án nào đúng", "Cả A và B...".');
      if(_RE_UNEMPH_NEG.test(stemUnemph))warn('mc_unemphasized_negation','CV 7991/6569 (1.b.8): Câu dẫn dạng phủ định/loại trừ nên chuyển sang thể khẳng định hoặc nhấn mạnh từ phủ định bằng IN HOA/IN ĐẬM.');
      const doubleNeg=_RE_DOUBLE_NEG_STEM.test(stemNorm)||(_RE_NEG_STEM.test(stemNorm)&&optsNorm.some(o=>o&&_RE_NEG_OPT.test(o)));
      if(doubleNeg)warn('mc_double_negation','CV 7991/6569 (1.b.8 & 1.c.9): Tránh phủ định kép (câu dẫn phủ định đi kèm phương án phủ định); nên viết phương án nhiễu ở thể khẳng định.');
      const lens=opts.filter(Boolean).map(o=>o.length);
      if(lens.length===4){
        const sorted=lens.slice().sort((a,b)=>a-b);
        const avg3=(sorted[0]+sorted[1]+sorted[2])/3;
        if(sorted[3]>=45&&sorted[0]>0&&sorted[3]>=2.5*avg3)warn('mc_length_imbalance','CV 7991/6569 (1.c.5 & 1.c.14): Độ dài các phương án lựa chọn chênh lệch quá lớn, dễ làm lộ đáp án.');
      }
      let vagueHit=false;
      for(const o of optsNorm){
        if(!o)continue;
        if(_RE_VAGUE_ABS.test(o)){vagueHit=true;break;}
        _RE_TUYET_DOI.lastIndex=0;
        let m;
        while((m=_RE_TUYET_DOI.exec(o))!==null){
          if(!_RE_TUYET_DOI_SAFE.test(o.slice(0,m.index))){vagueHit=true;break;}
        }
        if(vagueHit)break;
      }
      if(vagueHit)warn('mc_vague_or_absolute','CV 7991/6569 (1.c.8): Phương án chứa từ ngữ mơ hồ ("thông thường", "hầu hết", "phần lớn"…) hoặc tuyệt đối hóa ("luôn luôn", "không bao giờ", "tuyệt đối"…).');
    }else if(qtype==='YN'){
      const stmts=Array.isArray(q.statements)?q.statements:[];
      const nonEmpty=stmts.map(s=>String((s&&typeof s==='object'?s.text:s)??'').trim()).filter(Boolean);
      const normTexts=nonEmpty.map(_normProse);
      const bools=[];
      for(const s of stmts){
        if(s&&typeof s==='object'){
          const v='correct' in s?s.correct:('answer' in s?s.answer:s.is_true);
          if(typeof v==='boolean')bools.push(v);
          else if(v!==undefined&&v!==null)bools.push(['true','1','d','dung'].includes(_normProse(v)));
        }
      }
      if(stem.length<25||nonEmpty.length<4||new Set(normTexts).size<normTexts.length||(bools.length===4&&new Set(bools).size===1)){
        warn('yn_context_or_balance','CV 7991 & QĐ 764 (Đúng/Sai): Cần có ngữ liệu/câu dẫn rõ ràng (>= 25 kí tự), đủ 4 ý a–d không trùng lặp và tránh cả 4 ý cùng Đúng hoặc cùng Sai.');
      }
    }else if(qtype==='SHORT'){
      const ans=shortAnswerOf(q);
      const ansNorm=_normProse(ans);
      if(!ans||ans.length>20||ans.trim().split(/\s+/).length>=3||_RE_NUM_UNIT.test(ansNorm)||(_RE_PURE_NUM.test(ans)&&ans.length>4)){
        warn('short_answer_format','CV 7991 & QĐ 764 (Trả lời ngắn): Đáp án cần gọn, duy nhất (không kèm đơn vị hoặc cụm từ dài; chuẩn THPT tối đa 4 kí tự gồm chữ số, dấu "-", ",").');
      }
    }else if(qtype==='ES'){
      const rubric=Array.isArray(q.rubric)?q.rubric:[];
      const guide=String(q.marking_guide??q.sample_answer??'').trim();
      let badRubric=false;
      if(rubric.length){
        for(const item of rubric){
          if(item&&typeof item==='object'){
            const crit=String(item.criterion??item.text??'').trim();
            const pts=Number(item.points);
            if(crit.length<5||!(Number.isFinite(pts)&&pts>0)){badRubric=true;break;}
          }else if(String(item??'').trim().length<5){badRubric=true;break;}
        }
      }else if(!guide)badRubric=true;
      if(stem.length<20||badRubric)warn('es_rubric_or_prompt','CV 7991/6569 (Tự luận): Câu dẫn cần rõ yêu cầu thực hiện, tiêu chí cần đạt; hướng dẫn chấm phải có ít nhất 1 ý và ghi rõ biểu điểm.');
    }
    return out;
  }
  // ------------------------------------------------------------------------------------------
  // NỀN MÓNG TRI THỨC (25/11/2026): mã cố định cho YCCĐ và một định nghĩa "câu trùng" dùng chung.
  // ------------------------------------------------------------------------------------------
  const kNorm=x=>String(x??'').normalize('NFC').trim().toLowerCase().replace(/\s+/g,' ');
  const kPlain=x=>kNorm(x).normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/g,'d');
  const kText=o=>typeof o==='string'?o:(o&&typeof o==='object'?String(o.text??o.outcome??o.content??''):'');
  // Cụm 2 từ (đã bỏ dấu, bỏ từ quá ngắn) để so mức giống nhau của hai câu chữ.
  const VI_STOPWORDS=new Set(['la','cua','va','trong','cho','tu','de','cac','mot','nhung','duoc','voi','khi','o','tai','ve','theo','nhu','nay','do','thi','ma','neu','vi','sao','gi','co','nao','hay','hoac','nhieu','it','ra','vao','den','tren','duoi','sau','truoc','da','se','dang','bang','tai','boi']);
  function textBigrams(s){const w=kPlain(s).split(/[^a-z0-9]+/).filter(x=>x.length>1);const out=new Set(w);for(let i=0;i+1<w.length;i++)out.add(w[i]+' '+w[i+1]);return out;}
  function questionBigrams(s){const w=kPlain(s).split(/[^a-z0-9]+/).filter(x=>x.length>1&&!VI_STOPWORDS.has(x));const out=new Set();for(let i=0;i+1<w.length;i++)out.add(w[i]+' '+w[i+1]);if(!out.size&&w.length===1)out.add(w[0]);return out;}
  function jaccardSets(x,y){if(!x.size||!y.size)return 0;let n=0;for(const t of x)if(y.has(t))n++;return n/(x.size+y.size-n);}
  function textSimilarity(a,b){return jaccardSets(questionBigrams(a),questionBigrams(b));}
  // Độ giống khi SỬA câu chữ: lấy thêm tỉ lệ "câu ngắn nằm trong câu dài" (viết thêm/bớt một vế vẫn là YCCĐ cũ), hệ số 0,75.
  function editSimilarity(a,b){const x=textBigrams(a),y=textBigrams(b);if(!x.size||!y.size)return 0;let n=0;for(const t of x)if(y.has(t))n++;return Math.max(n/(x.size+y.size-n),0.75*n/Math.min(x.size,y.size));}

  // Tiền đề liên khối: '8:B12' -> { grade: 8, lesson_code: 'B12', cross_grade: true }; 'B1' -> { grade: defaultGrade, lesson_code: 'B1', cross_grade: false }.
  function parsePrerequisite(raw,defaultGrade){
    const s=String(raw||'').trim();if(!s)return null;
    const m=s.match(/^(\d{1,2})\s*:\s*(.+)$/);
    if(m){const g=Number(m[1]),code=String(m[2]||'').trim();if(!Number.isInteger(g)||!code)return null;return {grade:g,lesson_code:code,cross_grade:Number(defaultGrade)!==g};}
    const g=Number(defaultGrade);
    return {grade:Number.isInteger(g)?g:null,lesson_code:s,cross_grade:false};
  }
  // opts.through = 'khối:mã bài': chỉ tìm vòng lặp ĐI QUA bài đó (khi lưu một bài, vòng lặp cũ ở chỗ khác không chặn việc lưu).
  function detectPrerequisiteCycle(lessons,subject,opts={}){
    const subjOf=x=>kNorm(x?.subject_name||'Tin học');
    const wantSubj=subject?kNorm(subject):null;
    const scoped=(Array.isArray(lessons)?lessons:[]).filter(l=>l&&l.lesson_code&&Number.isInteger(Number(l.grade))&&(!wantSubj||subjOf(l)===wantSubj));
    const keyOf=(g,code)=>`${Number(g)}:${kNorm(code)}`;
    const byKey=new Map(),labelOf=new Map(),adj=new Map();
    for(const l of scoped){
      const k=keyOf(l.grade,l.lesson_code);
      byKey.set(k,l);labelOf.set(k,`${Number(l.grade)}:${String(l.lesson_code).trim()}`);
      if(!adj.has(k))adj.set(k,[]);
    }
    for(const l of scoped){
      const to=keyOf(l.grade,l.lesson_code);
      for(const raw of (Array.isArray(l.prerequisites)?l.prerequisites:[])){
        const pr=parsePrerequisite(raw,l.grade);if(!pr||pr.grade===null)continue;
        const from=keyOf(pr.grade,pr.lesson_code);
        if(!byKey.has(from))continue;
        if(!adj.has(from))adj.set(from,[]);
        adj.get(from).push(to);
      }
    }
    if(opts&&opts.through){
      const m=String(opts.through).match(/^(\d+):(.+)$/);const start=m?keyOf(m[1],m[2]):null;
      if(!start||!adj.has(start))return {hasCycle:false,cycle:[]};
      const prev=new Map([[start,null]]),queue=[start];
      while(queue.length){const u=queue.shift();for(const v of (adj.get(u)||[])){
        if(v===start){const path=[v];for(let x=u;x!==null;x=prev.get(x))path.unshift(x);return {hasCycle:true,cycle:path.map(k=>labelOf.get(k)||k)};}
        if(!prev.has(v)){prev.set(v,u);queue.push(v);}
      }}
      return {hasCycle:false,cycle:[]};
    }
    const state=new Map(),stack=[];
    for(const start of adj.keys()){
      if(state.get(start))continue;
      const dfs=(u)=>{
        state.set(u,1);stack.push(u);
        for(const v of (adj.get(u)||[])){
          if(state.get(v)===1){
            const idx=stack.indexOf(v);
            return [...stack.slice(idx),v].map(k=>labelOf.get(k)||k);
          }
          if(!state.get(v)){const cyc=dfs(v);if(cyc)return cyc;}
        }
        stack.pop();state.set(u,2);return null;
      };
      const cyc=dfs(start);
      if(cyc)return {hasCycle:true,cycle:cyc};
    }
    return {hasCycle:false,cycle:[]};
  }

  // --- Câu trùng: một định nghĩa cho cả kho luật, đối chiếu đề cương, tạo đề ---
  // Khóa nội dung: dạng + lời dẫn + phương án (kèm đúng/sai, không phụ thuộc thứ tự) + mệnh đề Đ/S + đáp án ngắn.
  // Không gồm bài, mức độ, YCCĐ, lời giải: đổi các trường đó không làm câu thành câu khác.
  function questionKeys(q){
    const type=String(q?.type||'');
    const stem=kNorm(q?.question);
    const opts=Array.isArray(q?.options)?q.options.map((o,i)=>[kNorm(kText(o)||o),i===q.correct]).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:Number(a[1])-Number(b[1])):[];
    const sts=Array.isArray(q?.statements)?q.statements.map(s=>[kNorm(typeof s==='object'?s?.text:s),typeof s==='object'?s?.correct===true:false]).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0):[];
    const shortAns=type==='SHORT'?kNorm(q?.short_answer??q?.correct_answer??q?.answer):'';
    return {stem:type+'\u0002'+stem,match:JSON.stringify([type,stem,opts,sts,shortAns])};
  }
  // Quan hệ giữa hai câu: 'trung_han' | 'tron_phuong_an' (cùng câu, khác thứ tự phương án/mệnh đề) | 'cung_loi_dan' | null.
  function questionRelation(a,b){
    const ka=questionKeys(a),kb=questionKeys(b);
    if(ka.match===kb.match){
      const order=q=>JSON.stringify([(q?.options||[]).map(o=>kNorm(kText(o)||o)),q?.correct,(q?.statements||[]).map(s=>kNorm(typeof s==='object'?s?.text:s))]);
      return order(a)===order(b)?'trung_han':'tron_phuong_an';
    }
    return ka.stem===kb.stem&&kNorm(a?.question)?'cung_loi_dan':null;
  }
  const RELATION_LABELS={trung_han:'trùng hẳn',tron_phuong_an:'cùng câu (đã trộn phương án)',cung_loi_dan:'cùng lời dẫn'};

  // --- YCCĐ có mã cố định ---
  // Mã dạng TIN9-B1-YC3: tiền tố môn + khối + mã bài + số thứ tự KHÔNG dùng lại. Lưu ở lesson.outcome_ids (song song lesson.outcomes).
  function outcomeIdPrefix(subject,grade,lessonCode){
    const s=kPlain(subject||'Tin học').replace(/[^a-z0-9]+/g,'').toUpperCase();
    const code=s==='TINHOC'?'TIN':(s.slice(0,4)||'MON');
    return `${code}${Number(grade)||''}-${String(lessonCode||'').trim().replace(/\s+/g,'')}-YC`;
  }
  function lessonOutcomeIds(lesson){
    const outs=Array.isArray(lesson?.outcomes)?lesson.outcomes:[],ids=Array.isArray(lesson?.outcome_ids)?lesson.outcome_ids:[];
    const prefix=outcomeIdPrefix(lesson?.subject_name,lesson?.grade,lesson?.lesson_code);
    return outs.map((o,i)=>(typeof ids[i]==='string'&&ids[i].trim())?ids[i]:(o&&typeof o==='object'&&o.id?String(o.id):prefix+(i+1)));
  }
  // Gán mã khi lưu PPCT: giữ mã của YCCĐ cũ khi trùng chữ, hoặc khi sửa nhẹ câu chữ (giống ≥ 0,6); YCCĐ mới nhận số tiếp theo.
  function assignOutcomeIds(lesson,previous){
    const outs=(Array.isArray(lesson?.outcomes)?lesson.outcomes:[]).map(kText);
    const prefix=outcomeIdPrefix(lesson?.subject_name,lesson?.grade,lesson?.lesson_code);
    const prevTexts=(Array.isArray(previous?.outcomes)?previous.outcomes:[]).map(kText),prevIds=previous?lessonOutcomeIds(previous):[];
    const numOf=id=>{const m=String(id).match(/YC(\d+)$/);return m?Number(m[1]):0;};
    let next=Math.max(1,Number(previous?.outcome_id_next)||0,Math.max(0,...prevIds.map(numOf),...(Array.isArray(lesson?.outcome_ids)?lesson.outcome_ids.map(numOf):[]))+1);
    const used=new Set(),ids=new Array(outs.length).fill(null);
    // 1) Lần lưu đầu không có bản cũ nhưng biểu mẫu đã gửi mã: giữ nguyên.
    if(!previous&&Array.isArray(lesson?.outcome_ids))outs.forEach((t,i)=>{const id=lesson.outcome_ids[i];if(typeof id==='string'&&id&&!used.has(id)){ids[i]=id;used.add(id);}});
    // 2) Trùng chữ.
    outs.forEach((t,i)=>{if(ids[i])return;const j=prevTexts.findIndex((p,k)=>!used.has(prevIds[k])&&outcomeKey(p)===outcomeKey(t));if(j>=0){ids[i]=prevIds[j];used.add(prevIds[j]);}});
    // 3) Sửa nhẹ câu chữ.
    outs.forEach((t,i)=>{if(ids[i])return;let best=-1,score=0.6;prevTexts.forEach((p,k)=>{if(used.has(prevIds[k]))return;const s=editSimilarity(p,t);if(s>=score){score=s;best=k;}});if(best>=0){ids[i]=prevIds[best];used.add(prevIds[best]);}});
    // 4) YCCĐ mới.
    outs.forEach((t,i)=>{if(!ids[i]){let id;do{id=prefix+(next++);}while(used.has(id));ids[i]=id;used.add(id);}});
    const renamed=outs.map((t,i)=>{const k=prevIds.indexOf(ids[i]);return k>=0&&outcomeKey(prevTexts[k])!==outcomeKey(t)?{id:ids[i],from:prevTexts[k],to:t}:null;}).filter(Boolean);
    const removed=prevIds.filter(id=>!used.has(id));
    return {outcome_ids:ids,outcome_id_next:next,renamed,removed};
  }
  // Tìm YCCĐ của bài cho một câu/yêu cầu: theo mã trước, rồi đúng chữ, rồi chỉ số cũ.
  function resolveOutcome(lesson,ref){
    const outs=(Array.isArray(lesson?.outcomes)?lesson.outcomes:[]).map(kText),ids=lessonOutcomeIds(lesson);
    const id=ref?.id||ref?.learning_outcome_id||ref?.ppct_outcome_id;
    if(id){const i=ids.indexOf(String(id));if(i>=0)return {index:i,id:ids[i],text:outs[i],how:'ma'};}
    const t=ref?.text??ref?.learning_outcome;
    if(t){const i=outs.findIndex(o=>outcomeKey(o)===outcomeKey(t));if(i>=0)return {index:i,id:ids[i],text:outs[i],how:'chu'};}
    const idx=ref?.index??ref?.ppct_outcome_index;
    if(Number.isInteger(idx)&&idx>=0&&idx<outs.length)return {index:idx,id:ids[idx],text:outs[idx],how:'chi_so'};
    return null;
  }
  function matrixRequirementOutcome(lesson, requirement) {
    return resolveOutcome(lesson, {
      id: requirement?.ppct_outcome_id,
      text: requirement?.text,
      index: requirement?.ppct_outcome_index
    });
  }
  // Gợi ý YCCĐ gần nhất cho câu có YCCĐ lệch chữ (để giáo viên xác nhận một lần).
  function suggestOutcomes(lesson,textValue,limit=3){
    const outs=(Array.isArray(lesson?.outcomes)?lesson.outcomes:[]).map(kText),ids=lessonOutcomeIds(lesson);
    const uni=s=>new Set(kPlain(s).split(/[^a-z0-9]+/).filter(x=>x.length>1));
    const tUni=uni(textValue);
    return outs.map((o,i)=>{
      let score=textSimilarity(o,textValue);
      if(!score)score=Math.round(30*jaccardSets(uni(o),tUni))/100;
      else score=Math.round(100*score)/100;
      return {index:i,id:ids[i],text:o,score};
    }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.index-b.index).slice(0,limit);
  }
  const kSubj=x=>kNorm(x?.subject_name||'Tin học');
  const sameLesson=(a,b)=>Number(a?.grade)===Number(b?.grade)&&kSubj(a)===kSubj(b)&&kNorm(a?.lesson_code)===kNorm(b?.lesson_code);
  const matrixLocked=m=>['locked','published','archived'].includes(m?.status)||m?.matrix_locked===true||m?.spec_locked===true;
  // Lưu một bài PPCT: gán/giữ mã YCCĐ, rồi cập nhật câu hỏi (mã + chữ YCCĐ mới) và yêu cầu của ma trận chưa khóa (mã + vị trí mới).
  // Sửa trực tiếp trên mảng questions/matrices truyền vào. Ma trận đã khóa giữ nguyên (bản chụp đã chốt).
  function syncOutcomeIds(lesson,previous,{questions=[],matrices=[]}={}){
    const r=assignOutcomeIds(lesson,previous);
    const next={...lesson,outcome_ids:r.outcome_ids,outcome_id_next:r.outcome_id_next};
    const outs=(Array.isArray(next.outcomes)?next.outcomes:[]).map(kText);
    const prevIds=previous?lessonOutcomeIds(previous):[],prevTexts=(Array.isArray(previous?.outcomes)?previous.outcomes:[]).map(kText);
    let qn=0,mn=0;
    for(const q of questions){
      if(!q||q.review_status==='archived'||!sameLesson(q,next))continue;
      let id=q.learning_outcome_id&&r.outcome_ids.includes(q.learning_outcome_id)?q.learning_outcome_id:null;
      if(!id){const k=prevTexts.findIndex(t=>outcomeKey(t)===outcomeKey(q.learning_outcome));if(k>=0&&r.outcome_ids.includes(prevIds[k]))id=prevIds[k];}
      if(!id){const i=outs.findIndex(t=>outcomeKey(t)===outcomeKey(q.learning_outcome));if(i>=0)id=r.outcome_ids[i];}
      if(!id)continue;
      const text=outs[r.outcome_ids.indexOf(id)];
      if(q.learning_outcome_id!==id||q.learning_outcome!==text){q.learning_outcome_id=id;q.learning_outcome=text;qn++;}
    }
    for(const m of matrices){
      if(!m||matrixLocked(m)||Number(m.grade)!==Number(next.grade)||kSubj(m)!==kSubj(next))continue;
      let touched=false;
      for(const req of Array.isArray(m.requirements)?m.requirements:[]){
        if(!req||req.outcome_mode==='any'||kNorm(req.lesson_code)!==kNorm(next.lesson_code))continue;
        let id=req.ppct_outcome_id&&r.outcome_ids.includes(req.ppct_outcome_id)?req.ppct_outcome_id:null;
        if(!id&&Number.isInteger(req.ppct_outcome_index))id=(previous?prevIds:lessonOutcomeIds(next))[req.ppct_outcome_index]||null;
        if(!id||!r.outcome_ids.includes(id))continue;
        const idx=r.outcome_ids.indexOf(id);
        if(req.ppct_outcome_id!==id||req.ppct_outcome_index!==idx){req.ppct_outcome_id=id;req.ppct_outcome_index=idx;touched=true;}
      }
      if(touched)mn++;
    }
    return {lesson:next,renamed:r.renamed,removed:r.removed,questions_updated:qn,matrices_updated:mn};
  }

  // So khớp chữ YCCĐ: bỏ khác biệt hoa/thường, khoảng trắng, gạch đầu dòng và dấu câu cuối câu.
  function outcomeKey(t){return String(kText(t)??'').normalize('NFC').toLowerCase().replace(/[\s ]+/g,' ').trim().replace(/^[-–—•+*\s]+/,'').replace(/[\s.;:,!?…]+$/u,'');}
  function ppctPeriodsOf(lesson){
    const out=[];
    for(const o of Array.isArray(lesson?.occurrences)?lesson.occurrences:[]){
      for(const m of String(o?.ppct_raw||'').matchAll(/(\d+)\s*(?:[-–]\s*(\d+))?/g)){const a=Number(m[1]),b=m[2]?Number(m[2]):a;if(b>=a&&b-a<40)for(let k=a;k<=b;k++)out.push(k);}
    }
    return out.sort((a,b)=>a-b);
  }
  function outcomeUsage(lesson,id,text,{questions=[],matrices=[]}={}){
    const key=outcomeKey(text);let q=0,m=0;
    for(const x of questions){if(!x||x.review_status==='archived'||!sameLesson(x,lesson))continue;if(x.learning_outcome_id?x.learning_outcome_id===id:outcomeKey(x.learning_outcome)===key)q++;}
    for(const mx of matrices){if(!mx||mx.status==='archived'||Number(mx.grade)!==Number(lesson?.grade)||kSubj(mx)!==kSubj(lesson))continue;
      if((Array.isArray(mx.requirements)?mx.requirements:[]).some(r=>r&&r.outcome_mode!=='any'&&kNorm(r.lesson_code)===kNorm(lesson.lesson_code)&&r.ppct_outcome_id===id))m++;}
    return {questions:q,matrices:m};
  }
  /**
   * Nhập PPCT là hợp nhất có so sánh, không ghi đè: so từng bài theo mã bài với PPCT đang có.
   * - bài mới: thêm; bài đã có: cập nhật, giữ mã YCCĐ cũ cho YCCĐ trùng chữ hoặc sửa nhẹ;
   * - bài có YCCĐ đang được câu hỏi/ma trận dùng mà tệp mới bỏ đi: 'conflict'. Mặc định bỏ qua bài đó;
   *   với keepUsed=true thì cập nhật bài nhưng giữ lại các YCCĐ đang dùng (không để câu hỏi mồ côi);
   * - bài có trong PPCT mà không có trong tệp: giữ nguyên (báo ở `absent`).
   */
  function ppctImportPlan(existing,incoming,{questions=[],matrices=[],keepUsed=false}={}){
    const prevBy=new Map((Array.isArray(existing)?existing:[]).map(l=>[kNorm(l.lesson_code),l]));
    const summary={new:0,changed:0,unchanged:0,conflict:0},lessons=[];
    const keys=a=>(Array.isArray(a)?a:[]).map(outcomeKey);
    const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    for(const inc of Array.isArray(incoming)?incoming:[]){
      const prev=prevBy.get(kNorm(inc.lesson_code));
      if(!prev){const r=assignOutcomeIds(inc,null);lessons.push({...inc,outcome_ids:r.outcome_ids,outcome_id_next:r.outcome_id_next,status:'new',changes:[]});summary.new++;continue;}
      const merged={...prev,...inc,subject_name:prev.subject_name||inc.subject_name,created_at:prev.created_at||inc.created_at};
      if(!(Array.isArray(inc.outcomes)&&inc.outcomes.length))merged.outcomes=Array.isArray(prev.outcomes)?prev.outcomes.slice():[];
      const r=assignOutcomeIds(merged,prev);
      merged.outcome_ids=r.outcome_ids;merged.outcome_id_next=r.outcome_id_next;
      const prevIds=lessonOutcomeIds(prev),prevOuts=(prev.outcomes||[]).map(kText);
      const removedUsed=r.removed.map(id=>{const k=prevIds.indexOf(id);const text=prevOuts[k]||'';return {id,text,...outcomeUsage(prev,id,text,{questions,matrices})};}).filter(x=>x.questions+x.matrices>0);
      const changes=[];
      const nameOf=l=>String(l.lesson_name_source||l.lesson_name||'').trim();
      if(nameOf(prev)!==nameOf(merged))changes.push({field:'Tên bài',old:nameOf(prev),new:nameOf(merged)});
      if(String(prev.topic_source||prev.topic||'').trim()!==String(merged.topic_source||merged.topic||'').trim())changes.push({field:'Chủ đề',old:prev.topic_source||prev.topic||'',new:merged.topic_source||merged.topic||''});
      if(!same(keys(prev.outcomes),keys(merged.outcomes)))changes.push({field:'Yêu cầu cần đạt',old:prevOuts,new:(merged.outcomes||[]).map(kText)});
      if(!same(ppctPeriodsOf(prev),ppctPeriodsOf(merged)))changes.push({field:'Tiết PPCT',old:ppctPeriodsOf(prev).join(', '),new:ppctPeriodsOf(merged).join(', ')});
      const comp=l=>(Array.isArray(l.digital_competencies)?l.digital_competencies:[]).map(x=>String(x).trim()).filter(Boolean);
      if(!same(comp(prev),comp(merged)))changes.push({field:'Phát triển năng lực số & AI',old:comp(prev),new:comp(merged)});
      if((prev.section||'core')!==(merged.section||'core'))changes.push({field:'Phân loại',old:prev.section||'core',new:merged.section||'core'});
      let status=changes.length?'changed':'unchanged',conflict;
      if(removedUsed.length){
        status='conflict';
        conflict={reason:`Tệp mới bỏ ${removedUsed.length} YCCĐ đang được câu hỏi hoặc ma trận dùng.`,outcomes:removedUsed.map(x=>`${x.text} (${x.questions} câu hỏi, ${x.matrices} ma trận)`),removed:removedUsed};
        if(keepUsed){merged.outcomes=[...(merged.outcomes||[]),...removedUsed.map(x=>x.text)];merged.outcome_ids=[...merged.outcome_ids,...removedUsed.map(x=>x.id)];}
      }
      summary[status]++;
      lessons.push({...merged,status,changes,...(conflict?{conflict}:{})});
    }
    const inFile=new Set(lessons.map(l=>kNorm(l.lesson_code)));
    const absent=(Array.isArray(existing)?existing:[]).filter(l=>!inFile.has(kNorm(l.lesson_code))).map(l=>l.lesson_code);
    return {lessons,summary,absent};
  }
  // Kiểm tra PPCT của một khối sau khi nhập/sửa: tiết liên tục, đủ 4 tiết kiểm tra đúng tuần,
  // YCCĐ hợp lệ, và câu hỏi trong ngân hàng không bị "mồ côi" (mất bài hoặc mất YCCĐ).
  function ppctIntegrity(lessons,{questions=[],grade,subject='Tin học',expectedWeeks={KTGK1:10,KTCK1:16,KTGK2:26,KTCK2:31}}={}){
    const list=(Array.isArray(lessons)?lessons:[]).filter(l=>l&&(grade==null||Number(l.grade)===Number(grade)));
    const alerts=[];
    const core=list.filter(l=>(l.section||'core')!=='elective_topic');
    const seen=new Map();
    for(const l of core)for(const p of ppctPeriodsOf(l))seen.set(p,[...(seen.get(p)||[]),l.lesson_code]);
    const nums=[...seen.keys()].sort((a,b)=>a-b),max=nums.length?nums[nums.length-1]:0;
    const gaps=[];for(let p=1;p<=max;p++)if(!seen.has(p))gaps.push(p);
    const dups=nums.filter(p=>seen.get(p).length>1).map(p=>`tiết ${p} (${seen.get(p).join(', ')})`);
    if(gaps.length)alerts.push({level:'warn',code:'ppct_gap',text:`Thiếu tiết PPCT: ${gaps.slice(0,12).join(', ')}${gaps.length>12?'…':''}. Kiểm tra lại dòng bị mất khi nhập.`});
    if(dups.length)alerts.push({level:'warn',code:'ppct_dup',text:`Một tiết gán cho nhiều bài: ${dups.slice(0,6).join('; ')}.`});
    const weekOf=l=>{const w=String((l.occurrences||[])[0]?.week_raw||'');const m=/(\d+)/.exec(w);return m?Number(m[1]):null;};
    const labels={KTGK1:'Kiểm tra giữa HK1',KTCK1:'Kiểm tra cuối HK1',KTGK2:'Kiểm tra giữa HK2',KTCK2:'Kiểm tra cuối HK2'};
    if(core.length){
      for(const code of Object.keys(labels)){
        const l=core.find(x=>kNorm(x.lesson_code)===kNorm(code));
        if(!l){alerts.push({level:'warn',code:'ppct_assessment_missing',text:`Chưa có tiết ${labels[code]} (${code}) trong PPCT.`});continue;}
        const w=weekOf(l),want=expectedWeeks&&expectedWeeks[code];
        if(want&&w&&w!==want)alerts.push({level:'warn',code:'ppct_assessment_week',text:`${labels[code]} đang ở tuần ${w}, kế hoạch kiểm tra đánh giá của tổ ghi tuần ${want}.`});
      }
    }
    const NLS=/(^|\s)\d+\.\d+\.(?:NC|TC|CB)\d|(^|\s)\d+\.C\d\.\d/i;
    const noOutcome=[],nlsInOutcome=[];
    for(const l of list){
      if(!['core','elective_topic',undefined,''].includes(l.section))continue;
      const outs=(Array.isArray(l.outcomes)?l.outcomes:[]).map(kText).filter(Boolean);
      if(!outs.length)noOutcome.push(l.lesson_code);
      if(outs.some(o=>NLS.test(o)))nlsInOutcome.push(l.lesson_code);
    }
    if(noOutcome.length)alerts.push({level:'warn',code:'ppct_no_outcome',text:`Bài chưa có YCCĐ: ${noOutcome.join(', ')}.`});
    if(nlsInOutcome.length)alerts.push({level:'warn',code:'ppct_nls_in_outcome',text:`YCCĐ có lẫn mã năng lực số (thường do đọc lệch cột): ${nlsInOutcome.join(', ')}.`});
    const qs=(Array.isArray(questions)?questions:[]).filter(q=>q&&q.review_status!=='archived'&&(grade==null||Number(q.grade)===Number(grade))&&kNorm(q.subject_name||'Tin học')===kNorm(subject||'Tin học'));
    let noLesson=0,noOut=0;const sample=[];
    for(const q of qs){
      const l=list.find(x=>kNorm(x.lesson_code)===kNorm(q.lesson_code));
      if(!l){noLesson++;if(sample.length<5)sample.push(q.lesson_code||'(trống)');continue;}
      if(!(q.learning_outcome_id||q.learning_outcome))continue;
      if(!resolveOutcome(l,{id:q.learning_outcome_id,text:q.learning_outcome}))noOut++;
    }
    if(noLesson||noOut)alerts.push({level:'warn',code:'ppct_orphan_questions',text:`${noLesson+noOut} câu hỏi mất liên kết với PPCT: ${noLesson} câu có mã bài không còn trong PPCT${sample.length?` (${[...new Set(sample)].join(', ')})`:''}, ${noOut} câu có YCCĐ không còn trong bài.`,count:noLesson+noOut});
    else if(qs.length&&list.length)alerts.push({level:'ok',code:'ppct_orphan_questions',text:`Tất cả ${qs.length} câu hỏi của khối đều tìm thấy bài và YCCĐ trong PPCT.`,count:0});
    return {alerts,periods:max,gaps,duplicates:dups};
  }
  // ---------------------------------------------------------------------------
  // Nhập ma trận của giáo viên khác: ghép bài và YCCĐ với PPCT (KHDH) của khối.
  // Ma trận giữ nguyên câu chữ gốc (source_text); liên kết ngân hàng bằng mã YCCĐ của KHDH.
  // Không bao giờ tự gán khi chưa chắc: gần khớp hoặc không khớp phải để giáo viên xác nhận.
  // ---------------------------------------------------------------------------
  const MX_OUTCOME_NEAR=0.35,MX_OUTCOME_MARGIN=0.08,MX_LESSON_MIN=0.55,MX_LESSON_MARGIN=0.12;
  const mxWords=t=>new Set(kPlain(t).replace(/[^a-z0-9\s]/g,' ').split(/\s+/).filter(w=>w.length>1));
  const mxJaccard=(a,b)=>{const x=mxWords(a),y=mxWords(b);if(!x.size||!y.size)return 0;let n=0;for(const w of x)if(y.has(w))n++;return n/(x.size+y.size-n);};
  function mxLessonTitleCore(t){
    return String(t||'').normalize('NFC').replace(/^\s*(?:CĐ|CD|Chủ\s*đề)\s*\d+[a-z]?\s*[-–—.:]\s*/i,'').replace(/^\s*(?:Bài|Bải)\s+\d+[a-z]?\s*[-–—.:]\s*/i,'').replace(/^\s*\d+[a-z]?\s*[.)]\s*/i,'').replace(/\s*\((?:tt|tiếp(?:\s*theo)?|tiết\s*\d+)\)\s*$/i,'').trim();
  }
  /** Ghép một tên bài trong ma trận với PPCT: "Bài 8a…"/"CĐ1 - Bài 1…" theo số bài; còn lại theo tên. */
  function matchMatrixLesson(title,lessons){
    const list=(Array.isArray(lessons)?lessons:[]).filter(l=>l&&!['assessment','review'].includes(l.section));
    const nums=[...String(title||'').matchAll(/(?:^|[\s(\-–—])(?:Bài|Bải)\s+(\d+[a-zA-Z]?)\b/gi)];
    if(nums.length>1)return {lesson_code:null,how:'nhieu_bai',score:0,candidates:[]};
    const m=nums[0];
    if(m){const code='B'+m[1].toLowerCase();const hit=list.find(l=>kNorm(l.lesson_code)===kNorm(code));if(hit)return {lesson_code:hit.lesson_code,how:'so_bai',score:1,candidates:[]};}
    const core=mxLessonTitleCore(title);
    const ranked=list.map(l=>({lesson_code:l.lesson_code,title:String(l.lesson_name_source||l.lesson_name||''),score:Math.max(mxJaccard(core,mxLessonTitleCore(l.lesson_name_source||l.lesson_name)),editSimilarity(core,mxLessonTitleCore(l.lesson_name_source||l.lesson_name)))})).sort((a,b)=>b.score-a.score);
    const best=ranked[0],second=ranked[1];
    if(best&&(outcomeKey(core)===outcomeKey(mxLessonTitleCore(best.title))||(best.score>=MX_LESSON_MIN&&(!second||best.score-second.score>=MX_LESSON_MARGIN))))return {lesson_code:best.lesson_code,how:'ten',score:Math.round(best.score*100)/100,candidates:ranked.slice(0,3)};
    return {lesson_code:null,how:'chua_khop',score:best?Math.round(best.score*100)/100:0,candidates:ranked.slice(0,3)};
  }
  /** Bỏ phần đánh số câu "(Câu 1, 2)", gạch đầu dòng, nhãn mức độ ở đầu một dòng YCCĐ của ma trận. */
  function mxCleanOutcome(t){
    return String(t||'').normalize('NFC').replace(/\(\s*c[âa]u\b[^)]*\)/gi,'').replace(/^\s*(?:nhận\s*biết|thông\s*hiểu|vận\s*dụng(?:\s*cao)?)\s*[:.-]?\s*/i,'').replace(/^[\s\-–—•+*]+/,'').replace(/[\s.]*(?:nhận\s*biết|thông\s*hiểu|vận\s*dụng(?:\s*cao)?)\s*:?\s*$/i,'').replace(/\s+([.,;:])/g,'$1').replace(/\s+/g,' ').trim();
  }
  /** Ghép một dòng YCCĐ của ma trận với YCCĐ của bài trong PPCT. */
  function matchMatrixOutcome(text,lesson){
    const outs=(Array.isArray(lesson?.outcomes)?lesson.outcomes:[]).map(kText),ids=lessonOutcomeIds(lesson);
    const clean=mxCleanOutcome(text);
    if(!outs.length)return {status:'khong',index:null,id:null,score:0,candidates:[],clean};
    const exact=outs.findIndex(o=>outcomeKey(o)===outcomeKey(clean));
    if(exact>=0)return {status:'khop',index:exact,id:ids[exact],score:1,candidates:[{index:exact,id:ids[exact],text:outs[exact],score:1}],clean};
    const ranked=outs.map((o,i)=>({index:i,id:ids[i],text:o,score:Math.round(Math.max(editSimilarity(clean,o),mxJaccard(clean,o))*100)/100})).sort((a,b)=>b.score-a.score);
    const best=ranked[0],second=ranked[1];
    const near=best.score>=MX_OUTCOME_NEAR&&(!second||best.score-second.score>=MX_OUTCOME_MARGIN);
    return {status:near?'gan':'khong',index:near?best.index:null,id:near?best.id:null,score:best.score,candidates:ranked.slice(0,4),clean};
  }
  /**
   * Áp dụng ghép bài + YCCĐ cho ma trận vừa nhập. Trả về ma trận đã đổi mã bài theo PPCT và báo cáo
   * từng bài, từng yêu cầu. Yêu cầu 'khop' được gán mã YCCĐ; 'gan'/'khong' để trống mã (ppct_outcome_index
   * = null) và đánh dấu `match.confirmed=false` để giáo viên chọn. Câu chữ gốc giữ ở `source_text`.
   */
  function reconcileMatrixImport(matrix,ppctLessons,{grade,subject}={}){
    const m=JSON.parse(JSON.stringify(matrix||{}));
    const g=Number(grade||m.grade);
    const lessons=(Array.isArray(ppctLessons)?ppctLessons:[]).filter(l=>Number(l.grade)===g&&(!subject||kNorm(l.subject_name||'Tin học')===kNorm(subject)));
    const codeMap=new Map(),lessonReport=[];
    for(const l of Array.isArray(m.lessons)?m.lessons:[]){
      const title=l.title||l.lesson_name||l.lesson_name_source||l.lesson_code;
      const r=matchMatrixLesson(title,lessons);
      const target=r.lesson_code||l.lesson_code;
      codeMap.set(kNorm(l.lesson_code),target);
      lessonReport.push({source_code:l.lesson_code,source_title:title,lesson_code:r.lesson_code,how:r.how,score:r.score,candidates:r.candidates});
      l.source_title=l.source_title||title;
      l.lesson_code=target;
      const pl=lessons.find(x=>kNorm(x.lesson_code)===kNorm(target));
      if(pl&&r.lesson_code){l.title=String(pl.lesson_name_source||pl.lesson_name||title).replace(/^\s*Bài\s+\S+\s*[.:-]\s*/i,'');l.topic=l.topic||pl.topic_source||pl.topic;}
    }
    const reqReport=[];
    for(const req of Array.isArray(m.requirements)?m.requirements:[]){
      if(codeMap.has(kNorm(req.lesson_code)))req.lesson_code=codeMap.get(kNorm(req.lesson_code));
      if(req.outcome_mode==='any'){reqReport.push({id:req.id,status:'moi_yccd',confirmed:true});continue;}
      const pl=lessons.find(x=>kNorm(x.lesson_code)===kNorm(req.lesson_code));
      const src=req.source_text||req.text||'';
      req.source_text=src;
      const byId=pl&&req.ppct_outcome_id?resolveOutcome(pl,{id:req.ppct_outcome_id}):null;
      const r=byId?{status:'khop',index:byId.index,id:byId.id,score:1,candidates:[],clean:mxCleanOutcome(src)}:(pl?matchMatrixOutcome(src,pl):{status:'khong',index:null,id:null,score:0,candidates:[],clean:mxCleanOutcome(src)});
      if(r.status==='khop'){req.ppct_outcome_index=r.index;req.ppct_outcome_id=r.id;}
      else{req.ppct_outcome_index=null;delete req.ppct_outcome_id;}
      req.match={status:r.status,confirmed:r.status==='khop',suggested_index:r.index,score:r.score,candidates:r.candidates};
      reqReport.push({id:req.id,lesson_code:req.lesson_code,level:req.level,source_text:src,status:r.status,score:r.score,suggested:r.index,candidates:r.candidates,confirmed:r.status==='khop',lesson_found:!!pl});
    }
    const count=s=>reqReport.filter(x=>x.status===s).length;
    return {matrix:m,lessons:lessonReport,requirements:reqReport,summary:{lessons:lessonReport.length,lessons_unmatched:lessonReport.filter(x=>!x.lesson_code).length,khop:count('khop'),gan:count('gan'),khong:count('khong'),pending:reqReport.filter(x=>!x.confirmed).length}};
  }
  /**
   * Giáo viên chọn cho từng yêu cầu: { [reqId]: index | 'any' | 'outside' }. Trả về ma trận đã áp dụng
   * và danh sách yêu cầu còn chưa xác nhận.
   */
  function applyMatrixOutcomeChoices(matrix,ppctLessons,choices={}){
    const m=JSON.parse(JSON.stringify(matrix||{}));
    const lessons=(Array.isArray(ppctLessons)?ppctLessons:[]).filter(l=>Number(l.grade)===Number(m.grade));
    const pending=[];
    for(const req of Array.isArray(m.requirements)?m.requirements:[]){
      const c=choices[req.id];
      if(c===undefined){if(req.match&&!req.match.confirmed)pending.push(req.id);continue;}
      const pl=lessons.find(x=>kNorm(x.lesson_code)===kNorm(req.lesson_code));
      if(c==='any'){req.outcome_mode='any';req.ppct_outcome_index=null;delete req.ppct_outcome_id;delete req.outside_khdh;}
      else if(c==='outside'){delete req.outcome_mode;req.ppct_outcome_index=null;delete req.ppct_outcome_id;req.outside_khdh=true;}
      else{const hit=pl?resolveOutcome(pl,{index:Number(c)}):null;if(!hit){pending.push(req.id);continue;}delete req.outcome_mode;delete req.outside_khdh;req.ppct_outcome_index=hit.index;req.ppct_outcome_id=hit.id;}
      req.match={...(req.match||{}),confirmed:true,choice:c};
    }
    return {matrix:m,pending};
  }
  // Nhóm câu trong ngân hàng: khóa nhóm = khối · môn · bài · mức độ · dạng (đúng một ô của ma trận 2D).
  // Đề cương bốc ngẫu nhiên k câu trong từng nhóm (revisions/propose với counts theo khóa "bài|dạng|mức độ").
  function questionGroups(questions,{grade,subject='Tin học',lessons=[]}={}){
    const LV=['Biết','Hiểu','Vận dụng','Vận dụng cao'],KD=['MC','YN','SHORT','ES'];
    const order=new Map((Array.isArray(lessons)?lessons:[]).map((l,i)=>[kNorm(l.lesson_code),i]));
    const map=new Map();
    for(const q of Array.isArray(questions)?questions:[]){
      if(!q||q.review_status==='archived')continue;
      if(grade!=null&&grade!==''&&Number(q.grade)!==Number(grade))continue;
      if(subject&&kNorm(q.subject_name||'Tin học')!==kNorm(subject))continue;
      const level=LV.find(x=>cellLevel(x)===cellLevel(q.level))||String(q.level||'').trim(),kind=String(q.type||'').toUpperCase();
      const key=[String(q.lesson_code||'').trim(),kind,level].join('|');
      if(!map.has(key))map.set(key,{key,grade:Number(q.grade),lesson_code:String(q.lesson_code||'').trim(),kind,level,approved:0,other:0,ids:[]});
      const g=map.get(key);g.ids.push(q.id);if(q.review_status==='approved')g.approved++;else g.other++;
    }
    return [...map.values()].sort((a,b)=>(order.get(kNorm(a.lesson_code))??999)-(order.get(kNorm(b.lesson_code))??999)||String(a.lesson_code).localeCompare(String(b.lesson_code),'vi',{numeric:true})||LV.indexOf(a.level)-LV.indexOf(b.level)||KD.indexOf(a.kind)-KD.indexOf(b.kind));
  }
  // Nhóm câu do giáo viên tự gom (bank.question_groups): mọi câu phải cùng khối, môn, bài, mức độ, dạng
  // để nhóm nằm trọn trong một ô ma trận. Trả về {ok, errors, fields} (fields: grade, subject_name, lesson_code, level, kind).
  function validateQuestionGroup(group,questions){
    const errors=[];
    const name=String(group?.name||'').trim();
    if(!name)errors.push('Cần đặt tên nhóm.');
    if(name.length>80)errors.push('Tên nhóm tối đa 80 kí tự.');
    const ids=[...new Set(Array.isArray(group?.question_ids)?group.question_ids.map(String):[])];
    const qs=ids.map(id=>(Array.isArray(questions)?questions:[]).find(q=>q&&String(q.id)===id)).filter(Boolean);
    if(qs.length<2)errors.push('Một nhóm cần ít nhất 2 câu hỏi có trong ngân hàng.');
    if(qs.length!==ids.length)errors.push(`${ids.length-qs.length} câu không còn trong ngân hàng.`);
    const LV=['Biết','Hiểu','Vận dụng','Vận dụng cao'];
    const sig=q=>[Number(q.grade),kNorm(q.subject_name||'Tin học'),kNorm(q.lesson_code),cellLevel(q.level),String(q.type||'').toUpperCase()].join('|');
    const sigs=[...new Set(qs.map(sig))];
    if(sigs.length>1)errors.push('Các câu trong nhóm phải cùng khối, môn, bài, mức độ và dạng câu (để nhóm nằm trọn trong một ô ma trận).');
    const q0=qs[0]||{};
    const fields={grade:Number(q0.grade)||null,subject_name:q0.subject_name||'Tin học',lesson_code:String(q0.lesson_code||'').trim(),level:LV.find(x=>cellLevel(x)===cellLevel(q0.level))||String(q0.level||''),kind:String(q0.type||'').toUpperCase(),question_ids:qs.map(q=>q.id),name};
    return {ok:!errors.length,errors,fields};
  }
  const fnv=t=>{let h=0x811c9dc5;for(const ch of String(t)){h^=ch.codePointAt(0);h=Math.imul(h,0x01000193)>>>0;}return h.toString(16).padStart(8,'0');};
  /**
   * Áp số câu bốc từ nhóm tự gom vào kết quả đề xuất đề cương (cells[].question_ids).
   * counts: {groupId: k}. Trong ô của nhóm, bốc ngẫu nhiên k câu đã duyệt của nhóm (chưa có trong đề cương),
   * thay cho cùng số câu khác của ô đó; nếu ô có ít câu hơn tổng các nhóm thì thêm vào.
   */
  function applyQuestionGroupCounts(proposal,groups,counts,questions,{seed=''}={}){
    const out=JSON.parse(JSON.stringify(proposal||{}));
    const cells=Array.isArray(out.cells)?out.cells:[];
    const warnings=Array.isArray(out.warnings)?out.warnings:[];
    const byId=new Map((Array.isArray(questions)?questions:[]).map(q=>[String(q.id),q]));
    const chosen=new Set(cells.flatMap(c=>c.question_ids||[]).map(String));
    const sameCell=(c,g)=>kNorm(c.lesson_code)===kNorm(g.lesson_code)&&cellLevel(c.level)===cellLevel(g.level)&&String(c.type||c.kind||'').toUpperCase()===String(g.kind||'').toUpperCase();
    for(const g of Array.isArray(groups)?groups:[]){
      const k=Math.max(0,Math.floor(Number(counts?.[g.id])||0));
      if(!k)continue;
      const cell=cells.find(c=>sameCell(c,g));
      if(!cell){warnings.push(`Nhóm "${g.name}" (${g.lesson_code} · ${g.level}) không thuộc ô nào của ma trận đang dùng; bỏ qua.`);continue;}
      const pool=(g.question_ids||[]).map(id=>byId.get(String(id))).filter(q=>q&&q.review_status==='approved'&&!chosen.has(String(q.id)))
        .sort((a,b)=>fnv(seed+':'+g.id+':'+a.id).localeCompare(fnv(seed+':'+g.id+':'+b.id)));
      const already=(cell.question_ids||[]).filter(id=>(g.question_ids||[]).map(String).includes(String(id))).length;
      const need=Math.max(0,k-already);
      const picks=pool.slice(0,need);
      if(picks.length<need)warnings.push(`Nhóm "${g.name}" chỉ còn ${already+picks.length} câu đã duyệt dùng được, ít hơn ${k} câu đã đặt.`);
      const groupIds=new Set((g.question_ids||[]).map(String));
      const fixed=new Set((cell.group_picks||[]).map(String));
      const ids=(cell.question_ids||[]).map(String);
      for(const q of picks){
        const idx=[...ids.keys()].reverse().find(i=>!groupIds.has(ids[i])&&!fixed.has(ids[i]));
        if(idx!==undefined&&ids.length>=Number(cell.requested||ids.length)){chosen.delete(ids[idx]);ids.splice(idx,1);}
        ids.push(String(q.id));chosen.add(String(q.id));fixed.add(String(q.id));
      }
      cell.question_ids=ids;cell.group_picks=[...fixed];cell.revision_count=ids.length;
      (cell.groups=cell.groups||[]).push({id:g.id,name:g.name,requested:k,picked:already+picks.length});
    }
    out.question_ids=cells.flatMap(c=>c.question_ids||[]);
    if(typeof out.total==='number'||out.total===undefined)out.total=out.question_ids.length;
    out.warnings=warnings;
    return out;
  }
  // Đề cương đếm theo điểm (quyết định giáo viên 01/12/2026): đề có đúng (10 − abilityPoints) điểm từ đề cương,
  // abilityPoints điểm "năng lực" lấy ngoài đề cương. Chọn tập vị trí năng lực có tổng điểm đúng bằng abilityPoints,
  // ít câu nhất (để số câu từ đề cương vẫn cao), ưu tiên Vận dụng cao → Biết và Tự luận → Trắc nghiệm.
  // items: [{idx, points, level, kind}] chỉ gồm vị trí còn câu ngoài đề cương. Trả về mảng idx hoặc null.
  function pickAbilitySlots(items,abilityPoints=1,options={}){
    const target=Math.round(Number(abilityPoints)*100);
    if(!(target>0))return [];
    const exclude=new Set(Array.isArray(options?.excludeKinds)?options.excludeKinds.map(k=>String(k||'').toUpperCase()):(options?.keepEsInRevision?['ES']:[]));
    const lv={'Vận dụng cao':4,'Vận dụng':3,'Hiểu':2,'Biết':1},kr={ES:4,SHORT:3,YN:2,MC:1};
    const list=(Array.isArray(items)?items:[]).filter(x=>!exclude.has(String(x.kind||'').toUpperCase())).map(x=>({...x,c:Math.round(Number(x.points)*100),r:(lv[x.level]||0)*10+(kr[String(x.kind||'').toUpperCase()]||0)})).filter(x=>x.c>0&&x.c<=target);
    // best[s] = {n, r, pick}: ít câu nhất, rồi tổng ưu tiên lớn nhất.
    const best=new Array(target+1).fill(null);best[0]={n:0,r:0,pick:[]};
    for(const it of list){
      for(let s=target;s>=it.c;s--){
        const prev=best[s-it.c];if(!prev)continue;
        const cand={n:prev.n+1,r:prev.r+it.r,pick:[...prev.pick,it.idx]};
        const cur=best[s];
        if(!cur||cand.n<cur.n||(cand.n===cur.n&&cand.r>cur.r))best[s]=cand;
      }
    }
    return best[target]?best[target].pick:null;
  }
  // Tệp "Tiết theo PPCT" (không có YCCĐ): chỉ đối chiếu từng tiết với PPCT đang có, không ghi.
  function ppctTietCompare(existing,incoming){
    const map=list=>{const m=new Map();for(const l of Array.isArray(list)?list:[])for(const p of ppctPeriodsOf(l))m.set(p,l);return m;};
    const have=map(existing),file=map(incoming),rows=[];
    const label=l=>l?`${l.lesson_code} · ${String(l.lesson_name_source||l.lesson_name||'').trim()}`:'—';
    const nameKey=l=>kNorm(String(l?.lesson_name_source||l?.lesson_name||'').replace(/^bài\s+\S+\s*[.:-]\s*/i,''));
    for(const p of [...new Set([...have.keys(),...file.keys()])].sort((a,b)=>a-b)){
      const a=have.get(p),b=file.get(p);
      const state=!a?'thieu_trong_ppct':!b?'thieu_trong_tep':(kNorm(a.lesson_code)!==kNorm(b.lesson_code)?'khac_bai':(nameKey(a)!==nameKey(b)&&/^B/i.test(a.lesson_code)?'khac_ten':'khop'));
      rows.push({period:p,state,ppct:label(a),file:label(b)});
    }
    const count=s=>rows.filter(r=>r.state===s).length;
    return {rows,total:rows.length,matched:count('khop'),mismatched:rows.length-count('khop'),by_state:{khac_bai:count('khac_bai'),khac_ten:count('khac_ten'),thieu_trong_ppct:count('thieu_trong_ppct'),thieu_trong_tep:count('thieu_trong_tep')}};
  }
  // Chuẩn hóa dữ liệu cũ (một lần): lưu mã cho mọi YCCĐ trong PPCT; câu khớp chữ được lưu mã; câu lệch chữ
  // trả gợi ý để giáo viên chọn (mappings: {mã câu: mã YCCĐ}); ma trận chưa khóa lưu mã theo vị trí hiện tại.
  function normalizeOutcomeIds(data,{grade=null,subject=null,mappings={},apply=false}={}){
    const bank=data?.bank||{},ppct=Array.isArray(bank.ppct?.lessons)?bank.ppct.lessons:[];
    const inScope=x=>(grade===null||Number(x?.grade)===Number(grade))&&(!subject||kSubj(x)===kNorm(subject));
    const report={lessons_updated:0,questions_linked:0,questions_mapped:0,matrices_updated:0,unmatched:[],outside_ppct:0};
    const lessonsOut=ppct.map(l=>{
      if(!l||!inScope(l))return l;
      const ids=lessonOutcomeIds(l),has=Array.isArray(l.outcome_ids)&&l.outcome_ids.length===ids.length&&l.outcome_ids.every((x,i)=>x===ids[i]);
      if(has)return l;
      report.lessons_updated++;
      const numOf=id=>{const m=String(id).match(/YC(\d+)$/);return m?Number(m[1]):0;};
      return {...l,outcome_ids:ids,outcome_id_next:Math.max(Number(l.outcome_id_next)||0,Math.max(0,...ids.map(numOf))+1)};
    });
    const qs=Array.isArray(bank.questions)?bank.questions:[];
    const qsOut=qs.map(q=>{
      if(!q||q.review_status==='archived'||!inScope(q))return q;
      const l=lessonsOut.find(x=>x&&sameLesson(x,q));
      if(!l){report.outside_ppct++;return q;}
      const outs=(Array.isArray(l.outcomes)?l.outcomes:[]).map(kText),ids=lessonOutcomeIds(l);
      const mapped=mappings&&mappings[q.id];
      if(mapped&&ids.includes(mapped)){report.questions_mapped++;return {...q,learning_outcome_id:mapped,learning_outcome:outs[ids.indexOf(mapped)]};}
      const hit=resolveOutcome(l,{id:q.learning_outcome_id,text:q.learning_outcome});
      if(hit){if(q.learning_outcome_id===hit.id&&q.learning_outcome===hit.text)return q;report.questions_linked++;return {...q,learning_outcome_id:hit.id,learning_outcome:hit.text};}
      report.unmatched.push({question_id:q.id,grade:q.grade,lesson_code:q.lesson_code,learning_outcome:q.learning_outcome||'',question:String(q.question||'').replace(/\s+/g,' ').slice(0,120),suggestions:suggestOutcomes(l,q.learning_outcome,3)});
      return q;
    });
    const ms=Array.isArray(data?.matrices)?data.matrices:[];
    const msOut=ms.map(m=>{
      if(!m||matrixLocked(m)||!inScope(m))return m;
      let touched=false;
      const reqs=(Array.isArray(m.requirements)?m.requirements:[]).map(req=>{
        if(!req||req.outcome_mode==='any')return req;
        const l=lessonsOut.find(x=>x&&Number(x.grade)===Number(m.grade)&&kSubj(x)===kSubj(m)&&kNorm(x.lesson_code)===kNorm(req.lesson_code));
        const hit=l&&resolveOutcome(l,{id:req.ppct_outcome_id,index:req.ppct_outcome_index});
        if(!hit||req.ppct_outcome_id===hit.id)return req;
        touched=true;return {...req,ppct_outcome_id:hit.id,ppct_outcome_index:hit.index};
      });
      if(!touched)return m;report.matrices_updated++;return {...m,requirements:reqs};
    });
    report.changed=report.lessons_updated+report.questions_linked+report.questions_mapped+report.matrices_updated>0;
    if(apply&&report.changed){if(bank.ppct)bank.ppct.lessons=lessonsOut;bank.questions=qsOut;if(Array.isArray(data.matrices))data.matrices=msOut;}
    return report;
  }
  // Số câu tối thiểu lấy từ đề cương: LÀM TRÒN LÊN để không dưới tỉ lệ đặt ra (VD: 90% của 31 câu = ceil(27,9) = 28 câu = 90,3%).
  // Căn cứ: rules/01_phan_cong_va_bien_soan_de.md — 90% đề thi lấy từ hoặc bám sát đề cương (giáo viên chốt giữ tối thiểu 90%, 25/11/2026).
  const REVISION_MIN_PERCENT=90;
  function requiredRevisionCount(total,percent){
    const n=Number(total)||0;
    const pct=Number.isFinite(Number(percent))?Math.max(0,Math.min(100,Number(percent))):REVISION_MIN_PERCENT;
    if(n<=0||pct<=0)return 0;
    if(pct>=100)return n;
    return Math.min(n,Math.ceil(n*pct/100-1e-9));
  }
  function computeRevisionPlan(countsByType,opts={}){
    const TYPES=['MC','YN','SHORT','ES'];
    const clamp=v=>Math.max(0,Math.min(100,Math.round(Number(v))));
    const counts={};let total=0;
    TYPES.forEach(t=>{const n=Math.max(0,Math.floor(Number(countsByType?.[t])||0));if(n>0){counts[t]=n;total+=n;}});
    const present=TYPES.filter(t=>counts[t]>0);
    const typeCounts=opts.typeCounts&&typeof opts.typeCounts==='object'?opts.typeCounts:null;
    const hasTypeCounts=Boolean(typeCounts&&present.some(t=>typeCounts[t]!=null&&typeCounts[t]!==''&&Number.isFinite(Number(typeCounts[t]))));
    const typeTargets=opts.typeTargets&&typeof opts.typeTargets==='object'?opts.typeTargets:null;
    const hasOverall=opts.overallPercent!=null&&opts.overallPercent!==''&&Number.isFinite(Number(opts.overallPercent));
    const want={};
    const apportionRem=(rem,flex)=>{
      if(!flex.length)return;
      if(flex.length===1){want[flex[0]]=Math.min(counts[flex[0]],Math.max(0,rem));return;}
      const weights=flex.map(t=>counts[t]),sumW=weights.reduce((a,b)=>a+b,0);
      if(!sumW||rem<=0){flex.forEach(t=>{want[t]=0;});return;}
      const base=flex.map((t,i)=>Math.min(counts[t],Math.floor(rem*weights[i]/sumW)));
      let left=rem-base.reduce((a,b)=>a+b,0);
      const order=flex.map((t,i)=>({i,f:(rem*weights[i]/sumW)-base[i]})).sort((a,b)=>b.f-a.f||a.i-b.i);
      for(const o of order){if(left<=0)break;if(base[o.i]<counts[flex[o.i]]){base[o.i]++;left--;}}
      while(left>0){let moved=false;for(const i of flex.map((_,idx)=>idx)){if(left>0&&base[i]<counts[flex[i]]){base[i]++;left--;moved=true;}}if(!moved)break;}
      flex.forEach((t,i)=>{want[t]=base[i];});
    };
    let requiredTotal=0;
    let overallPercentOut=0;
    if(hasTypeCounts&&present.length){
      present.forEach(t=>{
        const rawC=typeCounts[t];
        if(rawC!=null&&rawC!==''&&Number.isFinite(Number(rawC))){
          want[t]=Math.max(0,Math.min(counts[t],Math.floor(Number(rawC))));
        }else{
          const rawP=typeTargets?.[t];
          const pctT=(rawP!=null&&rawP!==''&&Number.isFinite(Number(rawP)))?clamp(rawP):REVISION_MIN_PERCENT;
          want[t]=pctT<=0?0:(pctT>=100?counts[t]:Math.min(counts[t],Math.round(counts[t]*pctT/100)));
        }
        requiredTotal+=want[t];
      });
      overallPercentOut=total?Math.round(1000*requiredTotal/total)/10:0;
    }else if(hasOverall){
      const overallPct=clamp(opts.overallPercent);
      overallPercentOut=overallPct;
      requiredTotal=requiredRevisionCount(total,overallPct);
      if(typeTargets&&present.length){
        let pinned=[];
        if(Array.isArray(opts.pinnedTypes)){
          pinned=present.filter(t=>opts.pinnedTypes.includes(t)&&typeTargets[t]!=null&&typeTargets[t]!==''&&Number.isFinite(Number(typeTargets[t])));
        }else{
          const candidates=present.filter(t=>{
            const raw=typeTargets[t];if(raw==null||raw===''||!Number.isFinite(Number(raw)))return false;
            return t!=='MC'||(overallPct<100&&clamp(raw)===100);
          });
          pinned=candidates.length<present.length?candidates:candidates.filter(t=>t!=='MC');
        }
        let sumPinned=0;
        pinned.forEach(t=>{
          const pctT=clamp(typeTargets[t]);
          const w=pctT>=100?counts[t]:(pctT<=0?0:Math.min(counts[t],Math.floor(counts[t]*pctT/100+1e-9)));
          want[t]=w;sumPinned+=w;
        });
        if(sumPinned>requiredTotal){
          let over=sumPinned-requiredTotal;
          for(const t of TYPES){
            if(over<=0)break;
            if(want[t]>0){const cut=Math.min(want[t],over);want[t]-=cut;over-=cut;}
          }
          sumPinned=requiredTotal;
        }
        const flex=present.filter(t=>!pinned.includes(t));
        apportionRem(Math.max(0,requiredTotal-sumPinned),flex);
        present.forEach(t=>{if(want[t]==null)want[t]=0;});
        requiredTotal=present.reduce((s,t)=>s+(want[t]||0),0);
      }else{
        apportionRem(requiredTotal,present);
        requiredTotal=present.reduce((s,t)=>s+(want[t]||0),0);
      }
    }else if(typeTargets&&present.length){
      present.forEach(t=>{
        const raw=typeTargets[t];
        const pctT=(raw!=null&&raw!==''&&Number.isFinite(Number(raw)))?clamp(raw):REVISION_MIN_PERCENT;
        const w=pctT<=0?0:(pctT>=100?counts[t]:Math.min(counts[t],Math.round(counts[t]*pctT/100)));
        want[t]=w;requiredTotal+=w;
      });
      overallPercentOut=total?Math.round(1000*requiredTotal/total)/10:0;
    }else{
      overallPercentOut=REVISION_MIN_PERCENT;
      requiredTotal=requiredRevisionCount(total,REVISION_MIN_PERCENT);
      apportionRem(requiredTotal,present);
      requiredTotal=present.reduce((s,t)=>s+(want[t]||0),0);
    }
    const min90Req=requiredRevisionCount(total,REVISION_MIN_PERCENT);
    const by_type={};
    present.forEach(t=>{
      const n=counts[t],w=want[t]||0;
      by_type[t]={total:n,want:w,percent:Math.round(1000*w/n)/10,target_percent:Math.floor(100*w/n)};
    });
    return {
      total,
      required_total:requiredTotal,
      min_90_required:min90Req,
      below_min_90:requiredTotal<min90Req,
      overall_percent:overallPercentOut,
      actual_percent:total?Math.round(1000*requiredTotal/total)/10:0,
      by_type
    };
  }
  let _activeModalResolve=null;
  function ensureAppModalDialog(){
    if(typeof document==='undefined')return null;
    let dlg=document.getElementById('app-modal-dialog');
    if(!dlg&&document.body&&typeof document.createElement==='function'){
      dlg=document.createElement('dialog');
      dlg.id='app-modal-dialog';
      dlg.className='app-modal-dialog';
      dlg.setAttribute('aria-modal','true');
      document.body.appendChild(dlg);
    }
    return dlg||null;
  }
  function closeStaleModal(){
    const prevResolve=_activeModalResolve;
    _activeModalResolve=null;
    const dlg=typeof document!=='undefined'?document.getElementById('app-modal-dialog'):null;
    if(dlg&&dlg.open&&typeof dlg.close==='function'){try{dlg.close();}catch{}}
    if(typeof prevResolve==='function'){try{prevResolve(undefined);}catch{}}
  }
  function isLikelyDangerMessage(msg){
    const s=String(msg||'').trim();
    return /^(xóa|bạn có chắc chắn muốn xóa|bạn có chắc chắn muốn làm trống|khôi phục sẽ thay thế)/i.test(s)||/xóa vĩnh viễn|thay thế toàn bộ/i.test(s);
  }
  function uiConfirm(message,opts={}){
    const dlg=ensureAppModalDialog();
    if(!dlg||typeof dlg.showModal!=='function')return Promise.resolve(false);
    closeStaleModal();
    const danger=opts.danger!==undefined?Boolean(opts.danger):isLikelyDangerMessage(message);
    const title=opts.title||(danger?'Xác nhận thao tác quan trọng':'Xác nhận');
    const cancelText=opts.cancelText||'Hủy';
    const confirmText=opts.confirmText||(danger?'Xác nhận xóa':'Đồng ý');
    return new Promise(resolve=>{
      let settled=false;
      const done=val=>{
        if(settled)return;
        settled=true;
        if(_activeModalResolve===cancelDone)_activeModalResolve=null;
        dlg.oncancel=null;dlg.onclick=null;
        if(dlg.open&&typeof dlg.close==='function'){try{dlg.close();}catch{}}
        resolve(Boolean(val));
      };
      const cancelDone=()=>done(false);
      _activeModalResolve=cancelDone;
      dlg.innerHTML=`<div class="app-modal-head${danger?' is-danger':''}">`
        +`<div class="app-modal-title-wrap"><span class="app-modal-icon" aria-hidden="true">${danger?'⚠️':'❓'}</span><h3 id="app-modal-title">${escapeHtml(title)}</h3></div>`
        +`<button type="button" class="app-modal-close" data-app-modal-cancel aria-label="Đóng">✕</button>`
        +`</div>`
        +`<div class="app-modal-body"><p class="app-modal-msg">${escapeHtml(message)}</p></div>`
        +`<div class="app-modal-foot">`
        +`<button type="button" class="quiet" data-app-modal-cancel>${escapeHtml(cancelText)}</button>`
        +`<button type="button" class="${danger?'danger-solid':'primary'}" data-app-modal-ok>${escapeHtml(confirmText)}</button>`
        +`</div>`;
      dlg.setAttribute('aria-labelledby','app-modal-title');
      dlg.querySelectorAll('[data-app-modal-cancel]').forEach(btn=>{btn.onclick=()=>done(false);});
      const okBtn=dlg.querySelector('[data-app-modal-ok]');
      if(okBtn)okBtn.onclick=()=>done(true);
      dlg.oncancel=e=>{e.preventDefault();done(false);};
      dlg.onclick=e=>{if(e.target===dlg)done(false);};
      dlg.showModal();
      setTimeout(()=>{try{(danger?dlg.querySelector('[data-app-modal-cancel]'):okBtn)?.focus();}catch{}},0);
    });
  }
  function uiMultiPrompt(opts={}){
    const dlg=ensureAppModalDialog();
    if(!dlg||typeof dlg.showModal!=='function')return Promise.resolve(null);
    closeStaleModal();
    const fields=Array.isArray(opts.fields)?opts.fields:[];
    const title=opts.title||'Nhập thông tin';
    const description=opts.description||'';
    const cancelText=opts.cancelText||'Hủy';
    const confirmText=opts.confirmText||'Xác nhận';
    return new Promise(resolve=>{
      let settled=false;
      const done=val=>{
        if(settled)return;
        settled=true;
        if(_activeModalResolve===cancelDone)_activeModalResolve=null;
        dlg.oncancel=null;dlg.onclick=null;
        if(dlg.open&&typeof dlg.close==='function'){try{dlg.close();}catch{}}
        resolve(val);
      };
      const cancelDone=()=>done(null);
      _activeModalResolve=cancelDone;
      const fieldsHtml=fields.map((f,idx)=>{
        const fid=`app-modal-f-${idx}`;
        const val=String(f.value??'');
        const ph=String(f.placeholder??'');
        const ctrl=f.multiline
          ?`<textarea id="${fid}" name="${escapeHtml(f.name)}" rows="3" placeholder="${escapeHtml(ph)}">${escapeHtml(val)}</textarea>`
          :`<input id="${fid}" name="${escapeHtml(f.name)}" type="text" value="${escapeHtml(val)}" placeholder="${escapeHtml(ph)}">`;
        return `<div class="app-modal-field"><label for="${fid}">${escapeHtml(f.label||f.name)}${f.required?' <span style="color:#dc2626">*</span>':''}</label>${ctrl}</div>`;
      }).join('');
      dlg.innerHTML=`<form id="app-modal-form" novalidate>`
        +`<div class="app-modal-head">`
        +`<div class="app-modal-title-wrap"><span class="app-modal-icon" aria-hidden="true">✏️</span><h3 id="app-modal-title">${escapeHtml(title)}</h3></div>`
        +`<button type="button" class="app-modal-close" data-app-modal-cancel aria-label="Đóng">✕</button>`
        +`</div>`
        +`<div class="app-modal-body">${description?`<p class="app-modal-msg" style="margin-bottom:10px">${escapeHtml(description)}</p>`:''}${fieldsHtml}<p id="app-modal-error" class="app-modal-error" role="alert" hidden></p></div>`
        +`<div class="app-modal-foot">`
        +`<button type="button" class="quiet" data-app-modal-cancel>${escapeHtml(cancelText)}</button>`
        +`<button type="submit" class="primary">${escapeHtml(confirmText)}</button>`
        +`</div></form>`;
      dlg.setAttribute('aria-labelledby','app-modal-title');
      dlg.querySelectorAll('[data-app-modal-cancel]').forEach(btn=>{btn.onclick=()=>done(null);});
      const form=dlg.querySelector('#app-modal-form');
      const errBox=dlg.querySelector('#app-modal-error');
      if(form){
        form.onsubmit=e=>{
          e.preventDefault();
          const out={};
          for(let idx=0;idx<fields.length;idx++){
            const f=fields[idx];
            const el=dlg.querySelector(`#app-modal-f-${idx}`);
            const raw=el?String(el.value??''):'';
            if(f.required&&!raw.trim()){
              if(errBox){errBox.textContent=`Vui lòng nhập ${(f.label||f.name||'thông tin').toLowerCase()}.`;errBox.hidden=false;}
              try{el?.focus();}catch{}
              return;
            }
            out[f.name]=raw;
          }
          done(out);
        };
      }
      dlg.oncancel=e=>{e.preventDefault();done(null);};
      dlg.onclick=e=>{if(e.target===dlg)done(null);};
      dlg.showModal();
      setTimeout(()=>{try{const first=dlg.querySelector('#app-modal-f-0');if(first){first.focus();if(typeof first.select==='function'&&first.tagName==='INPUT')first.select();}}catch{}},0);
    });
  }
  async function uiPrompt(message,defaultValue='',opts={}){
    const res=await uiMultiPrompt({
      title:opts.title||'Nhập thông tin',
      description:opts.description||'',
      confirmText:opts.confirmText||'Xác nhận',
      cancelText:opts.cancelText||'Hủy',
      fields:[{
        name:'value',
        label:message||'Nội dung',
        value:defaultValue,
        placeholder:opts.placeholder||'',
        multiline:Boolean(opts.multiline),
        required:Boolean(opts.required)
      }]
    });
    return res?res.value:null;
  }
  // Trình duyệt nhúng trong ứng dụng (Google chặn đăng nhập tại đây). Trả tên ứng dụng, hoặc null nếu là trình duyệt thường.
  function inAppBrowserName(agent){
    const a=String(agent||'');
    if(/zalo/i.test(a))return 'Zalo';
    if(/Messenger|MessengerForiOS|FB_IAB\/Orca|FBAN\/Orca/i.test(a))return 'Messenger';
    if(/FBAN|FBAV|FB_IAB/.test(a))return 'Facebook';
    if(/Instagram/.test(a))return 'Instagram';
    if(/\bLine\//.test(a))return 'LINE';
    if(/TikTok|musical_ly|BytedanceWebview/i.test(a))return 'TikTok';
    if(/Android.*;\s*wv\)/.test(a))return 'một ứng dụng khác';
    return null;
  }
  function formatDateTime(value,fallback=''){
    if(!value)return fallback;
    const d=new Date(value);
    if(Number.isNaN(d.getTime()))return String(value);
    return d.toLocaleString('vi-VN',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});
  }
  function createdAtOf(record){
    if(!record||typeof record!=='object')return null;
    return record.created_at||record.createdAt||record.audit?.[0]?.at||record.updated_at||null;
  }
  function ppctLessonSection(lesson) {
    const normalize = value => String(value ?? '').normalize('NFC').trim().toLowerCase();
    const section = normalize(lesson?.section);
    if (['core', 'elective_topic', 'review', 'assessment'].includes(section)) return section;
    if (['chuyen_de', 'chuyên đề', 'special_topic', 'elective', 'chuyen_de_hoc_tap', 'cdht'].includes(section)) return 'elective_topic';
    if (['on_tap', 'ôn tập', 'luyen_tap', 'luyện tập'].includes(section)) return 'review';
    if (['kiem_tra', 'kiểm tra', 'danh_gia', 'đánh giá', 'periodic'].includes(section)) return 'assessment';

    const code = normalize(lesson?.lesson_code);
    if (/^(?:cd|cđ)\d/.test(code)) return 'elective_topic';
    if (/^kt(?:gk|ck)[12]$/.test(code)) return 'assessment';
    if (/^(?:ot|lt)(?:_hk[12])?(?:_\d+)?$/.test(code)) return 'review';
    // Mã bài cốt lõi cũ vẫn có thể mang chữ “chuyên đề” trong tên hoặc chủ đề.
    if (/^b\d+[a-z]?$/.test(code)) return 'core';

    const name = normalize(lesson?.lesson_name_source || lesson?.lesson_name || lesson?.title || lesson?.name);
    const topic = normalize(lesson?.topic_source || lesson?.topic);
    const electiveHeading = /^(?:(?:mục\s+)?ii\.2\s*[:.·–-]?\s*)?(?:cụm\s+)?chuyên\s+đề\s+(?:học\s+tập|lựa\s+chọn)(?:\s|[.:·–-]|$)/;
    if (electiveHeading.test(topic) || electiveHeading.test(name) || /^chuyên\s+đề\s+\d+(?:[a-z])?(?:\s|[.:·–-]|$)/.test(name)) return 'elective_topic';
    if (/^kiểm\s+tra(?:\s|[.:·–-]|$)/.test(name)) return 'assessment';
    if (/^(?:ôn\s+tập|luyện\s+tập)(?:\s|[.:·–-]|$)/.test(name)) return 'review';
    return 'core';
  }

  const cellText = value => typeof value==='string' && Boolean(value.trim());
  const cellNorm = value => String(value??'').normalize('NFC').trim().toLowerCase().replace(/\s+/g,' ');
  const cellSubject = value => cellNorm(value||'Tin học');
  const cellLessonCode = value => cellNorm(value).replace(/^bài\s*/,'b').replace(/\s+/g,'').replace(/^b0+(\d)/,'b$1');
  const cellLevel = value => ({'nhận biết':'biết','thông hiểu':'hiểu','vận dụng thấp':'vận dụng',vd:'vận dụng',vdc:'vận dụng cao'}[cellNorm(value)]||cellNorm(value));
  function cellQuestionKey(q) {
    const key=questionKeys(q).stem;
    return key.slice(key.indexOf('\u0002')+1);
  }
  function technicalQuestion(q) {
    if(!q||!cellText(q.id)||!cellText(q.question))return false;
    if(q.type==='MC')return Array.isArray(q.options)&&q.options.length===4&&q.options.every(cellText)&&
      new Set(q.options.map(cellNorm)).size===4&&Number.isInteger(q.correct)&&q.correct>=0&&q.correct<4;
    if(q.type==='YN')return Array.isArray(q.statements)&&q.statements.length===4&&
      q.statements.every(s=>cellText(s?.text)&&typeof s.correct==='boolean')&&new Set(q.statements.map(s=>cellNorm(s.text))).size===4;
    if(q.type==='SHORT')return ['short_answer','correct_answer','answer'].some(k=>cellText(q[k])||typeof q[k]==='number'&&Number.isFinite(q[k]));
    return q.type==='ES'&&Array.isArray(q.rubric)&&q.rubric.length>0&&q.rubric.every(r=>cellText(r?.criterion)&&
      (typeof r.points==='number'||cellText(r.points))&&Number.isFinite(Number(r.points))&&Number(r.points)>0);
  }

  function cellOutcomeMatches(cell,q,lesson){
    const outcomes=Array.isArray(cell.outcomes)?cell.outcomes.filter(cellText):[];
    if(!lesson)return !cell.ppct_outcome_id&&!cell.outcome_id&&(!outcomes.length||outcomes.some(value=>cellNorm(value)===cellNorm(q.learning_outcome)));
    const got=resolveOutcome(lesson,{id:q.learning_outcome_id,text:q.learning_outcome});
    if(!got)return false;
    if(cell.outcome_mode==='any'||cell.any_outcome)return true;
    if(cell.ppct_outcome_id||cell.outcome_id||Number.isInteger(cell.ppct_outcome_index)||Number.isInteger(cell.outcome_index)){
      const want=matrixRequirementOutcome(lesson,{...cell,ppct_outcome_id:cell.ppct_outcome_id||cell.outcome_id,
        ppct_outcome_index:cell.ppct_outcome_index??cell.outcome_index});
      return Boolean(want&&want.id===got.id);
    }
    if(outcomes.length)return outcomes.some(value=>resolveOutcome(lesson,{text:value})?.id===got.id);
    if(cell.outcome)return resolveOutcome(lesson,{text:cell.outcome})?.id===got.id;
    return true;
  }

  function cellEligibility(cell,bank,ppct,opts={}){
    const source=Array.isArray(bank)?bank:bank?.questions||[];
    const lessons=Array.isArray(ppct)?ppct:ppct?.lessons||[];
    const refs=(Array.isArray(cell.requirements)&&cell.requirements.length?cell.requirements:[cell]).map(r=>{
      const code=r.lesson_code||cell.lesson_code;
      const level=r.level||cell.level;
      const lesson=lessons.find(l=>(!cell.grade||Number(l.grade)===Number(cell.grade))&&
        cellSubject(l.subject_name)===cellSubject(cell.subject_name)&&cellLessonCode(l.lesson_code)===cellLessonCode(code));
      return {r,code,level,lesson};
    });
    const eligible=[], rejected=[], by_reason={};
    const ids=new Set(),stems=new Set();
    const type=cell.type||cell.kind;
    const eligibleStatus=opts.status||'approved';
    for(const q of source){
      if(!q)continue;
      const id=q.id||'';
      const stem=cellQuestionKey(q);
      let reason='';
      if(eligibleStatus==='unapproved'?!['draft','pending_review','needs_review','content_checked'].includes(q.review_status):q.review_status!==eligibleStatus)reason='chua_duyet';
      else if((cell.grade&&Number(q.grade)!==Number(cell.grade))||(cell.subject_name&&cellSubject(q.subject_name)!==cellSubject(cell.subject_name)))reason='sai_khoi_mon';
      else if(type&&q.type!==type)reason='sai_dang';
      else if(refs.some(ref=>ref.code&&cellLessonCode(q.lesson_code)!==cellLessonCode(ref.code)))reason='sai_bai';
      else if(refs.some(ref=>ref.level&&cellLevel(q.level)!==cellLevel(ref.level)))reason='sai_muc_do';
      else {
        const missing=opts.flexible?null:refs.find(ref=>!cellOutcomeMatches(ref.r,q,ref.lesson));
        if(missing){
          const outcome=resolveOutcome(missing.lesson,{id:q.learning_outcome_id,text:q.learning_outcome});
          reason=outcome?'le_yccd':q.learning_outcome_id?'khong_khop_ma_yccd':'khong_khop_chu_yccd';
        }else if(!technicalQuestion(q))reason='thieu_noi_dung_ky_thuat';
        else if(ids.has(id)||stems.has(stem))reason='trung_cau';
      }
      if(reason){rejected.push({id,reason});by_reason[reason]=(by_reason[reason]||0)+1;continue;}
      eligible.push(q);
      ids.add(id);stems.add(stem);
    }
    return {eligible,rejected,counts:{needed:Number(cell.need??cell.count??0),eligible:eligible.length,by_reason}};
  }

  function matrixAssessmentLessonCodes(matrix) {
    const requirements = Array.isArray(matrix?.requirements) ? matrix.requirements : [];
    const slots = Array.isArray(matrix?.slots) ? matrix.slots : [];
    const byRequirement = new Map(requirements.filter(r => r?.id && r.lesson_code).map(r => [r.id, r.lesson_code]));
    const codes = new Set();
    for (const slot of slots) {
      for (const part of Array.isArray(slot?.parts) ? slot.parts : []) {
        const code = byRequirement.get(part?.requirement_id);
        const points = Number(part?.points);
        if (code && Number.isFinite(points) && points > 0) codes.add(code);
      }
    }
    return codes;
  }

  const api={validateQuestionGroup,applyQuestionGroupCounts,questionGroups,pickAbilitySlots,matchMatrixLesson,matchMatrixOutcome,reconcileMatrixImport,applyMatrixOutcomeChoices,mxCleanOutcome,ppctIntegrity,outcomeKey,ppctPeriodsOf,outcomeUsage,ppctImportPlan,ppctTietCompare,cellLessonCode,cellLevel,cellEligibility,cellQuestionKey,cellOutcomeMatches,technicalQuestion,matrixRequirementOutcome,matrixAssessmentLessonCodes,ppctLessonSection,formatDateTime,createdAtOf,inAppBrowserName,syncOutcomeIds,normalizeOutcomeIds,questionKeys,questionRelation,RELATION_LABELS,textSimilarity,questionBigrams,VI_STOPWORDS,parsePrerequisite,detectPrerequisiteCycle,requiredRevisionCount,computeRevisionPlan,outcomeIdPrefix,lessonOutcomeIds,assignOutcomeIds,resolveOutcome,suggestOutcomes,kyStepperModel,dossierStatus,permutationAnswerKey,questionQualityWarnings,questionTextBlocks,questionTextHtml,insertQuestionTemplate,levelAfterTypeChange,cognitiveLevels,levelOptions,examDraftKey,cleanExamDraft,saveExamDraft,loadExamDraft,screenGuide,SCREEN_GUIDES,reviewFiltersForCell,nextKttxNumber,convertKttxScoreTo10,examStatusOf,examActions,examEditable,reviewQueue,reviewStatusOf,reviewKeyAction,stepIndex,checklistMissing,reviewProgress,mcExplanations,shortAnswerOf,syncEditedQuestionsFromSheet,scopedUrl,contextGrades,courseLessons,normalize,jsonHeaders,formatStoragePrefix,filterQuestions,blueprintSummary,matrixCellCoverage,cellMatches,distributeCountsByLesson,distributeCounts,sourceTemplateRequired,templateBlocked,revisionIds,escapeHtml,DocFormatter,uiConfirm,uiPrompt,uiMultiPrompt,outcomeFitWarnings};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else{root.BankCore=api;root.DocFormatter=DocFormatter;root.uiConfirm=uiConfirm;root.uiPrompt=uiPrompt;root.uiMultiPrompt=uiMultiPrompt;}
})(typeof window!=='undefined'?window:globalThis);
