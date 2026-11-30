# Kế hoạch nâng cấp ExamMatrix Studio — học từ "Ngân hàng đề 360" (30/11/2026, sửa lần 1)

Giáo viên cho phép khảo sát `kiemtra.truong360.vn` (Ngân hàng đề 360, thuộc nền tảng Trường 360) để lập kế hoạch nâng cấp.

**Quyết định của giáo viên (30/11/2026):** ExamMatrix Studio là công cụ **giáo viên dùng cá nhân**. Chỉ có **một vai trò: giáo viên**. Không làm vai trò tổ trưởng, ban giám hiệu, quản trị trường, phụ huynh, học sinh; không làm không gian tổ hay quy trình duyệt nhiều người. Mọi tính năng dưới đây do chính giáo viên thao tác trên dữ liệu của mình.

**Phạm vi khảo sát:** chỉ các trang công khai: trang đăng nhập, trang đăng ký, trang vào học của học sinh của `kiemtra.truong360.vn`; trang chủ, "Dạy – học", "Hướng dẫn", "Bảng giá" của `truong360.vn`. Không tạo tài khoản, không vào phần bên trong ứng dụng, không đọc mã nguồn của họ. Nhận xét về cách họ làm là suy ra từ mô tả công khai.

**Nguyên tắc khi học hỏi:** học cách tổ chức quy trình và tính năng, không sao chép giao diện, câu chữ, nhãn hiệu hay dữ liệu của họ. ExamMatrix giữ nhận diện Á Châu và quy chuẩn riêng của trường (`../AGENTS.md`, `../rules/`).

## 1. Họ có gì

Mô tả công khai trình bày một bài kiểm tra đi qua sáu bước: soạn câu (gắn bài, YCCĐ, mức độ, đủ bốn dạng câu theo CV 7991, AI soạn nháp, nhập Excel) → tổ duyệt → ra đề từ ma trận mẫu, nhiều mã đề, phản biện – thẩm định – phê duyệt, hồ sơ kèm biên bản → học sinh làm bài trên điện thoại (QR, mỗi em một đề) hoặc trên giấy (phiếu tô ô) → chấm (trắc nghiệm chấm ngay, phiếu tô ô quét camera, tự luận giáo viên chấm) → theo dõi (kết quả từng lớp, nhóm cần hỗ trợ, câu hỏi trình chiếu).

Các điểm khác: sức khỏe ngân hàng theo từng ô ma trận; sổ câu sai và luyện lại theo chỗ yếu, điểm luyện tách khỏi điểm kiểm tra; hướng dẫn kèm ảnh chụp màn hình đánh số và bản PDF gửi Zalo; đăng ký chọn cấp học và môn dạy; mọi bảng xuất Excel, mọi báo cáo xuất Word; tải bản sao lưu bất cứ lúc nào; đáp án không rời máy chủ.

Các phần dành cho tổ, ban giám hiệu, quản trị trường, học sinh, phụ huynh và thu phí **không áp dụng** cho ExamMatrix (quyết định của giáo viên ở trên).

## 2. So sánh với ExamMatrix Studio hiện tại (chỉ phần giáo viên cá nhân)

| Mảng | Ngân hàng đề 360 | ExamMatrix Studio (30/11/2026) | Khoảng trống |
| :--- | :--- | :--- | :--- |
| Ngân hàng câu theo YCCĐ, mức độ, 4 dạng | Có | Có, thêm mã YCCĐ cố định, đồ thị tri thức | Không |
| Ma trận, đặc tả theo CV 7991 | Có | Có, ma trận 2D, trích đặc tả từ đề, Word khổ ngang đúng quy chuẩn trường | Không |
| Đề cương và tỉ lệ 90% | Không thấy nêu | Có, đối chiếu theo dạng câu, tối thiểu 90% | ExamMatrix mạnh hơn |
| Kiểm định có giải thích, căn cứ | Không thấy nêu | Có, kho luật + giải thích + nút sửa | ExamMatrix mạnh hơn |
| Trộn mã đề | Có | Có | Không |
| Sức khỏe ngân hàng theo ô ma trận | Có, một bảng | Có rải rác (ô 2D, Bản đồ tri thức, báo thiếu câu) | Chưa gom thành một bảng dễ nhìn |
| Đưa đề tới nơi học sinh làm bài, nhận kết quả | Có (trong cùng hệ thống) | Có xuất tệp LMS; **AHS-LMS có sẵn trong workspace** nhưng chưa nối hai chiều | **Thiếu cầu nối ExamMatrix ↔ AHS-LMS do giáo viên thao tác** |
| Chấm phiếu tô ô bằng camera | Có | Không | Tùy chọn |
| Phân tích kết quả, nhóm cần hỗ trợ, luyện lại | Có | Không | **Thiếu vòng phản hồi kết quả → ngân hàng** |
| Hướng dẫn kèm ảnh, PDF | Có | Hộp "Hướng dẫn" theo màn hình, chỉ chữ | **Thiếu ảnh và bản PDF** |
| Làm quen cho giáo viên mới (chọn cấp, môn) | Có | Chọn môn sau khi đăng nhập | Thiếu các bước làm quen |
| Câu hỏi trình chiếu trên lớp | Có | Không | Tùy chọn |

