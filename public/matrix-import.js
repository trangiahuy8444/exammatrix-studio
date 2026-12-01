/**
 * MatrixImport: đọc ma trận + bản đặc tả Word của giáo viên khác (bố cục theo CV 7991/BGDĐT-GDTrH:
 * bảng ma trận "TT | Chủ đề | Nội dung/đơn vị kiến thức | <dạng câu> × Biết/Hiểu/VD | Tổng | Tỉ lệ"
 * và bảng đặc tả "… | Yêu cầu cần đạt | …") thành một bản ma trận nháp của ứng dụng, chạy trên trình duyệt.
 *
 * - Số câu và số thứ tự câu lấy từ bảng ma trận: "2 (1, 2)" = 2 câu, câu 1 và 2; "3 (1a, 1b, 1c)" = các ý.
 * - YCCĐ lấy từ bảng đặc tả, mỗi gạch đầu dòng một yêu cầu, ghép với câu qua "(Câu …)".
 * - Mã bài tạm thời (L1, L2…); `BankCore.reconcileMatrixImport` ghép với PPCT ở bước sau.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./ppct-parser.js'));
  else root.MatrixImport = factory(root.PpctParser);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (PpctParser) {
  'use strict';

  const squash = s => String(s == null ? '' : s).normalize('NFC').replace(/[\s ]+/g, ' ').trim();
  const plain = s => squash(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');

  function kindOf(text) {
    const p = plain(text);
    if (!p) return null;
    if (/tong|ti le/.test(p)) return 'END';
    if (/dung\s*[-/]?\s*sai|\bds\b|\byn\b|(4\s*-\s*4)/.test(p)) return 'YN';
    if (/tra loi ngan|\btln\b|short/.test(p)) return 'SHORT';
    if (/tu luan|thuc hanh|\bes\b/.test(p)) return 'ES';
    if (/nhieu lua chon|\bnlc\b|\bmc\b|tnkq|trac nghiem/.test(p)) return 'MC';
    return null;
  }
  function levelOf(text) {
    const p = plain(text);
    if (/^(van dung cao|vdc)$/.test(p)) return 'Vận dụng cao';
    if (/^(van dung|vd)$/.test(p)) return 'Vận dụng';
    if (/^(hieu|thong hieu|th)$/.test(p)) return 'Hiểu';
    if (/^(biet|nhan biet|nb)$/.test(p)) return 'Biết';
    return null;
  }
  // Giá trị của ô gộp ngang: lấy ô thật gần nhất bên trái.
  function filled(row, c) { for (let i = c; i >= 0; i--) if (!row[i].span_fill) return row[i].text; return ''; }

  function findMatrixTable(tables) {
    for (const t of tables) {
      const head = t.slice(0, 5);
      const hasLevel = head.some(r => r.some(c => levelOf(c.text)));
      const hasKind = head.some(r => r.some(c => kindOf(c.text) && kindOf(c.text) !== 'END'));
      const hasLesson = head.some(r => r.some(c => /noi dung|don vi kien thuc|bai hoc/.test(plain(c.text))));
      if (hasLevel && hasKind && hasLesson) return t;
    }
    return null;
  }
  function findSpecTable(tables) {
    return tables.find(t => t.slice(0, 3).some(r => r.some(c => /yeu cau can dat/.test(plain(c.text)))) && t.slice(0, 3).some(r => r.some(c => /noi dung|don vi kien thuc|bai hoc/.test(plain(c.text))))) || null;
  }

  function headerInfo(t) {
    let levelRow = -1;
    for (let i = 0; i < Math.min(5, t.length); i++) if (t[i].filter(c => levelOf(c.text)).length >= 2) { levelRow = i; break; }
    const ncol = t[0].length;
    let colTopic = -1, colLesson = -1;
    for (let i = 0; i <= levelRow; i++) t[i].forEach((c, j) => {
      const p = plain(c.text);
      if (colLesson < 0 && /noi dung|don vi kien thuc|bai hoc/.test(p)) colLesson = j;
      else if (colTopic < 0 && /chu de|chuong/.test(p)) colTopic = j;
    });
    const cols = [];
    for (let j = 0; j < ncol; j++) {
      const lv = levelOf(t[levelRow][j].text);
      if (!lv) continue;
      let kind = null;
      for (let i = levelRow - 1; i >= 0 && !kind; i--) kind = kindOf(filled(t[i], j));
      if (kind === 'END' || !kind) continue;
      cols.push({ j, kind, level: lv });
    }
    return { dataStart: levelRow + 1, colTopic, colLesson, cols };
  }

  function parseCount(text) {
    const s = squash(text);
    if (!s || s === '0') return null;
    const m = /^(\d+)\s*(?:câu|ý|lệnh)?\s*(?:\(([^)]*)\))?/i.exec(s);
    if (!m) return null;
    const n = Number(m[1]);
    const toks = m[2] ? m[2].split(/[,;]/).map(x => squash(x).toLowerCase().replace(/^câu\s*/, '')).filter(Boolean) : [];
    const refs = toks.length && toks.every(x => /^\d+[a-d]?$/.test(x)) ? toks : [];
    return { n, refs };
  }

  // "(Câu 7; Câu 1 Đúng/Sai: ý c)", "(Câu 1, 2)", "(Câu 1 Tự luận)", "(Câu 1a, 1b)" → [{kind, num, part}]
  function parseRefs(text) {
    const out = [];
    for (const group of String(text || '').split(';')) {
      const g = plain(group).replace(/^cau\s*/, '');
      const kind = /dung\s*[/-]?\s*sai|\bds\b/.test(g) ? 'YN' : /tu luan/.test(g) ? 'ES' : /tra loi ngan|\btln\b/.test(g) ? 'SHORT' : /trac nghiem|\bnlc\b/.test(g) ? 'MC' : null;
      const yi = /\by\s+([a-d](?:\s*[,;]\s*[a-d])*)/.exec(g);
      const parts = yi ? yi[1].split(/[,;]/).map(x => x.trim()).filter(Boolean) : [];
      const head = yi ? g.slice(0, yi.index) : g;
      const nums = [...head.matchAll(/(\d+)([a-d])?/g)].map(m => ({ num: Number(m[1]), part: m[2] || null }));
      for (const n of nums) {
        if (parts.length && !n.part) parts.forEach(pt => out.push({ kind, num: n.num, part: pt }));
        else out.push({ kind, num: n.num, part: n.part });
      }
    }
    return out;
  }
  function refMatches(r, kind, num, part) {
    if (r.num !== num) return false;
    if (r.kind && r.kind !== kind) return false;
    if (!r.kind && kind !== 'MC' && !r.part) return false;
    if (r.part && part && r.part !== part) return false;
    if (r.part && !part) return false;
    return true;
  }

  // YCCĐ trong bản đặc tả: tiêu đề mức độ (có thể dính cuối dòng trước) + gạch đầu dòng kèm "(Câu …)".
  function specBullets(cell) {
    const LV = /(Nhận\s*biết|Thông\s*hiểu|Vận\s*dụng\s*cao|Vận\s*dụng)\s*:?/g;
    const joined = (cell.paras || []).join('\n').replace(/([.)])\s*(Nhận\s*biết|Thông\s*hiểu|Vận\s*dụng\s*cao|Vận\s*dụng)\s*:?\s*/g, '$1\n$2:\n');
    const out = [];
    let level = null;
    for (const raw of joined.split('\n')) {
      let line = squash(raw);
      if (!line) continue;
      const h = /^(Nhận\s*biết|Thông\s*hiểu|Vận\s*dụng\s*cao|Vận\s*dụng)\s*[:.]?\s*(.*)$/i.exec(line);
      if (h && (!h[2] || /^[-–—•]/.test(h[2]) || /:/.test(line.slice(0, h[1].length + 2)))) {
        level = levelOf(h[1].replace(/\s+/g, ' ')) || levelOf(plain(h[1]));
        line = squash(h[2]);
        if (!line) continue;
      }
      LV.lastIndex = 0;
      const rm = /\(\s*c[âa]u\s+([^)]*)\)/i.exec(line);
      const refs = rm ? parseRefs(rm[1]) : [];
      const text = line.replace(/\(\s*c[âa]u\s+[^)]*\)/gi, '').replace(/^[\s\-–—•+*]+/, '').replace(/\s+([.,;:])/g, '$1').trim();
      if (text.length < 3) continue;
      out.push({ level, text, source: text, refs });
    }
    return out;
  }

  const POINTS_FIXED = { MC: 0.25, YN: 0.25 };

  /** tables = PpctParser.readDocxTables(...) */
  function matrixFromDocxTables(tables, opts = {}) {
    const issues = [];
    const mt = findMatrixTable(tables);
    if (!mt) throw new Error('Không tìm thấy bảng ma trận (cần dòng tiêu đề có "Nội dung/đơn vị kiến thức", dạng câu và Biết/Hiểu/VD).');
    const hi = headerInfo(mt);
    if (hi.colLesson < 0 || !hi.cols.length) throw new Error('Không xác định được cột bài học hoặc cột số câu trong bảng ma trận.');
    const lessons = [], byTitle = new Map(), slotMap = new Map(), partsByLesson = [];
    for (let r = hi.dataStart; r < mt.length; r++) {
      const row = mt[r];
      const title = squash(row[hi.colLesson]?.text);
      const first = plain(row[0]?.text);
      if (!title || /^tong|^ti le/.test(first) || /^tong|^ti le/.test(plain(title))) continue;
      const topic = hi.colTopic >= 0 ? squash(row[hi.colTopic]?.text) : '';
      let code = byTitle.get(plain(title));
      if (!code) { code = 'L' + (lessons.length + 1); byTitle.set(plain(title), code); lessons.push({ lesson_code: code, title, topic: topic || 'Chương trình GDPT' }); }
      for (const col of hi.cols) {
        const cnt = parseCount(row[col.j]?.text);
        if (!cnt) continue;
        const refs = cnt.refs.length ? cnt.refs : [];
        if (refs.length && refs.length !== cnt.n) issues.push({ code: 'so_cau', message: `"${title}" · ${col.kind} · ${col.level}: ghi ${cnt.n} nhưng liệt kê ${refs.length} câu (${refs.join(', ')}).` });
        if (!refs.length) issues.push({ code: 'thieu_so_thu_tu', message: `"${title}" · ${col.kind} · ${col.level}: ${cnt.n} câu chưa ghi số thứ tự câu; ứng dụng tự đánh số.` });
        const list = refs.length ? refs : Array.from({ length: cnt.n }, () => null);
        for (const ref of list) partsByLesson.push({ code, kind: col.kind, level: col.level, ref });
      }
    }
    // Đánh số tự động cho ô chưa ghi số câu, theo từng dạng.
    const used = { MC: new Set(), YN: new Set(), SHORT: new Set(), ES: new Set() };
    partsByLesson.forEach(p => { if (p.ref) used[p.kind].add(parseInt(p.ref, 10)); });
    partsByLesson.forEach(p => { if (!p.ref) { let n = 1; while (used[p.kind].has(n)) n++; used[p.kind].add(n); p.ref = String(n); } });

    // Yêu cầu từ bản đặc tả.
    const st = findSpecTable(tables);
    const bulletsByLesson = new Map();
    if (st) {
      let colLesson = -1, colOutcome = -1, start = 1;
      for (let i = 0; i < Math.min(4, st.length); i++) st[i].forEach((c, j) => {
        const p = plain(c.text);
        if (colLesson < 0 && /noi dung|don vi kien thuc|bai hoc/.test(p)) colLesson = j;
        if (colOutcome < 0 && /yeu cau can dat/.test(p)) colOutcome = j;
      });
      for (let i = 0; i < Math.min(5, st.length); i++) if (st[i][colLesson] && !st[i][colLesson].merged && /noi dung|don vi/.test(plain(st[i][colLesson].text))) start = i + 1;
      while (start < st.length && st[start][colLesson]?.merged) start++;
      for (let r = start; r < st.length; r++) {
        const title = squash(st[r][colLesson]?.text);
        if (!title || /^tong/.test(plain(st[r][0]?.text))) continue;
        const code = byTitle.get(plain(title));
        if (!code) { issues.push({ code: 'dac_ta_khong_co_bai', message: `Bản đặc tả có bài "${title}" không có trong bảng ma trận.` }); continue; }
        const comp = (st[r].map(c => c.text).join(' ').match(/\bNL[a-c]\b/) || ['NLa'])[0];
        const list = specBullets(st[r][colOutcome] || { paras: [] }).map(b => ({ ...b, competency: comp }));
        bulletsByLesson.set(code, [...(bulletsByLesson.get(code) || []), ...list]);
      }
    } else {
      issues.push({ code: 'thieu_dac_ta', message: 'Không tìm thấy bảng đặc tả (cột "Yêu cầu cần đạt"); các yêu cầu được tạo theo bài và mức độ, cần chọn YCCĐ ở bước ghép.' });
    }

    const requirements = [];
    const reqFor = (code, level, ref, kind) => {
      const bullets = bulletsByLesson.get(code) || [];
      const num = parseInt(ref, 10), part = (/^\d+([a-d])$/.exec(ref) || [])[1] || null;
      const hit = x => x.refs.some(r => refMatches(r, kind, num, part));
      let b = bullets.find(x => hit(x) && (!x.level || x.level === level)) || bullets.find(hit);
      if (!b) b = bullets.find(x => x.level === level && !x.refs.length);
      const key = b ? `${code}|${b.level || level}|${b.text}` : `${code}|${level}|`;
      let req = requirements.find(x => x._key === key);
      if (!req) {
        req = { id: 'R' + (requirements.length + 1), _key: key, lesson_code: code, level, text: b ? b.text : '', source_text: b ? b.source : '', competency: b ? b.competency : 'NLa', ppct_outcome_index: null };
        requirements.push(req);
      }
      if (b) b._used = true;
      return req;
    };
    for (const p of partsByLesson) {
      const req = reqFor(p.code, p.level, p.ref, p.kind);
      const number = parseInt(p.ref, 10);
      const label = (/^\d+([a-z])$/.exec(p.ref) || [])[1] || '';
      const key = `${p.kind}|${number}`;
      let slot = slotMap.get(key);
      if (!slot) { slot = { id: 'S' + (slotMap.size + 1), kind: p.kind, number, parts: [], scoring: { mode: 'sum_parts' } }; slotMap.set(key, slot); }
      if (slot.parts.some(x => x.label === label)) { issues.push({ code: 'trung_cau', message: `Câu ${p.kind} ${p.ref} xuất hiện hai lần trong bảng ma trận.` }); continue; }
      slot.parts.push({ id: `P${slot.id.slice(1)}${label || ''}`, label, requirement_id: req.id, points: POINTS_FIXED[p.kind] || 0, indicator: req.competency });
    }
    for (const [code, bullets] of bulletsByLesson) for (const b of bullets) if (!b._used) issues.push({ code: 'yccd_khong_gan_cau', message: `YCCĐ "${b.text.slice(0, 80)}" (${lessons.find(l => l.lesson_code === code)?.title || code}) không gắn với câu nào trong bảng ma trận.` });

    const order = { MC: 1, YN: 2, SHORT: 3, ES: 4 };
    const slots = [...slotMap.values()].sort((a, b) => order[a.kind] - order[b.kind] || a.number - b.number);
    slots.forEach(s => s.parts.sort((a, b) => a.label.localeCompare(b.label)));
    // Điểm: TN 0,25/câu, Đ/S 0,25/ý; phần còn lại chia đều cho trả lời ngắn và tự luận, làm tròn 0,25.
    const fixed = slots.reduce((n, s) => n + s.parts.reduce((m, p) => m + p.points, 0), 0);
    const flex = slots.filter(s => s.kind === 'SHORT' || s.kind === 'ES').flatMap(s => s.parts);
    if (flex.length) {
      const each = Math.round(((10 - fixed) / flex.length) * 4) / 4;
      flex.forEach(p => { p.points = each; });
      const total = fixed + each * flex.length;
      if (Math.abs(total - 10) > 1e-9) issues.push({ code: 'diem', message: `Tổng điểm tự tính là ${total.toLocaleString('vi-VN')} (trắc nghiệm 0,25/câu, Đ/S 0,25/ý, phần còn lại chia đều). Hãy chỉnh điểm từng câu tự luận/trả lời ngắn theo bản gốc.` });
    } else if (Math.abs(fixed - 10) > 1e-9) {
      issues.push({ code: 'diem', message: `Tổng điểm tự tính là ${fixed.toLocaleString('vi-VN')}, khác 10. Hãy kiểm tra bảng ma trận gốc.` });
    }
    requirements.forEach(r => { delete r._key; });
    const name = String(opts.filename || '');
    const p = plain(name + ' ' + (opts.title || ''));
    const examType = /cuoi\s*(hk|hoc\s*ki|ki|ky)\s*(2|ii)\b|ck2/.test(p) ? 'CK2' : /giua\s*(hk|hoc\s*ki|ki|ky)\s*(2|ii)\b|gk2/.test(p) ? 'GK2' : /cuoi|ck1/.test(p) ? 'CK1' : 'GK1';
    const grade = Number(opts.grade) || null;
    const hasThpt = slots.some(s => s.kind === 'YN' || s.kind === 'SHORT');
    return {
      matrix: {
        grade, exam_type: examType, duration: 45, school_year: opts.school_year || '2026-2027',
        title: opts.title || name.replace(/\.docx$/i, '') || `Ma trận ${examType} Khối ${grade}`,
        profile: grade >= 10 || hasThpt ? 'THPT' : 'THCS', total_points: 10, mode: 'received',
        owner_name: opts.owner_name || 'Giáo viên phụ trách', campus: opts.campus || 'Cao Thắng', indicator_catalog: [], audit: [],
        source: { name, kind: 'docx' },
        lessons, requirements, slots, reconciliation: { confirmed: false, issues: issues.map(i => ({ code: i.code, message: i.message })) }
      },
      issues
    };
  }

  async function readMatrixDocx(bytes, opts = {}) {
    if (!PpctParser) throw new Error('Thiếu bộ đọc Word (ppct-parser.js).');
    const tables = await PpctParser.readDocxTables(bytes);
    return matrixFromDocxTables(tables, opts);
  }

  return { readMatrixDocx, matrixFromDocxTables, specBullets, parseCount, parseRefs };
});
