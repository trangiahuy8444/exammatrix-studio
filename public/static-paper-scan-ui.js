/* Màn hình in, chụp và rà phiếu trong không gian làm việc của giáo viên. */
(function(root){
  'use strict';

  let active=null;
  const dialog=()=>document.querySelector('#paper-scan-dialog');
  const close=()=>dialog()?.close();

  function open(form,coefficients,{isCurrent}){
    const view=dialog(), paper=root.BankPaperScan;
    if(!isCurrent()||!view||view.open)return;
    view.innerHTML=`<div class="dialog-heading"><h2 id="paper-scan-title">Phiếu tô ô · Mã đề <span></span></h2>
      <button type="button" data-paper="close">Đóng</button></div>
      <p data-paper="exam"></p>
      <div class="actions">
        <button type="button" class="primary" data-paper="print">Mở bản in phiếu</button>
        <button type="button" data-paper="camera">Mở camera</button>
        <label>Chọn ảnh phiếu <input type="file" accept="image/*" data-paper="file"></label>
      </div>
      <p>Đặt phiếu nằm ngang, hướng tiêu đề lên trên. Chụp sát phiếu và giữ đủ bốn dấu đen ở góc. Ảnh và điểm tạm được xử lý trong trình duyệt.</p>
      <div class="paper-camera" hidden>
        <video data-paper="video" aria-label="Khung hình camera" playsinline muted></video>
        <div class="actions"><button type="button" data-paper="capture">Chụp và đọc phiếu</button><button type="button" data-paper="stop">Tắt camera</button></div>
      </div>
      <div class="paper-work"><canvas data-paper="image" aria-label="Ảnh phiếu đã đọc" hidden></canvas><div data-paper="review"></div></div>
      <p data-paper="message" role="status"></p>`;
    const find=name=>view.querySelector(`[data-paper="${name}"]`);
    view.querySelector('h2 span').textContent=form.variant;
    find('exam').textContent=`${form.title} · ${form.rows.length} dòng tô.`+
      (form.manualCount?` Còn ${form.manualCount} câu cần chấm riêng.`:'');
    const video=find('video'),canvas=find('image'),message=find('message'),review=find('review'),camera=find('camera'),file=find('file');
    const state={view,stream:null};
    active=state;
    let reading=false,cameraRequest=0;
    const current=()=>view.open&&active===state&&isCurrent();
    const stop=()=>{
      cameraRequest++;
      state.stream?.getTracks().forEach(track=>track.stop());
      state.stream=null;
      video.srcObject=null;
      video.parentElement.hidden=true;
      camera.disabled=false;
    };
    view.addEventListener('close',()=>{
      if(active!==state)return;
      active=null;
      stop();
      canvas.width=canvas.height=0;
      view.replaceChildren();
    },{once:true});

    function showReview(rows){
      const choices=row=>row.letters.map((text,i)=>`<option value="${i}">${text}</option>`).join('');
      review.innerHTML=`<h3>Đối chiếu với ảnh phiếu</h3><div class="table-wrap"><table>
        <thead><tr><th scope="col">Dòng</th><th scope="col">Nhận dạng</th><th scope="col">Đáp án đã tô</th></tr></thead>
        <tbody>${rows.map((row,i)=>`<tr><th scope="row"></th><td>${{marked:'Đã đọc',blank:'Ô trống',review:'Cần kiểm tra'}[row.status]}</td>
        <td><select><option value="?">Chưa xác nhận</option><option value="">Bỏ trống</option>${choices(form.rows[i])}</select></td></tr>`).join('')}</tbody></table></div>
        <button type="button" data-paper="score">Xác nhận và tính điểm trắc nghiệm</button>
        <p data-paper="score-result" role="status"></p>`;
      const selects=[...review.querySelectorAll('select')], score=find('score-result');
      review.querySelectorAll('tbody tr').forEach((tr,i)=>{
        const {label}=form.rows[i];
        tr.querySelector('th').textContent=label;
        selects[i].setAttribute('aria-label','Đáp án đã tô · '+label);
        const {value}=rows[i];
        selects[i].value=value===undefined?'?':value===null?'':String(value);
        selects[i].onchange=()=>{score.textContent='';};
      });
      find('score').onclick=()=>{
        if(!current())return;
        const pending=selects.find(select=>select.value==='?');
        if(pending){pending.focus();score.textContent='Chọn phương án hoặc xác nhận bỏ trống cho các dòng cần kiểm tra.';return;}
        const {points,maxPoints}=paper.scoreForm(form,selects.map(select=>select.value===''?null:Number(select.value)),coefficients);
        const number=new Intl.NumberFormat('vi-VN',{maximumFractionDigits:8});
        score.textContent=`Điểm trắc nghiệm tạm tính ${number.format(points)} / ${number.format(maxPoints)}.`;
      };
    }

    function scan(source,width,height){
      if(!current())return;
      if(!width||!height)throw Error('Ảnh phiếu chưa sẵn sàng.');
      const scale=Math.min(1,1500/Math.max(width,height));
      canvas.width=Math.round(width*scale);
      canvas.height=Math.round(height*scale);
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      ctx.fillStyle='#fff';
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(source,0,0,canvas.width,canvas.height);
      const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
      const data=new Uint8Array(canvas.width*canvas.height);
      for(let i=0;i<data.length;i++)data[i]=(77*pixels[4*i]+150*pixels[4*i+1]+29*pixels[4*i+2])>>8;
      canvas.hidden=false;
      const result=paper.readScan(form,{width:canvas.width,height:canvas.height,data});
      showReview(result);
      const uncertain=result.filter(row=>row.status==='review').length;
      message.textContent=uncertain?`Có ${uncertain} dòng cần kiểm tra. Hãy đối chiếu tất cả lựa chọn trước khi tính điểm.`:
        'Đã đọc ảnh. Hãy đối chiếu lựa chọn với phiếu trước khi tính điểm.';
    }

    function clearReview(){
      review.replaceChildren();
      message.textContent='';
      canvas.hidden=true;
    }

    file.onchange=async()=>{
      const image=file.files?.[0];
      file.value='';
      if(!image||reading||!current())return;
      stop();
      clearReview();
      reading=true;
      try{
        if(image.size>20*1024*1024)throw Error('Ảnh vượt 20 MB.');
        const url=URL.createObjectURL(image);
        try{
          const photo=new Image();
          photo.src=url;
          try{await photo.decode();}catch{throw Error('Không đọc được ảnh phiếu. Hãy dùng ảnh PNG hoặc JPEG.');}
          scan(photo,photo.naturalWidth,photo.naturalHeight);
        }finally{URL.revokeObjectURL(url);}
      }catch(error){if(current())message.textContent=error.message||'Chưa đọc được ảnh phiếu.';}
      finally{reading=false;}
    };
    camera.onclick=async()=>{
      if(!current()||reading)return;
      if(!navigator.mediaDevices?.getUserMedia){message.textContent='Camera cần HTTPS hoặc localhost. Có thể chọn ảnh phiếu đã chụp.';return;}
      clearReview();
      camera.disabled=true;
      const requestId=++cameraRequest;
      try{
        const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1600},height:{ideal:1200}}});
        if(!current()||requestId!==cameraRequest){stream.getTracks().forEach(track=>track.stop());return;}
        state.stream=stream;
        video.srcObject=stream;
        video.parentElement.hidden=false;
        await video.play();
      }catch{
        if(current()&&requestId===cameraRequest){
          stop();
          message.textContent='Chưa mở được camera. Kiểm tra quyền camera hoặc chọn ảnh phiếu đã chụp.';
        }
      }
    };
    find('capture').onclick=()=>{
      if(!current()||!state.stream)return;
      clearReview();
      try{scan(video,video.videoWidth,video.videoHeight);stop();}
      catch(error){message.textContent=error.message;}
    };
    find('stop').onclick=stop;
    find('close').onclick=close;
    find('print').onclick=()=>{
      if(!current())return;
      const print=root.open('','_blank');
      if(!print){message.textContent='Hãy cho phép mở cửa sổ bản in phiếu.';return;}
      print.opener=null;
      print.document.write(`<!doctype html><html lang="vi"><meta charset="utf-8"><title>Phiếu tô ô</title>
        <style>@page{size:A4 landscape;margin:10mm}body{margin:0;color:#111;font:16px Times New Roman,serif}
        main{width:268mm;max-width:100%;margin:auto}svg{display:block;width:100%;height:auto}
        button{margin:12px;padding:8px 13px} @media print{button{display:none}}</style>
        <button type="button">In phiếu A4 ngang</button><main>${paper.printSvg(form)}</main></html>`);
      print.document.close();
      print.document.querySelector('button').onclick=()=>print.print();
    };
    view.showModal();
  }

  root.BankPaperScanUI={open,close};
})(window);
