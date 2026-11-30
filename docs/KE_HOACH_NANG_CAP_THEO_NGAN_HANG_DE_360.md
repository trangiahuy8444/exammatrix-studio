# Kế hoạch nâng cấp ExamMatrix Studio — học từ "Ngân hàng đề 360" (30/11/2026)

Giáo viên cho phép khảo sát `kiemtra.truong360.vn` (Ngân hàng đề 360, thuộc nền tảng Trường 360) để lập kế hoạch nâng cấp.

**Phạm vi khảo sát:** chỉ các trang công khai: trang đăng nhập, trang đăng ký, trang vào học của học sinh của `kiemtra.truong360.vn`; trang chủ, "Dạy – học", "Hướng dẫn", "Bảng giá" của `truong360.vn`. Không tạo tài khoản, không vào phần bên trong ứng dụng, không đọc mã nguồn của họ. Mọi nhận xét về cách họ làm là suy ra từ mô tả công khai, cần kiểm lại nếu sau này có tài khoản dùng thử.

**Nguyên tắc khi học hỏi:** học cách tổ chức quy trình và tính năng, không sao chép giao diện, câu chữ, nhãn hiệu hay dữ liệu của họ. ExamMatrix giữ nhận diện Á Châu và các quy chuẩn riêng của trường (`../AGENTS.md`, `../rules/`).

## 1. Họ có gì

Mô tả công khai trình bày một bài kiểm tra đi qua sáu bước:

1. **Soạn câu:** gắn với bài, YCCĐ, mức độ; đủ bốn dạng câu theo CV 7991; AI soạn nháp; nhập từ Excel.
2. **Tổ duyệt:** câu đạt vào ngân hàng chung của trường; câu tốt có thể đưa ra một kho công cộng cho giáo viên các trường dùng, chấm sao, góp ý.
3. **Ra đề:** dựng ma trận từ mẫu của tổ, rút nhiều mã đề. Đề định kì qua ba bước người: đồng nghiệp phản biện → tổ thẩm định → ban giám hiệu phê duyệt; xuất hồ sơ đề kèm biên bản.
4. **Kiểm tra:** học sinh quét QR, làm trên điện thoại, mỗi em một đề; hoặc làm trên giấy bằng phiếu tô ô.
5. **Chấm:** trắc nghiệm chấm ngay; phiếu tô ô quét bằng camera; tự luận giáo viên chấm trên hệ thống.
6. **Theo dõi:** kết quả từng lớp, nhóm học sinh cần hỗ trợ, báo cáo tổ; câu hỏi trình chiếu để củng cố trên lớp.

Những điểm đáng chú ý khác:

- **Vai trò:** giáo viên, tổ trưởng/tổ phó, ban giám hiệu, quản trị trường, học sinh, phụ huynh. Hai cách dùng: không gian cá nhân dùng ngay, hoặc xin vào trường (người có thẩm quyền duyệt). Tài khoản cá nhân mang câu hỏi, ma trận, bộ đề theo khi vào trường.
- **Học sinh không cần email:** mã trường + mã học sinh + PIN 6 số, in trên phiếu có QR; quên PIN thì giáo viên đặt lại. Mất mạng hay tải lại trang không đổi đề; tự nộp khi hết giờ.
- **Đáp án không rời máy chủ**; dữ liệu học sinh ở mức tối thiểu.
- **Sức khỏe ngân hàng theo từng ô ma trận**; sổ câu sai riêng từng học sinh, tự giao bài luyện lại; điểm luyện và điểm kiểm tra tách riêng.
- **Hướng dẫn kèm ảnh chụp màn hình đánh số**, có bản PDF gửi Zalo, không cần tập huấn.
- **Đăng ký chọn cấp học và môn dạy**; nhiều môn có sẵn chương trình (Tin học, Công nghệ, KHTN 6–9, Công nghệ 10–12, Tiếng Anh).
- **Luôn có đường lùi:** mọi bảng xuất Excel, mọi báo cáo xuất Word đúng thể thức; tải bản sao lưu bất cứ lúc nào.
- Thu phí theo trường/tổ; thanh toán VietQR. (Ngoài phạm vi của ExamMatrix.)

