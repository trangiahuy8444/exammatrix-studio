# Kế hoạch sửa dứt điểm nhập PPCT và ghép YCCĐ khi nhập ma trận (01/12/2026)

**Hai vấn đề giáo viên báo:**
1. Nhập PPCT vẫn lỗi, kéo theo nhiều lỗi vặt ở các bước sau.
2. Nhập ma trận của giáo viên khác (ví dụ khối 10) thì YCCĐ không khớp ngân hàng, nên không lấy được câu phù hợp.

Hai vấn đề cùng một gốc: **mã bài và mã YCCĐ bị tạo lại hoặc đoán sai mỗi lần nhập tệp.** Kế hoạch này là phần nền của `KE_HOACH_ON_DINH_LUONG_RA_DE.md`: làm **sau Bước 0** (dọn nền mã) và **trước Bước 2** (hàm lọc câu duy nhất) của kế hoạch đó, vì bộ lọc câu chỉ đúng khi PPCT và liên kết YCCĐ đúng.

Tài liệu đã đối chiếu:
- KHDH Phụ lục 1 Tin 8, 9, 10 trong `02_Ke_hoach_giao_duc_KHDH/01_KHDH_To_bo_mon_Phu_luc_1/`.
- Kế hoạch kiểm tra, đánh giá năm học 2026–2027 của tổ (bản `.doc` tổ vừa gửi, ngày 01/12/2026).
- Hai tệp mẫu `FileMauNhapTietPPCT Tin 10 Hk1.xlsx`, `Hk2.xlsx` tổ vừa gửi.
- Bản sao lưu ngân hàng `data/backups/NGAN_HANG_CAU_HOI_HK1_V1_20261028T032832454852_340f8be8.json`.

## 1. Kết quả tái hiện trên tệp thật

### 1.1. Nguồn chuẩn đang thống nhất với nhau

| Đối chiếu | Kết quả |
| :--- | :--- |
| YCCĐ mục "Giữa Học kì I" Khối 10 trong kế hoạch KTĐG của tổ ↔ YCCĐ trong KHDH Tin 10 | Khớp nguyên văn **23/23** |
| YCCĐ của câu hỏi trong ngân hàng (bản 28/10) ↔ YCCĐ trong KHDH | Khớp nguyên văn **120/120** ở mỗi khối 8, 9, 10 |
| Tệp Excel "Tiết theo PPCT" Tin 10 của tổ ↔ KHDH Tin 10 | Khớp **70/70 tiết** (chỉ thừa khoảng trắng cuối tên bài ở tiết 43, 49, 50, 59, 60) |
| Tuần kiểm tra định kỳ trong kế hoạch KTĐG ↔ vị trí tiết kiểm tra trong KHDH Tin 10 | Khớp (GK1 tuần 10, CK1 tuần 16, GK2 tuần 26, CK2 tuần 31) |

Kết luận: **KHDH, kế hoạch KTĐG của tổ và ngân hàng là một nguồn thống nhất.** Lỗi nằm ở các bộ nhập tệp của ứng dụng, không nằm ở tài liệu.

### 1.2. Lỗi nhập PPCT (đã tái hiện)

Ứng dụng đang có **5 bộ đọc PPCT riêng**, mỗi bộ một quy tắc:

| Bộ đọc | Nơi | Dùng khi |
| :--- | :--- | :--- |
| `ppct_import.parse_docx` | Python, máy chủ | Bản chạy trên máy, Django |
| Nhánh Word trong `/api/ppct/inspect-import` | `firebase-bridge.js` (mammoth → HTML) | **GitHub Pages (bản giáo viên dùng hằng ngày)** |
| `parsePpctFromRows` | `table-file-helper.js` | Excel, CSV |
| `parsePpctFromMarkdown` | `app.js` | Markdown |
| Nhánh JSON trong `/api/ppct/inspect-import` | `firebase-bridge.js` | JSON |

Lỗi cụ thể:

