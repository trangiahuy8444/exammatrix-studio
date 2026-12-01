# Đối soát hai bản sao lưu ExamMatrix ngày 01/12/2026

Hai tệp cho cùng ma trận và cùng kết quả đối soát. Bản JSON đã làm sạch nằm ngoài repo. Số liệu nền dùng `b858dd7` cộng chẩn đoán `6cd302e`.

## Kết luận

- Khối 9, ma trận `MX-ec26c8ae-9deb-488c-83cc-3a09ae6cd420`, khóa hợp lệ. Bộ chọn thỏa 30/31 vị trí theo từng ô. Ô B6 · MC · Biết cần 1 câu ở `TIN9-B6-YC2`. Mã lưu và chỉ số 1 cùng trỏ vào `TIN9-B6-YC2`. Cả 10 câu đã duyệt cùng B6, dạng và mức độ tra theo chữ đều thuộc `TIN9-B6-YC1`. Ô thiếu thật theo yêu cầu đang lưu, trước bước kiểm cấu trúc và bỏ trùng. Dữ liệu chưa chứng minh giáo viên định dùng YC1 hay YC2.
- Mã 10 câu bị loại ở ô B6 vì lệch YCCĐ: `Q-IMPORT-1795764094600-136`, `Q-IMPORT-1795764094600-137`, `Q-IMPORT-1795764094600-138`, `Q-IMPORT-1795764094600-139`, `Q-IMPORT-1795764094600-140`, `Q-IMPORT-1795764094600-141`, `Q-IMPORT-1795764094600-142`, `Q-IMPORT-1795764094600-143`, `Q-IMPORT-1795764094600-144`, `Q-IMPORT-1795764094600-145`.
- Khối 10, ma trận nháp `MX-9d735d61-aa49-44ab-9768-6660a35fec02`, còn mã lỗi `elective_in_periodic`. Có 25 vị trí tính điểm thuộc 21 ô với 14 mã bài bị suy ra theo tiền tố `CD`. 21/21 ô dùng PPCT mang nhãn “Chủ đề” và thiếu trường `section`. Mẫu `CDn_Bm` là mã Chủ đề/Bài trong hồ sơ này; bộ đoán nhầm thành Chuyên đề. Bước 6 xử lý phân loại, cần đối chiếu PPCT gốc trước khi đổi dữ liệu.
- Các mã bị báo ở khối 10: `CD1_B1`, `CD1_B2`, `CD1_B3`, `CD2_B1`, `CD2_B2`, `CD2_B3`, `CD3_B1`, `CD4_B1`, `CD4_B2`, `CD4_B3`, `CD4_B4`, `CD5_B1`, `CD5_B2`, `CD5_B3`.

## Số liệu nền theo 9 chỗ

Cột Chọn và Kiểm định là kiểm tra một câu cho ô, còn Kiểm định chỉ chạy trên đề đã tạo trong ứng dụng. Cột báo thiếu là số ứng viên được tính để báo thiếu. Các cột 2D, Bảng 2, Đề cương và Linh hoạt cũ là số liệu mô phỏng theo bộ lọc đang chạy lúc đối soát. Nhóm linh hoạt ghi riêng để thấy tiêu chí cũ đã nới.

### Khối 9

| Bài | Dạng | Mức | Mã YCCĐ | Cần | 2D | Bảng 2 | Sức khỏe | Đề cương | So ô | Chọn | Báo thiếu | Linh hoạt cũ | Kiểm định |
|---|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
 | B1 | MC | Biết | TIN9-B1-YC3 | 1 | 10 | 10 | 2 | 10 | 2 | 2 | 2 | 10 | 2 |
 | B1 | MC | Biết | TIN9-B1-YC1 | 1 | 10 | 10 | 4 | 10 | 4 | 4 | 4 | 10 | 4 |
 | B1 | MC | Hiểu | TIN9-B1-YC3 | 1 | 10 | 10 | 3 | 10 | 3 | 3 | 3 | 10 | 3 |
 | B1 | MC | Hiểu | TIN9-B1-YC1 | 1 | 10 | 10 | 5 | 10 | 5 | 5 | 5 | 10 | 5 |
 | B2 | MC | Biết | TIN9-B2-YC1 | 1 | 10 | 10 | 5 | 10 | 5 | 5 | 5 | 10 | 5 |
 | B2 | MC | Biết | TIN9-B2-YC2 | 1 | 10 | 10 | 5 | 10 | 5 | 5 | 5 | 10 | 5 |
 | B2 | MC | Hiểu | TIN9-B2-YC1 | 2 | 10 | 10 | 4 | 10 | 4 | 4 | 4 | 10 | 4 |
 | B3 | MC | Biết | TIN9-B3-YC1 | 2 | 10 | 10 | 6 | 10 | 6 | 6 | 6 | 10 | 6 |
 | B3 | MC | Biết | TIN9-B3-YC2 | 2 | 10 | 10 | 4 | 10 | 4 | 4 | 4 | 10 | 4 |
 | B3 | MC | Hiểu | TIN9-B3-YC1 | 3 | 10 | 10 | 4 | 10 | 4 | 4 | 4 | 10 | 4 |
 | B3 | MC | Hiểu | TIN9-B3-YC2 | 1 | 10 | 10 | 6 | 10 | 6 | 6 | 6 | 10 | 6 |
 | B4 | MC | Biết | TIN9-B4-YC1 | 2 | 10 | 10 | 3 | 10 | 3 | 3 | 3 | 10 | 3 |
 | B4 | MC | Hiểu | TIN9-B4-YC1 | 2 | 10 | 10 | 5 | 10 | 5 | 5 | 5 | 10 | 5 |
 | B5 | MC | Biết | TIN9-B5-YC1 | 2 | 10 | 10 | 10 | 10 | 10 | 10 | 10 | 10 | 10 |
 | B6 | MC | Biết | TIN9-B6-YC2 | 1 | 10 | 10 | 0 | 10 | 0 | 0 | 0 | 10 | 0 |
 | B7 | MC | Biết | TIN9-B7-YC1 | 2 | 10 | 10 | 9 | 10 | 9 | 9 | 9 | 10 | 9 |
 | B7 | MC | Hiểu | TIN9-B7-YC2 | 1 | 10 | 10 | 3 | 10 | 3 | 3 | 3 | 10 | 3 |
 | B8 | MC | Biết | TIN9-B8-YC2 | 1 | 10 | 10 | 7 | 10 | 7 | 7 | 7 | 10 | 7 |
 | B8 | MC | Hiểu | TIN9-B8-YC2 | 1 | 10 | 10 | 4 | 10 | 4 | 4 | 4 | 10 | 4 |
 | B3 | ES | Vận dụng | TIN9-B3-YC2 | 1 | 7 | 7 | 2 | 7 | 2 | 2 | 2 | 7 | 2 |
 | B4 | ES | Vận dụng | TIN9-B4-YC3 | 1 | 7 | 7 | 3 | 7 | 3 | 3 | 3 | 7 | 3 |
 | B8 | ES | Vận dụng | TIN9-B8-YC2 | 1 | 7 | 7 | 2 | 7 | 2 | 2 | 2 | 7 | 2 |

