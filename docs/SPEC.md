## Bản Đặc Tả Kỹ Thuật (SPEC.md) — Phase 5: Closed Beta Deploy, Realtime Core & Quick Wins

### 1. Mục tiêu & Kiến trúc Tổng thể

Đưa **NoVemore** (`D:/NoVemore`) từ bản chạy local lên môi trường **Production HTTPS (Closed Beta)** ổn định trên thiết bị di động thật, sau đó nâng cấp trải nghiệm đồng bộ tức thì (không cần tải lại trang) và bổ sung 2 tính năng hoàn thiện UX (Photobooth Story `9:16`, Lịch sử Tarot).

Kiến trúc chia làm **2 chặng độc lập có cổng kiểm duyệt (Gate)** để không chồng tính năng mới lên lỗi thiết bị thật:

* **Chặng 5A — Deploy Closed Beta & Ổn định Mobile:** Không thêm tính năng mới. Chỉ bổ sung cấu hình điều hướng SPA, đưa lên Vercel HTTPS, khóa an toàn Auth/Tarot cho môi trường public, và vá sạch lỗi thực tế trên iOS Safari / Android Chrome.
* **Chặng 5B — Realtime Core & Quick Wins:** Chỉ mở khi Chặng 5A đạt chuẩn trên 2 điện thoại thật. Tập trung vào đồng bộ thời gian thực qua Supabase Realtime, xuất ảnh Story `9:16` hỗ trợ chia sẻ gốc (Web Share API), và giao diện xem lại 20 lượt Tarot từ bảng `tarot_sessions` đã có sẵn.



---

### 2. Tech Stack & Hạ tầng Bổ sung

* **Hosting & CI/CD:** Vercel (kết nối trực tiếp repo GitHub `DW1804/NoVemore`, nhánh `main`, tự động cấp chứng chỉ HTTPS và deploy khi có commit mới).


* **Realtime Engine:** Supabase Realtime (`postgres_changes`). Preview ưu tiên Supabase Staging riêng. Production dùng `mnoaodcjlelzgjmvremz`. Xem [quy trình nghiệm thu](RELEASE_CHECKLIST.md).


* **Chia sẻ & Đồ họa Client:** HTML5 Canvas (`1080x1920` cho khung `9:16`) kết hợp Web Share API (`navigator.share` với `files`) và fallback tải `.png`.
* **Bảo mật & Cấu hình:**
* Tuyệt đối giữ nguyên nguyên tắc chỉ dùng `VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY` (Publishable key) ở client.


* Giữ Google OAuth Consent Screen ở trạng thái **Testing** (cấp quyền theo danh sách *Test users*) trong suốt đợt Closed Beta.
* Giữ khóa BYOK Gemini API cục bộ trên `localStorage`, đặt gọn trong mục *Cài đặt nâng cao* và mặc định chạy chế độ Offline Demo cho người dùng chưa nhập key.





---

### 3. Thiết kế Luồng Dữ liệu & Thành phần Kỹ thuật

| Phân hệ | Thiết kế Kiến trúc & Luồng dữ liệu | Tiêu chí Nghiệm thu (Acceptance Criteria) |
| --- | --- | --- |
| **SPA Routing & Deploy (5A)** | Bổ sung `vercel.json` cấu hình rewrite mọi đường dẫn về `/index.html`. Cập nhật `Site URL` và `Redirect URLs` trên Supabase khớp domain Vercel. | Tải lại trang (F5) hoặc quay về từ Google OAuth trên domain HTTPS không gặp lỗi 404; không lộ `.env` hay secret key. |
| **Mobile Compatibility (5A)** | Rà soát quyền camera `getUserMedia`, vùng an toàn (`env(safe-area-inset-bottom)`) cho `BottomNav`, và hiển thị banner gợi ý mở bằng trình duyệt ngoài nếu phát hiện WebView (Zalo/Messenger) chặn Google OAuth. | Chạy mượt trên iOS Safari và Android Chrome ở khung `390px`; không bị thanh địa chỉ che nút; chụp và xuất ảnh Photobooth thành công. |
| **SQL Realtime Publication (5B)** | `supabase/phase5_realtime.sql` bổ sung các bảng còn thiếu vào `supabase_realtime` gồm `checklist_items`, `couples` và `profiles` (chỉ `id`, `couple_id` khi thêm mới). Bật `REPLICA IDENTITY FULL` cho `checklist_items`. | Chạy lại an toàn, giữ nguyên dữ liệu và RLS. Kiểm tra riêng trigger `task_score` từ `schema.sql`. |
| **Realtime Sync Engine (5B)** | `DataService.watchCouple` gọi `src/services/coupleSync.js`. Kênh nhận tín hiệu rồi tải lại dữ liệu qua `DataService.snapshot`. | Mỗi thay đổi checklist và điểm phải hiện trên máy kia trong **dưới 2 giây**. Áp dụng đầy đủ tiêu chí mục 3.1. |
| **Photobooth Story `9:16` (5B)** | Bổ sung tùy chọn tỷ lệ khung xuất dọc `1080x1920` (nền Pastel đồng bộ theme + dải 3 ảnh + ngày chụp + watermark NoVemore) dựa trên bộ vẽ Canvas sẵn có. Nút xuất ưu tiên gọi `navigator.share` kèm file ảnh, fallback sang tải `.png`. | Ảnh xuất ra sắc nét, không bị méo tỷ lệ hay cắt chữ trên iOS/Android; bấm nút Chia sẻ trên điện thoại mở được bảng chia sẻ gốc của hệ điều hành. |
| **UI Lịch sử Tarot (5B)** | Tận dụng hàm đọc/xóa `tarot_sessions` (tối đa 20 lượt gần nhất) trong `DataService.js`. Hiển thị danh sách rút gọn (ngày giờ, câu hỏi, kiểu trải bài) và modal/drawer xem chi tiết các lá bài + lời giải. | Xem lại được đầy đủ 20 lượt đã lưu trên Supabase; xóa được lượt cũ; xử lý đẹp trạng thái trống (chưa có lượt nào) trên cả Desktop và Mobile `390px`. |


