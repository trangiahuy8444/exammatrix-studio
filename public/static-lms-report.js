/* Xuất báo cáo kết quả theo YCCĐ thành Word trên bản Pages. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./static-exam-export.js'));
  else root.BankLmsReport = factory(root.BankStaticExport);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (exporter) {
  'use strict';

  const MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const ZIP_REL = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const CONTENT_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.';
  const DECLARATION = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const SUMMARY_WIDTHS = [720, 6620, 1440, 1200, 1460, 2160];
  const SUPPORT_WIDTHS = [720, 6680, 6200];
  const percent = new Intl.NumberFormat('vi-VN', { style:'percent', maximumFractionDigits:1 });

  function isText(value) {
    return typeof value === 'string' && value.trim() !== '';
  }

  function count(value) {
    return Number.isSafeInteger(value) && value >= 0;
  }

  function validate(report) {
    if (!isText(report?.title) || !isText(report.subject) || !isText(report.sessionId) ||
        !Number.isInteger(report.grade) || report.grade < 6 || report.grade > 12) {
      throw new Error('Thiếu thông tin đề, môn, khối hoặc mã ca để xuất báo cáo Word.');
    }
    if (!Number.isFinite(report.threshold) || report.threshold < 0 || report.threshold > 1) {
      throw new Error('Ngưỡng đạt phải nằm trong khoảng từ 0% đến 100%.');
    }
    if (!count(report.totalStudents) || !count(report.unmapped ?? 0) || !Array.isArray(report.outcomes)) {
      throw new Error('Số liệu ca kiểm tra không hợp lệ.');
    }
    for (const outcome of report.outcomes) {
      if (!isText(outcome?.label) || !count(outcome.assessed) || !count(outcome.met) ||
          outcome.met > outcome.assessed || outcome.assessed > report.totalStudents ||
          !Array.isArray(outcome.needsSupport) || !outcome.needsSupport.every(isText) ||
          outcome.needsSupport.length !== outcome.assessed - outcome.met ||
          new Set(outcome.needsSupport).size !== outcome.needsSupport.length) {
        throw new Error('Số liệu theo yêu cầu cần đạt hoặc danh sách mã học sinh không khớp.');
      }
    }
  }

  function escapeXml(value) {
    const entities = { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&apos;' };
    return String(value)
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uD800-\uDFFF\uFFFE\uFFFF]/gu, '\uFFFD')
      .replace(/[&<>"']/g, char => entities[char]);
  }

  function run(text) {
    return `<w:r><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r>`;
  }

  function paragraph(text, style, alignment) {
    const pStyle = style ? `<w:pStyle w:val="${style}"/>` : '';
    const jc = alignment ? `<w:jc w:val="${alignment}"/>` : '';
    const runs = String(text).split(/\r\n|[\r\n]/).map(run).join('<w:r><w:br/></w:r>');
    return `<w:p><w:pPr>${pStyle}${jc}</w:pPr>${runs}</w:p>`;
  }

  function table(headers, rows, widths, centeredColumns) {
    const borders = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
      .map(edge => `<w:${edge} w:val="single" w:sz="4" w:color="D9D9D9"/>`).join('');
    const width = widths.reduce((total,value) => total + value,0);
    const grid = widths.map(value => `<w:gridCol w:w="${value}"/>`).join('');
    const rowXml = [headers,...rows].map((values,index) => {
      const header = index === 0;
      const props = `<w:trPr><w:cantSplit/>${header?'<w:tblHeader/>':''}</w:trPr>`;
      const cells = values.map((text,col) => {
        const shade = header ? '<w:shd w:val="clear" w:color="auto" w:fill="E9F0F7"/>' : '';
        const alignment = header || centeredColumns.includes(col) ? 'center' : 'left';
        return `<w:tc><w:tcPr><w:tcW w:w="${widths[col]}" w:type="dxa"/>${shade}<w:vAlign w:val="center"/></w:tcPr>
          ${paragraph(text,header?'ReportTableHeader':'ReportTableText',alignment)}</w:tc>`;
      }).join('');
      return `<w:tr>${props}${cells}</w:tr>`;
    }).join('');
    return `<w:tbl><w:tblPr><w:tblW w:w="${width}" w:type="dxa"/><w:jc w:val="center"/>
      <w:tblBorders>${borders}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar>
      <w:top w:w="65" w:type="dxa"/><w:left w:w="105" w:type="dxa"/>
      <w:bottom w:w="65" w:type="dxa"/><w:right w:w="105" w:type="dxa"/>
      </w:tblCellMar></w:tblPr><w:tblGrid>${grid}</w:tblGrid>${rowXml}</w:tbl>`;
  }

  function field(name) {
    return `<w:fldSimple w:instr="${name}">${run('1')}</w:fldSimple>`;
  }

  const styles = `<w:styles xmlns:w="${W}">
    <w:docDefaults>
      <w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Times New Roman" w:cs="Times New Roman"/>
        <w:color w:val="000000"/><w:sz w:val="24"/><w:szCs w:val="24"/><w:lang w:val="vi-VN"/></w:rPr></w:rPrDefault>
      <w:pPrDefault><w:pPr><w:spacing w:after="75" w:line="260" w:lineRule="auto"/></w:pPr></w:pPrDefault>
    </w:docDefaults>
    <w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
    <w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/>
      <w:pPr><w:keepNext/><w:keepLines/><w:spacing w:after="115"/></w:pPr>
      <w:rPr><w:b/><w:sz w:val="32"/><w:szCs w:val="32"/></w:rPr></w:style>
    <w:style w:type="paragraph" w:styleId="Subtitle"><w:name w:val="Subtitle"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/>
      <w:pPr><w:keepNext/><w:keepLines/><w:spacing w:after="150"/></w:pPr>
      <w:rPr><w:b/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr></w:style>
    <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/>
      <w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="200" w:after="90"/><w:outlineLvl w:val="0"/></w:pPr>
      <w:rPr><w:b/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr></w:style>
    <w:style w:type="paragraph" w:styleId="ReportTableText"><w:name w:val="Văn bản bảng"/><w:basedOn w:val="Normal"/>
      <w:pPr><w:spacing w:after="0" w:line="250" w:lineRule="auto"/></w:pPr>
      <w:rPr><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr></w:style>
    <w:style w:type="paragraph" w:styleId="ReportTableHeader"><w:name w:val="Tiêu đề cột"/><w:basedOn w:val="ReportTableText"/>
      <w:pPr><w:keepNext/></w:pPr><w:rPr><w:b/></w:rPr></w:style>
  </w:styles>`;

  function pack(body) {
    const parts = {
      '[Content_Types].xml': `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
        <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
        <Default Extension="xml" ContentType="application/xml"/>
        <Override PartName="/word/document.xml" ContentType="${CONTENT_TYPE}document.main+xml"/>
        <Override PartName="/word/styles.xml" ContentType="${CONTENT_TYPE}styles+xml"/>
        <Override PartName="/word/footer1.xml" ContentType="${CONTENT_TYPE}footer+xml"/>
      </Types>`,
      '_rels/.rels': `<Relationships xmlns="${ZIP_REL}"><Relationship Id="rId1" Type="${R}/officeDocument" Target="word/document.xml"/></Relationships>`,
      'word/_rels/document.xml.rels': `<Relationships xmlns="${ZIP_REL}">
        <Relationship Id="rId1" Type="${R}/styles" Target="styles.xml"/>
        <Relationship Id="rId2" Type="${R}/footer" Target="footer1.xml"/>
      </Relationships>`,
      'word/styles.xml': styles,
      'word/footer1.xml': `<w:ftr xmlns:w="${W}"><w:p><w:pPr><w:jc w:val="center"/></w:pPr>
        ${run('Trang ')}${field('PAGE')}${run('/')}${field('NUMPAGES')}</w:p></w:ftr>`,
      'word/document.xml': `<w:document xmlns:w="${W}" xmlns:r="${R}"><w:body>${body}
        <w:sectPr><w:footerReference w:type="default" r:id="rId2"/>
        <w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/>
        <w:pgMar w:top="567" w:right="1440" w:bottom="567" w:left="1440" w:header="0" w:footer="284" w:gutter="0"/>
        </w:sectPr></w:body></w:document>`
    };
    return exporter.zipFiles(Object.entries(parts).map(([name,data])=>({ name,data:DECLARATION+data })));
  }

  function documentBody(report) {
    const scoped = /:class:(\d{1,2})-(\d{1,3})$/.exec(report.sessionId);
    const scope = scoped ? `Lớp ${scoped[1]}/${scoped[2]}` : `Khối ${report.grade}`;
    let body = paragraph('BÁO CÁO KẾT QUẢ THEO YÊU CẦU CẦN ĐẠT','Title','center')
      + paragraph(report.title,'Subtitle','center')
      + paragraph(`Môn ${report.subject} · ${scope} · Mã ca ${report.sessionId}`)
      + paragraph(`${report.totalStudents} học sinh có kết quả. Ngưỡng đạt trên từng yêu cầu cần đạt là ${percent.format(report.threshold)} số điểm có thể đạt.`);
    if (report.unmapped) body += paragraph(`Có ${report.unmapped} câu chưa gắn yêu cầu cần đạt. Các câu này nằm ngoài bảng tổng hợp.`);
    if (!report.outcomes.length) return body + paragraph('Chưa có kết quả theo yêu cầu cần đạt cho ca này.');
    body += paragraph('Kết quả chung theo yêu cầu cần đạt','Heading1');
    const summary = report.outcomes.map((row,i) => [
      i+1, row.label, row.assessed, row.met, row.assessed-row.met,
      row.assessed ? percent.format(row.met/row.assessed) : 'Chưa có dữ liệu'
    ]);
    body += table(['STT','Yêu cầu cần đạt','Đã đánh giá','Đạt','Chưa đạt','Tỷ lệ đạt'],summary,SUMMARY_WIDTHS,[0,2,3,4,5]);
    body += paragraph('Học sinh cần hỗ trợ theo yêu cầu cần đạt','Heading1');
    const support = report.outcomes
      .map((row,i)=>[i+1,row.label,row.needsSupport])
      .filter(([, ,ids])=>ids.length)
      .map(([i,label,ids])=>[i,label,ids.join(', ')]);
    if (support.length) body += table(['STT','Yêu cầu cần đạt','Mã LMS'],support,SUPPORT_WIDTHS,[0]);
    else body += paragraph('Chưa ghi nhận học sinh dưới ngưỡng trong các kết quả đã đánh giá.');
    return body;
  }

  function safeName(value) {
    return value.normalize('NFD').replace(/[\u0300-\u036f]/g,'')
      .replace(/đ/g,'d').replace(/Đ/g,'D').replace(/[^A-Za-z0-9]+/g,'_')
      .replace(/^_+|_+$/g,'').slice(0,72);
  }

  function createDownload(report) {
    validate(report);
    const subject = safeName(report.subject) || 'Mon_hoc';
    const session = safeName(report.sessionId) || 'Ca_kiem_tra';
    return { bytes:pack(documentBody(report)), mime:MIME,
      filename:`Bao_cao_YCCD_${subject}_Khoi_${report.grade}_${session}.docx`, warnings:[] };
  }

  return Object.freeze({ createDownload });
});