## 2. So sánh với ExamMatrix Studio hiện tại

| Mảng | Ngân hàng đề 360 (theo mô tả công khai) | ExamMatrix Studio (30/11/2026) | Khoảng trống |
| :--- | :--- | :--- | :--- |
| Ngân hàng câu theo YCCĐ, mức độ, 4 dạng | Có | Có, thêm mã YCCĐ cố định, đồ thị tri thức | Không |
| Ma trận, đặc tả theo CV 7991 | Có, từ mẫu của tổ | Có, ma trận 2D, trích đặc tả từ đề, Word khổ ngang đúng quy chuẩn trường | Thiếu "mẫu ma trận của tổ" dùng chung |
| Đề cương và tỉ lệ 90% | Không thấy nêu | Có, đối chiếu theo dạng câu, tối thiểu 90% | ExamMatrix mạnh hơn |
| Kiểm định có giải thích, căn cứ pháp lý | Không thấy nêu | Có, kho luật + giải thích + nút sửa | ExamMatrix mạnh hơn |
| Trộn mã đề | Có | Có (1 → 2–6 mã, hộp thoại tùy chỉnh) | Không |
| Duyệt câu | Tổ duyệt vào ngân hàng chung | Mỗi giáo viên tự duyệt câu của mình | **Thiếu duyệt theo tổ** |
| Phản biện → thẩm định → phê duyệt đề, biên bản | Có | Chỉ trạng thái nháp → chờ duyệt → khóa → phát hành, một người | **Thiếu quy trình nhiều người và biên bản** |
| Vai trò, không gian trường/tổ | Có | Không gian riêng từng giáo viên (Firestore theo UID) | **Thiếu không gian tổ** |
| Làm bài trực tuyến, mỗi em một đề, chấm trên máy chủ | Có | Không có trong ExamMatrix; **đã có ở AHS-LMS** (cùng workspace) | **Thiếu cầu nối ExamMatrix ↔ AHS-LMS** |
| Phiếu tô ô, quét bằng camera | Có | Không | Tùy chọn |
| Phân tích kết quả, nhóm cần hỗ trợ, sổ câu sai | Có | Không | **Thiếu vòng phản hồi kết quả → ngân hàng** |
| Sức khỏe ngân hàng theo ô ma trận | Có | Có rải rác (số câu sẵn có trong ô 2D, "Ô ma trận và câu đã duyệt" ở Bản đồ tri thức, báo thiếu câu) | Chưa gom thành một bảng dễ nhìn |
| Hướng dẫn kèm ảnh, PDF | Có | Hộp "Hướng dẫn" theo màn hình, chỉ chữ | **Thiếu ảnh và bản PDF** |
| Đăng ký theo cấp học, môn | Có | Chọn môn sau khi đăng nhập; mẫu PPCT chủ yếu Tin học | Thiếu bước làm quen cho giáo viên mới |
| Học sinh đăng nhập bằng mã + PIN | Có | Không áp dụng (ExamMatrix chỉ dành cho giáo viên) | Thuộc AHS-LMS |
| Kho câu công cộng liên trường | Có | Không | Tùy chọn, cần quy chế |

**Kết luận:** về soạn đề đúng quy chuẩn (ma trận, đặc tả, đề cương 90%, kiểm định có căn cứ, Word đúng mẫu) ExamMatrix đã ngang hoặc hơn. Khoảng trống lớn nằm ở ba chỗ:

1. **Làm việc theo tổ:** duyệt câu chung, quy trình phản biện–thẩm định–phê duyệt kèm biên bản.
2. **Khép vòng kiểm tra:** đưa đề sang nơi học sinh làm bài (AHS-LMS), nhận kết quả về.
3. **Dùng kết quả để cải thiện ngân hàng:** độ khó thực tế, câu cần sửa, học sinh cần hỗ trợ.

