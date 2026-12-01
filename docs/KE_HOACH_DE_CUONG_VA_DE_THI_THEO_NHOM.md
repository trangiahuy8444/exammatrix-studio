# Kế hoạch lại luồng đề cương và đề thi: gom nhóm câu, bốc ngẫu nhiên, đề có đúng 90% từ đề cương (01/12/2026)

## 1. Giáo viên muốn gì

1. **Từ một ma trận** tạo được **đề cương** và **nhiều đề thi**.
2. **Đề cương do giáo viên định lượng:**
   - nhập **tổng số câu tối đa** của đề cương;
   - chỉnh **số câu của từng bài, từng mức độ, từng dạng**. Ví dụ: ma trận có Bài 1 · 2 câu Nhận biết, đề cương cho Bài 1 · 5 câu Nhận biết.
3. **Đề thi không lấy 100% từ đề cương.** Học sinh học thuộc đề cương được **tối đa 9 điểm**. **1 điểm còn lại** là câu ngoài đề cương, đánh giá năng lực.
4. **Ngân hàng có chức năng gom nhóm câu.** Ví dụ nhóm "Bài 1 · Nhận biết · Trắc nghiệm" có 10 câu. Khi lập đề cương, giáo viên chọn nhóm và đặt "bốc ngẫu nhiên 2 câu". **Không ràng buộc quá chặt vào YCCĐ.**

## 2. Hiện trạng (Pages, `static-api.js`)

Đã có một phần:
- `/api/revisions/propose` nhận `counts` theo ô (bài | dạng | mức độ), `type_counts` theo dạng hoặc `total`; mặc định ceil(1,5 × số câu ma trận); bốc theo `seed`.
- `/api/exams/generate-set` tạo 1–6 đề, báo `outside_per_exam` (số câu ngoài đề cương mỗi đề).
- Đối chiếu đề cương (`static-exam-engine.js`): ngưỡng mặc định 90%, chế độ `similarity_mode: 'exact'` (đúng bằng ngưỡng).

Thiếu hoặc vướng:
- **Không có "nhóm câu"** như một đối tượng giáo viên nhìn thấy và chọn được. "Ô" chỉ tồn tại bên trong lúc đề xuất đề cương.
- Hai đường tạo bộ đề (`flexible` và chặt) mỗi đường một cách chọn câu, một cách đếm đề cương.
- Tỉ lệ 90% đang **đếm theo số câu** (tối thiểu ceil(0,9 × n)). Giáo viên muốn **giới hạn theo điểm** (tối đa 9 điểm từ đề cương). Hai cách đếm cho kết quả khác nhau (mục 4.4).
- Không có kiểm tra "ngân hàng còn đủ câu **ngoài** đề cương" cho phần 1 điểm năng lực. Đề cương lấy hết câu của một ô thì phần ngoài đề cương không có câu để bốc.
- Bộ chọn chặt bám YCCĐ từng câu, nên với ngân hàng có nhiều câu cùng bài, cùng mức độ nhưng YCCĐ khác, đề cương và đề hay báo thiếu.

## 3. Mô hình mới

```
Ngân hàng ──gom──▶ Nhóm câu (Bài × Mức độ × Dạng [× YCCĐ nếu cần])
                        │
Ma trận (khóa) ─────────┤  mỗi ô ma trận ↔ một nhóm
                        ▼
                  Đề cương = với mỗi nhóm, bốc ngẫu nhiên k câu (k do giáo viên đặt, k ≥ số câu ma trận cần)
                        │
                        ▼
                  Bộ đề (1–6 đề) = mỗi ô: phần "học thuộc" bốc từ câu của nhóm CÓ trong đề cương
                                          phần "năng lực" (tổng 1 điểm) bốc từ câu của nhóm KHÔNG có trong đề cương
```

### 3.1. Nhóm câu

