const test = require('node:test');
const assert = require('node:assert/strict');
const paper = require('../public/static-paper-scan.js');

const exam = {
  id:'EX-SYNTHETIC', exam_code:'102', approved_hash:'5a1c08d3d0f96', title:'Đề kiểm thử', status:'locked',
  questions:[
    { id:'Q1', type:'MC', slot_number:1, points:2, correct:1, options:['A','B','C','D'] },
    { id:'Q2', type:'YN', slot_number:2, points:4, statements:[true,false,true,false].map(correct=>({correct})) },
    { id:'Q3', type:'ES', slot_number:3, points:4 }
  ]
};
const policy = [0,.1,.25,.5,1];

function raster(form, marks, { skew = false, code = form.code } = {}) {
  const width = 1120, height = 810;
  const data = new Uint8Array(width*height).fill(235);
  // Affine skew simulates a sheet rotated within an image. The real detector calibrates with four corners.
  const pos = (x,y) => skew ? [60+.94*x+.052*y, 62-.035*x+.95*y] : [x+60,y+50];
  function paint(x,y,r,square=false) {
    const [cx,cy]=pos(x,y);
    for(let py=Math.floor(cy-r);py<=cy+r;py++) for(let px=Math.floor(cx-r);px<=cx+r;px++){
      if(square || (px-cx)**2 + (py-cy)**2 <= r*r) data[py*width+px]=32;
    }
  }
  for(const {x,y} of paper.CORNERS)paint(x,y,paper.MARKER_SIZE/2,true);
  for(const {x,y} of paper.codeDots(code))paint(x,y,4,true);
  marks.forEach((values,i)=>values.forEach((value,j)=>{
    const {x,y}=form.rows[i].bubbles[value];
    paint(x,y,j || values.length === 1 ? 7 : 6);
  }));
  return {width,height,data};
}

test('phiếu khóa bám mã và thứ tự câu, không in đáp án',()=>{
  const form=paper.makeForm(exam);
  assert.deepEqual(form.rows.map(r=>r.label),['Câu 1','Câu 2a','Câu 2b','Câu 2c','Câu 2d']);
  assert.equal(form.rows[1].bubbles.length,2);
  assert.equal(form.manualCount,1);
  const print=paper.printSvg(form);
  assert.match(print,/Mã đề 102/);
  assert.doesNotMatch(print,/correct|EX-SYNTHETIC|Q1/);
  const otherKey={...exam,approved_hash:'a937bb23575ca',questions:[{...exam.questions[0],correct:3},...exam.questions.slice(1)]};
  assert.equal(paper.printSvg(paper.makeForm(otherKey)),print);
  assert.throws(()=>paper.makeForm({...exam,status:'draft'}),/đã khóa/);
});

test('nhận dạng phiếu lệch nhẹ, giữ nguyên ô trống và yêu cầu rà ô tô hai lần',()=>{
  const form=paper.makeForm(exam);
  const scan=paper.readScan(form,raster(form,[[1],[0],[1],[],[0,1]],{skew:true}));
  assert.deepEqual(scan.map(row=>row.status),['marked','marked','marked','blank','review']);
  assert.deepEqual(scan.slice(0,4).map(row=>row.value),[1,0,1,null]);
  assert.throws(()=>paper.scoreForm(form,[1,0,1,null,undefined],policy),/rà soát/);
  assert.deepEqual(paper.scoreForm(form,[1,0,1,null,1],policy),{points:4,maxPoints:6,items:[2,2]});
});

test('từ chối ảnh sai dấu nhận dạng và ảnh thiếu góc',()=>{
  const form=paper.makeForm(exam);
  const other=paper.makeForm({...exam,approved_hash:'f801f90a0cdff',exam_code:'103'});
  assert.throws(()=>paper.readScan(form,raster(form,[],{code:other.code})),/mã phiếu/);
  assert.throws(()=>paper.readScan(form,{width:900,height:650,data:new Uint8Array(900*650).fill(255)}),/bốn dấu góc/);
});

test('phiếu chứa trọn 42 dòng và báo khi vượt số dòng in được',()=>{
  const questions=Array.from({length:42},(_,i)=>({...exam.questions[0],id:'Q'+i,slot_number:i+1}));
  const form=paper.makeForm({...exam,questions});
  assert.equal(form.rows[20].left,form.rows[0].left);
  assert.ok(form.rows[21].left>form.rows[20].left);
  assert.equal(paper.readScan(form,raster(form,Array.from({length:42},()=>[1]))).filter(row=>row.value===1).length,42);
  assert.throws(()=>paper.makeForm({...exam,questions:[...questions,exam.questions[1]]}),/42 dòng tô/);
});
