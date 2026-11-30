// Tạo lại ảnh minh họa và PDF bằng Chrome qua Playwright.
// Chạy từ repo: node scripts/build_screen_guides.cjs
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');
const { SCREEN_GUIDES, screenGuide, escapeHtml } = require('../public/core.js');
const staticApi = require('../public/static-api.js');
const engine = require('../public/static-exam-engine.js');
const workflow = require('../public/static-exam-workflow.js');

const publicDir = path.resolve(__dirname, '../public');
const outputDir = path.join(publicDir, 'assets/huong-dan');
const origin = 'http://localhost:7779';
const subject = 'Tin học';
const grade = 9;
const scope = { subject_name: subject, grade };
const outcome = 'Nhận biết được thiết bị có bộ xử lí thông tin.';
const seedQuestions = [
  ['HD-01', 'Máy giặt có chế độ tự điều chỉnh lượng nước cần thành phần nào để đưa ra quyết định?', ['Bộ xử lí', 'Ống xả', 'Vỏ máy', 'Chân đế'], 'approved'],
  ['HD-02', 'Bộ phận nào điều khiển việc đóng, mở cửa tự động theo tín hiệu cảm biến?', ['Bộ xử lí', 'Cánh cửa', 'Thanh ray', 'Tay nắm'], 'pending_review'],
  ['HD-03', 'Thành phần nào tiếp nhận và xử lí tín hiệu để điều chỉnh nhiệt độ điều hòa?', ['Bộ xử lí', 'Lưới lọc', 'Máng nước', 'Vỏ nhựa'], 'draft']
];

async function demoWorkspace() {
  const env = { engine, workflow, subject, actor: 'Giáo viên minh họa' };
  let data = {
    bank: {
      ppct: { lessons: [{ ...scope, lesson_code: 'B1', lesson_name: 'Thế giới kĩ thuật số', topic: 'Máy tính và cộng đồng', period: '1–2', periods: 2, week: '1', outcomes: [outcome] }] },
      questions: seedQuestions.map(([id, question, options, review_status]) => ({
        ...scope, id, question, options, type: 'MC', level: 'Biết', correct: 0, lesson_code: 'B1', learning_outcome: outcome, review_status,
        option_explanations: ['Bộ xử lí nhận tín hiệu và điều khiển thiết bị.', 'Đây là bộ phận cơ khí.', 'Bộ phận này làm nhiệm vụ dẫn hướng hoặc bảo vệ.', 'Bộ phận này phục vụ thao tác hoặc lắp đặt.']
      }))
    },
    matrices: [], revisions: [], exams: [], kttx: [],
    assessment_plans: [{ ...scope, id: 'AP-HD', name: 'Giữa học kì I – Minh họa', exam_type: 'GK1', duration: 45, week: '9', period: '9', scope_lessons: ['B1'] }]
  };
  const matrix = {
    ...scope, id: 'MX-HD', family_id: 'MX-HD', title: 'Ma trận Giữa HK I – Minh họa',
    exam_type: 'GK1', profile: 'THCS', mode: 'authored', duration: 45, total_points: 10,
    school_year: '2026–2027', owner_name: env.actor, reconciliation: { confirmed: true, issues: [] },
    lessons: [{ lesson_code: 'B1', title: 'Thế giới kĩ thuật số', topic: 'Máy tính và cộng đồng' }],
    requirements: [{ id: 'R-HD-1', lesson_code: 'B1', level: 'Biết', text: outcome, ppct_outcome_index: 0, competency: 'NLa' }],
    slots: [{ id: 'S-HD-1', kind: 'MC', number: 1, scoring: { mode: 'sum_parts' }, parts: [{ id: 'P-HD-1', requirement_id: 'R-HD-1', points: 10 }] }]
  };
  const saved = await staticApi.handle('/api/matrices/save', { matrix }, data, env);
  const record = saved.response.matrix;
  const locked = await staticApi.handle('/api/matrices/lock', { id: record.id, expected_revision: record.revision, confirmation: { confirmed_by: env.actor, confirmed_at: '2026-11-30', external_agreement: true } }, saved.data, env);
  data = (await staticApi.handle('/api/revisions/save', { title: 'Đề cương Giữa HK I – Minh họa', grade, exam_type: 'GK1', question_ids: ['HD-01'], similarity_target_percent: 90 }, locked.data, env)).data;
  return data;
}

