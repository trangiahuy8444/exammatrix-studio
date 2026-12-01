/* Bản sao lưu cục bộ của giáo viên, gồm dữ liệu khôi phục và bảng tính câu hỏi. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./static-exam-export.js'));
  else root.BankWorkspaceBackup = factory(root.BankStaticExport);
})(typeof window !== 'undefined' ? window : globalThis, function (exporter) {
  'use strict';

  const format = 'exammatrix-workspace-backup';
  const collections = ['exams', 'matrices', 'revisions', 'assessment_plans', 'kttx'];
  const sheetType = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const officeRel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const packageRel = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const columns = [
    ['Mã câu', q => q.id], ['Môn', q => q.subject_name], ['Khối', q => q.grade],
    ['Mã bài', q => q.lesson_code], ['Tên bài', q => q.lesson_title], ['Dạng câu', q => q.type],
    ['Mức độ', q => q.level], ['Trạng thái', q => q.review_status],
    ['Nội dung', q => q.question],
    ...['A', 'B', 'C', 'D'].map((label, i) => ['Phương án ' + label, q => q.options?.[i]]),
    ['Các ý đúng/sai', q => q.statements || q.branches],
    ['Đáp án', q => q.type === 'MC' ? (Number.isInteger(q.correct) ? 'ABCD'[q.correct] : q.correct) : (q.short_answer ?? q.answer ?? q.correct)],
    ['Hướng dẫn chấm', q => q.rubric], ['Lời giải', q => q.explanation],
    ['Giải thích phương án', q => q.option_explanations],
    ['Yêu cầu cần đạt', q => q.learning_outcome], ['Mã YCCĐ', q => q.learning_outcome_id],
    ['Năng lực', q => q.competency], ['Điểm tối đa', q => q.max_score ?? q.points]
  ];

  function restoreData(input) {
    if (input?.format === format && input.version !== 1) {
      throw new Error('Ứng dụng chưa hỗ trợ phiên bản tệp sao lưu này.');
    }
    const source = input?.data ?? input;
    const questions = source?.bank?.questions ?? (Array.isArray(source?.bank) ? source.bank : source?.questions);
    if (!Array.isArray(questions)) throw new Error('Dữ liệu sao lưu không đúng định dạng ExamMatrix Studio.');
    const bank = { questions };
    if (Array.isArray(source.bank?.ppct?.lessons)) bank.ppct = source.bank.ppct;
    if (Array.isArray(source.bank?.competency_catalogs)) bank.competency_catalogs = source.bank.competency_catalogs;
    if (Array.isArray(source.bank?.question_groups)) bank.question_groups = source.bank.question_groups;
    const data = { bank };
    for (const key of collections) {
      if (Array.isArray(source[key])) data[key] = source[key];
      else if (source[key] != null) throw new Error('Danh sách dữ liệu trong tệp sao lưu không đúng định dạng.');
    }
    if (source.profile && typeof source.profile === 'object' && !Array.isArray(source.profile)) data.profile = source.profile;
    return data;
  }

  function createJson(workspace, now = new Date()) {
    return JSON.stringify({ format, version: 1, saved_at: now.toISOString(), data: restoreData(workspace) });
  }

  function excelText(value) {
    const text = value != null && typeof value === 'object' ? JSON.stringify(value) : String(value ?? '');
    return text.slice(0, 32767).replace(/[\uD800-\uDFFF]/gu, '\uFFFD')
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
      .replace(/_x[0-9a-f]{4}_/gi, match => '_x005F_' + match.slice(1))
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r/g, '&#13;');
  }

  function questionWorkbook(questions) {
    const rows = [columns.map(([label]) => label), ...questions.map(q => columns.map(([, read]) => read(q)))];
    const sheet = rows.map((row, ri) => `<row r="${ri + 1}">${row.map((value, ci) => {
      const ref = String.fromCharCode(65 + ci) + (ri + 1);
      if (typeof value === 'number' && Number.isFinite(value)) return `<c r="${ref}"><v>${value}</v></c>`;
      return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${excelText(value)}</t></is></c>`;
    }).join('')}</row>`).join('');
    const files = {
      '[Content_Types].xml': `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
      '_rels/.rels': `<Relationships xmlns="${packageRel}"><Relationship Id="rId1" Type="${officeRel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
      'xl/workbook.xml': `<workbook xmlns="${sheetType}" xmlns:r="${officeRel}"><bookViews><workbookView/></bookViews><sheets><sheet name="Câu hỏi" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      'xl/_rels/workbook.xml.rels': `<Relationships xmlns="${packageRel}"><Relationship Id="rId1" Type="${officeRel}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
      'xl/worksheets/sheet1.xml': `<worksheet xmlns="${sheetType}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="8" width="18" customWidth="1"/><col min="9" max="9" width="60" customWidth="1"/><col min="10" max="13" width="24" customWidth="1"/><col min="14" max="19" width="36" customWidth="1"/><col min="20" max="22" width="16" customWidth="1"/></cols><sheetData>${sheet}</sheetData><autoFilter ref="A1:V${rows.length}"/></worksheet>`
    };
    return exporter.zipFiles(Object.entries(files).map(([name, data]) => ({ name, data: xml + data })));
  }

  function createArchive(workspace, now = new Date()) {
    const data = restoreData(workspace);
    return exporter.zipFiles([
      { name: 'Sao_luu_ExamMatrix.json', data: createJson(data, now) },
      { name: 'Ngan_hang_cau_hoi.xlsx', data: questionWorkbook(data.bank.questions) }
    ]);
  }

  return { createArchive, createJson, restoreData };
});
