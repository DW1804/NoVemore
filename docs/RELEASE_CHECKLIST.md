# Nghiệm thu Phase 5

Ghi kết quả độc lập cho từng tầng. Chỉ dùng **PASS** khi có bằng chứng đúng bản và môi trường, **FAIL** khi kết quả sai, **CHƯA TEST** khi chưa chạy hoặc chưa đủ bằng chứng. Nếu thay đổi SHA hoặc cấu hình, ghi nhận deployment mới và kiểm tra lại các ca liên quan.

## 1. Local Build

- [ ] Ghi SHA và chạy `npm run build` với mã thoát 0. Đính kèm kết quả `npm test` nếu có.
- [ ] Kiểm tra diff và bản build không chứa khóa bí mật, khóa đặc quyền hay token đăng nhập. Không commit `.env`. Chỉ dùng Project URL và anon/public hoặc publishable key cùng project cho frontend.
- [ ] Ghi riêng kết quả SQL cục bộ và mô phỏng. Build thành công chưa xác nhận OAuth hay Realtime.

## 2. Vercel Preview — bắt buộc trước khi merge

- [ ] Đối chiếu repo, nhánh, SHA và môi trường Preview trên Vercel. Kiểm tra `VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY` có hiệu lực cho nhánh PR, kể cả biến riêng của nhánh ghi đè Preview chung. Biến của PR trước có thể chỉ áp dụng cho nhánh cũ.
- [ ] Ưu tiên Supabase Staging riêng. **Nếu tạm dùng chung DB với Production**, ghi rõ rủi ro trong PR, chỉ dùng tài khoản test riêng và migration tương thích ngược đã được duyệt. Không thử nghiệm phá hủy dữ liệu.
- [ ] Trên staging, kiểm tra `task_score` chạy sau cả DELETE và UPDATE OF is_completed, `score_event()` vẫn UPDATE cặp khi delta bằng 0. Áp dụng `supabase/phase5_realtime.sql` và kiểm tra publication theo [SPEC mục 3.1](SPEC.md). Migration này không tạo lại trigger tính điểm.
- [ ] Sau thay đổi biến, redeploy đúng SHA lên Preview. Thêm origin HTTPS của URL thử nghiệm vào **Authentication → URL Configuration → Redirect URLs** trên Supabase tương ứng. Xác minh Google Login không gọi `placeholder.supabase.co`, không quay về `localhost:3000` và có phiên hợp lệ trên đúng Preview.
- [ ] Điền báo cáo dưới đây và gửi Dot review độc lập. Chưa merge khi còn ca bắt buộc FAIL hoặc CHƯA TEST.

### Cách đo trên hai thiết bị

Dùng hai tài khoản test đã ghép đôi, mở checklist ở cả hai máy, giữ tab hiển thị và kết nối ổn định. Đợi lần tải định kỳ trên máy B kết thúc rồi xóa ở máy A ngay sau đó. Ghi hình cả hai máy và đối chiếu thời điểm bấm xóa với lúc mục biến mất ở B. Ghi nhận sự kiện Realtime UPDATE của đúng cặp trước lần đọc mới ở B. Che key, token và thông tin cá nhân trong bằng chứng.

Lặp lại hai chiều với từng loại việc. Ghi độ trễ từng lần và điểm trước/sau. Mỗi lần phải **< 2 giây**. Không F5, đổi focus hoặc chuyển tab. Nếu phải chờ polling 15 giây thì ghi FAIL. Nếu polling trùng lúc đo và chưa phân biệt được nguồn cập nhật, đo lại.

### Mẫu báo cáo PR

- URL Preview và SHA 7 ký tự …
- Nhánh, project Supabase, ngày giờ, hai thiết bị và trình duyệt …
- Google Login quay về URL … với phiên hợp lệ … (bỏ query và fragment)
- Người kiểm tra và liên kết bằng chứng đã che thông tin nhạy cảm …