const quickStart = [
  ['Chọn môn và khối', 'Đăng nhập bằng Google trong trình duyệt. Chọn cấp học, môn và khối trong phần làm quen, hoặc chỉnh môn ở thanh đầu trang và khối ở thanh bên. Để tập thao tác, dùng một môn và khối với dữ liệu tự soạn.'],
  ['Chuẩn bị bài và yêu cầu cần đạt', 'Mở Phân phối chương trình. Kiểm tra bài, mã bài và YCCĐ nếu đã nạp PPCT mẫu. Nếu cần, bấm Thêm bài học PPCT, nhập tên bài cùng ít nhất một YCCĐ và lưu.'],
  ['Soạn và duyệt câu hỏi', 'Mở Ngân hàng câu hỏi, bấm Thêm câu hỏi. Gắn bài, YCCĐ, mức độ, dạng câu rồi nhập nội dung và đáp án. Mở Duyệt câu hỏi, lọc Bản nháp và Gửi duyệt. Chuyển sang Chờ duyệt, đánh giá từng mục rồi bấm Duyệt (A). Chuẩn bị đủ câu khác nhau cho các ô sẽ dùng.'],
  ['Lập ma trận 10 điểm', 'Mở Ma trận & đặc tả và bấm Tạo ma trận mới. Chọn kỳ, thời lượng và bài trong phạm vi. Nhập số câu vào Bảng 1 Ma trận 2D theo từng mức độ và dạng, đặt điểm từng dạng. Khi tổng điểm bằng 10, kiểm tra Sức khỏe ngân hàng và các ô còn thiếu. Lưu & Chốt phiên bản này khi đã đối chiếu ma trận.'],
  ['Tạo đề nháp', 'Mở Tạo đề kiểm tra hoặc chọn Dùng tạo đề kiểm tra ngay từ ma trận đã chốt. Điền tên đề, chọn ma trận và bấm Tạo và lưu đề kiểm tra. Mở bản nháp vừa lưu. Nếu chưa có đề cương, dùng Tạo & gắn Đề cương từ đề này.'],
  ['Kiểm định, khóa và tải hồ sơ', 'Xem thông báo kiểm định, đối chiếu điểm, phân bố câu, YCCĐ và độ bám đề cương. Sửa các mục cần xử lý trước khi gửi duyệt và khóa đề. Tải hồ sơ phù hợp ở trang chi tiết đề. Trước kỳ kiểm tra, bấm Tải bản sao lưu để lưu JSON đầy đủ và Excel câu hỏi trong cùng gói ZIP.']
];

const tabOrder = ['overview', 'ppct', 'bank', 'review', 'assessment-plans', 'matrices', 'revisions', 'exams', 'kttx', 'knowledge'];
const imageContentType = { '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const contentType = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', ...imageContentType };

async function captureScreens(page, seed) {
  // Mọi yêu cầu được phục vụ từ bản Pages trong repo. Firebase và tài khoản thật không được dùng.
  await page.route('**/*', async route => {
    const requestUrl = new URL(route.request().url());
    if (requestUrl.origin !== origin) return route.abort();
    const requestedFile = path.resolve(publicDir, '.' + decodeURIComponent(requestUrl.pathname));
    if (!requestedFile.startsWith(publicDir + path.sep)) return route.abort();
    if (path.basename(requestedFile) === 'firebase-config.js') return route.fulfill({ contentType: contentType['.js'], body: '' });
    try {
      return await route.fulfill({ contentType: contentType[path.extname(requestedFile)], body: await fs.readFile(requestedFile) });
    } catch (err) {
      if (err.code === 'ENOENT' || err.code === 'EISDIR') return route.fulfill({ status: 404 });
      throw err;
    }
  });
  await page.addInitScript(sample => {
    window.EXAMMATRIX_TEST_SEED = sample;
    localStorage.setItem('exammatrix_active_grade', '9');
  }, seed);
  await page.goto(origin + '/index.html');
  await page.waitForLoadState('networkidle');
  const errors = [];
  page.on('pageerror', err => errors.push(err));
  for (const tab of tabOrder) {
    await page.locator(`[data-tab="${tab}"]`).click();
    const view = page.locator('#' + tab);
    await view.waitFor({ state: 'visible' });
    if (tab === 'matrices') await view.getByRole('button', { name: 'Mở & biên tập' }).click();
    if (tab === 'knowledge') await view.getByRole('button', { name: 'Phân tích', exact: true }).click();
    await view.getByRole('heading', { level: tab === 'knowledge' ? 2 : 1 }).first().waitFor({ state: 'visible' });
    if (tab === 'overview') {
      await view.locator('#bank-health').evaluate(el => el.scrollIntoView({ block:'center', behavior:'instant' }));
    } else {
      await page.evaluate(() => window.scrollTo(0, 0));
    }
    await page.screenshot({ path: path.join(publicDir, screenGuide(tab).illustration.src), quality: 84, animations: 'disabled' });
    if (errors.length) throw errors[0];
    console.log(`Đã chụp ${tab}`);
  }
}

