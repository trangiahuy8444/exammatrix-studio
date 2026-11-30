const { test } = require('node:test');
const assert = require('node:assert/strict');
const { prepareSlides, renderSlide } = require('../public/static-classroom.js');

const q = {
  id:'C1', type:'MC', question:'Đâu là hệ điều hành?', review_status:'approved',
  options:['Linux','Canva','Python','Chrome'], correct:0, explanation:'Linux quản lý phần cứng.'
};

test('chỉ trình chiếu câu đã duyệt và một lần mỗi mã', () => {
  const result = prepareSlides([q, q, {...q,id:'C2',review_status:'draft'}, {...q,id:'C3',type:'unknown'}]);
  assert.deepEqual(result.map(slide=>slide.id), ['C1']);
  assert.deepEqual(prepareSlides(null), []);
});

test('đáp án và lời giải chỉ có trong nội dung sau thao tác hiện đáp án', () => {
  const hidden = renderSlide(q, false);
  assert.match(hidden,/Linux/);
  assert.doesNotMatch(hidden,/Phương án đúng|Linux quản lý phần cứng/);
  const shown = renderSlide(q, true);
  assert.match(shown,/Phương án đúng/);
  assert.match(shown,/Linux quản lý phần cứng/);
});

test('hiện đúng/sai, trả lời ngắn và hướng dẫn tự luận theo dạng câu, thoát mã HTML', () => {
  const yn = {...q, type:'YN', statements:[{text:'Sao lưu là cần thiết.',correct:true},{text:'Lộ mật khẩu là an toàn.',correct:false}]};
  assert.doesNotMatch(renderSlide(yn,false), /class="classroom-mark"/);
  assert.match(renderSlide(yn,true), /class="classroom-mark">Đúng/);
  assert.match(renderSlide(yn,true), /class="classroom-mark">Sai/);
  const short = {...q,type:'SHORT',short_answer:'<42>'};
  assert.doesNotMatch(renderSlide(short,false), /42/);
  assert.match(renderSlide(short,true), /&lt;42&gt;/);
  const essay = {...q,type:'ES',question:'<img src=x onerror=alert(1)>',rubric:[{criterion:'Có lập luận',points:2}]};
  assert.doesNotMatch(renderSlide(essay,false), /<img|Có lập luận/);
  assert.match(renderSlide(essay,true), /Có lập luận/);
  assert.doesNotMatch(renderSlide(essay,true), /2 điểm/);
});