**L1. Excel của tổ bị đọc nhầm trang tính.** `parseXlsxBytes` lấy trang tính đầu tiên theo thứ tự trong `workbook.xml.rels`, không theo thứ tự trong `workbook.xml`. Với tệp mẫu của tổ, ứng dụng đọc trang `DM_MonHoc` và tạo ra **48 "bài học" là tên 48 môn** (B1 "Tiếng dân tộc thiểu số", B2 "Âm nhạc", …).

**L2. Kể cả khi đọc đúng trang, mẫu "Tiết theo PPCT" vẫn bị hiểu sai.** Mỗi dòng của tệp là **một tiết**, nhưng `parsePpctFromRows` coi mỗi dòng là **một bài**:
- 70 tiết thành 70 bài, mã đánh tuần tự B1…B70 (Bài 1 tiết 2 thành "B2", trùng mã với Bài 2 thật).
- "CĐ1 - Bài 1." không khớp mẫu nhận mã, vì "CĐ" có chữ Đ.
- "Kiểm tra giữa học kì 1", "Ôn tập" thành bài cốt lõi.
- YCCĐ của mỗi bài bị gán bằng chính tên bài (tệp không có cột YCCĐ).

**L3. Nhập Word trên GitHub Pages mất dòng do ô gộp.** mammoth bỏ các ô gộp dọc, nên các dòng có ô gộp bị lệch cột:

| KHDH | Số dòng lệch cột | Hậu quả |
| :--- | :--- | :--- |
| Tin 10 | 16 | Mất **cả 4 tiết kiểm tra** (tiết 20, 32, 52, 62) và tiết 16, 18, 44, 46. Dòng Bài 12 tiết 16 đọc cột "Năng lực số" làm YCCĐ. |
| Tin 8 | 18 | Các dòng "(tt)" đọc cột "Năng lực số" vào chỗ YCCĐ. |
| Tin 9 | 18 | Như Tin 8. |

Bộ đọc Python (dùng `python-docx`) đọc đúng cả 3 tệp. Đây là lý do "trên máy thì đúng, trên web thì sai".

**L4. YCCĐ bị dính hoặc mất dấu chấm.** mammoth nối các đoạn trong một ô thành một chuỗi ("…dữ liệu.- Chuyển đổi…"). Bộ đọc tách theo mẫu `. -`, nên YCCĐ mất dấu chấm cuối ("Phân biệt được thông tin và dữ liệu" thay vì "…dữ liệu."). `core.kNorm` không bỏ dấu câu, nên YCCĐ của câu hỏi trong ngân hàng không còn khớp chữ với PPCT. YCCĐ không bắt đầu bằng "-" thì bị dính vào dòng trước.

**L5. Xác nhận nhập thay toàn bộ PPCT của khối.** `/api/ppct/apply-import` xóa mọi bài của khối rồi ghi bài mới, không có bước so sánh. Nhập nhầm một tệp (như L1, L2) là mất toàn bộ YCCĐ đang có. `syncOutcomeIds` chỉ giữ được mã YCCĐ khi chữ trùng khớp, nên YCCĐ bị đổi chữ (L4) nhận mã mới và câu hỏi, ma trận đang trỏ mã cũ bị "mồ côi". Đây là nguồn của chuỗi lỗi vặt: lưới 2D báo 0 câu, Bảng 2 kéo sai YCCĐ, kiểm định báo lệch YCCĐ.

**L6. Mã chuyên đề bị nhầm.** Tổ viết "CĐ1 - Bài 1" với nghĩa **Chủ đề 1**, còn `normalizePpctSection` coi mọi mã hoặc tên bắt đầu bằng `CĐ`/`CD` là **chuyên đề lựa chọn**. Đây là một nguồn có thể của lỗi khối 10 "báo chuyên đề nhầm" (Bước 6 kế hoạch ổn định luồng ra đề).

**L7. Lịch kiểm tra mặc định sai.** `assessment-plan-model.js` đặt sẵn GK1/CK1/GK2/CK2 ở tuần 9, 18, 27, 35. Kế hoạch KTĐG của tổ ghi tuần 10, 16, 26, 31 cho Khối 8, 9, 10.