**Kết luận:** phần soạn đề đúng quy chuẩn của ExamMatrix đã ngang hoặc hơn. Khoảng trống cho một giáo viên dùng cá nhân nằm ở: (1) gom thông tin "còn thiếu câu ở đâu" cho dễ thấy; (2) khép vòng kiểm tra với AHS-LMS; (3) dùng kết quả kiểm tra để cải thiện ngân hàng; (4) hướng dẫn và làm quen.

## 3. Không làm

- **Không có vai trò nào khác ngoài giáo viên:** không tổ trưởng, ban giám hiệu, quản trị, học sinh, phụ huynh; không không gian tổ, không duyệt nhiều người, không biên bản thẩm định nhiều chữ ký trong ứng dụng.
- **Không xây phòng thi trực tuyến trong ExamMatrix:** học sinh làm bài ở AHS-LMS (đã có phòng thi, chống gian lận, chấm trên máy chủ, bảng điểm — `../.agents/rules/02_kien_truc_ahs_lms.md`). ExamMatrix chỉ gửi đề đi và nhận kết quả về, do giáo viên bấm.
- **Không làm thu phí, nhiều trường, kho câu công cộng liên trường.**
- **Không đưa đáp án ra ngoài:** tệp gửi sang AHS-LMS tách phần đáp án; dữ liệu học sinh nhận về ở mức tối thiểu (mã học sinh, kết quả từng câu).

## 4. Kế hoạch theo giai đoạn

Mỗi giai đoạn dùng được ngay khi xong. Mỗi giai đoạn kết thúc bằng kiểm thử (Node, mô phỏng 9 môn, Django, Python), xem trên trình duyệt và **giáo viên xác nhận** trước khi sang giai đoạn tiếp theo.

### Giai đoạn 1 — Dễ thấy, dễ dùng (ít rủi ro, làm ngay)

| Việc | Nội dung | Tệp chính | Xong khi |
| :--- | :--- | :--- | :--- |
| 1.1 Bảng "Sức khỏe ngân hàng" | Ở trang Tổng quan: với ma trận của kỳ đang chọn, mỗi ô (bài × mức độ × dạng) cần bao nhiêu câu, có bao nhiêu câu đã duyệt, bao nhiêu chưa duyệt; ô thiếu dẫn tới màn hình Duyệt hoặc Soạn câu đúng bộ lọc. Dùng `KG.matrixCells`, `core.reviewFiltersForCell` đã có. | `app.js` (renderOverview), `knowledge-graph.js`, `core.js` | Bấm ô thiếu ra đúng danh sách câu cần làm |
| 1.2 Hướng dẫn kèm ảnh và bản PDF | Mỗi màn hình chính có các bước đánh số kèm ảnh chụp (dữ liệu mẫu), mở từ hộp "Hướng dẫn"; một tệp PDF tổng hợp để lưu hoặc gửi Zalo. | `core.js` (SCREEN_GUIDES), `public/assets/huong-dan/`, `docs/` | Làm được một đề từ đầu chỉ bằng hướng dẫn |
| 1.3 Làm quen lần đầu | Lần đầu đăng nhập: chọn cấp học, môn, khối dạy; nạp PPCT mẫu nếu có; dẫn qua bốn bước PPCT → câu hỏi → ma trận → đề. | `app.js`, `firebase-bridge.js` (hồ sơ) | Tài khoản trống tới được đề nháp đầu tiên không cần hỏi ai |
| 1.4 Sao lưu chủ động | Nút "Tải bản sao lưu" luôn thấy được (JSON + Excel câu hỏi), nhắc sao lưu trước kỳ kiểm tra. Hiện đã có tải sao lưu ở chế độ ngoại tuyến; đưa ra chỗ dễ thấy khi đã đăng nhập. | `firebase-bridge.js`, `app.js` | Tải được bản sao lưu đầy đủ từ một nút |