### 3.1. Đồng bộ cặp đôi và tiêu chí nghiệm thu R1

| Thao tác | Tín hiệu khiến máy còn lại tải lại dữ liệu |
| --- | --- |
| Thêm, tick hoặc bỏ tick | Client nghe `INSERT` và `UPDATE` trên `checklist_items` với `couple_id=eq.<couple_id>`. Thay đổi `is_completed` còn kích hoạt `task_score`. |
| Xóa | Trong cùng giao dịch, trigger `task_score` gọi `public.score_event()` lấy `OLD.couple_id` ở phía PostgreSQL. Hàm luôn cập nhật cặp chưa giải tán, kể cả khi xóa việc chưa tick và mức thay đổi điểm bằng 0. Client nghe `UPDATE` trên `couples` với `id=eq.<couple_id>`. RLS có thể khiến payload `DELETE` chỉ có khóa chính dù bật `REPLICA IDENTITY FULL`. |
| Đổi điểm, ngày bắt đầu hoặc kích hoạt cặp | Cùng kênh `UPDATE` của `couples`. |
| Hủy ghép đôi | Khi `status = 'dissolved'`, RLS có thể ẩn cặp cũ. Client nghe `UPDATE` trên `profiles` với `id=eq.<user_id>`. Khi liên kết thay đổi, ứng dụng bỏ dữ liệu cũ trước khi đọc lại hồ sơ. |

Khi trang hiển thị, client gom tín hiệu trong 150 ms. `App.jsx` thay dữ liệu bằng snapshot mới, bỏ phản hồi cũ và xếp lịch đọc lại nếu đang ghi hoặc tải. Khi kết nối lại, trở lại tab hoặc cửa sổ nhận focus, ứng dụng đồng bộ lại.

1. Hai tài khoản trên hai thiết bị phải thấy thay đổi trong **dưới 2 giây**, không F5. Đo riêng xóa việc đã tick và **xóa việc chưa tick**.
2. Điểm `intimacy_points` chỉ thay đổi một lần theo nghiệp vụ. Xóa việc chưa tick giữ nguyên điểm. Không lặp mục hoặc giật giao diện.
3. Polling 15 giây vẫn chạy định kỳ khi trang hiển thị để phục hồi nếu mất sự kiện. Cập nhật nhờ polling **không được tính PASS**, kể cả khi trùng lúc đo.
4. Khi hủy thành công, hai máy phải thoát ngay khỏi không gian cũ. Nếu đọc lại lỗi, “Thử lại” chỉ tải dữ liệu. Khi đổi cặp, đăng xuất hoặc unmount, hủy bộ hẹn giờ và gọi `removeChannel`.

---

### 4. Danh sách Công việc Thực thi (T1 – T8)

**Chặng 5A — Deploy Closed Beta & Mobile Bugfix**

1. **T1 (Chuẩn bị Hạ tầng Deploy & An toàn Tarot):** Tạo `vercel.json` (SPA rewrite), kiểm tra gọn mục nhập BYOK Gemini Key trong *Cài đặt nâng cao* (mặc định Offline Demo), bổ sung banner cảnh báo mở trình duyệt ngoài nếu phát hiện in-app WebView, chạy `npm run build`.
2. **T2 (Cấu hình Production & Deploy — Thao tác Dashboard):** Kết nối repo GitHub với Vercel, khai báo `VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY`, cập nhật `Site URL` & `Redirect URLs` trên Supabase, kiểm tra danh sách *Test users* Google OAuth và thiết lập *Confirm email*.
3. **T3 (Kiểm định Thiết bị thật & Vá lỗi Mobile — Gate 5A):** Test thực tế trên iOS Safari và Android Chrome (Google Login, Ghép đôi 2 máy, Camera & tải ảnh Photobooth, giao diện `390px`). Vá dứt điểm các lỗi phát sinh trước khi mở Chặng 5B.