### 1.3. Lỗi ghép YCCĐ khi nhập ma trận (đã tái hiện trên mã)

**M-a. Nhập ma trận từ Excel hoặc Markdown luôn gán YCCĐ đầu tiên của bài.** `parseMatrixFromMarkdown` ghi cứng `ppct_outcome_index: 0` cho mọi yêu cầu. Ô "Hiểu" hay "Vận dụng" đều trỏ YCCĐ số 1 của bài. Bộ chọn câu lọc theo mã YCCĐ nên loại câu đúng.

**M-b. Mã bài của ma trận được đoán.** Tên bài không bắt đầu bằng "Bài N" (ví dụ "CĐ1 - Bài 1", "Chủ đề 2 …") thì nhận mã tuần tự B1, B2… theo thứ tự xuất hiện. "Chủ đề 3" bị đổi thành mã "B3".

**M-c. Nhập Word (máy chủ Python) luôn chọn một YCCĐ, kể cả khi không giống.** `matrices/import_docx._outcome_match` lấy YCCĐ có điểm giống cao nhất mà không có ngưỡng. Một dòng YCCĐ không liên quan vẫn được gán vào YCCĐ số 1 (điểm 0 thì `max` trả chỉ số 0).

**M-d. Ghép chữ quá chặt ở trình duyệt.** `resolvePpctOutcomeMatch` chỉ nhận chữ trùng sau khi bỏ khoảng trắng thừa và đổi chữ thường. Giáo viên khác viết khác một dấu chấm, "kí/ký", "đồ hoạ/đồ họa" là không khớp, và ô bị để trống mã YCCĐ.

**M-e. Không có bước giáo viên xác nhận phép ghép.** Kết quả đoán ở M-a đến M-d được lưu thẳng. Giáo viên chỉ phát hiện khi tạo đề báo thiếu câu.

**M-f. Nhập ma trận Word trên GitHub Pages: cần xác minh.** `/api/matrices/inspect-docx` chỉ có ở máy chủ Python. Trên Pages, theo mã, yêu cầu này rơi vào nhánh tìm ma trận theo mã và sẽ báo "Không tìm thấy hồ sơ". Kiểm tra trên bản chạy thật ở Bước 1.

## 2. Nguyên tắc sửa

1. **KHDH đã ký duyệt là nguồn duy nhất của mã bài và YCCĐ** (`02_Ke_hoach_giao_duc_KHDH/CLAUDE.md`). Mọi tệp khác (Excel tiết, ma trận của giáo viên khác, kế hoạch KTĐG) chỉ được **đối chiếu** với KHDH, không được thay mã bài hay YCCĐ của KHDH.
2. **Một bộ đọc, nhiều định dạng.** Mỗi định dạng chỉ lo chuyển tệp thành bảng ô; một hàm chung biến bảng thành bài học. Trình duyệt và Node dùng chung một tệp mã.
3. **Nhập là hợp nhất có xem trước, không phải ghi đè.** Không thao tác nhập nào được làm mất YCCĐ đang có câu hỏi hoặc ma trận trỏ tới mà giáo viên không biết.
4. **Ma trận gốc giữ nguyên chữ, liên kết bằng mã.** Theo `rules/`, ma trận và bảng đặc tả của giáo viên khác giữ nguyên câu chữ YCCĐ, số câu, số điểm. Ứng dụng lưu thêm mã YCCĐ của KHDH cho từng dòng để lấy câu từ ngân hàng. Bản in vẫn dùng chữ gốc.
5. **Không đoán âm thầm.** Khi không chắc (bài, YCCĐ, chuyên đề), ứng dụng hỏi giáo viên ngay lúc nhập.

## 3. Các bước

Mỗi bước có kiểm thử tự động. Bước 7 cần giáo viên. Mỗi bước một nhánh ngắn tách từ `origin/main`.

