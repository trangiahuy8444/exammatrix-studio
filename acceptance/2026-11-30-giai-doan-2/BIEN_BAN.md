# Kiểm thử Giai đoạn 2 · Cầu nối ExamMatrix và AHS-LMS

Ngày kiểm thử 30/11/2026. Bản cục bộ dùng đề tự soạn, tài khoản giả lập và Firebase Emulator. Kết quả phát hành thật ghi ở cuối biên bản.

| Hạng mục | Kết quả |
| --- | --- |
| ExamMatrix trên Chrome | Giáo viên tải gói của mã đề đã khóa, nhập lại tệp điểm và mở xem điểm của đúng mã câu sau khi tải lại dữ liệu. |
| AHS-LMS trên Chrome và Firebase Emulator | Nạp hai mã, kiểm tra trạng thái tắt ban đầu, bật mã, gán gói cho lớp và tạo lượt bằng tài khoản học sinh giả lập. Máy chủ cấp đúng một mã, giữ 12 phút từ đề. Nộp bài đủ bốn dạng, chấm tự luận trong vai giáo viên và tải được điểm từng câu. |
| Trao đổi hai chiều | Hai mã có chung câu nguồn và thứ tự khác nhau. Hệ số Đúng/Sai riêng cho 1,2/3 điểm ở câu mẫu. Tổng điểm mẫu được làm tròn thành 7,5. Nhập lại cùng tệp giữ một bản kết quả và giữ nguyên dấu khóa của đề. |
| Phân quyền | Firestore Emulator kiểm tra mã đề chỉ dùng cho đúng lớp, thời lượng theo mã, giới hạn đọc đề theo lượt, kho có đáp án dành cho giáo viên và quyền đọc bài nộp ExamMatrix theo UID. |
| Dữ liệu trao đổi | Tệp kết quả kiểm chứng chỉ chứa mã LMS, mã đề và điểm từng câu. Cả hai ứng dụng đối chiếu mã câu và phiên bản trước khi lưu. |

- ExamMatrix đạt 250 bài Node. Mô phỏng 9 môn đạt 274/274 bước. Django đạt 112/112 và migration sạch. Python đạt 457 bài và bỏ qua 1 bài tự động hóa Microsoft Word.
- AHS-LMS đạt 245 bài Node, bỏ qua 3 bài cần dữ liệu riêng. Vitest đạt 243/243. Lint, build production và kiểm tra chống lọt mã đề trong bản build đều đạt. Firestore Emulator đạt 26/26.

[Hướng dẫn mở ca và nhận điểm](../../docs/CAU_NOI_AHS_LMS.md)


## Phát hành thật ngày 30/11/2026

- ExamMatrix `6b281c6` đã phát hành. Đã đối chiếu trang chính, mã cầu nối, mã ứng dụng và cẩm nang PDF. [GitHub Actions](https://github.com/trangiahuy8444/exammatrix-studio/actions/runs/46374387244)
- AHS-LMS `25b61d0` đã phát hành trên nền `aba12a4` của GitHub. Cả ba trang và bốn tệp JavaScript đã đối chiếu khớp với gói phát hành. Ca giả lập chạy lại trên đúng mã này. Bộ Firestore Rules đạt 43/43 bài.
  [GitHub Actions](https://github.com/trangiahuy8444/AHS-LMS/actions/runs/46374386509)
- Rules project `ahs-lms` đang dùng ruleset `d1798db0-ae31-4f08-973e-50506db770f8`. SHA-256 đối chiếu đúng tệp phát hành là `7ea736cfad6da40db915a3be41fd4c44c062973f5a0cd1c4c8c4b781f2639f66`. Ruleset liền trước là `8c8628e8-3632-4f09-88d4-99d895254edd`.