### Giai đoạn 2 — Nối ExamMatrix với AHS-LMS (khép vòng kiểm tra)

**Điều kiện trước:** đọc kiến trúc AHS-LMS (`../AHS-LMS/`, `../.agents/rules/02_kien_truc_ahs_lms.md`), thống nhất định dạng trao đổi; giáo viên chốt dùng cho bài nào (ôn tập, thường xuyên, định kì).

| Việc | Nội dung | Xong khi |
| :--- | :--- | :--- |
| 2.1 Định dạng trao đổi | Một tệp JSON chung cho đề đã khóa: câu hỏi, mã đề, điểm từng câu, mã câu ExamMatrix; đáp án ở phần riêng để AHS-LMS chấm phía máy chủ. | Hai bên đọc/ghi cùng một tệp mẫu, có kiểm thử |
| 2.2 Gửi đề sang AHS-LMS | Từ đề đã khóa: nút tải tệp trao đổi (hoặc gửi thẳng nếu hai bên dùng chung tài khoản Firebase). Mỗi học sinh một mã đề đã trộn (dùng trộn mã đề sẵn có). | Một đề ExamMatrix mở được thành ca thi trên AHS-LMS |
| 2.3 Nhận kết quả về | Giáo viên nhập kết quả từ AHS-LMS (mã học sinh × câu: đúng/sai, điểm). Ghép theo mã câu ExamMatrix; không lưu họ tên, email học sinh nếu không cần. | Kết quả một ca thi hiện đúng theo câu trong ExamMatrix |

**Căn cứ phải tra trước khi làm:** TT 22/2021/TT-BGDĐT (hình thức kiểm tra định kì, kiểm tra trên máy tính — chưa trích khi chưa đối chiếu bản gốc); Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15 và NĐ 356/2025/NĐ-CP (dữ liệu học sinh: tối thiểu, đúng mục đích).

### Giai đoạn 3 — Dùng kết quả để cải thiện ngân hàng

| Việc | Nội dung | Xong khi |
| :--- | :--- | :--- |
| 3.1 Phân tích câu hỏi | Từ kết quả nhập ở 2.3: tỉ lệ làm đúng (độ khó thực tế), độ phân biệt nhóm cao/thấp, phương án nhiễu không ai chọn; so với mức độ giáo viên gán. | Mỗi câu có chỉ số thực tế, cảnh báo khi lệch mức độ |
| 3.2 Đưa vào đồ thị tri thức | Thuộc tính độ khó thực tế trên nút câu hỏi; gợi ý ra đề ưu tiên câu đã kiểm chứng; câu có chỉ số xấu chuyển "cần sửa". | Gợi ý ra đề dùng được chỉ số thực tế |
| 3.3 Báo cáo theo YCCĐ | Lớp đạt/chưa đạt theo YCCĐ; danh sách mã học sinh cần hỗ trợ theo YCCĐ; xuất Word đúng thể thức để giáo viên tự nộp. | Báo cáo một kỳ kiểm tra theo YCCĐ, xuất Word |
| 3.4 Bộ câu luyện lại | Từ câu sai, dựng bộ câu luyện cùng YCCĐ để giáo viên gửi sang AHS-LMS ở chế độ ôn tập; điểm luyện không cộng vào điểm kiểm tra. | Dựng được bộ câu luyện theo chỗ yếu của lớp hoặc từng mã học sinh |

### Giai đoạn 4 — Tùy chọn, làm khi có nhu cầu thật

- **Phiếu tô ô in kèm đề, giáo viên quét bằng camera** để chấm trắc nghiệm (cho lớp không có thiết bị). Thử độ chính xác trước khi dùng cho điểm thật.
- **Câu hỏi trình chiếu trên lớp** từ ngân hàng (củng cố, không tính điểm).

## 5. Quyết định cần giáo viên chốt

1. Thứ tự: đề xuất **Giai đoạn 1 → 2 → 3**, Giai đoạn 4 khi cần.
2. AHS-LMS và ExamMatrix: giữ hai ứng dụng riêng nối bằng tệp trao đổi (đề xuất), hay dùng chung tài khoản Firebase để gửi thẳng.
3. Dữ liệu học sinh ExamMatrix được giữ khi nhận kết quả: chỉ mã học sinh (đề xuất), hay cả họ tên, lớp.