### Bước 1 — Bộ kiểm thử từ tệp thật (làm trước khi sửa mã)

1. Tạo `tests/fixtures/ppct/`:
   - `tin10_ppct_tiet_hk1.xlsx`, `tin10_ppct_tiet_hk2.xlsx`: tệp mẫu của tổ (không có dữ liệu cá nhân).
   - `khdh_tin{8,9,10}_rut_gon.docx`: bản rút gọn của 3 KHDH, **giữ nguyên cấu trúc ô gộp** (các dòng lệch cột ở mục 1.2, dòng Học kì, dòng Chủ đề, tiết kiểm tra), bỏ phần ký tên và tên người.
   - `khdh_tin{8,9,10}_ky_vong.json`: kết quả đúng (mã bài, các tiết PPCT, YCCĐ nguyên văn), sinh từ `ppct_import.parse_docx` rồi giáo viên rà một lần.
2. Kiểm thử đỏ trước khi sửa (để chứng minh đã tái hiện): L1, L2, L3, L4, L5, L6 và M-a, M-b, M-c.
3. Kiểm thử chạy trên **tệp KHDH thật** chỉ chạy trên máy khi thư mục Drive có mặt, CI bỏ qua.
4. Xác minh M-f trên bản Pages đang chạy.

Xong khi: mọi lỗi ở mục 1 có một kiểm thử đỏ tương ứng.

### Bước 2 — Một bộ đọc PPCT dùng chung

Thêm `public/ppct-parser.js` (UMD, chạy được ở trình duyệt và Node):

- **Đọc Word trực tiếp từ `word/document.xml`** (qua bộ giải nén đã có trong `table-file-helper.js`), không qua mammoth HTML:
  - xử lý `w:vMerge` (ô gộp dọc: lấy giá trị ô phía trên) và `w:gridSpan` (ô gộp ngang) để mọi dòng có đủ số cột như dòng tiêu đề;
  - giữ ranh giới đoạn `w:p`: **mỗi đoạn là một YCCĐ**, bỏ gạch đầu dòng, giữ nguyên dấu câu.
- **Đọc Excel đúng trang tính đầu tiên theo `workbook.xml`**, bỏ qua trang `DM_*` và `Huong_Dan`. Có nhiều trang thì cho giáo viên chọn.
- **Nhận diện loại tệp trước khi đọc**, dựa vào dòng tiêu đề:

| Loại | Dấu hiệu | Cách dùng |
| :--- | :--- | :--- |
| KHDH Phụ lục 1 (Word) | `Tuần, Bài học, Số tiết, PPCT, Yêu cầu cần đạt` (+ bảng `STT, Tên bài dạy` cho chuyên đề) | Nguồn đầy đủ: bài, tiết, YCCĐ, NLS |
| PPCT 7 cột của ứng dụng (Excel/CSV) | `Tuần, Bài học, Số tiết, PPCT, YCCĐ, NLS, Ghi chú` | Nguồn đầy đủ |
| Tiết theo PPCT của tổ / phần mềm quản lý | `Tiết theo PPCT, Tên bài dạy, Thứ tự, Học kỳ` | **Chỉ đối chiếu tiết** (Bước 4) |
| JSON, Markdown | Như hiện nay | Nguồn đầy đủ |

- **Một hàm `rowsToLessons(rows, kind)` duy nhất** thay cho 5 bộ đọc. Quy tắc mã bài:
  - "Bài 8a. …", "CĐ1 - Bài 1. …", "Chủ đề 1 - Bài 1. …" → `B8a`, `B1` (mã lấy từ số bài, không lấy theo thứ tự dòng);
  - tiền tố "CĐn -" / "Chủ đề n" là **chủ đề** (ghi vào `topic`), không phải chuyên đề;
  - chỉ là **chuyên đề lựa chọn** khi nằm trong bảng chuyên đề của Phụ lục 1 hoặc tên bắt đầu bằng "Chuyên đề n:" (sửa L6 ở cả `normalizePpctSection`, `normalize_section` Python và `firebase-bridge.js`);
  - "Kiểm tra giữa học kì n" → `KTGKn`, "Kiểm tra (cuối) học kì n" → `KTCKn`, "Ôn tập" → `OT_HKn`, học kì lấy từ cột Học kỳ hoặc dòng "Học kì …";
  - các dòng "(tt)", "(tiết 2)" của cùng bài gộp vào một bài, mỗi dòng là một lần dạy (`occurrences`).
