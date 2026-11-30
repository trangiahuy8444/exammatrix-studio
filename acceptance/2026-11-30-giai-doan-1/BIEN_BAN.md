# Kiểm thử Giai đoạn 1 của ExamMatrix Studio

Ngày kiểm tra 30/11/2026. Phạm vi là bản Pages trong mã nguồn cục bộ, với tài khoản và dữ liệu tự soạn. Trạng thái chờ giáo viên xác nhận.

| Nội dung | Đã kiểm tra |
| --- | --- |
| Sức khỏe ngân hàng | Đổi kỳ cập nhật ma trận và các ô thiếu. Nút Duyệt câu mở đúng khối, bài, mức độ, dạng câu và YCCĐ. Nút Soạn câu điền sẵn các trường tương ứng. |
| Hướng dẫn | Chrome mở Hộp Hướng dẫn, tải được ảnh và tệp PDF từ ứng dụng. [Cẩm nang PDF](../../public/assets/huong-dan/huong-dan-exammatrix.pdf) có 11 trang A4, gồm quy trình tạo đề đầu tiên và ảnh minh họa từ 10 màn hình. |
| Làm quen lần đầu | Chrome với Firebase giả lập xác nhận thiết lập cấp học, môn và khối, nạp PPCT mẫu cho khối được hỗ trợ, điều hướng qua bốn bước, lưu đề nháp hai câu từ ma trận minh họa và mở lại hướng dẫn từ menu tài khoản. |
| Sao lưu | Chrome tải được một gói ZIP. JSON chứa cả câu và hồ sơ ngoài môn/khối đang chọn. Đã kiểm tra cấu trúc Office Open XML của bảng XLSX. Kiểm thử riêng xác nhận còn khôi phục được bản sao lưu chỉ chứa kế hoạch KTĐG. |

- Node đạt 243/243 bài kiểm thử. Mô phỏng 9 môn đạt 274/274 bước, có đối chiếu bảng sức khỏe và gói sao lưu trên từng môn.
- Django đạt 112/112 bài kiểm thử. Kiểm tra migration không phát hiện thay đổi.
- Python đạt 457 bài, bỏ qua 1 bài chạy tự động hóa PDF bằng Microsoft Word.
- Đã xem ảnh render PDF, trích văn bản và kiểm đủ 11 trang. Gói sao lưu ZIP và bảng XLSX cũng qua kiểm tra cấu trúc tệp.

Lời nhắc sao lưu hiện ở các màn hình Ma trận, Đề cương và Tạo đề khi tài khoản đã tải xong dữ liệu và chưa sao lưu trên trình duyệt trong 7 ngày. Nếu gói ZIP vượt giới hạn 32 MiB của bộ xuất hiện tại, mục **Chỉ tải JSON** vẫn xuất dữ liệu để khôi phục.

Sau khi giáo viên xác nhận Giai đoạn 1, cần chốt loại bài dùng để thử cầu nối AHS-LMS theo [kế hoạch nâng cấp](../../docs/KE_HOACH_NANG_CAP_THEO_NGAN_HANG_DE_360.md).
