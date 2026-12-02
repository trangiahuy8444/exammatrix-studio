/* Offline, synchronous OOXML export. No network, DOM, or third-party packages.
 * Bounds: ZIP32 stored entries only; 32 MiB total, 4096 entries, 2000 questions.
 * Literal text/code and rectangular grammar tables only; no images inside questions, equations or PDF.
 * Đề thi theo mẫu "KHOI 9 - DE THI GIUA HK1 2026-2027" (A4 dọc, tiêu đề hai cột, đáp án ở phần riêng);
 * đề cương theo mẫu "DeCuong9" (logo đầu trang nếu truyền bytes PNG qua options.logo, tiêu đề đỏ, mục A/B/C).
 * Ma trận vẫn khổ ngang. Call exportWarnings({revision:true,logo}) before presenting a revision download.
 */
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./core.js'));
  else root.BankStaticExport=factory(root.BankCore);
})(typeof globalThis!=='undefined'?globalThis:this,function(core){
  'use strict';
  const encoder=new TextEncoder(),MAX=32*1024*1024,WIDTH=13600;
  const limitations=Object.freeze(['Chỉ hỗ trợ ZIP32 không nén; giới hạn 32 MiB và 4096 mục.', 'Tối đa 2000 câu hỏi; chỉ hỗ trợ văn bản thuần, khối mã trong dấu rào và bảng chữ nhật phân cột bằng dấu |.', 'Chưa hỗ trợ hình ảnh trong câu hỏi, đối tượng phương trình và PDF. Số trang "Trang X/Y" và "Đề thi có … trang" do Word tính khi mở tệp.', 'Không đọc được tệp logo của trường nên bản đề cương thiếu logo ở đầu trang.']);
  // Cảnh báo chỉ xuất hiện khi đề cương không có logo (thiếu tệp ảnh).
  function exportWarnings(options={}){return options.revision&&!(options.logo instanceof Uint8Array&&options.logo.length>8)?[limitations[3]]:[];}
  function fail(message){throw new Error(message);}
  function bytes(value){if(typeof value==='string')return encoder.encode(value);if(value instanceof Uint8Array)return value;return fail('Dữ liệu ZIP phải là mảng byte Uint8Array hoặc chuỗi văn bản.');}
  function concat(parts){const n=parts.reduce((s,p)=>s+p.length,0);if(n>MAX)fail('Tệp xuất vượt giới hạn 32 MiB.');const out=new Uint8Array(n);let at=0;parts.forEach(p=>{out.set(p,at);at+=p.length;});return out;}
  const crcTable=Array.from({length:256},(_,i)=>{for(let j=0;j<8;j++)i=(i>>>1)^((i&1)?0xedb88320:0);return i>>>0;});
  function crc32(data){let c=0xffffffff;for(const b of data)c=(c>>>8)^crcTable[(c^b)&255];return (c^0xffffffff)>>>0;}
  function header(size){const b=new Uint8Array(size),v=new DataView(b.buffer);return {b,u16:(p,n)=>v.setUint16(p,n,true),u32:(p,n)=>v.setUint32(p,n,true)};}
  function zipFiles(entries){
    if(!Array.isArray(entries)||entries.length>4096)fail('Danh sách mục ZIP không hợp lệ hoặc vượt giới hạn 4096 mục.');
    const local=[],central=[],seen=new Set();let offset=0;
    entries.forEach(entry=>{
      const name=entry&&entry.name;
      if(typeof name!=='string'||!name||/[\\:\x00-\x1f\x7f]/.test(name)||name.split('/').some(p=>!p||p==='.'||p==='..'))fail('Tên hoặc đường dẫn trong ZIP không an toàn.');
      if(seen.has(name))fail('Tên mục trong ZIP bị trùng.');seen.add(name);
      const n=bytes(name),data=bytes(entry.data);if(n.length>65535)fail('Tên mục trong ZIP quá dài.');
      if(offset+data.length+n.length+30>MAX)fail('Tệp xuất vượt giới hạn 32 MiB.');
      const crc=crc32(data),h=header(30);h.u32(0,0x04034b50);h.u16(4,20);h.u16(6,0x800);h.u16(12,33);h.u32(14,crc);h.u32(18,data.length);h.u32(22,data.length);h.u16(26,n.length);
      local.push(h.b,n,data);
      const c=header(46);c.u32(0,0x02014b50);c.u16(4,20);c.u16(6,20);c.u16(8,0x800);c.u16(14,33);c.u32(16,crc);c.u32(20,data.length);c.u32(24,data.length);c.u16(28,n.length);c.u32(42,offset);central.push(c.b,n);offset+=30+n.length+data.length;
    });
    const size=central.reduce((s,b)=>s+b.length,0),end=header(22);end.u32(0,0x06054b50);end.u16(8,entries.length);end.u16(10,entries.length);end.u32(12,size);end.u32(16,offset);return concat([...local,...central,end.b]);
  }
  function text(v){if(v===undefined||v===null)return '';if(typeof v==='object')fail('Chưa hỗ trợ hình ảnh, phương trình hoặc đối tượng văn bản có cấu trúc.');const s=String(v);if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/u.test(s))fail('Chưa hỗ trợ ký tự điều khiển XML trong văn bản.');return s;}
  function esc(v){return text(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));}
  // Chuẩn hóa dấu chấm cuối câu cho phương án/ý chấm văn xuôi; giữ nguyên mã, số, tên miền, từ đơn.
  const VIET_DIACRITIC=/[àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ]/i;
  const CODE_OR_URL=/(?:https?:\/\/|www\.|\.[a-z]{2,4}\b|[=+\-*/<>^]|::|\/\/|\*\*|\w+\s*\(|\{|\}|\[|\])/i;
  const NUMERIC_UNIT=/^[\d\s.,:/+\-*%()]+(?:\s*(?:bit|byte|bytes|B|KB|MB|GB|TB|Hz|KHz|MHz|GHz|px|pt|cm|mm|m|km|s|ms|%))?$/i;
  function normalizeOptionPeriod(value){
    const s=text(value).replace(/\s+$/,'');
    if(!s||/[\n`|]/.test(s))return s;
    if(/[.?!:;…,)”"']$/.test(s))return s;
    if(/^[.(<#\/=]/.test(s)||s.startsWith('>>>'))return s;
    if(NUMERIC_UNIT.test(s)||CODE_OR_URL.test(s))return s;
    const tokens=s.split(/\s+/).filter(Boolean);
    if(tokens.length<2)return s;
    if(tokens.length===2&&!VIET_DIACRITIC.test(s))return s;
    return s+'.';
  }
  function normalizeRubricPeriod(value){
    const s=text(value).replace(/\s+$/,'');
    if(!s||/[\n`|]/.test(s))return s;
    if(/[.?!:;…,)”"']$/.test(s)||/(?:^|\s)(?:đ|điểm)$/i.test(s))return s;
    if(NUMERIC_UNIT.test(s)||CODE_OR_URL.test(s))return s;
    const tokens=s.split(/\s+/).filter(Boolean);
    if(tokens.length<2)return s;
    if(tokens.length===2&&!VIET_DIACRITIC.test(s))return s;
    return s+'.';
  }
  const TNR_EM={' ':0.25,'!':0.33,'"':0.41,'#':0.5,'$':0.5,'%':0.83,'&':0.78,"'":0.18,'(':0.33,')':0.33,'*':0.5,'+':0.56,',':0.25,'-':0.33,'.':0.25,'/':0.28,':':0.28,';':0.28,'<':0.56,'=':0.56,'>':0.56,'?':0.44,'@':0.92,'[':0.33,'\\':0.28,']':0.33,'^':0.47,'_':0.5,'`':0.33,'{':0.48,'|':0.2,'}':0.48,'~':0.54,a:0.44,b:0.5,c:0.44,d:0.5,e:0.44,f:0.33,g:0.5,h:0.5,i:0.28,j:0.28,k:0.5,l:0.28,m:0.78,n:0.5,o:0.5,p:0.5,q:0.5,r:0.33,s:0.39,t:0.28,u:0.5,v:0.5,w:0.72,x:0.5,y:0.5,z:0.44,A:0.72,B:0.67,C:0.67,D:0.72,E:0.61,F:0.56,G:0.72,H:0.72,I:0.33,J:0.39,K:0.72,L:0.61,M:0.89,N:0.72,O:0.72,P:0.56,Q:0.72,R:0.67,S:0.56,T:0.61,U:0.72,V:0.72,W:0.94,X:0.72,Y:0.72,Z:0.61};
  function tnrWidthTwips(value,halfPts=26,bold=false){
    const s=text(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'');
    let em=0;
    for(const ch of s){
      if(ch==='đ')em+=0.5;
      else if(ch==='Đ')em+=0.72;
      else if(ch>='0'&&ch<='9')em+=0.5;
      else if(TNR_EM[ch]!==undefined)em+=TNR_EM[ch];
      else if(ch>= 'A'&&ch<='Z')em+=0.68;
      else em+=0.48;
    }
    if(bold)em*=1.06;
    return Math.round(em*(halfPts/2)*20);
  }
  // Số thập phân theo cách viết tiếng Việt: 0,25; 1; 2,5.
  function num(v){const n=Number(v);if(!Number.isFinite(n))return text(v);return String(Number(n.toFixed(6))).replace('.',',');}
  // Nhãn phương án và nội dung cùng một dòng khi nội dung là một dòng văn bản thường.
  function labeled(label,value){
    const s=text(value);
    if(!/[\n|`]/.test(s)&&!/!\[[^\]]*\]\(|<(?:img|svg|math)\b/i.test(s))return p(label+' '+s);
    return p(label)+rich(s);
  }
  function p(value,bold=false){return '<w:p><w:r>'+(bold?'<w:rPr><w:b/></w:rPr>':'')+'<w:t xml:space="preserve">'+esc(value)+'</w:t></w:r></w:p>';}
  function table(rows){
    if(!rows.length)return '';const cols=rows[0].length;if(!cols||cols>32||rows.some(r=>r.length!==cols))fail('Chưa hỗ trợ bảng không có dạng chữ nhật hoặc vượt quá 32 cột.');
    const width=Math.floor(WIDTH/cols);
    return '<w:tbl><w:tblPr><w:tblW w:w="'+(width*cols)+'" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders>'+['top','left','bottom','right','insideH','insideV'].map(k=>'<w:'+k+' w:val="single" w:sz="4"/>').join('')+'</w:tblBorders></w:tblPr><w:tblGrid>'+rows[0].map(()=>'<w:gridCol w:w="'+width+'"/>').join('')+'</w:tblGrid>'+rows.map((r,i)=>'<w:tr>'+(i===0?'<w:trPr><w:tblHeader/></w:trPr>':'')+r.map(c=>'<w:tc><w:tcPr><w:tcW w:w="'+width+'" w:type="dxa"/></w:tcPr>'+text(c).split('\n').map(s=>p(s,i===0)).join('')+'</w:tc>').join('')+'</w:tr>').join('')+'</w:tbl>'+p('');
  }
  function rich(value){
    const s=text(value);if(/!\[[^\]]*\]\(|<(?:img|svg|math)\b/i.test(s))fail('Chưa hỗ trợ mã đánh dấu hình ảnh hoặc phương trình.');
    if(!core||typeof core.questionTextBlocks!=='function')fail('Cần nạp BankCore.questionTextBlocks để xuất đúng cấu trúc văn bản.');
    return core.questionTextBlocks(s).map(([kind,content])=>kind==='table'?table(content):content.map(line=>p(line)).join('')).join('');
  }
  function rejectMedia(value){
    if(!value||typeof value!=='object')return;
    for(const [key,v] of Object.entries(value)){
      if(/^(images?|equations?|math|attachments?|media|drawing)$/i.test(key)&&v!=null&&v!==''&&(!Array.isArray(v)||v.length))fail('Chưa hỗ trợ hình ảnh, phương trình hoặc nội dung đa phương tiện tại trường: '+key);
      if(/^(image|equation|math|drawing)$/i.test(String(value.type||'')))fail('Chưa hỗ trợ đối tượng hình ảnh hoặc phương trình.');
      if(v&&typeof v==='object')rejectMedia(v);
    }
  }
  function run(t){return '<w:r><w:t xml:space="preserve">'+esc(t)+'</w:t></w:r>';}
  // Trường PAGE/NUMPAGES; giá trị "1" chỉ là chỗ giữ, Word tính lại khi mở hoặc in.
  function field(code){return '<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> '+code+' </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>';}
  const declaration='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const W_NS='xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  const DRAW_NS=' xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
  // Gói DOCX: trang, lề, đầu/chân trang và ảnh (logo) tùy theo loại tài liệu.
  function pack(body,{landscape=false,margin,footer,header='',image=null,size=24,sect}={}){
    const m=margin||{top:567,right:1440,bottom:567,left:1440,header:0,footer:284};
    const hasHeader=Boolean(header);
    const types='<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+(image?'<Default Extension="png" ContentType="image/png"/>':'')+'<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>'+(hasHeader?'<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>':'')+'</Types>';
    const rel=(id,type,target)=>'<Relationship Id="'+id+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/'+type+'" Target="'+target+'"/>';
    const entries=[
      ['[Content_Types].xml',types],
      ['_rels/.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+rel('rId1','officeDocument','word/document.xml')+'</Relationships>'],
      ['word/_rels/document.xml.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+rel('rId1','styles','styles.xml')+rel('rId2','footer','footer1.xml')+(hasHeader?rel('rId3','header','header1.xml'):'')+'</Relationships>'],
      ['word/footer1.xml','<w:ftr '+W_NS+'>'+footer+'</w:ftr>'],
      ['word/styles.xml','<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="'+size+'"/><w:szCs w:val="'+size+'"/><w:lang w:val="vi-VN"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>']
    ];
    if(hasHeader){
      entries.push(['word/header1.xml','<w:hdr '+W_NS+DRAW_NS+'>'+header+'</w:hdr>']);
      if(image){entries.push(['word/_rels/header1.xml.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+rel('rIdImg','image','media/logo.png')+'</Relationships>']);}
    }
    const final=(sect||sectPr)({landscape,margin:m,hasHeader});
    const files=entries.map(([name,data])=>({name,data:declaration+data}));
    files.push({name:'word/document.xml',data:declaration+'<w:document '+W_NS+'><w:body>'+body+final+'</w:body></w:document>'});
    if(image)files.push({name:'word/media/logo.png',data:image});
    return zipFiles(files);
  }
  function sectPr({landscape,margin:m,hasHeader,next=false,restart=false}){
    return '<w:sectPr>'+(hasHeader?'<w:headerReference w:type="default" r:id="rId3"/>':'')+'<w:footerReference w:type="default" r:id="rId2"/>'+(next?'<w:type w:val="nextPage"/>':'')+
      (landscape?'<w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/>':'<w:pgSz w:w="11906" w:h="16838" w:orient="portrait"/>')+
      '<w:pgMar w:top="'+m.top+'" w:right="'+m.right+'" w:bottom="'+m.bottom+'" w:left="'+m.left+'" w:header="'+m.header+'" w:footer="'+m.footer+'" w:gutter="0"/>'+(restart?'<w:pgNumType w:start="1"/>':'')+'</w:sectPr>';
  }
  function doc(body){
    return pack(body,{landscape:true,footer:'<w:p><w:pPr><w:jc w:val="center"/></w:pPr>'+run('Trang ')+field('PAGE')+run('/')+field('NUMPAGES')+'</w:p>'});
  }

  // ---- Khối dựng đoạn văn có định dạng (dùng chung cho đề thi và đề cương) ----
  function R(value,o={}){
    const props=(o.font?'<w:rFonts w:ascii="'+o.font+'" w:hAnsi="'+o.font+'" w:cs="'+o.font+'"/>':'')+(o.b?'<w:b/><w:bCs/>':'')+(o.i?'<w:i/><w:iCs/>':'')+(o.color?'<w:color w:val="'+o.color+'"/>':'')+(o.sz?'<w:sz w:val="'+o.sz+'"/><w:szCs w:val="'+o.sz+'"/>':'');
    return text(value).split('\t').map((part,i)=>'<w:r>'+(props?'<w:rPr>'+props+'</w:rPr>':'')+(i?'<w:tab/>':'')+(part?'<w:t xml:space="preserve">'+esc(part)+'</w:t>':'')+'</w:r>').join('');
  }
  function F(code,o={},shown='1'){
    const props=(o.b?'<w:b/>':'')+(o.i?'<w:i/>':'')+(o.color?'<w:color w:val="'+o.color+'"/>':'')+(o.sz?'<w:sz w:val="'+o.sz+'"/><w:szCs w:val="'+o.sz+'"/>':'');
    const r=inner=>'<w:r>'+(props?'<w:rPr>'+props+'</w:rPr>':'')+inner+'</w:r>';
    return r('<w:fldChar w:fldCharType="begin"/>')+r('<w:instrText xml:space="preserve"> '+code+' </w:instrText>')+r('<w:fldChar w:fldCharType="separate"/>')+r('<w:t>'+shown+'</w:t>')+r('<w:fldChar w:fldCharType="end"/>');
  }
  function P(runs,o={}){
    const border=side=>'<w:'+side+' w:val="single" w:sz="'+(o.borderSize||6)+'" w:space="'+(o.borderSpace||1)+'" w:color="'+(o.borderColor||'000000')+'"/>';
    const ppr=(o.keepNext?'<w:keepNext/>':'')+(o.pageBreak?'<w:pageBreakBefore/>':'')+
      (o.box?'<w:pBdr>'+['top','left','bottom','right'].map(border).join('')+'</w:pBdr>':o.under?'<w:pBdr>'+border('bottom')+'</w:pBdr>':'')+
      (o.fill?'<w:shd w:val="clear" w:color="auto" w:fill="'+o.fill+'"/>':'')+
      (o.tabs&&o.tabs.length?'<w:tabs>'+o.tabs.map(t=>'<w:tab w:val="'+(t.align||'left')+'" w:pos="'+(t.pos??t)+'"/>').join('')+'</w:tabs>':'')+
      '<w:spacing w:before="'+(o.before||0)+'" w:after="'+(o.after||0)+'" w:line="'+(o.line||240)+'" w:lineRule="auto"/>'+
      (o.left||o.right||o.first||o.hanging?'<w:ind w:left="'+(o.left||0)+'" w:right="'+(o.right||0)+'"'+(o.hanging?' w:hanging="'+o.hanging+'"':' w:firstLine="'+(o.first||0)+'"')+'/>':'')+
      (o.jc?'<w:jc w:val="'+o.jc+'"/>':'')+(o.sect||'');
    return '<w:p><w:pPr>'+ppr+'</w:pPr>'+runs+'</w:p>';
  }
  // Bảng có định dạng: cells = [{runs|text, w, b, jc, fill, vMerge}] theo từng dòng.
  function T(rows,{widths,borders=true,borderColor='000000',header=true,jc='center'}={}){
    const total=widths.reduce((s,n)=>s+n,0);
    const edge=borders?['top','left','bottom','right','insideH','insideV'].map(k=>'<w:'+k+' w:val="single" w:sz="4" w:space="0" w:color="'+borderColor+'"/>').join(''):['top','left','bottom','right','insideH','insideV'].map(k=>'<w:'+k+' w:val="nil"/>').join('');
    return '<w:tbl><w:tblPr><w:tblW w:w="'+total+'" w:type="dxa"/><w:jc w:val="'+jc+'"/><w:tblLayout w:type="fixed"/><w:tblBorders>'+edge+'</w:tblBorders><w:tblCellMar><w:left w:w="85" w:type="dxa"/><w:right w:w="85" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>'+widths.map(w=>'<w:gridCol w:w="'+w+'"/>').join('')+'</w:tblGrid>'+
      rows.map((row,ri)=>'<w:tr>'+(ri===0&&header?'<w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>':'<w:trPr><w:cantSplit/></w:trPr>')+row.map((c,ci)=>{
        const cell=typeof c==='object'&&c!==null&&!Array.isArray(c)?c:{text:c};
        const paras=cell.paras||text(cell.text??'').split('\n').map(line=>P(R(line,{b:cell.b,i:cell.i,color:cell.color,sz:cell.sz}),{jc:cell.jc||'left',before:cell.before??40,after:cell.after??40}));
        return '<w:tc><w:tcPr><w:tcW w:w="'+widths[ci]+'" w:type="dxa"/>'+(cell.vMerge?'<w:vMerge'+(cell.vMerge==='restart'?' w:val="restart"':'')+'/>':'')+(cell.fill?'<w:shd w:val="clear" w:color="auto" w:fill="'+cell.fill+'"/>':'')+'<w:vAlign w:val="'+(cell.vAlign||'center')+'"/></w:tcPr>'+(cell.vMerge==='continue'?P(''):paras)+'</w:tc>';
      }).join('')+'</w:tr>').join('')+'</w:tbl>';
  }
  // Nội dung câu hỏi: dòng đầu nối sau nhãn "Câu n.", các dòng sau giữ cấu trúc (mã, bảng, ý a/b).
  function content(value,{lead='',first={},rest={},sub={},subRun={}}={}){
    const s=text(value);if(/!\[[^\]]*\]\(|<(?:img|svg|math)\b/i.test(s))fail('Chưa hỗ trợ mã đánh dấu hình ảnh hoặc phương trình.');
    if(!core||typeof core.questionTextBlocks!=='function')fail('Cần nạp BankCore.questionTextBlocks để xuất đúng cấu trúc văn bản.');
    const blocks=core.questionTextBlocks(s);let out='',leadUsed=false;
    const line=(t,o)=>{const isSub=/^\s*[a-zđ]\)\s/i.test(t);const body=(!leadUsed?lead:'')+R(t,isSub?subRun:{});const p=P(body,!leadUsed?first:(isSub?sub:rest));leadUsed=true;return p;};
    for(const [kind,data] of blocks){
      if(kind==='table'){if(!leadUsed){out+=P(lead,first);leadUsed=true;}out+=styledTable(data);}
      else if(kind==='code'){if(!leadUsed){out+=P(lead,first);leadUsed=true;}out+=data.map(t=>P(R(t,{font:'Courier New',sz:22}),{left:284})).join('');}
      else out+=data.map(t=>line(t)).join('');
    }
    if(!leadUsed)out+=P(lead,first);
    return out;
  }
  function styledTable(rows){
    if(!rows.length)return '';const cols=rows[0].length;if(!cols||cols>32||rows.some(r=>r.length!==cols))fail('Chưa hỗ trợ bảng không có dạng chữ nhật hoặc vượt quá 32 cột.');
    const width=Math.floor(9000/cols);
    return T(rows.map((r,i)=>r.map(c=>({text:c,b:i===0,jc:i===0?'center':'left'}))),{widths:rows[0].map(()=>width)})+P('');
  }
  // Phương án A–D: đo bề rộng Times New Roman để xếp 4 / 2 / 1 phương án mỗi dòng, đồng bộ keepNext.
  function optionLines(options,{indent,textWidth,o={},sz=26}){
    const labels=options.map((_,j)=>String.fromCharCode(65+j)+'.');
    const plain=options.every(x=>!/[\n|`]/.test(text(x)));
    const normalized=plain?options.map(normalizeOptionPeriod):options.map(text);
    let per=1;
    if(plain&&normalized.length===4){
      const usable=textWidth-indent;
      const widths=normalized.map((opt,j)=>tnrWidthTwips(labels[j]+' ',sz,true)+tnrWidthTwips(opt,sz,false));
      const maxW=Math.max(...widths);
      if(maxW<=Math.floor(usable/4)-260)per=4;
      else if(maxW<=Math.floor(usable/2)-320)per=2;
    }
    const step=Math.floor((textWidth-indent)/per);
    const tabs=Array.from({length:per-1},(_,k)=>indent+step*(k+1));
    const totalRows=Math.ceil(normalized.length/per);
    let out='';
    for(let j=0,rowIdx=0;j<normalized.length;j+=per,rowIdx++){
      const chunk=normalized.slice(j,j+per);
      const keepNext=rowIdx<totalRows-1;
      if(per===1&&!plain){out+=content(normalized[j],{lead:R(labels[j]+' ',{b:true}),first:{...o,left:indent,keepNext}});continue;}
      out+=P(chunk.map((x,k)=>(k?R('\t'):'')+R(labels[j+k]+' ',{b:true})+R(x)).join(''),{...o,left:indent,tabs,keepNext});
    }
    return out;
  }
  // Số điểm viết theo kiểu Việt Nam, ít nhất một chữ số thập phân: 7,0; 0,25; 2,5.
  function pts(v){const n=Number(v);if(!Number.isFinite(n))return text(v);const s=Number(n.toFixed(4)).toString();return (s.includes('.')?s:n.toFixed(1)).replace('.',',');}
  const PERIODS={GK1:'GIỮA HỌC KÌ 1',CK1:'CUỐI HỌC KÌ 1',GK2:'GIỮA HỌC KÌ 2',CK2:'CUỐI HỌC KÌ 2',TX:'THƯỜNG XUYÊN'};
  function schoolYear(record){
    const raw=text(record.school_year||record.matrix_snapshot?.school_year||'');
    const m=/(\d{4})\s*-\s*(\d{4})/.exec(raw);if(m)return [m[1],m[2]];
    const d=new Date(record.created_at||Date.now()),y=Number.isFinite(d.getTime())?d.getFullYear():new Date().getFullYear(),start=(Number.isFinite(d.getTime())?d.getMonth():8)>=7?y:y-1;
    return [String(start),String(start+1)];
  }
  const upper=v=>text(v).toLocaleUpperCase('vi');
  function partsOf(questions){
    const order=['MC','YN','SHORT','ES'];
    const groups=order.map(type=>({type,items:questions.filter(q=>q?.type===type)})).filter(g=>g.items.length);
    const multi=groups.some(g=>g.type==='YN'||g.type==='SHORT');
    const names={MC:multi?'TRẮC NGHIỆM NHIỀU LỰA CHỌN':'TRẮC NGHIỆM',YN:'TRẮC NGHIỆM ĐÚNG SAI',SHORT:'TRẢ LỜI NGẮN',ES:'TỰ LUẬN'};
    const roman=['I','II','III','IV'];
    return groups.map((g,i)=>({...g,roman:roman[i],name:names[g.type],points:g.items.reduce((s,q)=>s+(Number(q.points)||0),0)}));
  }
  function checkQuestions(record){
    if(!record||!Array.isArray(record.questions))fail('Cần danh sách bản chụp câu hỏi nguồn để xuất tài liệu.');
    if(record.questions.length>2000)fail('Số câu hỏi vượt giới hạn xuất 2000 câu.');
    record.questions.forEach(q=>{rejectMedia(q);if(!['MC','YN','SHORT','ES'].includes(q?.type))fail('Chưa hỗ trợ dạng câu hỏi này.');
      if(q.type==='MC'&&!Array.isArray(q.options))fail('Danh sách phương án câu hỏi trắc nghiệm không hợp lệ.');
      if(q.type==='YN'&&!Array.isArray(q.statements))fail('Danh sách mệnh đề câu hỏi đúng/sai không hợp lệ.');});
  }
  function mcLetter(q){if(!Number.isInteger(q.correct)||q.correct<0||q.correct>=q.options.length)fail('Chỉ số phương án đúng của câu hỏi trắc nghiệm không hợp lệ.');return String.fromCharCode(65+q.correct);}
  function ynValue(s){if(typeof s.correct!=='boolean')fail('Giá trị đáp án câu hỏi đúng/sai phải là đúng hoặc sai.');return s.correct?'Đ':'S';}
  function rubricRows(q,scaleToPoints){
    if(!Array.isArray(q.rubric)||!q.rubric.length)return [];
    const rawTotal=q.rubric.reduce((sum,r)=>sum+Number(r.points),0),base=Number(q.max_score??rawTotal),target=Number(q.points??base);
    if(!Number.isFinite(base)||base<=0||!Number.isFinite(target)||target<0)fail('Không thể quy đổi điểm hướng dẫn chấm.');
    if(Math.abs(rawTotal-base)>1e-8)fail('Tổng điểm hướng dẫn chấm gốc không khớp thang điểm gốc; hãy sửa trước khi xuất.');
    const scale=scaleToPoints?target/base:1;
    return q.rubric.map(r=>{if(typeof r.points!=='number'||!Number.isFinite(r.points)||r.points<0)fail('Điểm của tiêu chí chấm phải là số hữu hạn và không âm.');return {criterion:text(r.criterion),points:r.points*scale};});
  }
  function answerGrid(items,perRow,{label='Câu',answer='Đáp án',firstWidth,cellWidth,fill='',headFill=''}){
    let out='';
    for(let i=0;i<items.length;i+=perRow){
      const chunk=items.slice(i,i+perRow);
      out+=T([[{text:label,b:true,jc:'center',fill:headFill},...chunk.map(x=>({text:x.n,b:true,jc:'center',fill}))],[{text:answer,b:true,jc:'center',fill:headFill},...chunk.map(x=>({text:x.a,b:true,jc:'center'}))]],{widths:[firstWidth,...chunk.map(()=>cellWidth)],header:false,borderColor:fill?'B4C6E7':'000000'})+P('',{after:120});
    }
    return out;
  }

  // ---- ĐỀ KIỂM TRA (mẫu "KHOI 9 - DE THI GIUA HK1"): A4 dọc, tiêu đề hai cột, đáp án ở phần riêng ----
  const EXAM_MARGIN={top:1134,right:1134,bottom:1134,left:1418,header:709,footer:709};
  const EXAM_TEXT=11906-1418-1134;
  function examBodyXml(record,answers,{sectXml=''}={}){
    checkQuestions(record);
    const locked=['locked','published'].includes(record.status),[y1,y2]=schoolYear(record);
    const period=PERIODS[record.exam_type]||'';
    const subject=upper(record.subject_name||'Tin học'),grade=record.grade?String(record.grade):'';
    const left=[P(R('SỞ GIÁO DỤC VÀ ĐÀO TẠO'),{jc:'center'}),P(R('THÀNH PHỐ HỒ CHÍ MINH'),{jc:'center'}),
      P(R('TRƯỜNG TH, THCS VÀ THPT',{b:true,sz:28}),{jc:'center'}),P(R('QUỐC TẾ Á CHÂU',{b:true,sz:28}),{jc:'center',after:120}),
      P(R(locked?'ĐỀ CHÍNH THỨC':'BẢN NHÁP',{b:true}),{jc:'center',box:true,left:850,right:850})].join('');
    const right=[P(R('ĐỀ KIỂM TRA'+(period?' '+period:''),{b:true,sz:28}),{jc:'center'}),P(R('NĂM HỌC '+y1+'-'+y2,{b:true,sz:28}),{jc:'center'}),
      P(R('(Đề thi có ',{i:true})+F('SECTIONPAGES \\# "00"',{i:true},'01')+R(' trang)',{i:true}),{jc:'center'}),
      record.exam_code?P(R('Mã đề: '+text(record.exam_code),{b:true}),{jc:'center',before:60}):''].join('');
    let body=T([[{paras:left,vAlign:'top'},{paras:right,vAlign:'top'}]],{widths:[4100,5254],borders:false,header:false});
    body+=P(R('MÔN: '+subject+(grade?' - KHỐI '+grade:''),{b:true}),{jc:'center',before:240});
    body+=P(R('(Thời gian: '+text(record.duration||45)+' phút, không tính thời gian giao đề)',{i:true}),{jc:'center',under:true,borderSize:12,left:990,right:990,after:240});
    body+=P(R('Họ tên học sinh',{i:true})+R(': ---------------------------------------------')+R('Lớp',{i:true})+R(': -------------- ')+R('SBD',{i:true})+R(': ---------'),{jc:'center',before:120});
    body+=P(R('(Học sinh lưu ý làm bài trên giấy thi, không làm trên đề)',{b:true,i:true}),{jc:'center',after:120});
    const q180={before:120,after:60},opt={before:40,after:40};
    for(const part of partsOf(record.questions)){
      body+=P(R('PHẦN '+part.roman+'. '+part.name+(part.points>0?' ('+upper(pts(part.points))+' ĐIỂM)':''),{b:true}),{before:180,after:120,keepNext:true,jc:'both'});
      part.items.forEach((q,i)=>{
        const n=i+1,lead=R('Câu '+n+'. ',{b:true})+(part.type==='ES'&&q.points!==undefined?R('('+pts(q.points)+' điểm) ',{b:true}):'');
        body+=content(q.question,{lead,first:{...q180,jc:'both',keepNext:part.type==='MC'||part.type==='YN'},rest:{after:60,jc:'both'},sub:{left:284,after:60,jc:'both'},subRun:{i:part.type==='ES'}});
        if(part.type==='MC')body+=optionLines(q.options,{indent:284,textWidth:EXAM_TEXT,o:opt});
        if(part.type==='YN')q.statements.forEach((s,j)=>{body+=content(s.text,{lead:R(text(s.label||String.fromCharCode(97+j))+') ',{b:true}),first:{...opt,left:284,jc:'both'}});});
      });
    }
    body+=P(R('---HẾT---',{b:true}),{jc:'center',before:240});
    if(!answers){
      body+=P(R('Học sinh không được sử dụng tài liệu. Giám thị không giải thích gì thêm.',{b:true,i:true}),{jc:'center',...(sectXml?{sect:sectXml}:{})});
    }else{
      body+=P(R('Học sinh không được sử dụng tài liệu. Giám thị không giải thích gì thêm.',{b:true,i:true}),{jc:'center',sect:sectPr({margin:EXAM_MARGIN,hasHeader:false,restart:true})});
      body+=examAnswerKey(record,{period,y1,y2,subject,grade});
    }
    return body;
  }
  function examDocument(record,answers){
    const body=examBodyXml(record,answers);
    const footer=P(R('Trang ')+F('PAGE')+R('/')+F('SECTIONPAGES'),{jc:'right'});
    return pack(body,{margin:EXAM_MARGIN,footer,size:26,sect:()=>sectPr({margin:EXAM_MARGIN,hasHeader:false,restart:true,next:answers})});
  }
  function combinedExamsBytes(exams){
    if(!Array.isArray(exams)||!exams.length)fail('Cần ít nhất một mã đề hợp lệ để tạo tệp gộp in.');
    let body='';
    for(let i=0;i<exams.length;i++){
      const sectXml=i<exams.length-1?sectPr({margin:EXAM_MARGIN,hasHeader:false,restart:true,next:i>0}):'';
      body+=examBodyXml(exams[i],false,{sectXml});
    }
    const footer=P(R('Trang ')+F('PAGE')+R('/')+F('SECTIONPAGES'),{jc:'right'});
    return pack(body,{margin:EXAM_MARGIN,footer,size:26,sect:()=>sectPr({margin:EXAM_MARGIN,hasHeader:false,restart:true,next:exams.length>1})});
  }
  function examAnswerKey(record,{period,y1,y2,subject,grade}){
    let out=P(R('ĐÁP ÁN VÀ HƯỚNG DẪN CHẤM',{b:true}),{jc:'center'});
    out+=P(R('ĐỀ KIỂM TRA'+(period?' '+period.replace('HỌC KÌ','KÌ'):'')+' NĂM HỌC '+y1+' - '+y2,{b:true}),{jc:'center'});
    out+=P(R('MÔN: '+subject+(grade?' '+grade:''),{b:true}),{jc:'center'});
    if(record.exam_code)out+=P(R('Mã đề: '+text(record.exam_code),{b:true}),{jc:'center'});
    out+=P('');
    for(const part of partsOf(record.questions)){
      out+=P(R('PHẦN '+part.roman+': '+part.name+(part.points>0?' ('+upper(pts(part.points))+' ĐIỂM)':''),{b:true}),{before:120,after:60,keepNext:true});
      const nums=part.items.map((_,i)=>String(i+1));
      if(part.type==='MC'){
        const each=[...new Set(part.items.map(q=>Number(q.points)))];
        out+=P(R(each.length===1&&Number.isFinite(each[0])?'Đúng mỗi câu '+pts(each[0])+' điểm, sai ghi 0 điểm.':'Mỗi câu đúng được số điểm ghi trong đề, sai ghi 0 điểm.'),{after:120});
        out+=answerGrid(part.items.map((q,i)=>({n:nums[i],a:mcLetter(q)})),14,{firstWidth:1196,cellWidth:582});
      }
      if(part.type==='YN'){
        out+=P(R('Mỗi câu: đúng 1 ý được 10%, 2 ý 25%, 3 ý 50%, cả 4 ý 100% số điểm của câu.'),{after:120});
        out+=T([['Câu','a)','b)','c)','d)'].map(t=>({text:t,b:true,jc:'center'})),...part.items.map((q,i)=>[{text:nums[i],b:true,jc:'center'},...[0,1,2,3].map(k=>({text:q.statements[k]?ynValue(q.statements[k]):'',b:true,jc:'center'}))])],{widths:[1500,1900,1900,1900,1900]})+P('',{after:120});
      }
      if(part.type==='SHORT'){
        out+=T([['Câu','Đáp án','Điểm'].map(t=>({text:t,b:true,jc:'center'})),...part.items.map((q,i)=>[{text:nums[i],b:true,jc:'center'},{text:core.shortAnswerOf?core.shortAnswerOf(q):text(q.short_answer??q.correct_answer??q.answer)},{text:pts(q.points??0),jc:'center'}])],{widths:[1200,6644,1500]})+P('',{after:120});
      }
      if(part.type==='ES'){
        const rows=[['Câu','Nội dung đáp án','Biểu điểm'].map(t=>({text:t,b:true,jc:'center',fill:SHADE}))];
        part.items.forEach((q,i)=>{
          const rub=rubricRows(q,true),total=q.points!==undefined?pts(q.points)+' điểm':'';
          const items=rub.length?rub.map(r=>({text:normalizeRubricPeriod(r.criterion),p:pts(r.points)+' điểm'})):[{text:normalizeRubricPeriod(q.answer||''),p:total}];
          if(rub.length&&q.answer)items.unshift({text:normalizeRubricPeriod(q.answer),p:total,b:true});
          items.forEach((it,k)=>rows.push([k===0?{text:nums[i]+(total&&!(rub.length&&q.answer)?'\n('+total+')':''),b:true,jc:'center',vMerge:items.length>1?'restart':undefined}:{vMerge:'continue'},{text:it.text,b:it.b},{text:it.p,jc:'center',b:it.b}]));
        });
        out+=T(rows,{widths:[851,7567,926]});
      }
    }
    return out+P(R('---Hết---',{b:true}),{jc:'center',before:240});
  }

  // ---- ĐỀ CƯƠNG ÔN TẬP (mẫu "DeCuong9"): logo đầu trang, tiêu đề đỏ, bảng giới hạn, đáp án ở mục C ----
  const RED='C00000',SHADE='E8EEF8',GRID='B4C6E7';
  const REV_MARGIN={top:2155,right:1134,bottom:1134,left:1134,header:340,footer:567};
  const REV_TEXT=11906-1134-1134;
  function lessonLabel(l){
    const title=text(l.title||l.lesson_name||l.name||l.lesson_code||l.code||'');
    const code=text(l.lesson_code||l.code||''),m=/^B(\d+[a-z]?)$/i.exec(code);
    return m&&!/^bài\s/i.test(title)?'Bài '+m[1]+'. '+title:title;
  }
  function revisionDocument(record,answers,logo){
    checkQuestions(record);
    const [y1,y2]=schoolYear(record),period=PERIODS[record.exam_type]||'';
    const subject=upper(record.subject_name||'Tin học'),grade=record.grade?String(record.grade):'';
    let body=P(R('TRƯỜNG TH, THCS VÀ THPT QUỐC TẾ Á CHÂU',{b:true}),{jc:'center'});
    body+=P(R('ĐỀ CƯƠNG ÔN TẬP'+(period?' KIỂM TRA '+period:'')+' — NĂM HỌC '+y1+' - '+y2,{b:true,color:RED}),{jc:'center'});
    body+=P(R('MÔN: '+subject+(grade?' — KHỐI '+grade:''),{b:true}),{jc:'center',after:200});
    if(!['locked','published'].includes(record.status)&&record.status)body+=P(R('BẢN NHÁP — CHƯA DUYỆT PHÁT HÀNH',{b:true,color:RED}),{jc:'center',after:120});
    body+=P(R('Họ và tên học sinh: ................................................................... Lớp: ...................',{b:true}),{box:true,borderColor:GRID,fill:SHADE,before:60,after:240,left:57,right:57});
    const matrix=record.matrix_snapshot||record.matrix||{},lessons=(record.lessons&&record.lessons.length?record.lessons:matrix.lessons)||[];
    body+=P(R('A. GIỚI HẠN KIẾN THỨC ÔN TẬP',{b:true,color:RED}),{before:120,after:120,keepNext:true});
    body+=T([[{text:'STT',b:true,jc:'center',fill:SHADE},{text:'Tên chủ đề',b:true,jc:'center',fill:SHADE},{text:'Tên bài',b:true,jc:'center',fill:SHADE}],
      ...lessons.map((l,i)=>[{text:String(i+1),jc:'center'},{text:text(l.topic||l.topic_name||l.topic_source||'')},{text:lessonLabel(l)}])],{widths:[700,4300,4604],borderColor:GRID});
    body+=P(R('B. HỆ THỐNG CÂU HỎI ÔN TẬP',{b:true,color:RED}),{before:240,after:120,keepNext:true});
    const parts=partsOf(record.questions),qp={before:80,after:20,jc:'both'},opt={before:20,after:20};
    for(const part of parts){
      body+=P(R(part.roman+'. '+part.name,{b:true,color:RED}),{before:160,after:80,keepNext:true});
      part.items.forEach((q,i)=>{
        body+=content(q.question,{lead:R('Câu '+(i+1)+'. ',{b:true}),first:{...qp,keepNext:part.type==='MC'||part.type==='YN'},rest:{after:20,jc:'both'},sub:{left:567,before:60,after:20,jc:'both'}});
        if(part.type==='MC')body+=optionLines(q.options,{indent:400,textWidth:REV_TEXT,o:opt});
        if(part.type==='YN')q.statements.forEach((s,j)=>{body+=content(s.text,{lead:R(text(s.label||String.fromCharCode(97+j))+') ',{b:true}),first:{...opt,left:400,jc:'both'}});});
      });
    }
    body+=P(R('— HẾT —',{b:true,i:true}),{jc:'center',before:240});
    body+=P(R('Chúc các em ôn tập tốt và đạt kết quả cao!',{b:true,i:true}),{jc:'center'});
    if(answers){
      body+=P(R('C. BẢNG ĐÁP ÁN GỢI Ý VÀ HƯỚNG DẪN CHẤM',{b:true,color:RED}),{jc:'center',pageBreak:true,after:200});
      parts.forEach((part,pi)=>{
        const nums=part.items.map((_,i)=>String(i+1)),head=['I','II','III','IV'][pi]+'. ';
        if(part.type==='MC'){body+=P(R(head+'BẢNG ĐÁP ÁN TRẮC NGHIỆM ('+part.items.length+' CÂU)',{b:true}),{before:120,after:120,keepNext:true});
          body+=answerGrid(part.items.map((q,i)=>({n:nums[i],a:mcLetter(q)})),18,{answer:'Đ/A',firstWidth:744,cellWidth:492,fill:'',headFill:SHADE});}
        if(part.type==='YN'){body+=P(R(head+'BẢNG ĐÁP ÁN ĐÚNG SAI ('+part.items.length+' CÂU)',{b:true}),{before:120,after:120,keepNext:true});
          body+=T([['Câu','a)','b)','c)','d)'].map(t=>({text:t,b:true,jc:'center',fill:SHADE})),...part.items.map((q,i)=>[{text:nums[i],b:true,jc:'center',fill:SHADE},...[0,1,2,3].map(k=>({text:q.statements[k]?ynValue(q.statements[k]):'',b:true,jc:'center'}))])],{widths:[1400,2050,2050,2050,2050],borderColor:GRID})+P('',{after:120});}
        if(part.type==='SHORT'){body+=P(R(head+'BẢNG ĐÁP ÁN TRẢ LỜI NGẮN ('+part.items.length+' CÂU)',{b:true}),{before:120,after:120,keepNext:true});
          body+=T([['Câu','Đáp án'].map(t=>({text:t,b:true,jc:'center',fill:SHADE})),...part.items.map((q,i)=>[{text:nums[i],b:true,jc:'center',fill:SHADE},{text:core.shortAnswerOf?core.shortAnswerOf(q):text(q.short_answer??q.correct_answer??q.answer)}])],{widths:[1400,8204],borderColor:GRID})+P('',{after:120});}
        if(part.type==='ES'){body+=P(R(head+'HƯỚNG DẪN CHẤM VÀ GỢI Ý TỰ LUẬN ('+part.items.length+' CÂU)',{b:true}),{before:120,after:120,keepNext:true});
          part.items.forEach((q,i)=>{
            body+=P(R('Câu '+nums[i]+':',{b:true}),{before:80,keepNext:true});
            const rub=rubricRows(q,false);
            if(q.answer)body+=content(normalizeRubricPeriod(q.answer),{first:{jc:'both'},rest:{jc:'both'},sub:{jc:'both'}});
            rub.forEach(r=>{body+=content(normalizeRubricPeriod(r.criterion),{first:{jc:'both'},rest:{jc:'both'},sub:{jc:'both'}});});
          });}
      });
    }
    const footer=P(R('Trường Quốc tế Á Châu — Tài liệu lưu hành nội bộ',{i:true,color:'7F7F7F',sz:22})+R('\t')+R('Trang ',{i:true,color:'7F7F7F',sz:22})+F('PAGE',{sz:22})+R('/',{sz:22})+F('NUMPAGES',{sz:22}),{tabs:[{align:'right',pos:REV_TEXT}]});
    let header='',image=null;
    if(logo instanceof Uint8Array&&logo.length>8){
      const cx=3420000,cy=Math.round(cx*113/432);
      image=logo;
      header=P('<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="'+cx+'" cy="'+cy+'"/><wp:docPr id="1" name="Logo trường"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="1" name="logo.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdImg"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+cx+'" cy="'+cy+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>',{jc:'center'});
    }
    return pack(body,{margin:image?REV_MARGIN:{...REV_MARGIN,top:1134},footer,header,image,size:26});
  }
  function answerGridBytes(exams,options={}){
    if(!Array.isArray(exams)||!exams.length)fail('Cần ít nhất một mã đề hợp lệ để tạo bảng đáp án tổng hợp.');
    exams.forEach(checkQuestions);
    const meta=Object.assign({},exams[0],options);
    const [y1,y2]=schoolYear(meta),period=PERIODS[meta.exam_type]||'';
    const subject=upper(meta.subject_name||'Tin học'),grade=meta.grade?String(meta.grade):'';
    const codes=exams.map((e,idx)=>text(e.exam_code||String(idx+1)));
    let body='';
    if(meta.school_profile!==false)body+=P(R('TRƯỜNG TH, THCS VÀ THPT QUỐC TẾ Á CHÂU',{b:true,sz:24}),{jc:'center'});
    body+=P(R('BẢNG ĐÁP ÁN TỔNG HỢP CÁC MÃ ĐỀ',{b:true,sz:28,color:RED}),{jc:'center'});
    body+=P(R('MÔN: '+subject+(grade?' '+grade:'')+(period?' — KIỂM TRA '+period:'')+' — NĂM HỌC '+y1+' - '+y2,{b:true,sz:22}),{jc:'center',after:160});
    const order=['MC','YN','SHORT','ES'];
    const present=order.filter(t=>exams.some(e=>e.questions.some(q=>q.type===t)));
    const roman=['I','II','III','IV'];
    const firstW=Math.min(1100,Math.max(750,Math.floor(EXAM_TEXT/(codes.length+2))));
    const codeW=Math.floor((EXAM_TEXT-firstW)/codes.length);
    const gridWidths=[firstW,...codes.map(()=>codeW)];
    present.forEach((kind,secIdx)=>{
      const secPrefix=roman[secIdx]+'. ';
      const byCode=exams.map(e=>e.questions.filter(q=>q.type===kind));
      const maxRows=Math.max(...byCode.map(list=>list.length));
      if(kind==='MC'||kind==='YN'||kind==='SHORT'){
        const titleMap={MC:'BẢNG ĐÁP ÁN TRẮC NGHIỆM NHIỀU LỰA CHỌN',YN:'BẢNG ĐÁP ÁN TRẮC NGHIỆM ĐÚNG / SAI',SHORT:'BẢNG ĐÁP ÁN TRẢ LỜI NGẮN'};
        body+=P(R(secPrefix+titleMap[kind],{b:true,sz:24}),{before:120,after:80,keepNext:true});
        const rows=[[{text:'Câu',b:true,jc:'center',fill:SHADE,sz:22,before:30,after:30},...codes.map(c=>({text:'Mã '+c,b:true,jc:'center',fill:SHADE,sz:22,before:30,after:30}))]];
        for(let r=0;r<maxRows;r++){
          const slotLabel=String(byCode[0][r]?.slot_number??(r+1));
          const shade=r%2===1?'F8FAFD':'';
          const rowCells=[{text:slotLabel,b:true,jc:'center',fill:shade,sz:21,before:20,after:20}];
          for(let ci=0;ci<exams.length;ci++){
            const q=byCode[ci][r];
            let val='—';
            if(q){
              if(kind==='MC')val=mcLetter(q);
              else if(kind==='YN')val=(q.statements||[]).map((s,si)=>text(s.label||'abcd'[si])+': '+ynValue(s)).join(', ');
              else val=core.shortAnswerOf?core.shortAnswerOf(q):text(q.short_answer??q.correct_answer??q.answer);
            }
            rowCells.push({text:val,b:kind==='MC',jc:'center',fill:shade,sz:21,before:20,after:20});
          }
          rows.push(rowCells);
        }
        body+=T(rows,{widths:gridWidths,borderColor:'B0C0D0'})+P('',{after:100});
      }else if(kind==='ES'){
        body+=P(R(secPrefix+'HƯỚNG DẪN CHẤM TỰ LUẬN',{b:true,sz:24}),{before:140,after:80,keepNext:true});
        const rows=[['Câu','Nội dung đáp án','Biểu điểm'].map(t=>({text:t,b:true,jc:'center',fill:SHADE,sz:22}))];
        byCode[0].forEach((q,i)=>{
          const slotLabel=String(q.slot_number??(i+1));
          const rub=rubricRows(q,true),total=q.points!==undefined?pts(q.points)+' điểm':'';
          const items=rub.length?rub.map(r=>({text:normalizeRubricPeriod(r.criterion),p:pts(r.points)+' điểm'})):[{text:normalizeRubricPeriod(q.sample_answer||q.answer||'Học sinh trình bày đúng nội dung bài học.'),p:total}];
          if(rub.length&&q.answer)items.unshift({text:normalizeRubricPeriod(q.answer),p:total,b:true});
          items.forEach((it,k)=>rows.push([k===0?{text:slotLabel+(total&&!(rub.length&&q.answer)?'\n('+total+')':''),b:true,jc:'center',vMerge:items.length>1?'restart':undefined,sz:22}:{vMerge:'continue'},{text:it.text,b:it.b,sz:22},{text:it.p,jc:'center',b:it.b,sz:22}]));
        });
        body+=T(rows,{widths:[851,7567,926],borderColor:'B0C0D0'});
      }
    });
    const footer=P(R('Trang ')+F('PAGE')+R('/')+F('SECTIONPAGES'),{jc:'right'});
    return pack(body,{margin:EXAM_MARGIN,footer,size:24});
  }
  function documentBytes(record,{answers=false,revision=false,logo=null}={}){
    return revision?revisionDocument(record,answers,logo):examDocument(record,answers);
  }
  function matrixBytes(matrix){
    if(!matrix||!Array.isArray(matrix.requirements)||!Array.isArray(matrix.slots))fail('Cần danh sách yêu cầu cần đạt và vị trí câu hỏi của ma trận.');rejectMedia(matrix);
    if(matrix.requirements.length>4000||matrix.slots.length>2000)fail('Ma trận vượt giới hạn 4000 yêu cầu cần đạt hoặc 2000 vị trí câu hỏi.');
    const reqs=matrix.requirements,slots=matrix.slots,lessons=matrix.lessons||[];
    let body=p('MA TRẬN — '+text(matrix.title||matrix.name||''),true);
    body+=table([['Bài','Mức độ','Dạng','Câu','Điểm'],...slots.map((s,i)=>{
      const parts=s.parts||[],rs=parts.map(part=>{const r=reqs.find(r=>r.id===part.requirement_id);if(!r)fail('Không tìm thấy yêu cầu cần đạt được tham chiếu trong ma trận.');return r;});
      const points=parts.reduce((sum,part)=>{if(typeof part.points!=='number'||!Number.isFinite(part.points)||part.points<0)fail('Điểm phân bổ trong ma trận phải là số hữu hạn và không âm.');return sum+part.points;},0);
      return [[...new Set(rs.map(r=>r.lesson_code))].join(', '),[...new Set(rs.map(r=>r.level))].join(', '),s.kind,s.number??i+1,num(points)];
    })]);
    body+=p('BẢNG ĐẶC TẢ',true)+table([['Bài / Chủ đề','Yêu cầu cần đạt','Mức độ','Phân bổ'],...reqs.map(r=>{
      const refs=[];slots.forEach((s,i)=>(s.parts||[]).forEach(part=>{if(part.requirement_id===r.id)refs.push('Câu '+(s.number??i+1)+(part.label?' '+part.label:'')+' ('+s.kind+')');}));
      const l=lessons.find(l=>(l.code||l.lesson_code)===r.lesson_code)||{};
      return [[l.topic,l.title||r.lesson_code].filter(Boolean).join(' / '),text(r.text),r.level||'',refs.join(', ')];
    })]);
    if(matrix.competency_catalog?.length){
      const names=new Map(matrix.competency_catalog.map(c=>[c.code,c.name]));
      body+=p('PHÂN BỐ NĂNG LỰC VÀ CHỈ BÁO',true)+table([['Câu / Ý','Mức độ','Thành phần năng lực','Mã chỉ báo'],...slots.flatMap(s=>(s.parts||[]).map(part=>{
        const r=reqs.find(r=>r.id===part.requirement_id)||{};
        return ['Câu '+s.number+(part.label||''),r.level||'',[r.competency,names.get(r.competency)].filter(Boolean).join(' · '),part.indicator||''];
      }))]);
      body+=p('DANH MỤC CHỈ BÁO ĐÃ SỬ DỤNG',true)+table([['Thành phần năng lực','Mã chỉ báo','Mô tả'],...(matrix.indicator_catalog||[]).map(c=>[[c.competency,names.get(c.competency)].filter(Boolean).join(' · '),c.code,c.text])]);
    }
    return doc(body);
  }
  return Object.freeze({zipFiles,documentBytes,matrixBytes,answerGridBytes,combinedExamsBytes,exportWarnings,limitations});
});