- Dấu câu và chữ "kí/ký", "hoạ/họa" **không đổi** khi lưu. Chuẩn hóa chỉ dùng để so sánh: thêm `core.outcomeKey()` bỏ dấu câu cuối, gộp khoảng trắng, NFC. `resolveOutcome`, `syncOutcomeIds` và Python dùng chung khóa này.
- `ppct_import.py` giữ lại cho bản máy chủ nhưng phải cho cùng kết quả: kiểm thử so sánh JS và Python trên cùng bộ tệp mẫu.
- Xóa 4 bộ đọc cũ trong `app.js`, `firebase-bridge.js`, `table-file-helper.js` sau khi kiểm thử xanh.

Xong khi: 3 KHDH rút gọn và 3 KHDH thật cho đúng kết quả kỳ vọng trên cả trình duyệt và Python (Tin 10: 70 tiết, đủ KTGK1/KTCK1/KTGK2/KTCK2, YCCĐ nguyên văn có dấu chấm).

### Bước 3 — Nhập là hợp nhất có xem trước

Thay `/api/ppct/apply-import` "xóa rồi ghi" bằng **so sánh từng bài theo mã bài**:

1. Màn hình xem trước chia nhóm: bài mới · bài đổi tên · YCCĐ thêm · YCCĐ đổi chữ · YCCĐ bỏ · tiết thay đổi · bài không còn trong tệp.
2. YCCĐ đổi chữ: ghép với YCCĐ cũ theo `outcomeKey`, rồi theo độ giống. Giống cao thì **giữ mã cũ**, chỉ cập nhật chữ. Không chắc thì hỏi giáo viên "đây là YCCĐ cũ nào, hay YCCĐ mới".
3. **Chặn** việc bỏ một YCCĐ hoặc một bài đang có câu hỏi hoặc ma trận trỏ tới. Màn hình hiện số câu, số ma trận bị ảnh hưởng. Giáo viên phải chọn: giữ YCCĐ cũ, chuyển câu sang YCCĐ khác, hoặc xác nhận bỏ.
4. Tệp không có YCCĐ (loại "Tiết theo PPCT") **không bao giờ** xóa hay thay YCCĐ đang có.
5. Trước khi ghi, lưu bản PPCT cũ của khối vào lịch sử; có nút **"Hoàn tác lần nhập vừa rồi"**.
6. Nhập lại cùng một tệp KHDH lần hai: không có thay đổi nào (kiểm thử bắt buộc).

### Bước 4 — Tệp "Tiết theo PPCT" của tổ: đối chiếu và xuất

1. **Đối chiếu:** đọc tệp tổ gửi, gộp các tiết cùng bài, so với PPCT đang có: tiết nào khác bài, tiết nào thiếu, tên bài nào khác chữ. Không ghi gì vào PPCT nếu giáo viên không chọn.
2. **Xuất:** thêm nút "Tải tệp nhập tiết PPCT" sinh đúng mẫu của tổ từ PPCT đang có (một dòng một tiết; cột `STT | Tên khối | Tên môn học | Tiết theo PPCT | Tên bài dạy | Thứ tự | Học kỳ`; các trang `DM_Khoi`, `DM_MonHoc`, `Huong_Dan`; cột "Tiết theo PPCT" và "Tên bài dạy" định dạng văn bản; bỏ khoảng trắng thừa; tên bài không quá 200 kí tự theo trang `Huong_Dan`). Giáo viên không phải gõ lại 70 dòng cho mỗi khối.

