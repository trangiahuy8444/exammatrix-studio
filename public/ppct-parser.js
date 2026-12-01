/**
 * PpctParser: một bộ đọc PPCT dùng chung cho mọi định dạng tệp (Word KHDH Phụ lục 1, Excel/CSV,
 * Markdown) trên trình duyệt và Node. Mỗi định dạng chỉ chuyển tệp thành bảng ô; `parseTable`
 * biến bảng thành danh sách bài học theo một bộ quy tắc duy nhất.
 *
 * Word được đọc thẳng từ `word/document.xml` (không qua HTML) để xử lý đúng ô gộp dọc (`w:vMerge`),
 * ô gộp ngang (`w:gridSpan`) và giữ ranh giới đoạn: mỗi đoạn trong ô "Yêu cầu cần đạt" là một YCCĐ,
 * giữ nguyên dấu câu.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./table-file-helper.js'));
  else root.PpctParser = factory(root.TableFileHelper);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (TableFileHelper) {
  'use strict';

  const nfc = s => String(s == null ? '' : s).normalize('NFC');
  const squash = s => nfc(s).replace(/[\s ]+/g, ' ').trim();
  const plain = s => squash(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');

  // ---------------------------------------------------------------------------
  // 1. Giải nén và đọc XML tối giản (không cần DOMParser, chạy được trên Node)
  // ---------------------------------------------------------------------------
  async function unzip(bytes) {
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (!TableFileHelper || typeof TableFileHelper.unzipEntries !== 'function') throw new Error('Thiếu bộ giải nén tệp (table-file-helper.js).');
    return TableFileHelper.unzipEntries(u8);
  }

  function decodeXml(s) {
    return String(s).replace(/&(lt|gt|amp|quot|apos|#x[0-9a-f]+|#\d+);/gi, (m, e) => {
      const k = e.toLowerCase();
      if (k === 'lt') return '<'; if (k === 'gt') return '>'; if (k === 'amp') return '&';
      if (k === 'quot') return '"'; if (k === 'apos') return "'";
      const code = k.startsWith('#x') ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    });
  }

  function attr(attrs, name) {
    const m = new RegExp('(?:^|\\s)' + name.replace(':', '\\:') + '\\s*=\\s*"([^"]*)"').exec(attrs || '');
    return m ? decodeXml(m[1]) : null;
  }

  // ---------------------------------------------------------------------------
  // 2. Word: bảng → lưới ô đã gỡ ô gộp
  // ---------------------------------------------------------------------------
  function docxTablesFromXml(xml) {
    if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Error('Tệp Word chứa XML không an toàn.');
    const tokenRe = /<(\/?)(w:tbl|w:tr|w:tc|w:p|w:t|w:tab|w:br|w:cr|w:vMerge|w:gridSpan|w:gridBefore)\b([^>]*?)(\/?)>/g;
    const tables = [];
    const stack = [];
    let cur = null, row = null, cell = null, para = null, inText = false, textStart = 0;
    let m;
    while ((m = tokenRe.exec(xml))) {
      const [all, close, tag, attrs, selfClose] = m;
      if (inText) {
        if (tag === 'w:t' && close) {
          if (para != null) para.push(decodeXml(xml.slice(textStart, m.index)));
          inText = false;
        }
        continue;
      }
      if (tag === 'w:tbl') {
        if (!close) { if (cur) stack.push({ cur, row, cell, para }); cur = { rows: [] }; row = cell = para = null; }
        else {
          const done = cur; const prev = stack.pop();
          if (prev) { ({ cur, row, cell, para } = prev); } else { tables.push(done); cur = row = cell = para = null; }
          if (prev && cell) cell.paras.push(...gridToCells(done).flat().map(c => c.text).filter(Boolean));
        }
      } else if (!cur) {
        continue;
      } else if (tag === 'w:tr') {
        if (!close) { row = { cells: [], before: 0 }; } else { if (row) cur.rows.push(row); row = null; }
      } else if (tag === 'w:gridBefore' && row && !cell) {
        row.before = Number(attr(attrs, 'w:val')) || 0;
      } else if (tag === 'w:tc') {
        if (!close) { cell = { paras: [], span: 1, vmerge: null }; } else { if (row && cell) row.cells.push(cell); cell = null; }
      } else if (tag === 'w:gridSpan' && cell) {
        cell.span = Math.max(1, Number(attr(attrs, 'w:val')) || 1);
      } else if (tag === 'w:vMerge' && cell) {
        cell.vmerge = attr(attrs, 'w:val') === 'restart' ? 'restart' : 'continue';
      } else if (tag === 'w:p') {
        if (!cell) continue;
        if (!close && !selfClose) para = [];
        else if (close) { if (para) cell.paras.push(...para.join('').split(/\n(?=\s*[-–•+*])/).map(x => x.replace(/\n/g, ' '))); para = null; }
        else cell.paras.push('');
      } else if (tag === 'w:t' && !close && !selfClose) {
        inText = true; textStart = m.index + all.length;
      } else if ((tag === 'w:tab') && para) {
        para.push(' ');
      } else if ((tag === 'w:br' || tag === 'w:cr') && para) {
        para.push('\n');
      }
    }
    return tables.map(gridToCells);
  }

  // Gỡ ô gộp: mỗi dòng có đúng số cột lưới; ô gộp dọc lấy nội dung ô phía trên, đánh dấu `merged`.
  function gridToCells(table) {
    const out = [];
    let above = [];
    for (const r of table.rows) {
      const line = [];
      for (let i = 0; i < r.before; i++) line.push(mkCell([]));
      for (const c of r.cells) {
        const paras = c.paras.map(p => squash(p)).filter(Boolean);
        for (let s = 0; s < c.span; s++) {
          const col = line.length;
          if (c.vmerge === 'continue' && above[col]) line.push({ ...above[col], merged: true });
          else line.push(s === 0 ? mkCell(paras) : mkCell([], true));
        }
      }
      out.push(line);
      above = line;
    }
    return out;
  }

  function mkCell(paras, spanFill) {
    return { paras, text: paras.join('\n'), merged: false, span_fill: !!spanFill };
  }

  async function readDocxTables(bytes) {
    const read = await unzip(bytes);
    const xml = await read('word/document.xml');
    if (!xml) throw new Error('Không tìm thấy nội dung word/document.xml trong tệp Word.');
    return docxTablesFromXml(xml);
  }

  // ---------------------------------------------------------------------------
  // 3. Excel: mọi trang tính theo đúng thứ tự trong workbook.xml
  // ---------------------------------------------------------------------------
  function colIndex(ref) {
    const letters = String(ref || '').replace(/\d+/g, '').toUpperCase();
    let n = 0;
    for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
    return n - 1;
  }

  function xmlTexts(fragment) {
    const parts = [];
    const re = /<(?:\w+:)?t\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?t>)/g;
    let m;
    while ((m = re.exec(fragment))) parts.push(decodeXml(m[1] || ''));
    return parts.join('');
  }

  async function readXlsxSheets(bytes) {
    const read = await unzip(bytes);
    const wb = await read('xl/workbook.xml');
    if (!wb) throw new Error('Không tìm thấy xl/workbook.xml trong tệp Excel.');
    const rels = (await read('xl/_rels/workbook.xml.rels')) || '';
    const relMap = new Map();
    for (const m of rels.matchAll(/<Relationship\b([^>]*)\/?>/g)) relMap.set(attr(m[1], 'Id'), attr(m[1], 'Target'));
    const shared = [];
    const ss = await read('xl/sharedStrings.xml');
    if (ss) for (const m of ss.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) shared.push(xmlTexts(m[1]));
    const sheets = [];
    let idx = 0;
    for (const m of wb.matchAll(/<sheet\b([^>]*)\/?>/g)) {
      idx++;
      const name = attr(m[1], 'name') || ('Sheet' + idx);
      const rid = attr(m[1], 'r:id');
      let target = relMap.get(rid) || ('worksheets/sheet' + idx + '.xml');
      target = target.startsWith('/') ? target.slice(1) : (target.startsWith('xl/') ? target : 'xl/' + target);
      const xml = await read(target);
      if (!xml) continue;
      const rows = [];
      for (const rm of xml.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>/g)) {
        const line = [];
        for (const cm of rm[2].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
          const a = cm[1], body = cm[2] || '';
          const t = attr(a, 't');
          const v = /<v>([\s\S]*?)<\/v>/.exec(body);
          let val = '';
          if (t === 's' && v) val = shared[Number(v[1])] || '';
          else if (t === 'inlineStr') val = xmlTexts(body);
          else if (v) val = decodeXml(v[1]);
          const col = colIndex(attr(a, 'r')) >= 0 ? colIndex(attr(a, 'r')) : line.length;
          while (line.length < col) line.push('');
          line[col] = val;
        }
        rows.push(line);
      }
      sheets.push({ name, rows });
    }
    return sheets;
  }

  const textCell = v => { const paras = String(v == null ? '' : v).split(/\r?\n/).map(squash).filter(Boolean); return mkCell(paras); };
  const rowsToCells = rows => rows.map(r => (r || []).map(textCell));

  // ---------------------------------------------------------------------------
  // 4. Nhận diện loại bảng qua dòng tiêu đề
  // ---------------------------------------------------------------------------
  const HEADER = {
    stt: /^(stt|tt|so tt)$/,
    week: /^(tuan|thoi diem|week|tuan\/thang)\b/,
    lesson: /(bai hoc|ten bai|bai day|noi dung|lesson|chu de\s*\/\s*bai)/,
    elective: /(chuyen de)/,
    duration: /(so tiet|thoi luong|duration)/,
    ppct: /(^ppct$|tiet ppct|tiet theo ppct|^tiet$)/,
    outcomes: /(yeu cau can dat|yccd|muc tieu|chuan kien thuc|outcome)/,
    nls: /(nang luc so|^nls\b|\bai\b)/,
    notes: /(ghi chu|^notes?$)/,
    equipment: /(thiet bi|do dung day hoc)/,
    order: /^thu tu$/,
    semester: /^hoc k[yi]$/,
    grade: /(ten khoi|^khoi$|ma khoi)/,
    subject: /(ten mon|mon hoc)/
  };

  function mapHeader(cells) {
    const cols = {};
    cells.forEach((c, i) => {
      const p = plain(c.text);
      if (!p) return;
      for (const key of ['stt', 'ppct', 'week', 'duration', 'outcomes', 'nls', 'notes', 'equipment', 'order', 'semester', 'grade', 'subject', 'lesson', 'elective']) {
        if (cols[key] != null) continue;
        if (HEADER[key].test(p)) {
          if (key === 'lesson' && cols.lesson != null) continue;
          cols[key] = i;
          if (key === 'elective' && cols.lesson == null && /ten bai day|ten chuyen de|chuyen de/.test(p)) cols.lesson = i;
          break;
        }
      }
    });
    return cols;
  }

  function classifyHeader(cells) {
    const cols = mapHeader(cells);
    const has = k => cols[k] != null;
    if (has('ppct') && has('lesson') && (has('order') || has('semester')) && !has('outcomes')) return { kind: 'tiet', cols };
    if (has('week') && has('lesson') && has('outcomes')) return { kind: 'core', cols };
    if (has('lesson') && has('duration') && has('outcomes') && plain(cells.map(c => c.text).join(' ')).includes('chuyen de')) return { kind: 'elective', cols };
    if (has('lesson') && has('outcomes')) return { kind: 'core', cols };
    return null;
  }

  // ---------------------------------------------------------------------------
  // 5. Quy tắc chung: tên dòng → mã bài, phân loại
  // ---------------------------------------------------------------------------
  const CONT_RE = /\s*\((?:tt|tiếp(?:\s*theo)?|t|tiết\s*\d+)\)\s*$/i;
  const TOPIC_PREFIX_RE = /^\s*(?:CĐ|CD|Chủ\s*đề)\s*([0-9]+[a-zA-Z]?)\s*[-–—.:]\s*/i;
  const LESSON_RE = /^\s*(?:Bài|Bải)\s+([0-9]+[a-zA-Z]?)\s*[-–—.:]\s*(.+)$/i;
  const ELECTIVE_RE = /^\s*Chuyên\s*đề\s*([0-9]+[a-zA-Z]?)\s*[-–—.:]?\s*(.+)$/i;
  const SEMESTER_RE = /^\s*Học\s*k[ìỳiy]\s*(II|I|2|1)\b/i;
  const TOPIC_RE = /^\s*Chủ\s*đề(?=[\s0-9.:,]|$)/i;
  const ELECTIVE_BANNER_RE = /chuyên\s*đề\s*học\s*tập|chuyên\s*đề\s*lựa\s*chọn/i;
  const NLS_CODE_RE = /^(?:\d+\.\d+\.(?:NC|TC|CB)\d*[a-z]?\b|\d+\.C\d+\.\d+)/i;

  function semesterFromText(text, fallback) {
    const p = plain(text);
    if (/(hoc ky|hoc ki|hk)\s*(ii|2)\b/.test(p) || /\bki\s*2\b|\bky\s*2\b/.test(p)) return 2;
    if (/(hoc ky|hoc ki|hk)\s*(i|1)\b/.test(p) || /\bki\s*1\b|\bky\s*1\b/.test(p)) return 1;
    return fallback;
  }

  function classifyName(raw, ctx) {
    const name = squash(raw);
    if (!name) return null;
    const cont = CONT_RE.test(name);
    const base = name.replace(CONT_RE, '').trim();
    const el = ELECTIVE_RE.exec(base);
    if (ctx.kind === 'elective' || el) {
      const num = el ? el[1] : (ctx.stt && /^\d+[a-z]?$/i.test(ctx.stt) ? ctx.stt : String(ctx.electiveSeq));
      const title = el ? `Chuyên đề ${el[1]}: ${squash(el[2])}` : base;
      return { code: 'CD' + String(num).toLowerCase(), name: title, section: 'elective_topic', cont };
    }
    let topic = null, rest = base;
    const tp = TOPIC_PREFIX_RE.exec(rest);
    if (tp && LESSON_RE.test(rest.slice(tp[0].length))) { topic = tp[1]; rest = rest.slice(tp[0].length); }
    const ls = LESSON_RE.exec(rest);
    if (ls) {
      const title = squash(ls[2]).replace(/\s*[.]\s*$/, '');
      return { code: 'B' + ls[1].toLowerCase().replace(/^0+(?=\d)/, ''), name: `Bài ${ls[1]}. ${title}`, section: 'core', cont, topicNo: topic };
    }
    if (/^\s*Kiểm\s*tra\b/i.test(base)) {
      const sem = semesterFromText(base, ctx.semester);
      const mid = /giữa/i.test(base);
      return { code: (mid ? 'KTGK' : 'KTCK') + sem, name: base, section: 'assessment', cont, semester: sem };
    }
    if (/^\s*(?:Ôn\s*tập|Luyện\s*tập)\b/i.test(base) && !LESSON_RE.test(base)) {
      const prefix = /^\s*Luyện/i.test(base) ? 'LT' : 'OT';
      return { code: `${prefix}_HK${ctx.semester}`, name: base, section: 'review', cont };
    }
    return null;
  }

  // Mỗi đoạn bắt đầu bằng gạch đầu dòng là một YCCĐ; đoạn không có gạch nối vào YCCĐ trước
  // (giống `ppct_import.outcome_lines`). Một đoạn dính nhiều YCCĐ ("….- …") được tách ra.
  function splitOutcomes(paras) {
    const out = [];
    const BULLET = /^[\s\-–—•+*]+/;
    for (const p of paras || []) {
      const line = squash(p);
      if (!line) continue;
      const pieces = line.split(/(?<=[.;!?])\s*[-–•]\s+(?=\S)|(?<=[.;!?])-(?=[A-ZÀ-ỸĐ])/u);
      pieces.forEach((piece, i) => {
        const bulleted = i > 0 || BULLET.test(piece);
        const s = piece.replace(BULLET, '').trim();
        if (!s || NLS_CODE_RE.test(s)) return;
        if (!bulleted && out.length) out[out.length - 1] = (out[out.length - 1] + ' ' + s).trim();
        else out.push(s);
      });
    }
    return out.filter(s => s.length >= 3);
  }

  function periodsOf(raw) {
    const nums = [];
    for (const m of String(raw || '').matchAll(/(\d+)\s*(?:[-–]\s*(\d+))?/g)) {
      const a = Number(m[1]), b = m[2] ? Number(m[2]) : a;
      if (b >= a && b - a < 40) for (let k = a; k <= b; k++) nums.push(k);
    }
    return nums;
  }

  // ---------------------------------------------------------------------------
  // 6. Bảng → bài học
  // ---------------------------------------------------------------------------
  function parseTable(cells, opts = {}) {
    const issues = [];
    if (!cells.length) return { kind: null, lessons: [], issues };
    let headerAt = -1, info = null;
    for (let i = 0; i < Math.min(cells.length, 6); i++) {
      info = classifyHeader(cells[i]);
      if (info) { headerAt = i; break; }
    }
    if (!info) return { kind: null, lessons: [], issues };
    const { kind, cols } = info;
    const grade = Number(opts.grade) || null;
    const lessons = new Map();
    let semester = 1, topic = kind === 'elective' ? 'Chuyên đề học tập lựa chọn' : '', orientation = '';
    let electiveSeq = 0;
    const at = (row, k) => (cols[k] != null && row[cols[k]] ? row[cols[k]] : mkCell([]));
    for (let r = headerAt + 1; r < cells.length; r++) {
      const row = cells[r];
      const all = [...new Set(row.filter(c => !c.span_fill).map(c => c.text).filter(Boolean))];
      if (!all.length) continue;
      // Dòng tiêu đề Học kì / Chủ đề chỉ xét ô của chính dòng đó, bỏ ô gộp dọc chép từ dòng trên.
      const own = [...new Set(row.filter(c => !c.span_fill && !c.merged).map(c => c.text).filter(Boolean))];
      const distinct = own.length ? own : all;
      if (distinct.length <= 2 && SEMESTER_RE.test(distinct[0])) {
        const m = SEMESTER_RE.exec(distinct[0]);
        semester = /^(II|2)$/i.test(m[1]) ? 2 : 1;
        continue;
      }
      const banner = distinct.find(x => ELECTIVE_BANNER_RE.test(x));
      if (banner && distinct.length <= 2) { topic = squash(banner); orientation = detectOrientation(banner) || orientation; continue; }
      const topicCell = distinct.find(x => TOPIC_RE.test(x) && !LESSON_RE.test(x.replace(TOPIC_PREFIX_RE, '')));
      if (topicCell && distinct.length <= 2) { topic = squash(topicCell); continue; }
      const nameCell = at(row, 'lesson');
      let rowGrade = grade;
      if (kind === 'tiet') {
        const sem = Number(squash(at(row, 'semester').text));
        if (sem === 1 || sem === 2) semester = sem;
        const gm = /(\d{1,2})/.exec(at(row, 'grade').text);
        if (!rowGrade && gm && Number(gm[1]) >= 6 && Number(gm[1]) <= 12) rowGrade = Number(gm[1]);
      }
      if (kind === 'elective') electiveSeq++;
      const c = classifyName(nameCell.text, { kind, semester, stt: squash(at(row, 'stt').text), electiveSeq });
      if (!c) {
        if (squash(nameCell.text) && !nameCell.merged) issues.push({ row: r, message: `Dòng ${r + 1}: không nhận được "${squash(nameCell.text).slice(0, 80)}" là bài học, chuyên đề, ôn tập hay kiểm tra.` });
        continue;
      }
      if (c.semester) semester = c.semester;
      const ppctRaw = squash(at(row, 'ppct').text);
      const occ = {
        semester,
        table_index: opts.tableIndex ?? 0,
        row_index: r,
        week_raw: squash(at(row, 'week').text),
        duration_raw: kind === 'tiet' ? '1' : squash(at(row, 'duration').text),
        ppct_raw: ppctRaw,
        periods_raw: ppctRaw || squash(at(row, 'duration').text) || '1',
        periods: periodsOf(ppctRaw),
        competencies_raw: at(row, 'nls').paras.join('\n'),
        notes_raw: [squash(at(row, 'notes').text), squash(at(row, 'equipment').text) ? 'Thiết bị: ' + squash(at(row, 'equipment').text) : ''].filter(Boolean).join('; ')
      };
      if (kind === 'tiet') { occ.week_raw = ''; if (cols.order != null) occ.order = Number(squash(at(row, 'order').text)) || null; }
      const outcomes = kind === 'tiet' ? [] : splitOutcomes(at(row, 'outcomes').paras);
      const comps = at(row, 'nls').paras.map(squash).filter(Boolean);
      let lesson = lessons.get(c.code);
      if (!lesson) {
        const topicName = c.section === 'assessment' ? 'Kiểm tra, đánh giá định kỳ' : (c.section === 'review' ? (topic || 'Ôn tập, củng cố') : (topic || (c.topicNo ? `Chủ đề ${c.topicNo}` : 'Chương trình GDPT')));
        lesson = {
          status: 'new', grade: rowGrade, subject_name: opts.subject || undefined,
          lesson_code: c.code, lesson_name: c.name, lesson_name_source: c.name,
          topic: topicName, topic_source: topicName,
          section: c.section,
          orientation: c.section === 'elective_topic' ? (orientation || detectOrientation(topic) || detectOrientation(c.name) || opts.orientation || '') : '',
          occurrences: [], outcomes: [], digital_competencies: [], notes: ''
        };
        lessons.set(c.code, lesson);
      }
      lesson.occurrences.push(occ);
      for (const o of outcomes) if (!lesson.outcomes.some(x => outcomeKey(x) === outcomeKey(o))) lesson.outcomes.push(o);
      for (const k of comps) if (!lesson.digital_competencies.includes(k)) lesson.digital_competencies.push(k);
      if (occ.notes_raw && !lesson.notes.split('; ').includes(occ.notes_raw)) lesson.notes = lesson.notes ? lesson.notes + '; ' + occ.notes_raw : occ.notes_raw;
    }
    for (const l of lessons.values()) {
      if (l.section === 'assessment' && !l.outcomes.length && kind !== 'tiet') l.outcomes = ['Kiểm tra, đánh giá định kỳ theo ma trận và bản đặc tả.'];
      if (l.section === 'review' && !l.outcomes.length && kind !== 'tiet') l.outcomes = ['Hệ thống hóa, củng cố kiến thức và kĩ năng đã học.'];
      if (kind !== 'tiet' && (l.section === 'core' || l.section === 'elective_topic') && !l.outcomes.length) issues.push({ lesson_code: l.lesson_code, message: `${l.lesson_name}: chưa có yêu cầu cần đạt.` });
    }
    return { kind, lessons: [...lessons.values()], issues };
  }

  function detectOrientation(text) {
    const p = plain(text);
    if (!p) return '';
    if (/(^|[^a-z])cs([^a-z]|$)|khoa hoc may tinh/.test(p)) return 'CS';
    if (/(^|[^a-z])ict([^a-z]|$)|tin hoc ung dung/.test(p)) return 'ICT';
    return '';
  }

  function outcomeKey(text) {
    return squash(text).toLowerCase().replace(/^[\s\-–—•+*]+/, '').replace(/[\s.;:,!?…]+$/u, '');
  }

  // Gộp kết quả của nhiều bảng (Phụ lục 1 có bảng cốt lõi + bảng chuyên đề).
  function mergeResults(results) {
    const map = new Map(), issues = [], kinds = new Set();
    for (const r of results) {
      if (!r.kind) continue;
      kinds.add(r.kind);
      issues.push(...r.issues);
      for (const l of r.lessons) {
        const prev = map.get(l.lesson_code);
        if (!prev) { map.set(l.lesson_code, l); continue; }
        prev.occurrences.push(...l.occurrences);
        for (const o of l.outcomes) if (!prev.outcomes.some(x => outcomeKey(x) === outcomeKey(o))) prev.outcomes.push(o);
      }
    }
    const kind = kinds.has('core') ? 'khdh' : (kinds.has('tiet') ? 'tiet' : (kinds.has('elective') ? 'khdh' : null));
    return { kind, lessons: [...map.values()], issues };
  }

  function markdownRows(text) {
    const rows = [];
    for (const line of String(text || '').split(/\r?\n/)) {
      const t = line.trim();
      if (!t.startsWith('|')) continue;
      if (/^\|\s*:?-{2,}/.test(t)) continue;
      rows.push(t.replace(/^\||\|$/g, '').split('|').map(c => c.replace(/<br\s*\/?>/gi, '\n').trim()));
    }
    return rows;
  }

  function gradeFromName(name) {
    if (TableFileHelper && typeof TableFileHelper.detectGradeFromFilename === 'function') return TableFileHelper.detectGradeFromFilename(name);
    const m = /(?:tin|khoi|khối|lop|lớp|k)\s*_?(\d{1,2})\b/i.exec(String(name || ''));
    const g = m ? Number(m[1]) : null;
    return g >= 6 && g <= 12 ? g : null;
  }

  /**
   * Đọc một tệp PPCT. `file` = { name, bytes?, text? }. Trả về
   * { kind: 'khdh'|'tiet'|null, grade, lessons, issues, sheet? }.
   * kind 'tiet' = tệp "Tiết theo PPCT" (không có YCCĐ): chỉ dùng để đối chiếu tiết.
   */
  async function parseFile(file, opts = {}) {
    const name = String(file?.name || '');
    const ext = name.toLowerCase().split('.').pop();
    const grade = Number(opts.grade) || gradeFromName(name) || null;
    const base = { grade, subject: opts.subject, orientation: detectOrientation(name) };
    let result;
    if (ext === 'docx') {
      const tables = await readDocxTables(file.bytes);
      result = mergeResults(tables.map((t, i) => parseTable(t, { ...base, tableIndex: i })));
    } else if (ext === 'xlsx') {
      const sheets = await readXlsxSheets(file.bytes);
      const parsed = sheets.map((s, i) => ({ sheet: s.name, ...parseTable(rowsToCells(s.rows), { ...base, tableIndex: i }) }));
      const hit = parsed.find(p => p.kind && p.lessons.length);
      result = hit ? { ...mergeResults([hit]), sheet: hit.sheet, sheets: sheets.map(s => s.name) } : { kind: null, lessons: [], issues: [], sheets: sheets.map(s => s.name) };
    } else if (ext === 'csv' || ext === 'tsv' || ext === 'txt' || ext === 'md') {
      const text = file.text != null ? file.text : new TextDecoder('utf-8').decode(file.bytes);
      const rows = ext === 'md' || /^\s*\|/m.test(text) ? markdownRows(text) : (TableFileHelper ? TableFileHelper.parseCsvText(text) : []);
      result = mergeResults([parseTable(rowsToCells(rows), base)]);
    } else {
      throw new Error('Định dạng tệp PPCT chưa hỗ trợ: .' + ext);
    }
    const finalGrade = grade || result.lessons.find(l => l.grade)?.grade || null;
    result.lessons.forEach(l => { if (!l.grade) l.grade = finalGrade; });
    return { ...result, grade: finalGrade };
  }

  return { parseFile, parseTable, readDocxTables, docxTablesFromXml, readXlsxSheets, rowsToCells, classifyName, splitOutcomes, outcomeKey, periodsOf, markdownRows };
});
