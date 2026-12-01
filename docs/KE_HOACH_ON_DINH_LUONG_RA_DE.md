# Kế hoạch ổn định luồng ra đề (01/12/2026)

**Mục tiêu duy nhất của đợt này:** giáo viên làm trọn được luồng **Ngân hàng câu hỏi → Bảng 2 đặc tả → Khóa ma trận → Tạo đề → Kiểm định → Gắn đề cương** trên dữ liệu thật của khối 9 và khối 10, không lỗi, không báo sai. Đây là yêu cầu trong bản bàn giao ngày 01/12/2026.

**Không thêm tính năng mới** cho tới khi giáo viên nghiệm thu luồng này. AHS-LMS, phân tích kết quả, phiếu tô ô, trình chiếu giữ nguyên như đang chạy.

## 1. Chẩn đoán: vì sao màn hình báo đủ câu mà tạo đề vẫn thiếu

Rà mã tại `bc11d91` và nhánh `codex/doi-chieu-thieu-cau-b6` (`6cd302e`): có **ít nhất 9 chỗ tự quyết định "câu nào dùng được cho một ô"**, mỗi chỗ một tiêu chí.

| Chỗ | Tệp, hàm | Duyệt | YCCĐ | Đủ nội dung kỹ thuật | Bỏ câu trùng | Cách so bài/mức độ |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Lưới ma trận 2D ("có X câu") | `matrices.js` `gridAvailCount` | Có | **Không xét** | **Không** | Không | Không phân biệt hoa thường; gộp "Vận dụng thấp" |
| Kéo Bảng 2 từ ngân hàng | `matrices.js` (khoảng dòng 987–1086), `resolvePpctOutcomeMatch` | Có | Theo mã hoặc chữ | Không rõ | Không rõ | Riêng |
| Bảng Sức khỏe ngân hàng | `knowledge-graph.js` `bankHealth`, `matrixCells` | Có | Theo nút đồ thị | Không | Không | So đúng chữ |
| Đếm câu cho đề cương | `app.js` `flexCountForCell`, `revAvailByType` | **Tính cả câu chưa duyệt** | Không xét | Chỉ kiểm câu MC | Theo lời dẫn | Chuẩn hóa riêng |
| So ô với câu (dùng chung cũ) | `core.js` `cellMatches`, `matrixCellCoverage` | Không xét | **Theo chữ, không theo mã** | Không | Không | So đúng chữ |
| Bộ chọn câu chính thức | `static-exam-engine.js` `eligible`, `candidates` | Có | Theo mã (`outcomeOk`) | Có (`technical`) | Có (`unique`) | So đúng chữ |
| Báo thiếu câu theo ô | `static-exam-engine.js` `shortfall`, `static-api.js` `/api/matrices/:id/shortfall` | Có | Theo nhãn YCCĐ | Có | Có | So đúng chữ |
| Bộ chọn chế độ linh hoạt | `static-api.js` `resolveFlexSource`, `assignFlexibleSlots` | Tùy chế độ | Ưu tiên khớp, có thể lấy câu lệch | Một phần | Có | Chuẩn hóa riêng |
| Kiểm định cuối và kho luật | `static-exam-engine.js` `verifyExam`, `knowledge-rules.js` | Có | Theo mã | Có | Có | So đúng chữ |

Hệ quả: lưới 2D, Bảng 2 hay Sức khỏe ngân hàng có thể báo "đủ" trong khi bộ chọn chính thức loại câu (sai YCCĐ, thiếu đáp án, trùng lời dẫn, khác chữ ở bài/mức độ). Đó là dạng của lỗi **B6 · Trắc nghiệm · Biết thiếu 1 câu (30/31)** khi cả khối có 459 câu đã duyệt. Lỗi khối 9 "đặc tả lấy từ ngân hàng nhưng đề báo lệch YCCĐ" và lỗi gán ô sang YCCĐ đầu tiên của bài cũng xuất phát từ việc mỗi chỗ đọc mã YCCĐ một kiểu.

Đã có sẵn nền móng để sửa: mã YCCĐ cố định (`core.resolveOutcome`, `lessonOutcomeIds`), một định nghĩa câu trùng (`core.questionKeys`). Việc còn thiếu là **một hàm lọc duy nhất** cho ô ma trận và mọi màn hình dùng chung nó.

## 2. Các bước

Mỗi bước kết thúc bằng kiểm thử tự động. Bước 1 và Bước 7 cần giáo viên tham gia. **Bước 7 là điểm dừng:** giáo viên xác nhận mới coi là xong.

### Bước 0 — Dọn nền mã (bắt buộc làm trước)

Hiện trạng ngày 01/12/2026:
- `main` trên GitHub: `bc11d91`.
- Nhánh `codex/doi-chieu-thieu-cau-b6` (`6cd302e`, 277/277 kiểm thử) **chỉ có trên máy**, chưa đẩy lên.
- Thư mục `ngan-hang-de-web` trên máy đang ở `ee03699` (chậm 4 commit). 4 tệp đang sửa dở (`bank_service.py`, `matrices/model.py`, `public/matrices.js`, `public/static-exam-engine.js`) chứa mã **cũ hơn** các bản sửa đã commit: nếu commit sẽ hoàn tác các bản sửa YCCĐ và chuyên đề.
- Còn các nhánh cục bộ `codex/giai-doan-3-4`, `codex/sua-khoa-ma-tran-khoi-10`, `codex/sua-tao-de-khoi-9`, `backup/main-truoc-giai-doan-3-4-948fdfb`.