### Bước 5 — Kiểm tra PPCT sau nhập (chặn lưu khi sai)

Chạy sau mỗi lần nhập, lưu hay sửa bài, hiện ngay trên màn hình PPCT:

- tổng số tiết bằng tổng trong KHDH đã ký (Tin 8, 9: 35; Tin 10: 70 + chuyên đề), tiết đánh số liên tục, không trùng;
- đủ 4 tiết kiểm tra định kỳ, đúng tuần trong kế hoạch KTĐG của tổ (tuần 10, 16, 26, 31 cho Khối 8, 9, 10);
- mỗi bài cốt lõi có ít nhất một YCCĐ; YCCĐ không chứa mã năng lực số (mẫu như `3.1.NC1a`, `10.C2.1`) và không trùng tên bài;
- mọi câu hỏi trong ngân hàng của khối đều tìm thấy bài và YCCĐ của mình (báo số câu "mồ côi").

Sửa lịch mặc định ở `assessment-plan-model.js` theo kế hoạch KTĐG của tổ (L7), và thêm "phạm vi YCCĐ" cho từng đợt kiểm tra định kỳ lấy từ kế hoạch KTĐG (dùng ở Bước 6).

### Bước 6 — Nhập ma trận của giáo viên khác: bước "Ghép bài và YCCĐ" bắt buộc

Áp dụng cho mọi đường nhập ma trận (Word, Excel, Markdown, JSON). Word trên Pages dùng bộ đọc bảng Word ở Bước 2 (sửa M-f).

1. **Ghép bài:** lấy mã từ số bài trong tên ("Bài 8", "CĐ1 - Bài 1", "Chủ đề 1 - Bài 1"), rồi so tên với PPCT. Không tìm được bài thì báo đỏ, giáo viên chọn bài. Bỏ việc đánh mã tuần tự (M-b).
2. **Ghép YCCĐ từng dòng**, ba mức:

| Mức | Điều kiện | Ứng dụng làm gì |
| :--- | :--- | :--- |
| Khớp | Trùng `outcomeKey` với một YCCĐ của bài trong PPCT | Tự gán mã YCCĐ, đánh dấu xanh |
| Gần khớp | Độ giống từ ngưỡng trở lên **và** hơn hẳn YCCĐ thứ hai | Gợi ý sẵn, giáo viên bấm xác nhận |
| Không khớp | Còn lại | Giáo viên chọn: một hoặc **nhiều** YCCĐ của bài (giáo viên khác hay gộp 2 YCCĐ thành 1 dòng), "mọi YCCĐ của bài", hoặc "YCCĐ ngoài KHDH" |

   - Bỏ `ppct_outcome_index: 0` cứng (M-a) và bỏ "luôn lấy điểm cao nhất" ở Python (M-c). Ngưỡng đặt chung trong `core` và có kiểm thử.
   - Dòng "YCCĐ ngoài KHDH" vẫn được lưu và in đúng chữ gốc, nhưng ô đó báo **"chưa có nguồn câu"** ngay ở bước nhập.
   - Chữ YCCĐ gốc của ma trận lưu ở `source_text`, mã KHDH lưu ở `ppct_outcome_ids`. Bảng đặc tả và Word xuất ra dùng chữ gốc (giữ nguyên ma trận gốc theo `rules/`).
3. **Đối chiếu phạm vi với kế hoạch KTĐG của tổ:** ma trận GK1 Khối 10 so với phạm vi YCCĐ của "Giữa Học kì I" (Bước 5). Báo YCCĐ ngoài phạm vi và YCCĐ trong phạm vi chưa có ô. Chỉ cảnh báo, không sửa ma trận gốc.
4. **Báo sẵn sàng tạo đề ngay khi nhập:** với từng ô, hiện số câu cần và số câu đủ điều kiện trong ngân hàng, dùng `core.cellEligibility` của kế hoạch ổn định luồng ra đề (Bước 2 ở đó). Giáo viên thấy ô thiếu câu vì YCCĐ ngay lúc nhập, không đợi tới lúc tạo đề.
5. Ma trận đã khóa từ trước: dùng "Đối soát YCCĐ" và "Tạo phiên bản mới" (Bước 3 kế hoạch ổn định luồng ra đề), dùng chung màn hình ghép ở mục 2.