## 3. Không nên làm theo

- **Không xây lại phòng thi trực tuyến trong ExamMatrix.** AHS-LMS đã có phòng thi, chống gian lận, mở khóa từ xa, chấm trên máy chủ, bảng điểm đúng quy chuẩn (`../.agents/rules/02_kien_truc_ahs_lms.md`). Làm thêm một bản nữa sẽ lặp lại đúng vấn đề "nhiều nơi giữ cùng logic" đã ghi trong bộ nhớ dự án.
- **Không làm phần thu phí, nhiều trường, thanh toán.** ExamMatrix là công cụ của giáo viên và tổ ở một trường.
- **Không đưa đáp án hay dữ liệu học sinh vào trình duyệt học sinh.** Bản Pages hiện chạy toàn bộ trong trình duyệt giáo viên; phần nào chạm tới học sinh phải đi qua AHS-LMS (chấm trên máy chủ).
- **Không làm kho công cộng liên trường** khi chưa có quy chế bản quyền câu hỏi và người duyệt.

## 4. Kế hoạch theo giai đoạn

Thứ tự: mỗi giai đoạn dùng được ngay khi xong; giai đoạn sau không bắt buộc phải làm. Mỗi giai đoạn kết thúc bằng kiểm thử (Node, mô phỏng 9 môn, Django, Python), xem trên trình duyệt và **giáo viên xác nhận** trước khi sang giai đoạn tiếp theo.

### Giai đoạn 1 — Hoàn thiện cho một giáo viên (ít rủi ro, làm ngay)

| Việc | Nội dung | Tệp chính | Xong khi |
| :--- | :--- | :--- | :--- |
| 1.1 Bảng "Sức khỏe ngân hàng" | Gom ở trang Tổng quan: với ma trận của kỳ đang chọn, mỗi ô (bài × mức độ × dạng) cần bao nhiêu câu, có bao nhiêu câu đã duyệt, bao nhiêu chờ duyệt; ô thiếu dẫn tới màn hình Duyệt hoặc Soạn câu đúng bộ lọc. Dùng `KG.matrixCells` và `core.reviewFiltersForCell` đã có. | `app.js` (renderOverview), `knowledge-graph.js`, `core.js` | Ô thiếu bấm vào ra đúng danh sách câu cần làm |
| 1.2 Quy trình phản biện – thẩm định – phê duyệt (một máy) | Thêm vào hồ sơ đề định kì ba mục ký nhận: người phản biện, tổ thẩm định, ban giám hiệu phê duyệt (họ tên, ngày, ý kiến, kết luận). Giáo viên nhập thay khi làm việc trên giấy. Đề chỉ khóa khi đủ ba mục và kho luật đạt. | `static-exam-workflow.js`, `static-api.js`, `app.js`, `knowledge-rules.js` (luật mới, căn cứ: quy định của trường về thẩm định đề — cần giáo viên cung cấp văn bản) | Thiếu một mục thì không khóa được đề, có giải thích |
| 1.3 Biên bản trong hồ sơ đề | Xuất "Biên bản thẩm định đề kiểm tra" (Word, đúng thể thức văn bản) từ ba mục ở 1.2; đưa vào gói tải hồ sơ đề. | `static-exam-export.js`, `static-download.js` | Mở bằng Word đúng thể thức; mẫu biên bản do giáo viên duyệt |
| 1.4 Hướng dẫn kèm ảnh và bản PDF | Mỗi màn hình chính có các bước đánh số kèm ảnh chụp (dữ liệu mẫu, không có dữ liệu thật), mở từ hộp "Hướng dẫn"; xuất một tệp PDF gửi Zalo. | `core.js` (SCREEN_GUIDES), `public/assets/huong-dan/`, tài liệu trong `docs/` | Giáo viên mới làm được một đề từ đầu chỉ bằng hướng dẫn |
| 1.5 Làm quen cho giáo viên mới | Lần đầu đăng nhập: chọn cấp học, môn, khối dạy; nạp PPCT mẫu nếu có; dẫn qua bốn bước (PPCT → câu hỏi → ma trận → đề). | `app.js`, `firebase-bridge.js` (hồ sơ) | Tài khoản trống tới được đề nháp đầu tiên không cần hỏi ai |