const textList = (items, name) => `<${name}>${items.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</${name}>`;

async function printGuide(page) {
  const quickStartHtml = quickStart.map(([title, text]) => `<li><strong>${escapeHtml(title)}</strong><p>${escapeHtml(text)}</p></li>`).join('');
  const contents = tabOrder.map((tab, i) => `<li><a href="#${tab}">${escapeHtml(screenGuide(tab).title)}</a><span>${i + 2}</span></li>`).join('');
  const chapters = await Promise.all(tabOrder.map(async (tab, index) => {
    const guide = screenGuide(tab);
    const image = (await fs.readFile(path.join(publicDir, guide.illustration.src))).toString('base64');
    return `<section class="chapter" id="${tab}">
      <div class="eyebrow">EXAMMATRIX STUDIO</div>
      <h1>${escapeHtml(guide.title)}</h1>
      <p class="lead">${escapeHtml(guide.purpose)}</p>
      <figure><img src="data:image/jpeg;base64,${image}" alt="${escapeHtml(guide.illustration.alt)}"><figcaption>${escapeHtml(guide.illustration.caption)}</figcaption></figure>
      <h2>Các bước thực hiện</h2>
      ${textList(guide.steps, 'ol')}
      <h2>Lưu ý</h2>
      ${textList(guide.tips, 'ul')}
      <footer>${index + 2} / ${tabOrder.length + 1}</footer>
    </section>`;
  }));
  await page.setContent(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Hướng dẫn ExamMatrix Studio</title>
  <style>
    @page{size:A4;margin:12mm 15mm}
    *{box-sizing:border-box}
    body{margin:0;color:#173047;font:10.3pt/1.35 Arial,sans-serif}
    section{position:relative;min-height:271mm}
    .chapter{break-before:page}
    .eyebrow{letter-spacing:.08em;font-size:9pt;font-weight:bold;color:#0267b1;border-bottom:2px solid #0267b1;padding-bottom:2mm}
    h1{font-size:25pt;line-height:1.1;margin:4mm 0 2mm;color:#143e62}
    h2{font-size:12pt;margin:3mm 0 1mm;color:#0267b1}
    p{margin:0}
    .lead{margin:0 0 3mm}
    figure{margin:0}
    img{display:block;width:100%;height:105mm;object-fit:contain;object-position:left top;border-radius:2mm;border:1px solid #d7e2ec}
    figcaption{color:#40596d;font-size:8.5pt;margin-top:1mm}
    ol,ul{margin:1mm 0 0;padding-left:5mm}
    li{margin-bottom:1mm}
    .quick-start>li{margin-bottom:2.5mm}
    .quick-start p{margin-top:.55mm}
    .contents{display:grid;grid-template-columns:1fr 1fr;gap:1.5mm 8mm;list-style:none;padding:0}
    .contents li{display:flex;justify-content:space-between;border-bottom:1px solid #d7e2ec}
    a{color:#0267b1}
    footer{position:absolute;bottom:0;right:0;color:#40596d;font-size:8.5pt}
  </style></head><body><section id="start"><div class="eyebrow">EXAMMATRIX STUDIO</div>
  <h1>Tạo đề kiểm tra đầu tiên</h1><p class="lead">Hướng dẫn dành cho giáo viên sử dụng ExamMatrix Studio. Minh họa bằng dữ liệu tự soạn.</p>
  <ol class="quick-start">${quickStartHtml}</ol>
  <h2>Hướng dẫn theo màn hình</h2><ul class="contents">${contents}</ul>
  <footer>1 / ${tabOrder.length + 1}</footer></section>${chapters.join('')}</body></html>`);
  await page.pdf({ path: path.join(outputDir, 'huong-dan-exammatrix.pdf'), preferCSSPageSize: true, printBackground: true, tagged: true });
}

async function main() {
  if (Object.keys(SCREEN_GUIDES).some(tab => !tabOrder.includes(tab))) throw new Error('Còn mục hướng dẫn chưa được đưa vào PDF.');
  await fs.mkdir(outputDir, { recursive: true });
  const seed = await demoWorkspace();
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 825 }, locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh' });
    await captureScreens(page, seed);
    await printGuide(await browser.newPage());
  } finally {
    await browser.close();
  }
}

main().catch(err => { console.error(err); process.exitCode = 1; });