Kiểm thử bắt buộc: một ma trận Khối 10 mẫu có đủ 3 mức ghép, có dòng gộp 2 YCCĐ, có tên bài dạng "CĐ1 - Bài 1"; ô "Hiểu" phải trỏ đúng YCCĐ của mức Hiểu, không trỏ YCCĐ số 1.

### Bước 7 — Nghiệm thu bằng thao tác giáo viên (điểm dừng)

Trên bản thử, giáo viên tự làm, có người ghi lại:

| # | Thao tác | Khối 8 | Khối 9 | Khối 10 |
| :--- | :--- | :--- | :--- | :--- |
| 1 | Nhập KHDH Word trên GitHub Pages: đủ tiết, đủ 4 tiết kiểm tra, YCCĐ nguyên văn | | | |
| 2 | Nhập lại cùng tệp: "Không có thay đổi" | | | |
| 3 | Nhập tệp "Tiết theo PPCT" của tổ: chỉ hiện đối chiếu, không mất YCCĐ | | | |
| 4 | Tải tệp nhập tiết PPCT từ ứng dụng, mở bằng Excel đúng mẫu tổ | | | |
| 5 | Màn hình PPCT: 0 câu hỏi mồ côi | | | |
| 6 | Nhập ma trận của giáo viên khác, ghép xong YCCĐ, không còn dòng chưa xác nhận | | | |
| 7 | Bảng sẵn sàng tạo đề khớp kết quả khi tạo đề thật | | | |

Ghi biên bản vào `acceptance/2026-12-0x-nghiem-thu-nhap-ppct-ma-tran/BIEN_BAN.md`. Chỉ phát hành lên `main` khi giáo viên xác nhận.

## 4. Thứ tự và phụ thuộc

Bước 0 của kế hoạch ổn định luồng ra đề → **Bước 1 → Bước 2 → Bước 3** → (Bước 4, Bước 5 song song) → **Bước 6** (cần Bước 2 của kế hoạch ổn định luồng ra đề cho mục 6.4) → Bước 7.

Bước 2 và Bước 3 là phần lớn và rủi ro nhất: một tác nhân làm liền mạch, tác nhân khác chỉ rà soát.

## 5. Cần giáo viên làm hoặc chốt

1. **Kế hoạch KTĐG mới của tổ:** bản `.doc` gửi ngày 01/12/2026 khác bản ngày 28/10/2026 đang lưu ở phần **kiểm tra thường xuyên** (tuần và hình thức) của Khối 6–12. Phần định kỳ của Khối 8, 9, 10 không đổi. Nếu đây là bản chính thức, lưu vào `02_Ke_hoach_giao_duc_KHDH/03_Ke_hoach_kiem_tra_danh_gia_dinh_ky/` và chuyển bản 28/10 vào `99_Luu_tru_Archived/`.
2. Đồng ý **chữ YCCĐ in ra giữ theo ma trận gốc, liên kết ngân hàng bằng mã YCCĐ của KHDH** (nguyên tắc 4).
3. Gửi 1–2 ma trận Khối 10 của giáo viên khác (Word hoặc Excel) để làm tệp mẫu cho Bước 6.
4. Rà tệp kết quả kỳ vọng `khdh_tin{8,9,10}_ky_vong.json` ở Bước 1 (một lần).
5. Tham gia Bước 7.

## Trạng thái (01/12/2026, cuối ngày)

Đã làm Bước 1–6 (commit `0eacaab`, `4a42873`, `b6749b5` và commit cuối ngày). Còn Bước 7: giáo viên nghiệm thu trên dữ liệu thật. Python (`ppct_import.py`, `matrices/import_docx.py`) giữ nguyên vì đã đóng băng; bản Pages là bản chính.