**Chặng 5B — Realtime Core & Quick Wins**
4. **T4 (Migration SQL Realtime):** Kiểm tra `task_score` và `score_event()` đã có trong schema, rồi chạy `supabase/phase5_realtime.sql` riêng trên từng môi trường theo checklist.
5. **T5 (Đồng bộ Realtime):** Dùng `DataService` và `coupleSync.js` để đồng bộ checklist, điểm, ngày bắt đầu và trạng thái ghép đôi theo mục 3.1.
6. **T6 (Photobooth Story `9:16` & Web Share API):** Thêm chế độ xuất Canvas `1080x1920` Pastel + watermark NoVemore và tích hợp nút chia sẻ gốc qua `navigator.share` (fallback tải `.png`).
7. **T7 (UI Lịch sử 20 lượt Tarot):** Xây dựng giao diện danh sách và xem chi tiết/xóa lịch sử từ bảng `tarot_sessions` ngay trong tab Tarot.
8. **T8 (Kiểm định Tích hợp Phase 5 & Chốt Baseline):** Test đồng bộ 2 thiết bị thật không F5 (tick/xóa checklist, cộng điểm, hủy ghép đôi), test chia sẻ Story `9:16` trên iOS/Android, test lịch sử Tarot và xác nhận `npm run build` đạt exit code 0.

---

### [HANDOFF_BLOCK]

* **Mục tiêu (Goal):** Đưa NoVemore (`D:/NoVemore`) lên môi trường Production HTTPS (Closed Beta) ổn định trên di động (Chặng 5A), sau đó bổ sung đồng bộ tức thì Supabase Realtime cho cặp đôi cùng 2 tính năng hoàn thiện UX là Photobooth Story `9:16` và UI Lịch sử 20 lượt Tarot (Chặng 5B).
* **Tech Stack / Công cụ:** React (Vite), Tailwind CSS, `lucide-react`, `@supabase/supabase-js`, Supabase (PostgreSQL, Auth Email + Google OAuth, RLS, Realtime `postgres_changes`), HTML5 Canvas, Web Share API, Vercel (GitHub CI/CD). Thực thi tuần tự qua Cline (VS Code) làm chính, Codex Web dự phòng.
* **Danh sách Task (T1 – T8) kèm đầu ra mong đợi:**
* **T1 (SPA Config & WebView Guard):** Tạo `vercel.json`, gọn mục BYOK Tarot, thêm cảnh báo WebView → Đầu ra: `npm run build` 0 lỗi, sẵn sàng deploy SPA.
* **T2 (Vercel & Auth Dashboard Setup):** Deploy repo lên Vercel, gắn env và cập nhật Redirect URLs trên Supabase → Đầu ra: Link HTTPS sống, Google Login & Email Auth hoạt động trên domain thật.
* **T3 (Real-Device Mobile QA — Gate 5A):** Test iOS Safari & Android Chrome, vá lỗi giao diện/camera phát sinh → Đầu ra: Báo cáo PASS trên 2 thiết bị thật.
* **T4 (SQL Realtime Migration):** Tạo `supabase/phase5_realtime.sql` (`supabase_realtime` + `REPLICA IDENTITY FULL`) → Đầu ra: Script SQL chạy sạch trên Supabase.
* **T5 (Realtime Sync Core):** Kiểm tra tín hiệu từ `checklist_items`, `couples` và hồ sơ của chính người dùng. Nghiệm thu theo mục 3.1 và lưu bằng chứng riêng cho Preview và Production.
* **T6 (Photobooth Story `9:16`):** Thêm layout Canvas `1080x1920` và Web Share API (fallback `.png`) → Đầu ra: Chia sẻ/lưu ảnh Story sắc nét trên điện thoại.
* **T7 (Tarot History UI):** Hiển thị danh sách, chi tiết và xóa tối đa 20 lượt từ `tarot_sessions` → Đầu ra: Xem lại lịch sử Tarot ổn định trên Desktop & Mobile.
* **T8 (Phase 5 E2E QA):** Kiểm thử toàn diện 2 máy thật + `npm run build` → Đầu ra: Build exit code 0, bản Production Phase 5 ổn định.


* **Rủi ro cần lưu ý:**
* **Mất kết nối hoặc rò rỉ WebSocket Realtime:** Nếu thiếu `removeChannel` khi đổi `couple_id` hoặc đăng xuất, app sẽ mở nhiều kết nối trùng lặp gây nhảy điểm hoặc chạm hạn mức gói miễn phí.
* **Chặn Google OAuth trong WebView (Zalo/Messenger):** Chính sách bảo mật của Google chặn đăng nhập OAuth trong trình duyệt nhúng; cần giữ cảnh báo hướng dẫn người dùng mở bằng Safari/Chrome.
* **Hành vi tải file & font trên iOS Safari:** Canvas `9:16` cần đảm bảo font đã load xong trước khi vẽ và ưu tiên `navigator.share` vì `<a download>` thường bị mở sang tab mới trên iOS.