### Khối 10

| Bài | Dạng | Mức | Mã YCCĐ | Cần | 2D | Bảng 2 | Sức khỏe | Đề cương | So ô | Chọn | Báo thiếu | Linh hoạt cũ | Kiểm định |
|---|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
 | CD1_B1 | MC | Biết | TIN10-CD1_B1-YC1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
 | CD1_B1 | MC | Hiểu | TIN10-CD1_B1-YC1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
 | CD1_B2 | MC | Hiểu | TIN10-CD1_B2-YC1 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
 | CD2_B2 | MC | Biết | TIN10-CD2_B2-YC1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
 | CD2_B2 | MC | Hiểu | TIN10-CD2_B2-YC1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
 | CD4_B1 | MC | Biết | TIN10-CD4_B1-YC1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
 | CD4_B2 | MC | Biết | TIN10-CD4_B2-YC1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
 | CD4_B3 | MC | Hiểu | TIN10-CD4_B3-YC1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
 | CD4_B4 | MC | Biết | TIN10-CD4_B4-YC1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
 | CD5_B1 | MC | Biết | TIN10-CD5_B1-YC1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
 | CD5_B1 | MC | Hiểu | TIN10-CD5_B1-YC1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
 | CD5_B2 | MC | Biết | TIN10-CD5_B2-YC1 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
 | CD5_B2 | MC | Hiểu | TIN10-CD5_B2-YC1 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
 | CD5_B3 | MC | Biết | TIN10-CD5_B3-YC1 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
 | CD5_B3 | MC | Hiểu | TIN10-CD5_B3-YC1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
 | CD2_B1 | YN | Biết | TIN10-CD2_B1-YC1 | 1 | 0 | 0 | — | 0 | 0 | 0 | — | 0 | 0 |
 | CD3_B1 | YN | Biết | TIN10-CD3_B1-YC1 | 1 | 0 | 0 | — | 0 | 0 | 0 | — | 0 | 0 |
 | CD4_B2 | YN | Biết | TIN10-CD4_B2-YC1 | 1 | 0 | 0 | — | 0 | 0 | 0 | — | 0 | 0 |
 | CD1_B3 | ES | Vận dụng | TIN10-CD1_B3-YC1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
 | CD2_B3 | ES | Vận dụng | TIN10-CD2_B3-YC1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
 | CD5_B3 | ES | Vận dụng | TIN10-CD5_B3-YC1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

Dùng `node scripts/doi_soat_o_ma_tran.cjs <JSON đã làm sạch> <mã ma trận>` để xem đầy đủ lý do gắn với từng mã câu. Dấu “—” chỉ ô không ghép được với kết quả nguồn tương ứng.

## Đối soát lại sau Bước 2

- Cả hai bản sao lưu vẫn cho cùng kết quả. Khối 9 có 22/22 ô cho cùng số ứng viên ở cả 9 chỗ theo chế độ chính thức. Riêng B6 cần 1 vị trí, cả 9 chỗ cùng báo 0 và bộ lọc linh hoạt trả về 10 câu của YC1 khi cho phép nới YCCĐ. Không có yêu cầu hay câu hỏi nào được đổi trong dữ liệu.
- Khối 10 có 18/21 ô đối chiếu đủ 9 chỗ, với số ứng viên trùng nhau. Ba dòng Đúng/Sai không có bản ghi tương ứng ở bảng Sức khỏe và Báo thiếu để đối chiếu theo từng dòng. Bộ kiểm tra khóa vẫn báo `elective_in_periodic`. Kết quả khóa của khối 10 chưa đạt.
