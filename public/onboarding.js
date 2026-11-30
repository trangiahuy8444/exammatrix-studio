/* Thiết lập không gian giáo viên lần đầu trên bản Pages. */
(function (window) {
  'use strict';

  const levels = {
    THCS: { label: 'THCS', grades: [6, 7, 8, 9] },
    THPT: { label: 'THPT', grades: [10, 11, 12] },
    THCS_THPT: { label: 'THCS và THPT', grades: [6, 7, 8, 9, 10, 11, 12] }
  };
  const steps = [
    { tab: 'ppct', title: 'Chuẩn bị PPCT', hint: 'Xem bài học và yêu cầu cần đạt của khối đang chọn. Nếu khối chưa có mẫu, nhập PPCT của mình hoặc thêm bài học.' },
    { tab: 'bank', title: 'Soạn và duyệt câu hỏi', hint: 'Tạo hoặc nhập câu hỏi, gắn bài và yêu cầu cần đạt, rồi mở Duyệt câu hỏi để kiểm định từng câu.', related: 'review' },
    { tab: 'matrices', title: 'Lập ma trận', hint: 'Chọn kỳ kiểm tra, nhập ma trận từ tệp hoặc tạo ma trận mới. Đối chiếu số câu ở từng ô trước khi khóa.' },
    { tab: 'exams', title: 'Tạo đề nháp', hint: 'Chọn ma trận đã khóa, điền thông tin đề và bấm Tạo và lưu đề kiểm tra.' }
  ];
  let dialog;
  let guide;

  const curricula = () => window.SUBJECT_CURRICULA || {};
  const hasRecords = records => Array.isArray(records) && records.length > 0;

  function needsSetup(data) {
    if (!data || data.profile?.onboarding_completed) return false;
    const { bank } = data;
    const content = [bank?.questions, bank?.competency_catalogs, bank?.ppct?.lessons,
      bank?.ppct?.cleared_grades, data.exams, data.revisions, data.matrices, data.assessment_plans, data.kttx];
    return !content.some(hasRecords);
  }

  function hasSample(subject, grade) {
    return hasRecords(curricula()[subject]?.[grade]);
  }

  function normalizeSelection(input = {}) {
    const level = Object.keys(levels).find(key => key === input.education_level);
    if (!level) throw new Error('Chọn cấp học đang giảng dạy.');
    const subject = String(input.active_subject || '').trim();
    if (!Object.hasOwn(curricula(), subject)) throw new Error('Chọn môn học đang giảng dạy.');
    const grades = Array.isArray(input.active_grades)
      ? [...new Set(input.active_grades.map(Number))].sort((a, b) => a - b)
      : [];
    if (!grades.length || !grades.every(grade => levels[level].grades.includes(grade))) {
      throw new Error('Chọn ít nhất một khối lớp thuộc cấp học đã chọn.');
    }
    return { education_level: level, active_subject: subject, active_grades: grades, active_grade: grades[0] };
  }

  function renderGuide() {
    const tab = window.location.hash.slice(1);
    const step = steps.find(item => item.tab === tab || item.related === tab) || steps[0];
    const escape = window.BankCore.escapeHtml;
    guide.innerHTML = `
      <div class="first-exam-heading"><h2 id="first-exam-title">Tạo đề kiểm tra đầu tiên</h2>
      <button type="button" class="button quiet" data-hide-first-exam>Ẩn hướng dẫn</button></div>
      <ol>${steps.map(item => `<li><a href="#${item.tab}"${item === step ? ' aria-current="step"' : ''}>${escape(item.title)}</a></li>`).join('')}</ol>
      <p>${escape(step.hint)}${step.related ? ` <a href="#${step.related}">Mở Duyệt câu hỏi</a>` : ''}</p>`;
    guide.querySelector('[data-hide-first-exam]').onclick = () => {
      guide.remove();
      guide = null;
      document.getElementById('fb-onboarding-btn')?.focus();
    };
  }

  function showGuide() {
    if (!guide) {
      const main = document.getElementById('main');
      if (!main) return;
      guide = document.createElement('section');
      guide.className = 'first-exam-guide';
      guide.setAttribute('aria-labelledby', 'first-exam-title');
      main.prepend(guide);
    }
    renderGuide();
  }

  function showSetup(data) {
    if (dialog?.open || !document.body) return;
    const escape = window.BankCore.escapeHtml;
    const profile = data.profile || {};
    dialog = document.createElement('dialog');
    dialog.className = 'first-exam-dialog';
    dialog.setAttribute('aria-labelledby', 'first-exam-setup-title');
    dialog.innerHTML = `
      <form class="first-exam-form">
        <h2 id="first-exam-setup-title">Thiết lập không gian giảng dạy</h2>
        <p>Chọn cấp học, môn và khối lớp để bắt đầu tạo đề kiểm tra đầu tiên.</p>
        <div class="first-exam-fields">
          <label>Cấp học <select name="education_level">${Object.entries(levels).map(([key, value]) => `<option value="${key}">${value.label}</option>`).join('')}</select></label>
          <label>Môn học <select name="active_subject">${Object.keys(curricula()).map(name => `<option value="${escape(name)}">${escape(name)}</option>`).join('')}</select></label>
        </div>
        <fieldset><legend>Khối lớp đang dạy</legend><div class="first-exam-grades"></div></fieldset>
        <p class="first-exam-sample" role="status"></p>
        <p class="callout error" role="alert" hidden></p>
        <div class="dialog-bottom">
          <button type="button" data-later>Để sau</button>
          <button type="submit" class="primary">Lưu và mở PPCT</button>
        </div>
      </form>`;

    const modal = dialog;
    const form = modal.querySelector('form');
    const level = form.elements.education_level;
    const subject = form.elements.active_subject;
    const checks = form.querySelector('.first-exam-grades');
    const sample = form.querySelector('.first-exam-sample');
    const error = form.querySelector('[role="alert"]');
    const submit = form.querySelector('[type="submit"]');
    const later = form.querySelector('[data-later]');
    const initialGrades = profile.active_grades || [];
    level.value = Object.hasOwn(levels, profile.education_level) ? profile.education_level : 'THCS';
    if (Object.hasOwn(curricula(), profile.active_subject)) subject.value = profile.active_subject;

    function selection() {
      return {
        education_level: level.value,
        active_subject: subject.value,
        active_grades: Array.from(checks.querySelectorAll('input:checked'), el => Number(el.value))
      };
    }

    function updateSample() {
      const { active_grades: grades, active_subject: selectedSubject } = selection();
      const yes = grades.filter(grade => hasSample(selectedSubject, grade));
      const no = grades.filter(grade => !hasSample(selectedSubject, grade));
      const messages = [];
      if (yes.length) messages.push(`PPCT mẫu sẽ được nạp cho khối ${yes.join(', ')}.`);
      if (no.length) messages.push(`Khối ${no.join(', ')} chưa có PPCT mẫu. Thêm bài hoặc nhập PPCT sau khi lưu.`);
      sample.textContent = messages.join(' ') || 'Chọn khối lớp để xem PPCT mẫu có sẵn.';
    }

    function updateGrades(previous) {
      const choices = levels[level.value].grades;
      const defaults = choices.filter(grade => previous.includes(grade));
      checks.innerHTML = choices.map(grade => `<label><input type="checkbox" name="grade" value="${grade}"${defaults.includes(grade) ? ' checked' : ''}> Khối ${grade}</label>`).join('');
      updateSample();
    }

    updateGrades(initialGrades);
    level.onchange = () => updateGrades(selection().active_grades);
    subject.onchange = updateSample;
    checks.onchange = updateSample;
    later.onclick = () => modal.close();
    modal.addEventListener('cancel', event => { if (submit.disabled) event.preventDefault(); });
    modal.addEventListener('close', () => {
      modal.remove();
      if (dialog === modal) dialog = null;
    });
    form.onsubmit = async event => {
      event.preventDefault();
      const state = window.FirebaseState;
      const uid = state.user?.uid;
      const input = selection();
      error.hidden = true;
      submit.disabled = true;
      later.disabled = true;
      try {
        const result = await window.FirebaseClient.handle('/api/profile/onboarding', input);
        if (state.user?.uid !== uid) return;
        const saved = result.profile;
        window.syncProfileFromWorkspace(saved);
        window.setGlobalSubject(saved.active_subject);
        window.setActiveGrade(saved.active_grade);
        modal.close();
        window.location.hash = '#ppct';
        showGuide();
      } catch (err) {
        error.textContent = err.message || 'Chưa lưu được thiết lập. Hãy thử lại.';
        error.hidden = false;
      } finally {
        submit.disabled = false;
        later.disabled = false;
      }
    };

    document.body.appendChild(dialog);
    modal.showModal();
  }

  function open(automatic = false) {
    const state = window.FirebaseState;
    if (!state?.workspaceReady || !state.user || state.user.isAnonymous) return;
    if (needsSetup(state.currentData)) {
      // Đợi cửa sổ đăng nhập của luồng OAuth đóng trước khi mở thiết lập.
      const login = document.getElementById('firebase-login-modal');
      if (login?.open) {
        const uid = state.user.uid;
        login.addEventListener('close', () => {
          if (state.user?.uid === uid) open(automatic);
        }, { once: true });
      } else if (Object.keys(curricula()).length) {
        showSetup(state.currentData);
      }
    } else if (!automatic) showGuide();
  }

  function reset() {
    if (dialog?.open) dialog.close();
    guide?.remove();
    guide = null;
  }

  window.addEventListener?.('hashchange', () => { if (guide) renderGuide(); });
  window.BankOnboarding = { needsSetup, normalizeSelection, hasSample, open, reset };
})(window);