- **Khóa nhóm mặc định:** khối · môn · bài · mức độ · dạng. Đây đúng là "ô" của ma trận 2D (`outcome_mode: 'any'`), nên một ô ma trận luôn tìm được đúng một nhóm.
- **Tách theo YCCĐ là tùy chọn:** giáo viên bật "Tách theo YCCĐ" cho một bài khi ma trận của bài đó ghi YCCĐ cụ thể từng câu (thường là ma trận nhận từ giáo viên khác ở Khối 8, 10). Mặc định tắt.
- **Chỉ câu đã duyệt** được bốc vào đề cương và đề chính thức (bất biến B1). Màn hình nhóm vẫn hiện số câu nháp, chờ duyệt để giáo viên biết.
- **Nhóm do giáo viên tự tạo:** ngoài nhóm tự động, giáo viên có thể kéo chọn câu thành nhóm riêng (ví dụ "Bài 17 · câu tính toán biến"), đặt tên, dùng như nhóm tự động. Nhóm riêng phải cùng bài, mức độ và dạng; khác thì ứng dụng báo và không cho gắn vào ô ma trận.
- Nhóm được **tính từ ngân hàng mỗi lần mở** (giống bản đồ tri thức), chỉ lưu nhóm do giáo viên tự tạo (danh sách mã câu + tên). Không có dữ liệu trùng lặp phải đồng bộ.
- Màn hình Ngân hàng có thêm chế độ xem **"Theo nhóm"**: bảng Bài × Mức độ × Dạng, mỗi ô ghi số câu đã duyệt / tổng, bấm vào ô thì lọc đúng các câu đó.

### 3.2. Lập đề cương từ ma trận

Bảng lập đề cương, mỗi dòng là một nhóm ứng với một ô ma trận:

| Bài | Mức độ | Dạng | Ma trận cần | Câu trong nhóm (đã duyệt) | **Đề cương lấy** | Còn lại ngoài đề cương |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Bài 1 | Biết | TN | 2 | 10 | **5** (giáo viên sửa) | 5 |

- Ô "Đề cương lấy" sửa trực tiếp. Gợi ý ban đầu: ceil(1,5 × "Ma trận cần"), không vượt số câu đã duyệt.
- Ô **"Tổng số câu tối đa"** ở đầu bảng: khi giáo viên nhập, ứng dụng chia theo tỉ lệ số câu ma trận (phần dư lớn nhất), giáo viên sửa tiếp từng dòng. Tổng các dòng không được vượt số tối đa.
- Có nút sửa nhanh theo **bài** (áp cho mọi mức độ, dạng của bài) và theo **dạng**.
- Cột **"Còn lại ngoài đề cương"** báo đỏ khi bằng 0 ở những nhóm sẽ phải lấy câu năng lực (mục 3.3). Khi đó giáo viên giảm "Đề cương lấy" hoặc soạn thêm câu.
- "Bốc ngẫu nhiên" dùng `seed` hiển thị được. Nút "Bốc lại" đổi `seed`. Giáo viên xem trước danh sách câu, bỏ hoặc thay từng câu trước khi lưu.
- Đề cương lưu thành bản chụp (như hiện nay), có ghi số câu đặt cho từng nhóm (`coverage_counts`) để lần sau mở lại đúng.

### 3.3. Tạo nhiều đề từ ma trận + đề cương

1. Giáo viên chọn số đề (1–6) và mức đề cương: **mặc định "9 điểm học thuộc + 1 điểm năng lực"**.
2. Ứng dụng chọn **ô nào chứa phần 1 điểm năng lực**, theo thứ tự ưu tiên:
   - ô Vận dụng (cao) trước, rồi Hiểu, rồi Biết; tự luận trước, rồi Đúng/Sai, Trả lời ngắn, Trắc nghiệm;
   - tổng điểm các câu được chọn **đúng 1,0 điểm**, và nhóm của câu đó còn câu ngoài đề cương.
   Giáo viên xem và đổi được ô năng lực trước khi tạo đề.
3. Với từng đề, từng ô:
   - câu "học thuộc" bốc từ câu của nhóm **có trong đề cương**;
   - câu "năng lực" bốc từ câu của nhóm **không có trong đề cương**, ưu tiên câu khớp YCCĐ của ô (nếu ô có YCCĐ), không bắt buộc.
4. Các đề trong bộ bốc với `seed` khác nhau, hạn chế dùng chung câu; có dùng chung thì báo (như hiện nay).
5. Không bao giờ nới **bài, mức độ, dạng** của ô để bù câu (bất biến của dự án). Thiếu câu thì báo đúng nhóm, đúng số câu thiếu, nút mở nhóm đó ở Ngân hàng.

### 3.4. YCCĐ "không quá gò bó"

| Loại ma trận | Ô ma trận | Cách bốc | Kiểm định |
| :--- | :--- | :--- | :--- |
| Ma trận 2D tự thiết kế (Khối 9, KTTX) | Bài × Mức độ × Dạng, "mọi YCCĐ của bài" | Bốc trong nhóm, không xét YCCĐ | Như hiện nay |
| Ma trận nhận từ giáo viên khác, ghi YCCĐ từng câu (Khối 8, 10) | Có YCCĐ | Ưu tiên câu đúng YCCĐ; hết câu đúng YCCĐ thì lấy câu cùng nhóm | **Cảnh báo** "câu lệch YCCĐ" kèm ô, giáo viên xác nhận từng câu; không tự cho qua |