| Ca kiểm thử | Kết quả | Bằng chứng / số đo |
| --- | --- | --- |
| Google Login quay về đúng URL và có phiên hợp lệ | CHƯA TEST | |
| Ghép đôi, chuyển pending → active và đổi ngày bắt đầu | CHƯA TEST | |
| Thêm, tick, bỏ tick trong < 2 giây, điểm thay đổi đúng một lần | CHƯA TEST | |
| Xóa việc đã tick trong < 2 giây, trừ đúng 5 điểm nếu đủ điểm | CHƯA TEST | |
| **Xóa việc chưa tick < 2 giây, không qua polling 15 giây**, điểm giữ nguyên | CHƯA TEST | |
| Không lặp mục, giật giao diện hoặc cộng điểm trùng | CHƯA TEST | |
| Hủy ghép đôi, cả hai thoát ngay, thử lại chỉ đọc và kênh cũ được dọn | CHƯA TEST | |
| Mất mạng rồi kết nối lại, dữ liệu tự khôi phục | CHƯA TEST | |
| Camera, Story PNG 1080×1920, chia sẻ, hủy và tải dự phòng | CHƯA TEST | |
| Tarot demo 1/3 lá, 20 lượt gần nhất, xem và xóa lượt của mình | CHƯA TEST | |

## 3. Production Release — chỉ sau khi merge vào main

**Migration Supabase Production là bước chạy tay độc lập.** Merge và deploy Vercel không tự chạy SQL. Người phụ trách phát hành thực hiện và ghi nhận từng bước.

- [ ] Xác nhận SHA trên `main`, URL Production và cả hai biến Vercel phạm vi **Production** trỏ tới Supabase Production `mnoaodcjlelzgjmvremz`.
- [ ] Xác nhận đúng project, kiểm tra trigger và hàm như tầng 2. Nếu thiếu hoặc sai, dừng phát hành. Chạy tay `supabase/phase5_realtime.sql` trên Production sau khi duyệt. Kiểm tra publication có `couples`, `checklist_items`, `profiles` và checklist dùng REPLICA IDENTITY FULL. Ghi người chạy, thời gian và kết quả.
- [ ] Kiểm tra Site URL và Redirect URLs đúng domain Production. Xác nhận Google quay về app với phiên hợp lệ.
- [ ] Chạy lại các ca dưới đây trên hai điện thoại thật (iOS Safari và Android Chrome) theo cùng cách đo. Ghi URL, SHA, thời gian và thiết bị. Không sao chép kết quả Preview.

| Ca kiểm thử | Kết quả | Bằng chứng / số đo |
| --- | --- | --- |
| Google Login quay về đúng URL và có phiên hợp lệ | CHƯA TEST | |
| Ghép đôi, chuyển pending → active và đổi ngày bắt đầu | CHƯA TEST | |
| Thêm, tick, bỏ tick trong < 2 giây, điểm thay đổi đúng một lần | CHƯA TEST | |
| Xóa việc đã tick trong < 2 giây, trừ đúng 5 điểm nếu đủ điểm | CHƯA TEST | |
| **Xóa việc chưa tick < 2 giây, không qua polling 15 giây**, điểm giữ nguyên | CHƯA TEST | |
| Không lặp mục, giật giao diện hoặc cộng điểm trùng | CHƯA TEST | |
| Hủy ghép đôi, cả hai thoát ngay, thử lại chỉ đọc và kênh cũ được dọn | CHƯA TEST | |
| Mất mạng rồi kết nối lại, dữ liệu tự khôi phục | CHƯA TEST | |
| Camera, Story PNG 1080×1920, chia sẻ, hủy và tải dự phòng | CHƯA TEST | |
| Tarot demo 1/3 lá, 20 lượt gần nhất, xem và xóa lượt của mình | CHƯA TEST | |

Chỉ đóng Phase 5 và mở Phase 6 khi đủ bằng chứng Production và hoàn tất review.
