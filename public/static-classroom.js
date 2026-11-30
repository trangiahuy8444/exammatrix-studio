(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.window || root).BankClassroom = api;
})(globalThis, function () {
  'use strict';

  const letters = 'ABCD';
  const types = { MC:'Trắc nghiệm', YN:'Đúng / Sai', SHORT:'Trả lời ngắn', ES:'Tự luận' };
  const entities = { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' };
  const escape = text => String(text ?? '').replace(/[&<>"']/g, c => entities[c]);
  let active;

  function prepareSlides(questions) {
    if (!Array.isArray(questions)) return [];
    const seen = new Set();
    return questions.filter(q => {
      if (q?.review_status !== 'approved' || typeof q.id !== 'string' || !q.id ||
          !Object.hasOwn(types,q.type) || typeof q.question !== 'string' || !q.question.trim() || seen.has(q.id)) return false;
      seen.add(q.id);
      return true;
    });
  }

  function renderSlide(q, revealed, rich = escape) {
    let body = `<div class="classroom-stem">${rich(q.question)}</div>`;
    if (q.type === 'MC' || q.type === 'YN') {
      const isMc = q.type === 'MC';
      const options = isMc ? q.options : q.statements;
      if (Array.isArray(options) && options.length) {
        body += `<ol class="classroom-choices${isMc ? ' classroom-choices-mc' : ''}">${options.map((item,i) => {
          const correct = revealed && isMc && i === q.correct;
          const truth = revealed && !isMc && typeof item?.correct === 'boolean' ? (item.correct ? 'Đúng' : 'Sai') : '';
          return `<li${correct ? ' class="classroom-correct"' : ''}>
            <span class="classroom-letter">${isMc ? letters[i] : letters[i]?.toLowerCase()}.</span>
            <div class="classroom-choice-text">${rich(isMc ? item : (item?.text ?? ''))}
            ${correct || truth ? `<span class="classroom-mark">${correct ? 'Phương án đúng' : truth}</span>` : ''}</div>
          </li>`;
        }).join('')}</ol>`;
      }
    }
    if (!revealed) return body;

    const explanation = String(q.explanation ?? '').trim();
    if (q.type === 'SHORT') {
      const answer = [q.short_answer, q.correct_answer, q.answer].find(x => String(x ?? '').trim() !== '');
      body += `<section class="classroom-answer"><h3>Đáp án</h3><div>${answer === undefined ? 'Chưa có đáp án mẫu.' : rich(answer)}</div></section>`;
    }
    if (q.type === 'ES' && Array.isArray(q.rubric) && q.rubric.length) {
      body += `<section class="classroom-answer"><h3>Gợi ý trả lời</h3>
        <ul>${q.rubric.map(item => `<li>${rich(item?.criterion ?? '')}</li>`).join('')}</ul></section>`;
    }
    if (explanation) body += `<section class="classroom-answer"><h3>Giải thích</h3><div>${rich(explanation)}</div></section>`;
    return body;
  }

  function close() {
    if (!active) return;
    const { dialog, stage, origin } = active;
    active = undefined;
    if (document.fullscreenElement === stage) document.exitFullscreen().catch(() => {});
    if (dialog.open) dialog.close();
    dialog.remove();
    if (origin?.isConnected) origin.focus({ preventScroll:true });
  }

  function open(questions, { canViewAnswers = false, renderRich = escape, afterRender = () => {}, isCurrent = () => true } = {}) {
    const slides = prepareSlides(questions);
    if (!slides.length || typeof document === 'undefined' || !isCurrent()) return false;
    close();
    const origin = document.activeElement;
    const dialog = document.createElement('dialog');
    dialog.id = 'classroom-dialog';
    dialog.setAttribute('aria-labelledby','classroom-title');
    dialog.innerHTML = `<div id="classroom-stage">
      <header class="classroom-header">
        <img src="./assets/logo_asian_school.png" alt="Asian School" width="104" height="32">
        <div><h2 id="classroom-title">Câu hỏi củng cố</h2><p data-classroom-meta></p></div>
        <button type="button" data-classroom-action="fullscreen">Toàn màn hình</button>
        <button type="button" data-classroom-action="close">Đóng</button>
      </header>
      <div class="classroom-slide" data-classroom-slide tabindex="0" aria-label="Nội dung câu hỏi" aria-live="polite"></div>
      <footer class="classroom-controls">
        <button type="button" data-classroom-action="prev" aria-keyshortcuts="ArrowLeft" title="Mũi tên trái">Câu trước</button>
        <button type="button" data-classroom-action="reveal" aria-keyshortcuts="D" title="Phím D" aria-pressed="false">Hiện đáp án</button>
        <button type="button" data-classroom-action="next" aria-keyshortcuts="ArrowRight" title="Mũi tên phải">Câu tiếp</button>
      </footer></div>`;
    document.body.appendChild(dialog);
    const stage = dialog.querySelector('#classroom-stage');
    active = { dialog, stage, origin };
    const slide = dialog.querySelector('[data-classroom-slide]');
    const meta = dialog.querySelector('[data-classroom-meta]');
    const button = action => dialog.querySelector(`[data-classroom-action="${action}"]`);
    const previous = button('prev');
    const next = button('next');
    const reveal = button('reveal');
    const fullscreen = button('fullscreen');
    const revealAllowed = canViewAnswers === true;
    let index = 0;
    let revealed = false;
    reveal.hidden = !revealAllowed;
    fullscreen.hidden = !document.fullscreenEnabled || !stage.requestFullscreen;

    function update(resetScroll = false) {
      if (!isCurrent()) { close(); return; }
      const question = slides[index];
      const scroll = resetScroll ? 0 : slide.scrollTop;
      meta.textContent = `Câu ${index + 1} / ${slides.length} · ${types[question.type]}`;
      slide.innerHTML = renderSlide(question, revealAllowed && revealed, renderRich);
      afterRender(slide);
      slide.scrollTop = scroll;
      previous.disabled = index === 0;
      next.disabled = index === slides.length - 1;
      reveal.setAttribute('aria-pressed', String(revealed));
      reveal.textContent = revealed ? 'Ẩn đáp án' : 'Hiện đáp án';
    }

    function move(delta) {
      const target = index + delta;
      if (target < 0 || target >= slides.length) return;
      index = target;
      revealed = false;
      update(true);
      if (dialog.open) slide.focus({ preventScroll:true });
    }

    function toggleAnswer() {
      if (!revealAllowed) return;
      revealed = !revealed;
      update();
    }

    previous.onclick = () => move(-1);
    next.onclick = () => move(1);
    reveal.onclick = toggleAnswer;
    button('close').onclick = close;
    fullscreen.onclick = async () => {
      try {
        if (!isCurrent()) { close(); return; }
        if (document.fullscreenElement === stage) await document.exitFullscreen();
        else await stage.requestFullscreen();
        fullscreen.textContent = document.fullscreenElement === stage ? 'Thoát toàn màn hình' : 'Toàn màn hình';
      } catch {
        fullscreen.hidden = true;
      }
    };
    stage.addEventListener('fullscreenchange', () => {
      fullscreen.textContent = document.fullscreenElement === stage ? 'Thoát toàn màn hình' : 'Toàn màn hình';
    });
    dialog.addEventListener('keydown', event => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === 'ArrowLeft') move(-1);
      else if (event.key === 'ArrowRight') move(1);
      else if (event.key.toLowerCase() === 'd' && !event.repeat) toggleAnswer();
      else return;
      event.preventDefault();
    });
    dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
    dialog.addEventListener('close', () => { if (active?.dialog === dialog) close(); });
    dialog.showModal();
    update();
    slide.focus();
    return true;
  }

  return { open, close, prepareSlides, renderSlide };
});
