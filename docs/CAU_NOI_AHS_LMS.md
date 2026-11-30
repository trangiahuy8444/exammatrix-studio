# Cầu nối ExamMatrix Studio và AHS-LMS

Cầu nối dùng hai tệp JSON có phiên bản. Giáo viên xuất đề từ ExamMatrix, nạp vào kho đề riêng của AHS-LMS, mở lớp làm bài rồi đưa điểm từng câu về ExamMatrix. Bản đầu dùng luồng thi có giờ của AHS-LMS cho khối 8–10.

## Mở ca kiểm tra

1. Trong **ExamMatrix → Tạo đề kiểm tra → Đề đã lưu**, chọn đề đã khóa. Nếu dùng nhiều mã, trộn và khóa từng mã muốn đưa vào ca. Tải **Gói đề AHS-LMS** từ đề đó.
2. Vào **AHS-LMS → Cấu hình → Kho đề & phân mã → Kho mã đề chính thức** bằng tài khoản giáo viên. Mở khóa kho nếu cần rồi nạp tệp JSON. AHS-LMS cấp mã nội bộ chưa dùng cho từng mã gốc và để mã mới ở trạng thái tắt.
3. Đối chiếu cặp mã gốc và mã AHS-LMS, rồi bật các mã muốn dùng. Chọn **Gói đề ExamMatrix** và **Lớp dùng gói ExamMatrix**, sau đó bấm **Gán đề cho lớp**. Lượt mới của lớp được chọn ngẫu nhiên trong các mã đang bật của gói đã gán. Bật thi cho đúng lớp và dùng mật khẩu phòng thi theo quy trình hiện hành.
4. Nếu học sinh đã dùng hết lượt từ kỳ trước, dùng **Cấp thêm lượt làm bài** sau khi kiểm tra lượt cũ đã nộp. Cách này giữ được lịch sử bài nộp và số lượt. Kiểm thử bằng một bài minh họa trên cùng cấu hình trước khi mở cho lớp.
5. Giữ cổng quản trị kết nối để chấm phần khách quan. Với câu tự luận, giáo viên chấm từng câu theo barem của đề đã nhập.

Hoàn tất khóa các mã dự kiến trước khi nạp gói lần đầu. Gói đề chứa cả phần câu hỏi và phần đáp án riêng. Giữ tệp trong phạm vi tài khoản giáo viên. AHS-LMS cấp bản câu hỏi đã loại đáp án cho lượt thi của học sinh.

## Nhận điểm từng câu

1. Vào **AHS-LMS → Bài nộp & chấm**, chọn khối hoặc lớp, chọn đề trong mục **Kết quả gửi về ExamMatrix** và bấm **Tải kết quả về ExamMatrix**.
2. Trong **ExamMatrix → Đề đã lưu**, mở đề nguồn và chọn chức năng nhận kết quả AHS-LMS. ExamMatrix đối chiếu từng mã đề và mã câu với bản đã khóa trước khi gắn kết quả.
3. Có thể xuất lại sau khi chấm bổ sung. Phần xuất dùng lượt đã chấm đầy đủ mới nhất trong gói cho mỗi mã LMS. Nếu mã LMS bị trùng giữa các lớp trong cùng gói, đối soát mã trước khi xuất.

Tệp đi gồm đề và khóa chấm. Tệp về lưu mã LMS, mã đề, mã câu, điểm từng câu và trạng thái đủ điểm của câu. Từ Giai đoạn 3, tệp về có thể kèm tổng lượt chọn phương án theo mã đề và phân biệt ca xuất theo từng lớp. Mã LMS thuộc dữ liệu cần bảo vệ và được dùng để đối chiếu kết quả đánh giá.

## Phân tích và luyện lại sau ca

1. Sau khi nhập kết quả, mở **Kết nối AHS-LMS** và chọn ca hoặc lớp. Chọn **Kết quả theo YCCĐ** để xem số học sinh đạt và mã LMS cần hỗ trợ. Có thể đổi ngưỡng mặc định 70% trước khi bấm **Tải báo cáo YCCĐ (.docx)**.
2. Mở **Chỉ số từng câu** để xem tỷ lệ đạt tối đa, điểm tương đối và chênh lệch tỷ lệ đủ điểm giữa nhóm điểm cao và thấp trên phần còn lại của đề. Chỉ báo phân biệt cần tối thiểu 20 bài và hai nhóm điểm tách được. Thống kê lựa chọn cần dữ liệu tổng hợp, với tối thiểu 5 bài trên mỗi mã đề liên quan. Tệp cũ vẫn dùng được cho phân tích dựa trên điểm.
3. Khi có chỉ báo bất thường, đối chiếu nội dung câu rồi chọn **Đánh dấu cần sửa** nếu cần. Tùy chọn **Ưu tiên câu đã có kết quả kiểm chứng từ đề trước** trong trình tạo đề dùng kết quả làm bài của đúng phiên bản câu.
4. Chọn **Tạo bộ luyện cho nhóm** hoặc chọn mã LMS rồi bấm **Tạo bộ luyện cho mã đang chọn**. ExamMatrix dùng tối đa 20 câu đã duyệt, tối đa một câu cho mỗi YCCĐ cần hỗ trợ, tránh lặp câu đã khóa. Màn hình báo số YCCĐ có câu luyện phù hợp.
5. Trong **AHS-LMS → Cấu hình → Bộ câu luyện ExamMatrix**, nhập tệp, chọn lớp và phát hành. Gửi mã cho nhóm hoặc học sinh cần luyện. Học sinh chọn **Ôn tập**, khối và lớp rồi nhập mã. Mã cấp quyền mở bộ luyện khi lớp đang mở ôn tập. Điểm tự đối chiếu chỉ hiện trong lượt luyện. Giáo viên có thể thu hồi mã ở cùng màn hình.

## Phạm vi phát hành

Cổng AHS-LMS và Firestore Rules cần được cập nhật cùng bản phát hành vì quy tắc kiểm tra mã theo lớp, thời lượng theo mã và quyền đọc bài nộp. Trước ca thật, kiểm tra lượt mẫu trên bản đã cập nhật rồi đối chiếu điểm ở cả hai ứng dụng. [Biên bản kiểm thử cục bộ](../acceptance/2026-11-30-giai-doan-2/BIEN_BAN.md)

## Căn cứ đã đối chiếu

- Khoản 1 Điều 7 Thông tư 22/2021/TT-BGDĐT ngày 20/07/2021 quy định đánh giá định kỳ có thể thực hiện bằng bài kiểm tra trên máy tính và yêu cầu đề đánh giá bằng điểm số bám ma trận, đặc tả. [Thông tư 22/2021/TT-BGDĐT](https://vanban.chinhphu.vn/default.aspx?docid=203926&pageid=27160)
- Khoản 2–4 Điều 3 Luật 91/2025/QH15 ngày 26/06/2025 quy định xử lý dữ liệu đúng phạm vi, mục đích, bảo đảm tính chính xác và áp dụng biện pháp bảo vệ phù hợp. Nghị định 356/2025/NĐ-CP ngày 31/12/2025 hướng dẫn thi hành Luật. [Luật 91/2025/QH15](https://vanban.chinhphu.vn/?classid=1&docid=214590&orggroupid=1&pageid=27160) · [Nghị định 356/2025/NĐ-CP](https://vanban.chinhphu.vn/?docid=216387&pageid=27160&typegroupid=4)