### Giai đoạn 2 — Không gian tổ chuyên môn (thay đổi lớn về dữ liệu và bảo mật)

**Điều kiện trước:** giáo viên chốt (a) tổ nào dùng thử, (b) ai là tổ trưởng/tổ phó, (c) câu hỏi cá nhân có chuyển vào tổ không và theo cách nào.

| Việc | Nội dung | Xong khi |
| :--- | :--- | :--- |
| 2.1 Mô hình dữ liệu tổ | Firestore thêm nhánh `teams/{teamId}`: thành viên và vai trò, ngân hàng câu đã duyệt của tổ, mẫu ma trận của tổ, đề định kì của tổ. Không gian cá nhân (`workspaces/{uid}`) giữ nguyên. | Một giáo viên thấy cả hai không gian, chuyển qua lại được |
| 2.2 Quy tắc bảo mật | Viết lại `firestore.rules`: thành viên đọc dữ liệu tổ; chỉ tổ trưởng/tổ phó duyệt câu và mẫu ma trận; người ngoài tổ không đọc được. Kiểm thử bằng bộ giả lập Firestore và kiểm tra bảo mật trước khi triển khai. | Kiểm thử quy tắc đạt mọi ca vai trò |
| 2.3 Gửi câu cho tổ duyệt | Giáo viên gửi câu từ không gian cá nhân; tổ trưởng duyệt/trả lại kèm góp ý; câu đạt vào ngân hàng tổ (giữ tác giả). | Một câu đi được từ soạn → tổ duyệt → dùng trong đề của tổ |
| 2.4 Mẫu ma trận của tổ | Tổ trưởng khóa mẫu ma trận cho từng kỳ; giáo viên dựng đề từ mẫu (tương ứng quy tắc khối 8/10 dùng ma trận do giáo viên khác cung cấp, `rules/01`). | Đề định kì của tổ luôn theo mẫu đã khóa |
| 2.5 Phê duyệt đề nhiều người | Mục 1.2 chuyển thành thao tác thật của từng vai trò (phản biện, thẩm định, phê duyệt), có nhật ký ai làm gì, lúc nào. | Biên bản lấy đúng người và thời điểm thật |

**Rủi ro:** đây là lần đầu dữ liệu của nhiều người dùng chung; cần sao lưu trước, chạy thử với một tổ, có đường lùi về không gian cá nhân.

### Giai đoạn 3 — Nối ExamMatrix với AHS-LMS (khép vòng kiểm tra)

**Điều kiện trước:** đọc kiến trúc AHS-LMS (`../AHS-LMS/`, `../.agents/rules/02_kien_truc_ahs_lms.md`), thống nhất định dạng trao đổi; giáo viên chốt dùng cho bài nào (ôn tập, thường xuyên, định kì).

| Việc | Nội dung | Xong khi |
| :--- | :--- | :--- |
| 3.1 Định dạng trao đổi | Một tệp JSON chung cho đề đã khóa: câu hỏi, mã đề, điểm từng câu, mã câu ExamMatrix; đáp án tách riêng, chỉ phía máy chủ AHS-LMS đọc. | Hai bên đọc/ghi cùng một tệp mẫu, có kiểm thử |
| 3.2 Gửi đề sang AHS-LMS | Từ đề đã khóa: nút "Gửi sang AHS-LMS" (hoặc tải tệp để nhập). Mỗi học sinh nhận một mã đề đã trộn (dùng trộn mã đề sẵn có). | Một đề ExamMatrix mở được thành ca thi trên AHS-LMS |
| 3.3 Nhận kết quả về | Nhập kết quả từ AHS-LMS (từng học sinh × từng câu: đúng/sai, điểm, thời gian) theo mã câu ExamMatrix. Chỉ lưu mã học sinh, không lưu họ tên/email trong ExamMatrix nếu không cần. | Kết quả một ca thi hiện đúng theo câu trong ExamMatrix |