Lý do giữ cảnh báo ở hàng thứ hai: `rules/01_phan_cong_va_bien_soan_de.md` yêu cầu đề Khối 8, 10 **bám sát 100% ma trận** và giữ nguyên bảng đặc tả gốc (YCCĐ, số câu, số điểm). Bốc câu lệch YCCĐ mà không báo sẽ làm đề lệch bảng đặc tả. Giáo viên quyết định từng câu; ứng dụng không quyết thay.

## 4. Các bước

Phụ thuộc: làm sau **Bước 2 của `KE_HOACH_ON_DINH_LUONG_RA_DE.md`** (hàm lọc câu duy nhất `core.cellEligibility`) và **Bước 2–3 của `KE_HOACH_SUA_NHAP_PPCT_VA_GHEP_YCCD.md`** (mã bài, mã YCCĐ ổn định). Nhóm câu dựa vào đúng mã bài; mã bài sai thì nhóm sai.

### Bước 1 — Nhóm câu trong lõi

- `core.questionGroups(bank, opts)` → danh sách nhóm `{key, grade, subject, lesson_code, level, kind, outcome_id?, approved_ids, other_ids}`; `opts.splitByOutcome` theo bài.
- `core.groupForCell(cell, groups)`: một ô ma trận → một nhóm (dùng `cellEligibility` để lọc câu dùng được).
- Nhóm tự tạo lưu ở `bank.question_groups` (tên, mã câu, người tạo, thời điểm), có kiểm tra cùng bài, mức độ, dạng.
- Kiểm thử: mọi câu đã duyệt thuộc đúng một nhóm tự động; số câu nhóm khớp `cellEligibility` cho cùng ô.

### Bước 2 — Màn hình "Ngân hàng · Theo nhóm"

Bảng Bài × Mức độ × Dạng, bấm ô để lọc câu, tạo nhóm riêng từ các câu đang chọn. Dùng lại khung báo thiếu câu của kế hoạch ổn định luồng ra đề (Bước 4 ở đó).

### Bước 3 — Lập đề cương theo nhóm

- Một đường duy nhất `/api/revisions/propose` + `/api/revisions/save` nhận `group_counts` {khóa nhóm: k} và `max_total`.
- Bảng lập đề cương như mục 3.2, có xem trước, bốc lại, thay từng câu.
- Bỏ phần chọn câu riêng trong nhánh `flexible` của `/api/exams/generate-set`; nhánh đó gọi lại đường này khi chưa có đề cương.
- Kiểm thử: Bài 1 · Biết · TN ma trận 2, đề cương 5 → đề cương có đúng 5 câu của nhóm, đều đã duyệt, không trùng lời dẫn; tổng không vượt `max_total`.

### Bước 4 — Bộ đề "9 điểm học thuộc + 1 điểm năng lực"

- Thêm thiết lập `revision_points_cap` (mặc định 9,0) và `ability_points` (mặc định 1,0) cho bộ đề; bỏ hai đường tạo bộ đề, giữ một.
- Chọn ô năng lực như mục 3.3, kiểm tra trước khi tạo: mỗi ô năng lực còn đủ câu ngoài đề cương cho **mọi đề** trong bộ.
- Kiểm định đề (`verifyExam` + kho luật) báo hai con số riêng: **điểm từ đề cương** và **số câu từ đề cương**, kèm kết luận theo cách đếm giáo viên chốt ở mục 6.1.
- Kiểm thử: đề Khối 9 (10 điểm) tạo từ ma trận + đề cương có đúng 9,0 điểm từ đề cương, 1,0 điểm ngoài đề cương; 3 đề trong bộ đều đạt; nhóm năng lực hết câu ngoài đề cương thì báo trước khi tạo, không tạo đề thiếu.

### Bước 5 — Nghiệm thu bằng thao tác giáo viên (điểm dừng)