Việc cần làm:
1. Lưu 4 tệp sửa dở thành một tệp vá trong `99_Luu_tru_Archived/` (không commit), rồi đưa thư mục về đúng `origin/main`.
2. Rà `6cd302e`, đẩy lên GitHub, gộp vào `main` nếu đạt (đây chỉ là bản chẩn đoán: hiển thị đúng YCCĐ và số câu ở từng bước lọc, nên vô hại).
3. Xóa hoặc đẩy lên các nhánh cục bộ đã gộp; giữ một nhánh `main` như quy ước của dự án.
4. Từ đây mọi tác nhân (Claude, GPT, Antigravity) làm trên nhánh ngắn tách từ `origin/main`, và chỉ commit đúng tệp mình sửa.

Xong khi: thư mục trên máy khớp `origin/main`, không còn tệp sửa dở, CI xanh.

### Bước 1 — Tái hiện trên bản sao dữ liệu thật đã làm sạch

1. Giáo viên tải **bản sao lưu** (nút "Tải bản sao lưu", tệp ZIP gồm JSON) và lưu vào một thư mục **ngoài repo**, ví dụ `~/ExamMatrix-du-lieu-thu/`. Không đưa vào git (`.gitignore` đã chặn `*.zip`, nhưng tệp JSON giải nén thì không bị chặn).
2. Làm sạch trước khi dùng: bỏ `lms_results` (mã học sinh và điểm), bỏ email và mã người dùng trong `profile`. Câu hỏi, PPCT, ma trận là nội dung chuyên môn của giáo viên, giữ nguyên.
3. Viết công cụ chỉ đọc `scripts/doi_soat_o_ma_tran.cjs`. Công cụ nhận tệp sao lưu và một mã ma trận, rồi với từng ô (bài × dạng × mức độ × YCCĐ) in ra:
   - số câu cần;
   - số câu mà **từng chỗ trong 9 chỗ ở bảng mục 1** coi là dùng được;
   - với mỗi câu bị bộ chọn chính thức loại: lý do (chưa duyệt, sai khối/môn, sai dạng, sai bài, sai mức độ, YCCĐ không khớp theo mã, YCCĐ không khớp theo chữ, thiếu đáp án hoặc hướng dẫn chấm, trùng lời dẫn với câu khác).
4. Chạy cho **ma trận khối 9 có ô B6** và **ma trận khối 10 đã báo chuyên đề nhiều lần**. Lưu báo cáo vào `acceptance/2026-12-0x-doi-soat/` (chỉ số liệu và mã câu, không chép nội dung câu hỏi).

Xong khi: biết chính xác vì sao B6 thiếu 1 câu (thiếu thật, bị loại vì cấu trúc hay trùng, hay ma trận cũ giữ YCCĐ sai), và biết khối 10 còn báo sai hay không với bản `9958935` + `2a2eec6`.

### Bước 2 — Một hàm lọc câu duy nhất cho ô ma trận

Thêm `core.cellEligibility(cell, bank, ppct, opts)`, chạy được cả trong trình duyệt và trong Node:
- Đầu vào: ô (môn, khối, bài, dạng, mức độ, yêu cầu YCCĐ theo mã hoặc "mọi YCCĐ của bài"), ngân hàng, PPCT.
- Đầu ra: `{ eligible: [...], rejected: [{ id, reason }] , counts: { needed, eligible, by_reason } }`.
- Quy tắc, theo đúng thứ tự: đã duyệt → đúng khối, môn → đúng dạng → đúng bài → đúng mức độ → YCCĐ khớp theo `core.resolveOutcome` (mã trước, chữ sau) → đủ nội dung kỹ thuật (`technical`) → bỏ câu trùng theo `core.questionKeys`.
- Chế độ `opts.flexible` chỉ nới **YCCĐ** (cùng bài, dạng, mức độ). Không bao giờ nới mức độ, bài hay dạng, và không đưa câu chưa duyệt vào đề chính thức (đúng bất biến B1 trong `CLAUDE.md`).

Thay 9 chỗ ở mục 1 bằng hàm này. Lưới 2D và Sức khỏe ngân hàng hiển thị `counts.eligible`; đề cương được hiển thị thêm "câu chưa duyệt" nhưng tách riêng.

Kiểm thử bắt buộc: một bộ dữ liệu mẫu có đủ các lý do loại. Kiểm thử khẳng định **cả 9 chỗ cho cùng một con số** với cùng ô, và bộ chọn không bao giờ chọn câu nằm trong `rejected`.

### Bước 3 — Ma trận đã khóa từ trước: đối soát chỉ đọc, sửa bằng phiên bản mới