**Căn cứ phải tra trước khi làm:** TT 22/2021/TT-BGDĐT (hình thức kiểm tra định kì, kiểm tra trên máy tính — chưa trích khi chưa đối chiếu bản gốc); Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15 và NĐ 356/2025/NĐ-CP (dữ liệu học sinh: tối thiểu, mục đích rõ, ai được xem).

### Giai đoạn 4 — Dùng kết quả để cải thiện ngân hàng

| Việc | Nội dung | Xong khi |
| :--- | :--- | :--- |
| 4.1 Phân tích câu hỏi | Từ kết quả nhập ở 3.3: tỉ lệ làm đúng (độ khó thực tế), độ phân biệt nhóm cao/thấp, phương án nhiễu không ai chọn. So với mức độ giáo viên gán (Biết/Hiểu/Vận dụng). | Mỗi câu có chỉ số thực tế và cảnh báo khi lệch mức độ |
| 4.2 Đưa vào đồ thị tri thức | Thuộc tính độ khó thực tế trên nút câu hỏi; gợi ý ra đề ưu tiên câu đã kiểm chứng; câu có chỉ số xấu chuyển "cần sửa". Đây là mục "độ khó thực tế" đã đề xuất trong đánh giá hệ cơ sở tri thức. | Gợi ý ra đề dùng được chỉ số thực tế |
| 4.3 Báo cáo lớp và tổ | Theo YCCĐ: lớp đạt/chưa đạt; nhóm học sinh cần hỗ trợ theo YCCĐ; báo cáo tổ xuất Word. | Báo cáo một kỳ kiểm tra theo YCCĐ, xuất Word đúng thể thức |
| 4.4 Luyện lại theo câu sai | Từ câu sai của từng học sinh, dựng bộ câu luyện cùng YCCĐ, gửi sang AHS-LMS ở chế độ ôn tập; điểm luyện không cộng vào điểm kiểm tra. | Một học sinh nhận đúng bộ câu luyện theo chỗ yếu |

### Giai đoạn 5 — Tùy chọn, làm khi có nhu cầu thật

- **Phiếu tô ô in kèm đề và quét bằng camera** (cho lớp không có thiết bị). Cần thử độ chính xác trên điện thoại phổ biến trước khi dùng cho điểm thật.
- **Câu hỏi trình chiếu trên lớp** từ ngân hàng (củng cố, không tính điểm).
- **Kho câu dùng chung giữa các trường:** chỉ làm khi có quy chế bản quyền, người duyệt, cách gỡ câu.

## 5. Quyết định cần giáo viên chốt

1. Thứ tự ưu tiên: đề xuất **Giai đoạn 1 trước**, rồi **Giai đoạn 3** (vì AHS-LMS đã có sẵn), rồi Giai đoạn 2 và 4.
2. Mẫu biên bản thẩm định đề và quy định của trường về phản biện/thẩm định/phê duyệt đề (để làm 1.2, 1.3 đúng căn cứ).
3. AHS-LMS và ExamMatrix: giữ hai ứng dụng riêng nối bằng tệp trao đổi (đề xuất), hay gộp làm một.
4. Phạm vi dữ liệu học sinh ExamMatrix được giữ (chỉ mã học sinh, hay cả họ tên lớp).
5. Có cần mở cho giáo viên ngoài trường dùng không (ảnh hưởng tới đăng ký, vai trò, chi phí Firebase).