| # | Thao tác | Khối 9 | Khối 10 |
| :--- | :--- | :--- | :--- |
| 1 | Mở Ngân hàng · Theo nhóm, số câu từng ô đúng | | |
| 2 | Từ ma trận đã khóa, lập đề cương: đặt tổng tối đa, sửa Bài 1 · Biết từ 2 lên 5 | | |
| 3 | Bốc lại, thay 1 câu, lưu đề cương | | |
| 4 | Tạo bộ 3 đề: mỗi đề 9 điểm từ đề cương, 1 điểm ngoài | | |
| 5 | Ma trận có YCCĐ cụ thể (Khối 10): câu lệch YCCĐ được báo, giáo viên xác nhận | | |
| 6 | Tải Word đề cương (không có phần 1 điểm năng lực), đề, ma trận đúng quy chuẩn | | |

Ghi biên bản vào `acceptance/2026-12-0x-nghiem-thu-de-cuong-theo-nhom/BIEN_BAN.md`.

## 5. Thứ tự chung của ba kế hoạch

1. `KE_HOACH_ON_DINH_LUONG_RA_DE.md` Bước 0 (dọn nền mã), Bước 1 (tái hiện dữ liệu thật).
2. `KE_HOACH_SUA_NHAP_PPCT_VA_GHEP_YCCD.md` Bước 1–3 (bộ đọc PPCT chung, nhập hợp nhất).
3. `KE_HOACH_ON_DINH_LUONG_RA_DE.md` Bước 2 (hàm lọc câu duy nhất).
4. Song song: `KE_HOACH_SUA_NHAP_PPCT_VA_GHEP_YCCD.md` Bước 4–6 và kế hoạch này Bước 1–3.
5. Kế hoạch này Bước 4 (bộ đề 9 + 1).
6. Nghiệm thu chung một buổi: luồng PPCT → ma trận → đề cương → bộ đề trên Khối 9 và Khối 10.

## 6. Cần giáo viên chốt

### 6.1. Đếm 90% theo điểm hay theo số câu

Quy tắc trường (`rules/01_phan_cong_va_bien_soan_de.md`) ghi "90% đề thi phải được lấy từ hoặc bám sát bộ câu hỏi trong Đề cương ôn tập", không nói đếm theo câu hay theo điểm. Ứng dụng đang đếm **theo số câu, tối thiểu 90%**. Giáo viên muốn **đúng 9 điểm từ đề cương**.

Hai cách có thể vênh nhau. Ví dụ đề 31 câu (28 câu trắc nghiệm 0,25 điểm + 3 câu tự luận):
- phần năng lực là **4 câu trắc nghiệm** (1 điểm): đúng 9 điểm, nhưng chỉ 27/31 câu = 87% số câu từ đề cương, **không đạt** nếu đếm theo câu;
- phần năng lực là **1 câu tự luận 1 điểm**: đúng 9 điểm và 30/31 câu = 96,8%, **đạt cả hai cách**.

Đề xuất: **đếm theo điểm (đúng 9,0 điểm từ đề cương)**, đồng thời ứng dụng ưu tiên đặt phần năng lực vào câu có điểm lớn (tự luận, Đúng/Sai) để số câu từ đề cương vẫn ≥ 90%. Cần giáo viên (và tổ, nếu đây là quy định chung) xác nhận cách đếm trước khi làm Bước 4.

### 6.2. Các điểm khác

1. Phần năng lực **đúng 1,0 điểm** cho mọi đề, hay cho phép giáo viên đổi (ví dụ 1,5 điểm)?
2. Với ma trận Khối 8, 10 ghi YCCĐ từng câu: đồng ý cách ở mục 3.4 (ưu tiên đúng YCCĐ, câu lệch YCCĐ phải được giáo viên xác nhận)?
3. Đề cương in cho học sinh có ghi đáp án hay không (theo `rules/05_de_cuong_on_tap.md` hiện hành)? Kế hoạch này không đổi phần in.

## Trạng thái (01/12/2026, cuối ngày)

- Giáo viên chốt mục 6.1: **đếm theo điểm**, phần năng lực cố định 1 điểm, câu lệch YCCĐ ở Khối 8/10 phải được báo để xác nhận.
- Đã làm: Bước 1 (`core.questionGroups`), Bước 2 (khung "Nhóm câu" ở Ngân hàng, chỉ xem và lọc), Bước 4 (chế độ 9 + 1 ở cả bộ chọn chặt và linh hoạt, kho luật `R-DIEM-DE-CUONG`). Bước 3 dùng bảng số câu theo ô đã có sẵn ở màn hình Đề cương (tổng tối đa, chia theo bài, bốc ngẫu nhiên).
- Nhóm câu do giáo viên tự gom: đã làm (lưu `bank.question_groups` trong tài liệu PPCT của khối, bốc theo nhóm khi lập đề cương).
- Chưa làm: Bước 5 nghiệm thu.
