/* Phiếu tô ô và nhận dạng cục bộ từ bản đề đã khóa. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.BankPaperScan=api;
})(globalThis,function(){
  'use strict';

  const WIDTH=1000, HEIGHT=707, MARKER_SIZE=25, ROWS_PER_COLUMN=21;
  const CORNERS=[{x:50,y:50},{x:950,y:50},{x:950,y:657},{x:50,y:657}];
  const fail=message=>{throw Error(message);};
  const esc=text=>String(text).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));

  function sheetCode(exam){
    const keys=JSON.stringify([exam.id,exam.exam_code,exam.locked_at]);
    let hash=2166136261;
    for(const char of keys)hash=Math.imul(hash^char.codePointAt(0),16777619);
    return hash>>>0;
  }

  function makeForm(exam){
    if(!['locked','published'].includes(exam?.status)||!/^[a-f0-9]{8,}$/i.test(exam.approved_hash||''))
      fail('Chỉ in và quét phiếu từ mã đề đã khóa.');
    const questions=[], rows=[];
    let manualCount=0;
    const order=['MC','YN','SHORT','ES'];
    const ordered=exam.questions.slice().sort((a,b)=>order.indexOf(a.type)-order.indexOf(b.type));
    for(const [index,q] of ordered.entries()){
      if(!['MC','YN'].includes(q.type)){manualCount++;continue;}
      const label='Câu '+(q.slot_number??q.number??index+1);
      const letters=q.type==='MC'?['A','B','C','D']:['Đ','S'];
      const answers=q.type==='MC'?[q.correct]:q.statements?.map(s=>s.correct===true?0:s.correct===false?1:undefined);
      const points=Number(q.points);
      if(!Number.isFinite(points)||points<=0||!answers||answers.length!==(q.type==='MC'?1:4)||
         answers.some(a=>!Number.isInteger(a)||a<0||a>=letters.length)) fail(label+' thiếu đáp án hoặc điểm hợp lệ.');
      questions.push({type:q.type,points,answers});
      answers.forEach((_,part)=>{
        const left=rows.length<ROWS_PER_COLUMN?107:525;
        const y=153+(rows.length%ROWS_PER_COLUMN)*23;
        rows.push({label:label+(q.type==='YN'?'abcd'[part]:''),letters,y,left,
          bubbles:letters.map((_,i)=>({x:left+115+i*62,y}))});
      });
    }
    if(!rows.length)fail('Mã đề này chưa có câu trắc nghiệm để tạo phiếu.');
    if(rows.length>ROWS_PER_COLUMN*2)fail('Một phiếu hỗ trợ tối đa 42 dòng tô, mỗi ý Đúng/Sai chiếm một dòng.');
    return {title:exam.title||'Đề kiểm tra',variant:exam.exam_code||'101',code:sheetCode(exam),
      rows,questions,manualCount};
  }

  function codeDots(code){
    return Array.from({length:32},(_,i)=>({x:190+i*20,y:(code>>>(31-i))&1?118:105}));
  }

  function square(x,y,size){
    return `<rect x="${x-size/2}" y="${y-size/2}" width="${size}" height="${size}" fill="#000"/>`;
  }

  function printSvg(form){
    const title=String(form.title);
    const shortTitle=title.length>100?title.slice(0,97)+'…':title;
    const rows=form.rows.map(row=>`<text x="${row.left}" y="${row.y+4}" font-size="14">${esc(row.label)}</text>`+
      row.bubbles.map(({x,y},i)=>`<circle cx="${x}" cy="${y}" r="8" fill="white" stroke="black" stroke-width="1.3"/>`+
        `<text x="${x+12}" y="${y+4}" font-size="13">${row.letters[i]}</text>`).join('')).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="Phiếu tô ô mã ${esc(form.variant)}">`+
      `<rect width="100%" height="100%" fill="white"/><g fill="black" font-family="Times New Roman, serif">`+
      `<text x="500" y="44" text-anchor="middle" font-size="24" font-weight="bold">PHIẾU TRẢ LỜI TRẮC NGHIỆM</text>`+
      `<text x="500" y="70" text-anchor="middle" font-size="16">${esc(shortTitle)} · Mã đề ${esc(form.variant)}</text>`+
      `<text x="130" y="92" font-size="14">Họ tên hoặc mã học sinh: .....................................................................  Lớp: ...............</text>`+
      `<text x="500" y="139" text-anchor="middle" font-size="13">Tô đậm một ô cho mỗi dòng. Giữ nguyên bốn dấu đen ở góc phiếu.</text>`+
      CORNERS.map(({x,y})=>square(x,y,MARKER_SIZE)).join('')+codeDots(form.code).map(({x,y})=>square(x,y,7)).join('')+
      rows+'</g></svg>';
  }

  function findCorners({width,height,data}){
    const n=width*height, minSide=Math.min(width,height);
    if(minSide<320||n>3000000||data.length!==n)fail('Ảnh quá nhỏ hoặc không đọc được.');
    const seen=new Uint8Array(n), queue=new Int32Array(n), candidates=[];
    for(let start=0;start<n;start++){
      if(seen[start]||data[start]>128)continue;
      let tail=1,left=width,top=height,right=0,bottom=0,sx=0,sy=0;
      queue[0]=start;
      seen[start]=1;
      for(let head=0;head<tail;head++){
        const i=queue[head],x=i%width,y=Math.floor(i/width);
        left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
        sx+=x;sy+=y;
        for(const neighbor of [x?i-1:-1,x+1<width?i+1:-1,y?i-width:-1,y+1<height?i+width:-1]){
          if(neighbor<0||seen[neighbor]||data[neighbor]>128)continue;
          seen[neighbor]=1;
          queue[tail++]=neighbor;
        }
      }
      const w=right-left+1,h=bottom-top+1,ratio=w/h;
      if(Math.min(w,h)<minSide*.015||Math.max(w,h)>minSide*.09||ratio<.55||ratio>1.8||tail/(w*h)<.55)continue;
      candidates.push({x:sx/tail,y:sy/tail,area:tail});
    }
    const corners=[[0,0],[1,0],[1,1],[0,1]].map(([cx,cy])=>candidates.filter(point=>
      Math.abs(point.x/width-cx)<.33&&Math.abs(point.y/height-cy)<.33).sort((a,b)=>b.area-a.area)[0]);
    if(corners.some(point=>!point))fail('Chưa thấy đủ bốn dấu góc. Đặt phiếu thẳng, hướng dòng tiêu đề lên trên và đưa phiếu lại gần.');
    const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
    const [a,b,c,d]=corners, across=[distance(a,b),distance(d,c)], down=[distance(a,d),distance(b,c)];
    if(Math.min(...across)<width*.45||Math.min(...down)<height*.43||
      Math.max(...across)/Math.min(...across)>1.6||Math.max(...down)/Math.min(...down)>1.6)
      fail('Bốn dấu góc chưa tạo thành khung đủ rõ. Giữ máy song song với phiếu.');
    return corners;
  }

  function mapper([a,b,c,d]){
    const dx1=b.x-c.x,dx2=d.x-c.x,dx3=a.x-b.x+c.x-d.x;
    const dy1=b.y-c.y,dy2=d.y-c.y,dy3=a.y-b.y+c.y-d.y;
    const det=dx1*dy2-dx2*dy1;
    const g=(dx3*dy2-dx2*dy3)/det,h=(dx1*dy3-dx3*dy1)/det;
    const ax=b.x-a.x+g*b.x,bx=d.x-a.x+h*d.x,ay=b.y-a.y+g*b.y,by=d.y-a.y+h*d.y;
    return (x,y)=>{
      const u=(x-CORNERS[0].x)/(CORNERS[1].x-CORNERS[0].x);
      const v=(y-CORNERS[0].y)/(CORNERS[3].y-CORNERS[0].y);
      const scale=g*u+h*v+1;
      return [Math.round((ax*u+bx*v+a.x)/scale),Math.round((ay*u+by*v+a.y)/scale)];
    };
  }

  function readScan(form,image){
    const map=mapper(findCorners(image));
    const {width,height,data}=image;
    function sample(x,y,radius){
      let sum=0,count=0;
      for(let v=-radius;v<=radius;v++)for(let u=-radius;u<=radius;u++){
        if(u*u+v*v>radius*radius)continue;
        const [px,py]=map(x+u,y+v);
        if(!Number.isFinite(px+py)||px<0||py<0||px>=width||py>=height)fail('Ảnh bị cắt hoặc lệch khung phiếu.');
        sum+=data[py*width+px];
        count++;
      }
      return sum/count;
    }
    const white=CORNERS.map(({x,y})=>sample(x+(x<500?25:-25),y,4));
    const dark=CORNERS.map(({x,y})=>sample(x,y,4));
    const light=Math.min(...white),black=Math.max(...dark);
    if(light-black<85)fail('Ảnh thiếu tương phản. Chụp lại ở nơi đủ sáng, tránh bóng đổ.');
    const ink=(x,y,r)=>(light-sample(x,y,r))/(light-black);
    if(codeDots(form.code).some(({x,y})=>ink(x,y,2)<.65||ink(x,y===105?118:105,2)>.27))
      fail('Dấu mã phiếu không khớp mã đề đang mở hoặc bị mờ. Kiểm tra mã đề và chụp lại.');
    return form.rows.map(row=>{
      const tones=row.bubbles.map(({x,y})=>ink(x,y,5));
      const strong=tones.findIndex(v=>v>=.72);
      if(strong!==-1&&tones.every((v,i)=>i===strong||v<=.24))return {status:'marked',value:strong};
      if(tones.every(v=>v<=.24))return {status:'blank',value:null};
      return {status:'review',value:undefined};
    });
  }

  function scoreForm(form,values,ynCoefficients){
    if(values.length!==form.rows.length||form.rows.some((row,i)=>values[i]!==null&&
      (!Number.isInteger(values[i])||values[i]<0||values[i]>=row.letters.length)))fail('Hãy rà soát toàn bộ dòng cần kiểm tra.');
    let cursor=0;
    const items=form.questions.map(q=>{
      const correct=q.answers.filter(answer=>values[cursor++]===answer).length;
      return q.points*(q.type==='MC'?correct:ynCoefficients[correct]);
    });
    const clean=n=>Number(n.toFixed(8));
    return {points:clean(items.reduce((sum,v)=>sum+v,0)),maxPoints:clean(form.questions.reduce((sum,q)=>sum+q.points,0)),items};
  }

  return {WIDTH,HEIGHT,MARKER_SIZE,CORNERS,codeDots,makeForm,printSvg,readScan,scoreForm};
});