1. Màn hình Ma trận có thêm nút "Đối soát YCCĐ" cho ma trận đã khóa. Nút này so `ppct_outcome_id` / `ppct_outcome_index` đã lưu với PPCT hiện tại và chỉ ra ô có YCCĐ trỏ sai, không còn, hoặc chỉ khớp theo chữ.
2. Không sửa ma trận đã khóa (bất biến của dự án). Cho phép "Tạo phiên bản mới từ bản đã khóa" với các ô đã sửa, rồi giáo viên khóa lại.
3. Đề đã tạo từ ma trận cũ vẫn giữ bản chụp. Báo cáo đối soát chỉ cảnh báo, không đổi đề.

### Bước 4 — Báo thiếu câu cho giáo viên xử lý ngay

Một khung dùng chung ở Bảng 2, Sức khỏe ngân hàng, lỗi khi tạo đề và báo cáo kiểm định. Với mỗi ô thiếu, khung hiện:
- ô (bài, dạng, mức độ), YCCĐ (mã + câu chữ đang có trong PPCT);
- số câu cần, số câu đủ điều kiện;
- từng nhóm bị loại kèm số câu ("3 câu chưa duyệt", "2 câu khác YCCĐ", "1 câu thiếu đáp án", "1 câu trùng lời dẫn");
- nút mở đúng danh sách câu của nhóm đó ở Ngân hàng hoặc Duyệt câu (`core.reviewFiltersForCell`), và nút "Soạn câu" điền sẵn bài, dạng, mức độ, YCCĐ.

### Bước 5 — Tách lỗi ma trận khỏi đề cương

- Tạo đề được khi **chưa gắn đề cương** (đã có trên `main`). Kiểm định và báo cáo chia hai phần riêng: **"Khớp ma trận"** (ô, YCCĐ, điểm) và **"Đề cương"** (tỉ lệ tối thiểu 90%, `rules/01`).
- Lỗi ô ma trận không được hiện thành lỗi đề cương và ngược lại. Kho luật đã có mã lỗi riêng (`matrix_cell` / `revision_criterion`). Màn hình phải nhóm theo đúng mã đó.
- Gắn đề cương là bước sau cùng: chỉ chạy khi phần "Khớp ma trận" đã đạt.

### Bước 6 — Khối 10: phạm vi chuyên đề

- Nguồn chính để biết một bài có phải chuyên đề là trường `section` của PPCT. Chỉ khi PPCT không ghi `section` mới đoán theo mã bài hoặc tên bài.
- Màn hình khóa ma trận định kì liệt kê **bài nào đang được coi là chuyên đề và vì sao** (theo `section` hay theo đoán). Giáo viên sửa được ngay ở PPCT.
- Đối chiếu bằng dữ liệu khối 10 ở Bước 1 rằng hai bản sửa `2a2eec6` và `9958935` không còn báo sai.

### Bước 7 — Nghiệm thu bằng thao tác giáo viên (điểm dừng)

Trên **bản thử** (GitHub Pages của một nhánh, hoặc chạy trên máy với dữ liệu đã làm sạch ở Bước 1), giáo viên tự làm, có người ghi lại:

| # | Thao tác | Khối 9 | Khối 10 |
| :--- | :--- | :--- | :--- |
| 1 | Mở Bảng 2, kéo YCCĐ và năng lực từ ngân hàng | | |
| 2 | Số câu ở lưới 2D, Bảng 2, Sức khỏe ngân hàng giống nhau | | |
| 3 | Khóa ma trận không báo sai (khối 10: không báo chuyên đề nhầm) | | |
| 4 | Tạo đề đủ 31 câu (hoặc báo thiếu đúng ô, đúng YCCĐ, đúng lý do) | | |
| 5 | Kiểm định: phần "Khớp ma trận" đạt | | |
| 6 | Gắn đề cương: phần "Đề cương" đạt tối thiểu 90% | | |
| 7 | Khóa đề, tải Word ma trận, đề, đề cương đúng quy chuẩn | | |

Ghi biên bản vào `acceptance/2026-12-0x-nghiem-thu-luong-ra-de/BIEN_BAN.md`. Chỉ phát hành lên `main` sau khi giáo viên xác nhận cả hai khối.

## 3. Thứ tự và phụ thuộc

Bước 0 → Bước 1 → Bước 2 → (Bước 3, 4, 5, 6 làm song song được, mỗi bước một nhánh ngắn) → Bước 7.

Bước 2 là phần lớn nhất và rủi ro nhất. Nên làm một người, có kiểm thử "9 chỗ cho cùng một số" trước khi thay từng chỗ.

## 4. Cần giáo viên làm hoặc chốt

1. Tải bản sao lưu từ ứng dụng (Bước 1) và cho biết mã hai ma trận: khối 9 có ô B6, khối 10 đã báo lỗi.
2. Chế độ linh hoạt: đồng ý chỉ nới YCCĐ (cùng bài, dạng, mức độ), không bao giờ dùng câu chưa duyệt cho đề chính thức.
3. Ai làm từng bước (Claude, GPT hay Antigravity). Đề xuất: một tác nhân làm Bước 0–2 liền mạch, tác nhân khác chỉ rà soát.
4. Tham gia Bước 7 trên bản thử.
