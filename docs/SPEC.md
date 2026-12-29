# SPEC — NoVemore

- **Repo:** `DW1804/NoVemore` (`D:/NoVemore`)
- **Mốc `main` hiện hành:** `88b4c284405263b0a128b6e94bea1a290638719b` (PR #15 PWA-A đã merge sau PR #13 đã merge có điều kiện, gồm disclosure #14 tại `35f4d322`). Phase 6 đã merge và rollout Production các PR #9, #10, #11, #12.
- **Cập nhật lần cuối:** `2026-12-27`
- **Trạng thái Phase 5:** `GO WITH CONDITIONS` (`8 PASS`, `0 FAIL`, `2 CHƯA TEST` — giữ nguyên nguyên trạng, **không** kế thừa ngoại lệ sang Phase 7)
- **Trạng thái Phase 6:** `GO` — hoàn tất merge và rollout Production
- **Trạng thái Phase 7 / PR 7.1 (Server-side AI Tarot):** PR #13 đã merge có điều kiện. Production vẫn **HOLD**, chưa được duyệt.

---

## 1. Tổng quan sản phẩm, Tech Stack & Nguyên tắc kiến trúc

**NoVemore** là ứng dụng web dành cho các cặp đôi và người đang tìm hiểu, giúp tăng độ gần gũi qua các công cụ tương tác hằng ngày và không gian cộng đồng tư vấn.

### 1.1 Tech Stack
- **Frontend:** React (Vite), Tailwind CSS, `lucide-react`
- **Backend-as-a-Service:** Supabase (Auth Email login cũ + Google OAuth 2.0, PostgreSQL, Row Level Security, RPC Functions, Realtime `postgres_changes`, **Edge Functions Deno/TypeScript**)
- **SDK:** `@supabase/supabase-js`
- **Hosting & CI/CD:** Vercel (HTTPS, Preview theo nhánh PR + Production nhánh `main`)

### 1.2 Kỷ luật dữ liệu & Bảo mật mặc định
- **Tách lớp truy cập dữ liệu:** Mọi thao tác đọc/ghi dữ liệu đi qua `src/services/DataService.js` (Realtime quản lý tập trung qua service/hook chuyên biệt). Không gọi trực tiếp DB hoặc `localStorage` rải rác trong UI.
- **Không lưu ảnh Photobooth:** Chỉ lưu bộ đếm số dải đã tạo trong `activity_counters`.
- **Khóa bí mật & biến môi trường:**
  - Frontend **chỉ** dùng `VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY` (publishable key `sb_publishable_...`).
  - `GEMINI_API_KEY` và `ALLOWED_ORIGINS` lưu **duy nhất** trong **Supabase Secrets** (tách riêng Staging & Production).
  - Tuyệt đối không sửa/commit `.env`, không đưa `service_role`, `sb_secret_`, `GEMINI_API_KEY`, hoặc `VITE_GEMINI_API_KEY` vào frontend.
- **RLS mặc định:** Bật Row Level Security trên toàn bộ bảng dữ liệu.

---

## 2. Trạng thái Baseline đã rollout (Phase 1–6)

### 2.1 Các PR đã hoàn tất ở Phase 6 (`main` tại `c57edbe2`)
- **PR #9:** Bổ sung trang pháp lý `/privacy`, `/terms` và thông tin hỗ trợ chính thức (tương thích `vercel.json`).
- **PR #10:** Bổ sung unit test (`15/15` unit test PASS, build PASS).
- **PR #11 (Auth Hardening — Nhánh B):** Chặn đăng ký Email mới phía server bằng `Before User Created` Postgres Auth Hook; giữ Google signup và Email login cũ. Production Hook đã `ENABLED`. *(Giữ nguyên Accepted Risk: không thêm allowlist ở giai đoạn này.)*
- **PR #12 (Chống spam Hội đồng ở DB):** Giới hạn bài viết `30s / 5 bài mỗi giờ`, bình luận `10s / 15 bình luận mỗi giờ`, khóa chống race condition, bảo vệ điểm thân thiết `+5`, giữ ẩn danh với người đọc qua `council_feed`. Production migration thành công, RLS bật, 2 trigger hoạt động, 4 CHECK hợp lệ, bài viết cũ còn nguyên.
- **Nghiệm thu:** `15/15` unit test, build PASS, `6/6` hồi quy Preview, migration `UP/DOWN/UP` Staging PASS; đã dọn dữ liệu thử. Không test phá hủy Production.

### 2.2 Hai mục Phase 5 giữ nguyên nguyên trạng
- Giữ nguyên kết luận Phase 5 `GO WITH CONDITIONS` (`8 PASS, 0 FAIL, 2 CHƯA TEST`):
  1. Chưa có số đo độ trễ riêng khi thêm việc checklist theo hai chiều.
  2. Chưa loại trừ polling 15 giây trên máy nhận khi xóa việc chưa tick.
- **Quy tắc bất biến:** Không đổi thành `PASS`, không hạ tiêu chí SPEC Realtime `< 2 giây`, và **không kế thừa ngoại lệ miễn đo Phase 5 sang Phase 7**.

---

## 3. Môi trường vận hành 3 tầng & Ánh xạ lộ trình Phase 7

| Tầng | Nguồn chạy / Hosting | Dự án Supabase | Quy tắc triển khai & Migration |
| :--- | :--- | :--- | :--- |
| **1. Local Build** | Máy cá nhân (`D:/NoVemore`, `npm test`, `npm run build`) | Local `.env` (không commit) | Kiểm tra biên dịch, test tự động & quét secret trước khi mở PR. |
| **2. Vercel Preview** | Nhánh PR (URL Preview cố định theo nhánh/deployment) | **Supabase Staging (`aiovnjaitjtxnyumkohd`)** | Biến `VITE_SUPABASE_*` hiệu lực đúng nhánh Preview; `ALLOWED_ORIGINS` thêm exact URL Preview đang test (không dùng wildcard `*.vercel.app`). |
| **3. Production Closed Beta** | Nhánh `main` — **`https://novemore-staging.vercel.app`** | **Supabase Production (`mnoaodcjlelzgjmvremz`)** | Lưu ý tên miền có chữ `staging` nhưng là **Production**. SQL, Secrets và Edge Function là bước chạy tay độc lập. |

### Bảng ánh xạ lộ trình Phase 7
*(Server-side AI Tarot chuyển từ lộ trình Phase 6 cũ sang **PR 7.1** trên nền `35f4d322`.)*

| Hạng mục | Trọng tâm | Thay đổi DB / Hạ tầng | Trạng thái |
| :--- | :--- | :--- | :--- |
| **PR 7.1 — Server-side AI Tarot** | Đưa AI Tarot về Supabase Edge Function (`tarot-reading`), bảo vệ API key, quota 3 lượt/ngày nguyên tử, hoàn lượt khi lỗi, gỡ BYOK client, fallback Offline Demo | Bảng `tarot_daily_usage` + 2 RPC + Edge Function `tarot-reading` + Secrets | **#13 đã merge có điều kiện tại 600dbfbe, chưa duyệt Production** |
| **PR 7.2 — PWA-A** | Cài đặt và đăng nhập khi có mạng (mục 5) | Tệp tĩnh, không đổi DB | #15 đã merge, xem checklist mục 7 |
| **Phase 7.2 — PWA-B** | Service worker và cập nhật an toàn (mục 6) | Không đổi DB | CHƯA TEST |
| **Backlog Tarot** | Ghi chú ngắn trong lịch sử Tarot *(nếu phản hồi Closed Beta xác nhận cần làm)* | Cột ghi chú nullable trên `tarot_sessions` | Sau PR 7.1 |
| **PR 7.3+ — Mở rộng** | Thông báo / Game 2 người Realtime / Watch Party YouTube (cuối cùng do rủi ro autoplay iOS Safari) | Tùy hạng mục | Chưa mở |

---

## 4. Đặc tả chi tiết PR 7.1 — Server-side AI Tarot

### 4.1 Mục tiêu & Quyết định sản phẩm đã chốt
1. **Bảo vệ API Key:** Chuyển toàn bộ lời gọi Gemini AI lên Supabase Edge Function `tarot-reading`; không lưu hay truyền `GEMINI_API_KEY` ở frontend.
2. **Hạn mức miễn phí:** **3 lượt AI/ngày/user**, reset theo múi giờ **`Asia/Ho_Chi_Minh`** (`timezone('Asia/Ho_Chi_Minh', now())::date`).
3. **Gỡ bỏ hoàn toàn BYOK (UI + Code + Dọn key cũ):**
   - Ẩn/gỡ hoàn toàn ô nhập BYOK khỏi giao diện người dùng.
   - **Gỡ hẳn nhánh gọi Gemini trực tiếp từ trình duyệt** trong `src/services/DataService.js` (chỉ giữ 2 đường: **Edge Function `tarot-reading`** và **Offline Demo**).
   - Xóa an toàn key BYOK cũ trong `localStorage` khi khởi tạo (tuyệt đối không chạm hoặc làm mất lịch sử `tarot_sessions`).
4. **Điểm thân thiết `+8` khi Fallback Offline:** Khi hết lượt (`429`) hoặc lỗi server/timeout rơi về Offline Demo, vẫn **cộng `+8` điểm như bình thường** — đảm bảo **chỉ cộng đúng 1 lần** cho mỗi lượt rút bài (không cộng đúp khi user retry).
5. **Ngoài phạm vi tuyệt đối:** Không đụng Auth Hook (PR #11), Hội đồng tư vấn (PR #12), `checklist_items`, `couples`, `photobooth`, `/privacy`, `/terms`, hay cơ chế Realtime Phase 5.

### 4.2 Kiến trúc Database & Quota nguyên tử (`UP` / `DOWN` idempotent)
- **Bảng `public.tarot_daily_usage`:**
  - Cột: `user_id uuid`, `usage_date date`, `count integer NOT NULL DEFAULT 0`, khóa chính `(user_id, usage_date)`, ràng buộc `CHECK (count >= 0)`.
  - **Bảo mật RLS:** `ALTER TABLE public.tarot_daily_usage ENABLE ROW LEVEL SECURITY;`. `REVOKE ALL` từ `public`, `anon`, `authenticated` (không tạo policy `INSERT/UPDATE/DELETE` cho client).
- **2 hàm RPC nguyên tử (chỉ `GRANT EXECUTE` cho `service_role`, `REVOKE` khỏi `public`, `anon`, `authenticated`; đặt `SET search_path = public, pg_temp`):**
  1. `consume_tarot_quota(p_user_id uuid, p_limit integer DEFAULT 3)`: dùng `INSERT ... ON CONFLICT (user_id, usage_date) DO UPDATE SET count = count + 1 WHERE count < p_limit` theo ngày `timezone('Asia/Ho_Chi_Minh', now())::date`. Trả về trạng thái cho phép (`allowed`) và số lượt còn lại (`remaining_quota`).
  2. `refund_tarot_quota(p_user_id uuid, p_usage_date date)`: giảm nguyên tử `count = GREATEST(count - 1, 0)` khi Gemini trả lỗi `5xx`, timeout, hoặc lỗi parse JSON sau khi đã giữ slot.
- **SQL `DOWN` đối xứng:** Gỡ đúng hàm và bảng mới (`DROP FUNCTION IF EXISTS ...`, `DROP TABLE IF EXISTS public.tarot_daily_usage;`), không chạm `tarot_sessions` hay bất kỳ bảng Phase 1–6 nào.

### 4.3 Hợp đồng Edge Function `tarot-reading` & Timeout 2 lớp
1. **Xác thực JWT:** Bắt buộc kiểm tra `Authorization: Bearer <access_token>` qua `supabase.auth.getUser(jwt)`. Thiếu/sai JWT trả `401 Unauthorized`. Lấy `user.id` **tuyệt đối từ JWT đã verify**, không bao giờ đọc `user_id` từ request body.
2. **CORS chặt theo Secrets:** Đọc biến `ALLOWED_ORIGINS` (Supabase Secrets, danh sách exact origins phân tách dấu phẩy, tách riêng Staging và Production). Không hardcode URL Preview trong code, không dùng wildcard `*.vercel.app`. Origin không hợp lệ trả `403` không kèm `Access-Control-Allow-Origin`.
3. **Validate JSON schema chặt (chống Token Stuffing & Prompt Injection):**
   - `question`: bắt buộc `typeof === 'string'`, trim chuẩn Unicode (`\u00A0`, `\t`, `\n`), chặn rỗng hoặc `> 300` ký tự. Tách biệt hoàn toàn câu hỏi user khỏi system instruction khi gửi Gemini (không nối chuỗi thô vào chỉ thị hệ thống).
   - `cards`: mảng độ dài đúng `1` hoặc `3`, **không trùng `card_id`**, `card_id` thuộc tập 22 lá Ẩn Chính hợp lệ, `is_reversed` bắt buộc kiểu boolean.
   - Sai schema → trả `400 Bad Request` **trước** khi trừ quota.
4. **Cấu hình Gemini & Timeout 2 lớp:**
   - **Timeout 2 lớp:** Timeout gọi Gemini ở Edge Function = **`15s`**; timeout request ở client (`DataService.js`) = **`20s`** (`15s < 20s` để client nhận phản hồi fallback sạch từ server trước khi tự ngắt kết nối).
   - Edge Function đọc `GEMINI_MODEL` từ môi trường server. Nếu thiếu hoặc rỗng, dùng `DEFAULT_GEMINI_MODEL` (`gemini-2.5-flash`). Giới hạn `maxOutputTokens` là 1024. Ở d726c50, mặc định trả 404 trên Staging, override `GEMINI_MODEL=gemini-flash-lite-latest` đã hoạt động. Xác minh lại model theo từng môi trường trước rollout.
5. **Hoàn lượt an toàn & Xử lý lỗi nội bộ:**
   - Giữ slot (`consume_tarot_quota`) → gọi Gemini → nếu Gemini lỗi/timeout/parse lỗi → **bắt buộc gọi `refund_tarot_quota` trong `catch`/`finally`**.
   - Nếu chính lời gọi `refund_tarot_quota` thất bại (lỗi DB hiếm gặp): ghi log lỗi có cấu trúc (`user_id`, `usage_date`) để đối soát và trả response fallback sạch về client (không ném `500` không xử lý được).
6. **Response contract:**
   - Thành công: `{ source: 'ai', reading, remaining_quota }`.
   - Thiếu khóa hoặc lỗi giữ lượt trả `503` với `source: offline`. Nếu Gemini lỗi sau khi giữ lượt, server thử hoàn lượt rồi trả `200` với `{ source: 'offline', remaining_quota: null }` vì số dư có thể thay đổi khi rút đồng thời.
   - Hết lượt (`429`): `{ source: 'quota_exceeded', remaining_quota: 0, message }` → UI hiển thị rõ *"Còn 0/3 lượt AI hôm nay — đang hiển thị luận giải Offline"*.

### 4.4 Tách Merge khỏi Rollout Production & Thứ tự Rollback
- **Blocker Production:** #14 đã merge. Kiểm tra banner, /privacy và /terms tự chọn luồng máy chủ qua DataService.requestTarot và xác nhận phê duyệt disclosure trước khi bật AI.
- **Tránh lỗi `404` diện rộng khi Vercel tự deploy `main`:**
  - **Phương án chuẩn:** Chủ dự án chạy tay SQL `UP` + đặt Secrets (`GEMINI_API_KEY`, `ALLOWED_ORIGINS`) + deploy Edge Function `tarot-reading` lên Production `mnoaodcjlelzgjmvremz` **trước hoặc ngay sát lúc merge** PR 7.1 (vì Edge Function độc lập, không ảnh hưởng UI cũ đang live).
  - Nếu chưa kịp deploy Edge Function Production lúc merge, bắt buộc gắn trạng thái **`Merged (Chưa bật AI Server Production)`** và không ghi `PR 7.1 đã rollout` cho tới khi xác nhận live trên `https://novemore-staging.vercel.app`.
- **Thứ tự Rollback bắt buộc:**
  1. **App trước:** Revert / tắt gọi server ở frontend (rơi về Offline Demo) và xác nhận hết traffic tới Edge Function.
  2. **Edge Function giữa:** Gỡ Edge Function `tarot-reading`.
  3. **SQL sau:** Chạy script `DOWN` gỡ bảng/hàm mới.

### 4.5 Merge Gate PR #13 / PR 7.1 (Cùng 1 Commit SHA, Đúng Staging `aiovnjaitjtxnyumkohd`)
Theo dõi bảy nhóm kiểm thử tại [CHECKLIST](CHECKLIST.md) và sáu ca hồi quy tại [RELEASE_CHECKLIST](RELEASE_CHECKLIST.md), mục 6. Cần review độc lập của Dot. Chỉ đề nghị merge khi **100%** các ca sau đều `PASS` trên cùng một Commit SHA (không kế thừa ngoại lệ Phase 5; mọi ca chưa chạy thật bắt buộc ghi `CHƯA TEST`):
1. **Build/Test & Quét secret:** `npm test` + `npm run build` exit 0; quét `0` secret (`GEMINI_API_KEY`, `VITE_GEMINI_API_KEY`, `service_role`, `sb_secret_`) trong `src/`; xác nhận đã gỡ nhánh gọi Gemini trực tiếp khỏi `DataService.js` và có dọn key BYOK cũ.
2. **Kiểm thử bảo mật & logic Edge Function:**
   - Thiếu/sai JWT → `401`; origin ngoài `ALLOWED_ORIGINS` → `403`.
   - Payload sai schema (câu hỏi rỗng/`> 300` ký tự, trùng `card_id`, sai kiểu `is_reversed`) → `400` và không trừ quota.
   - Gửi song song `> 3` request hợp lệ → chỉ đúng `3` lượt gọi Gemini, lượt dư trả `429` và không cộng vượt.
   - Giả lập Gemini lỗi/timeout → `refund_tarot_quota` hoàn lượt, UI rơi về Offline Demo mượt mà.
   - Kiểm tra `+8` điểm chỉ cộng 1 lần duy nhất cho mỗi lượt rút (kể cả khi fallback hoặc retry).
   - Migration `UP/DOWN/UP` trên Staging PASS.
3. **Đủ 6/6 ca hồi quy trên Vercel Preview:** Google Login, ghép/hủy ghép đôi, checklist & điểm, phục hồi kết nối, Story 9:16, lịch sử Tarot.

---

* **Rủi ro cần lưu ý:**
* **Mất kết nối hoặc rò rỉ WebSocket Realtime:** Nếu thiếu `removeChannel` khi đổi `couple_id` hoặc đăng xuất, app sẽ mở nhiều kết nối trùng lặp gây nhảy điểm hoặc chạm hạn mức gói miễn phí.
* **Chặn Google OAuth trong WebView (Zalo/Messenger):** Chính sách bảo mật của Google chặn đăng nhập OAuth trong trình duyệt nhúng; cần giữ cảnh báo hướng dẫn người dùng mở bằng Safari/Chrome.
* **Hành vi tải file & font trên iOS Safari:** Canvas `9:16` cần đảm bảo font đã load xong trước khi vẽ và ưu tiên `navigator.share` vì `<a download>` thường bị mở sang tab mới trên iOS.


---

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

## Addendum — Phase 6 / PR 6.1: Auth Hardening (Nhánh B)

> **Trạng thái Phase 5 (giữ nguyên):** `GO WITH CONDITIONS` (`8 PASS, 0 FAIL, 2 CHƯA TEST`). Hai mục còn thiếu bằng chứng của Phase 5: (1) độ trễ riêng khi thêm việc checklist hai chiều; (2) chưa loại trừ polling 15s khi xóa việc chưa tick.

### 1. Kiến trúc & Ràng buộc SQL
- **Migration UP:** `supabase/auth_hardening_hook.sql` — chỉ tạo duy nhất 1 hàm `public.auth_before_user_created(event jsonb)` trả `jsonb`.
- **Migration DOWN:** `supabase/auth_hardening_hook_down.sql` — xóa đúng hàm và các quyền gắn với hàm `public.auth_before_user_created(jsonb)`.
- **Nguyên tắc:** `security invoker`, `set search_path = ''`, **fail-closed** (chỉ trả `'{}'::jsonb` khi `event->'user'->'app_metadata'->>'provider'` là `'google'` và nếu `providers` hiện diện thì chỉ chứa duy nhất `'google'`), từ chối bằng JSON `{ "error": { "http_code": 403, "message": "..." } }`.
- **Phân quyền:** `REVOKE EXECUTE ... FROM public, anon, authenticated;` và `GRANT EXECUTE ... TO supabase_auth_admin;`.
- **Nghiêm cấm:** Không dùng `custom_access_token_hook`, không `raise exception P0001`, không gắn trigger tự chế lên `auth.users`.
- **Nguồn payload:** Theo tài liệu chính thức Supabase `Before User Created` Auth Hook (`event->'user'->'app_metadata'->>'provider'`). Trước khi bật trên Dashboard Staging, bắt buộc đối chiếu nút **Docs** tại *Authentication → Hooks* để xác nhận lại payload của bản Supabase đang chạy.

### 2. Ràng buộc UX
- Ẩn/vô hiệu hóa hoàn toàn tab Đăng ký Email mới trong `src/components/AuthScreen.jsx` và chặn gọi `supabase.auth.signUp` tại `src/contexts/AuthContext.jsx`.
- Giữ nguyên **Đăng nhập Email cũ** và **Google Login**.
- Chuẩn hóa thông báo lỗi tiếng Việt chung trong UI để hạn chế *user enumeration*; không cam kết API Auth loại bỏ mọi tín hiệu dò tài khoản.

### 3. Accepted Risk, Bẫy tên miền & Protection Gap Window
- **Accepted Risk (không allowlist):** PR 6.1 không triển khai danh sách email allowlist ở DB. Hệ thống chỉ chặn tạo tài khoản mới ngoài `google`; Google OAuth chế độ *Testing* không phải hàng rào giới hạn người tham gia: Google có ngoại lệ với các scope đăng nhập cơ bản (`openid`, `email`, `profile`). PR này không bảo đảm beta chỉ dành cho người được mời; nếu cần phải kiểm soát quyền ở phía server/DB.
- **Bẫy tên miền:** `https://novemore-staging.vercel.app` hiện đang trỏ tới Supabase **Production** (`mnoaodcjlelzgjmvremz`), **KHÔNG phải** Supabase Staging (`aiovnjaitjtxnyumkohd`). Tuyệt đối không chạy thử nghiệm phá hủy hoặc test bật/tắt hook trên domain này.
- **Protection Gap Window (`Merged ≠ Rolled out`):** Việc merge PR 6.1 vào `main` và deploy Vercel **không tự động** cài hoặc bật Postgres Auth Hook trên Supabase Dashboard. Luôn tồn tại khoảng trống bảo vệ cho tới khi hoàn tất chạy tay `auth_hardening_hook.sql` và bật hook trên Dashboard đúng môi trường.

### 4. Thứ tự rollback cứng & kịch bản test rollback thật
- **Thứ tự rollback cứng:** `Dashboard (tắt Before User Created Hook) → SQL DOWN (auth_hardening_hook_down.sql) → App (revert frontend)`.
- **Kịch bản test rollback thật trên Staging:** `Tắt Hook → chạy SQL DOWN → chạy SQL UP → Bật lại Hook`, xác nhận mỗi bước không lỗi và hành vi chặn/cho phép khớp đúng trạng thái.
- **Lưu ý ca Google trùng email cũ:** Trigger `on_auth_user_created` (`public.handle_new_user()`) chỉ chạy `after insert on auth.users`; khi Supabase liên kết Google với email đã tồn tại trong `auth.users`, `handle_new_user()` không chạy lại và không ghi đè `profiles` cũ. Ca này bắt buộc kiểm thử thực tế trên Staging (`CHƯA TEST`).

---

## Addendum — PR 6.2: Chống spam Hội đồng

- Chỉ triển khai tiếp sau PR 6.1 đã review/merge và hoàn tất rollout Auth Hook Production. Giữ phạm vi Staging `aiovnjaitjtxnyumkohd` cho toàn bộ test phá hủy; không chạy test trên Production.
- Bài đăng: tiêu đề 1–150, nội dung 1–2000; bình luận 1–1000 ký tự Unicode code point sau ECMAScript trim (tab, xuống dòng, NBSP, Unicode whitespace). UI, DataService và PostgreSQL đồng nhất. Không áp độ dài tối thiểu khác 1; kiểm tra dữ liệu cũ trước khi thêm CHECK, dừng thay vì sửa dữ liệu cũ.
- Rate limit DB theo từng tài khoản & hành động (bài: 30 giây, 5/60 phút; bình luận: 10 giây, 15/60 phút), không phụ thuộc ẩn danh; khóa giao dịch nguyên tử và trạng thái riêng để xóa bài không reset hạn mức. `NV400` validation, `NV429` kèm `retry_after` giây; UI giữ nội dung và hiển thị thời gian chờ, lỗi không biết dùng thông báo chung.
- Trigger BEFORE INSERT/UPDATE chặn trước trigger điểm; cấm sửa author_id/created_at. Lượt thành công bài/bình luận khi đã ghép đôi +5; lượt từ chối +0, like/helpful không cộng điểm. Role quản trị DB seed trực tiếp được miễn rate limit theo điều kiện role chặt nhưng vẫn phải qua CHECK.
- Giữ `council_feed` không trả author_id, cả bài và bình luận ẩn danh với người đọc. Authenticated không SELECT trực tiếp bảng gốc hay bảng rate limit. Không đổi Phase 1–5, Auth Hook PR 6.1, localStorage ngoài DataService, hoặc dữ liệu dự án.
- UP `supabase/phase6_2_council_antispam.sql` idempotent; DOWN `supabase/phase6_2_council_antispam_down.sql` đối xứng, thứ tự DB trước → App sau. Trước merge: toàn bộ gate PR 6.2 trong RELEASE_CHECKLIST phải PASS trên cùng SHA đúng Preview/Staging; không dùng ngoại lệ Phase 5. Production chỉ chạy tay UP sau merge và duyệt riêng.

## 5. Phase 7.2 — PWA-A khi có mạng (lịch sử trước merge #15)

Mốc đối chiếu ngày 27/12/2026 là main `600dbfbe` (#13 đã merge có điều kiện), đã gồm disclosure #14 (`35f4d322`). Các ghi chú Draft/HOLD và kết quả ở mục 4 của SPEC và mục 6 của checklist ghi nhận từng đợt trước. Giữ nguyên các ca **CHƯA TEST**. AI Production vẫn **HOLD**, chưa được duyệt.

### Cài đặt và điều hướng

Ở mốc này, React/Vite dùng `index.html` với `viewport-fit=cover` và màu chủ đề, chưa liên kết manifest. PWA-A cần manifest cùng origin HTTPS, tên đầy đủ và tên ngắn NoVemore, `start_url` và `scope` đều là `/`, `display: standalone`, màu nền và màu chủ đề phù hợp. Cung cấp PNG 192×192 và 512×512, biểu tượng maskable có vùng an toàn và apple-touch-icon 180×180. Kiểm tra tên, hình và cửa sổ khi mở từ biểu tượng trên từng nền tảng ở mục 7 checklist.

`App.jsx` đọc pathname, dùng History API và popstate cho `/privacy`, `/terms`. Các tab trong ứng dụng dùng trạng thái React. Giữ rewrite SPA của Vercel cho đường dẫn trực tiếp, kiểm tra riêng để manifest và ảnh không nhận HTML. Giữ khoảng đệm safe area của BottomNav và nội dung, kiểm tra thêm mép trên, hai cạnh ngang, hộp thoại và bàn phím.

### Phiên và dữ liệu

- Giữ `AuthProvider`, `useAuth` và `onAuthStateChange` của AuthContext. Google OAuth dùng `redirectTo: window.location.origin`. Sau bước xác thực Supabase, ứng dụng phải trở về đúng origin HTTPS Preview khởi tạo. Không ép chuyển miền, sao chép token hay giả định Safari và ứng dụng màn hình chính chia sẻ phiên.
- UI gọi qua `src/services` và `DataService`. Giữ RLS, quyền theo người dùng/cặp đôi và khóa `novemore.v2.*` hiện có (gồm `novemore.v2.settings`). Không thêm kho phiên hoặc bản sao dữ liệu riêng.
- Khi đăng xuất, khóa giao diện trước khi gọi máy chủ. DataService quản lý các khóa novemore.v2.authLock (mã lần khóa), novemore.v2.authGrant (mã lần khóa và ID người dùng đã xác thực lại), novemore.v2.authRevoked (mã lần khóa đã hoàn tất đăng xuất), và novemore.v2.oauthIntent trong sessionStorage của tab chuyển hướng. Không lưu token trong các dấu này. Khi chưa xác nhận thu hồi, chỉ báo đã khóa cục bộ. Tab khác, reload và trang khôi phục phải kiểm tra khóa trước khi hiện dữ liệu. Chỉ xác thực mới được cấp quyền sau khóa.
- Giữ `snapshot` và `watchCouple` cho Realtime, luồng `requestTarot`, disclosure, hạn mức, lịch sử và quy tắc cộng điểm. Mở lại ứng dụng không được tự rút bài, trừ lượt hay cộng điểm.
- Loại PWA-B khỏi đợt này. Không đăng ký service worker (SW), cache ngoại tuyến, đồng bộ nền hoặc push. Offline Demo của Tarot không bảo đảm ứng dụng mở được khi mất mạng.

## 6. Phase 7.2 — PWA-B trên nền #15

PR #15 đã bổ sung manifest, biểu tượng và thẻ meta standalone tại mốc main ở đầu tài liệu. Ngoại lệ về thông tin thiết bị chỉ áp dụng cho #15. Các yêu cầu dưới đây **CHƯA TEST** và phải nghiệm thu riêng theo checklist mục 8. AI Production vẫn **HOLD**.

### 6.1. Phạm vi bộ nhớ đệm

- Chỉ xử lý GET cùng origin thuộc danh sách cho phép. Với `/index.html` và điều hướng công khai như `/`, `/privacy`, `/terms`, dùng **Network First**. Chỉ dự phòng khi mất kết nối bằng trang HTML ẩn danh cố định đã xác minh. Không lưu phản hồi điều hướng theo URL người dùng, không che lỗi xác thực hoặc lỗi máy chủ. Nếu chưa có bản an toàn, báo không thể mở ngoại tuyến.
- **Cache First** chỉ dành cho danh sách cố định tài nguyên công khai có hash nội dung trong tên tệp của bản build. Không suy ra tính công khai từ phần mở rộng. Manifest, icon không hash và mã SW không thuộc nhóm này.
- Kiểm tra trước khi tra cache và trước khi ghi. Bỏ qua yêu cầu khác origin, phương thức khác GET, URL có query nhạy cảm hoặc không xác định, Authorization, JWT, OAuth/callback, Supabase (Auth, REST, Storage, Realtime, Edge), Gemini, Tarot và mọi dữ liệu cá nhân. Không ghi phản hồi riêng tư, chứa token, `private`, `no-store`, chuyển hướng, opaque, khác 200 hoặc sai MIME. Không lưu bản sao hay ghi log nội dung nhạy cảm. Vì SW không thấy fragment, ứng dụng phải xử lý callback có hash trước khi hiển thị dữ liệu và không phát lại callback khi ngoại tuyến.

Áp dụng cùng quy tắc khi cài SW, tải theo yêu cầu và đọc lại. Đối chiếu URL đã chuẩn hóa với danh sách chính xác của bản build trước khi tải hoặc tra cache. Không dùng tiền tố thư mục hay tự lấy liên kết từ HTML trả về. Tải tài nguyên công khai không kèm thông tin xác thực. Kiểm tra lại phản hồi trước khi dùng, kể cả khi đã lưu. Trang dự phòng là HTML ẩn danh độc lập, không khởi chạy ứng dụng, đọc phiên hoặc phụ thuộc JS/CSS tải từ mạng.

Sinh danh sách cho phép từ đầu ra của trình đóng gói. Chỉ nhận tài nguyên công khai có hash và ngoại lệ duy nhất `/offline.html` dành cho dự phòng. Không lưu `/` hoặc `/index.html` làm phương án thay thế. Dùng `credentials: 'omit'` cho cả tải trước và tải tài nguyên công khai khi trượt cache. Khi ghi và đọc, yêu cầu URL phản hồi khớp chính xác URL dự kiến cùng origin, đúng MIME, trạng thái 200, không chuyển hướng và không có chỉ thị `private` hoặc `no-store` bất kể hoa thường. Bỏ qua bản lưu sai, không trả về ứng dụng khi thiếu trang ngoại tuyến hợp lệ.

### 6.2. Phiên, mất mạng và kết nối lại

Trang dự phòng chỉ báo trạng thái mất mạng và cho thử lại. Không hiện hồ sơ, cặp đôi, bài Tarot hay dữ liệu phiên trước. Khi đăng xuất kể cả lúc mất mạng, khóa giao diện riêng tư ở mọi tab, ngừng đăng ký phiên cũ và bỏ qua phản hồi đến muộn. Không tự khôi phục tài khoản cũ khi có mạng. Chỉ mở dữ liệu sau khi xác minh lại đúng người và cặp. Giữ AuthContext, DataService, `novemore.v2.*`, RLS và Realtime qua `snapshot` và `watchCouple`.

Không báo đã lưu khi chưa có xác nhận, không xếp hàng ghi nền. Nếu mất kết nối giữa lúc lưu, báo chưa rõ kết quả và đối chiếu trạng thái máy chủ trước khi cho thử lại. Không tự gửi lại, rút Tarot, trừ lượt, ghi lịch sử, cộng điểm hay tạo đăng ký Realtime trùng.

### 6.3. Cập nhật và quay lui

Trên cùng origin, cài V2 vào cache riêng theo phiên bản. Nếu cài lỗi, giữ V1 hoạt động. Để V2 chờ khi còn tab V1, kể cả standalone. Báo có bản mới và hướng dẫn hoàn tất chỉnh sửa hoặc lưu rồi đóng mọi cửa sổ cũ trước khi mở lại. Không ép kích hoạt, giành quyền điều khiển hoặc tự tải lại khi đang sửa hay lưu. Chỉ dọn cache cũ thuộc đúng ứng dụng sau khi không còn máy khách cần dùng.

- Giữ trạng thái bản nháp sau khi rời ô nhập, chuyển tab hoặc đưa ứng dụng xuống nền. Chỉ coi bản nháp đã xử lý khi người dùng chủ động bỏ hoặc máy chủ xác nhận lưu. Lỗi, mất phản hồi và hết thời gian chờ không đồng nghĩa đã lưu.
- Một tab đồng ý cập nhật không đại diện cho các cửa sổ khác. Tab nền, bị treo hoặc không phản hồi vẫn có thể đang sửa hoặc lưu. Chỉ thông báo và chờ đóng hết máy khách V1, không gọi `skipWaiting()`, `clients.claim()` hay tải lại để vượt qua bước chờ.
- Mỗi bản build có tên cache riêng. Đợi ghi xong và xác minh đủ tài nguyên bắt buộc trước khi cài thành công. Nếu thiếu, giữ nguyên SW và cache V1. Khi nâng cấp hoặc quay lui, đối chiếu tên cache với danh sách bản build do SW quản lý. Không xóa theo tiền tố hoặc suy ra phiên bản còn dùng từ thứ tự tên cache.

Mỗi lần build phải tạo ID cache khác nhau dù cùng SHA. Nếu dấu giữ chỗ cho ID hoặc danh sách tài nguyên thiếu, sai, lặp ngoài dự kiến hoặc còn sót trong SW xuất ra, build phải thất bại. Kiểm tra tên cache thực sự được mở thay vì chỉ so chuỗi trong tệp. Cài đặt lỗi chỉ được dọn phần riêng của bản mới, không ghi đè hoặc xóa tài nguyên của bản đang chạy.

`draftGuard` theo dõi từng biểu mẫu và phiên bản nội dung. Mỗi lần sửa tăng phiên bản. Gắn lần lưu với đúng biểu mẫu và phiên bản lúc gửi. Xác nhận cũ không xóa cảnh báo cho nội dung mới hay biểu mẫu khác. Khi trang được giữ trong bộ nhớ quay lại của trình duyệt (BFCache), không coi `pagehide` có `persisted` là đóng tab. Đồng bộ lại khi `pageshow`. Nếu không có BroadcastChannel hoặc chưa nhận phản hồi, không khẳng định các tab khác đã lưu xong.

Khi quay lui, khôi phục bản ổn định và phục vụ SW sửa lỗi tại chính URL và scope đã đăng ký. Nếu cần ngừng SW, dùng bản thay thế chỉ chuyển tiếp ra mạng, dọn đúng cache thuộc ứng dụng rồi hủy đăng ký của chính nó. Giữ đường dẫn SW cho máy quay lại muộn. Xác minh lại sau khi đóng và mở mọi tab. Không xóa toàn bộ dữ liệu origin, phiên hoặc dữ liệu người dùng.
