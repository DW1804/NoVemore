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


---

## 4. PR 6.1 — Auth Hardening (Nhánh B) Checklist

> **Gate PR 6.1:** mọi ca bắt buộc PASS trên cùng SHA, đúng Preview và Supabase Staging. Không dùng ngoại lệ Phase 5.

> **Giữ nguyên Phase 5:** `GO WITH CONDITIONS` (`8 PASS, 0 FAIL, 2 CHƯA TEST`) — (1) độ trễ riêng khi thêm việc checklist hai chiều; (2) chưa loại trừ polling 15s khi xóa việc chưa tick.

- [ ] **Trước khi bật Hook trên Staging:** mở nút **Docs** tại *Authentication → Hooks* trên project Staging `aiovnjaitjtxnyumkohd` để xác nhận cấu trúc payload thực tế (`event->'user'->'app_metadata'->>'provider'`).
- [ ] **Cảnh báo tên miền:** không dùng `https://novemore-staging.vercel.app` để test Staging vì domain này đang trỏ Production `mnoaodcjlelzgjmvremz`.
- [ ] **Protection Gap Window:** ghi rõ thời điểm merge, thời điểm chạy SQL UP và thời điểm bật Hook trên Dashboard (`Merged ≠ Rolled out`).
- [ ] **Thứ tự rollback cứng:** `Dashboard (tắt Hook) → SQL DOWN → App`.

| Ca kiểm thử PR 6.1 (Staging / Preview) | Kết quả | Bằng chứng / Ghi chú |
| --- | --- | --- |
| Đăng ký Email mới bị chặn ở cả UI (không còn tab) và API (`Before User Created` trả 403) | CHƯA TEST | |
| Gọi trực tiếp signInWithOtp với email mới bị chặn, không tạo auth.users/profiles; signUp bị từ chối cũng không tạo dòng mới | CHƯA TEST | |
| Đăng nhập Email cũ vẫn hoạt động bình thường | CHƯA TEST | |
| Thông báo lỗi đăng nhập Email không lộ email tồn tại (*user enumeration*) | CHƯA TEST | |
| Đăng nhập Google tài khoản mới tạo user & `profiles` thành công; Google cũ giữ nguyên phiên và profile | CHƯA TEST | |
| **Google trùng email cũ:** không tạo profile trùng, giữ ID tài khoản / `profiles` / `couple_id` và dữ liệu cũ | CHƯA TEST | |
| Test rollback thật trên Staging: `Tắt Hook → DOWN → UP → Bật Hook`; sau đó thử lại email mới bị chặn và Google mới đăng nhập được | CHƯA TEST | |
| Hồi quy Preview 1/6: Google Login quay về đúng Preview URL với phiên hợp lệ | CHƯA TEST | |
| Hồi quy Preview 2/6: Ghép đôi / pending → active / đổi ngày bắt đầu / hủy ghép đôi và dọn kênh Realtime | CHƯA TEST | |
| Hồi quy Preview 3/6: Checklist thêm/tick/bỏ tick/xóa & điểm thân thiết | CHƯA TEST | |
| Hồi quy Preview 4/6: Mất mạng hoặc đưa app xuống nền rồi mở lại, dữ liệu tự đồng bộ | CHƯA TEST | |
| Hồi quy Preview 5/6: Photobooth Story `9:16` / chia sẻ / tải dự phòng | CHƯA TEST | |
| Hồi quy Preview 6/6: Tarot demo & lịch sử 20 lượt, rút mới → xem chi tiết → xóa → reload | CHƯA TEST | |

---

## 5. PR 6.2 — Chống spam Hội đồng Checklist

> PR 6.1 đã merge `7052987`, Staging gate PASS theo [báo cáo PR #11](https://github.com/DW1804/NoVemore/pull/11). Production rollout Auth Hook là bước độc lập, cần xác nhận trước khi chốt PR 6.2. Hai mục Phase 5 CHƯA TEST được giữ nguyên.

- [ ] Ghi head SHA, đúng Preview và project Staging `aiovnjaitjtxnyumkohd`, build/test xanh, diff không secret/file rác. Thêm exact Redirect URL; dọn URL tạm sau merge.
- [ ] Xác nhận PR 6.1 đã rollout Production (không test phá hủy Production).
- [ ] Kiểm tra dữ liệu legacy trước migration; chạy UP và chạy lại UP trên Staging không đổi dữ liệu, quyền hoặc hạn mức hiện có. Test DOWN → UP trên Staging, xác minh đúng object và không mất dữ liệu ứng dụng; không rollback Auth Hook.

| Ca thử PR 6.2 | Kết quả | Bằng chứng |
| --- | --- | --- |
| Bài/bình luận trắng Unicode, quá dài bị từ chối cả UI/API; nội dung hợp lệ (có emoji) được lưu sau trim | CHƯA TEST | |
| Bài 30s/5 mỗi 60 phút và bình luận 10s/15 mỗi 60 phút độc lập; public/ẩn danh, cùng tài khoản vs khác tài khoản | CHƯA TEST | |
| Gửi đồng thời từ hai request cùng người & hành động: chỉ một thành công, không reset bằng xóa-bài-đăng-lại | CHƯA TEST | |
| Trần cửa sổ và thời gian chờ lớn hơn khi trùng cooldown, hết hạn thử lại thành công | CHƯA TEST | |
| Cặp đang liên kết: bài/bình luận hợp lệ +5, mọi lượt bị chặn +0; like/helpful không cộng điểm/chống trùng | CHƯA TEST | |
| UI hiện thông báo và cooldown phù hợp, giữ nội dung, không gửi lặp | CHƯA TEST | |
| Authenticated không sửa author_id/created_at, không SELECT raw council_posts/council_comments/council_rate_limits | CHƯA TEST | |
| Tài khoản thứ hai đọc council_feed: bài/bình luận ẩn danh không có author_id, hiển thị “Thành viên ẩn danh” | CHƯA TEST | |
| Hồi quy 1–6 (Google Login, ghép/hủy, checklist/điểm, reconnect, Story PNG/chia sẻ/hủy, lịch sử Tarot) | CHƯA TEST | |

Không merge khi còn ca bắt buộc FAIL/CHƯA TEST. Rollout Production chỉ chạy tay sau merge; ghi thời điểm riêng. Rollback DB DOWN trước khi revert App.

## 6. PR 7.1 — AI Tarot (Draft / HOLD)

Dot review độc lập và tất cả ca trên cùng SHA Preview / Staging `aiovnjaitjtxnyumkohd` phải PASS trước merge. Hai ca Phase 5 vẫn CHƯA TEST, không miễn kiểm tra Phase 7.

Base sau #14 là `35f4d3229b97ab1d1034932da2fdf43236c90988`. Kết quả d726c50 chỉ là lịch sử. Ghi kết quả từng ca ở [PR #13](https://github.com/DW1804/NoVemore/pull/13) kèm SHA, URL chính xác, giờ ICT và bằng chứng đã ẩn bí mật. Bảng này là trạng thái trước nghiệm thu.

| Ca nghiệm thu | Kết quả | SHA và bằng chứng |
| --- | --- | --- |
| CI, test, build, Deno check, quét secret và dọn BYOK giữ settings/lịch sử | CHƯA TEST | |
| JWT thiếu/sai 401, giả user_id, origin 403 và preflight | CHƯA TEST | |
| Payload sai 400 trước quota, Unicode và rút 1/3 lá trên màn hình 390px | CHƯA TEST | |
| Trên 3 request song song chỉ 3 gọi AI, 429 Offline 0/3, reset ICT | CHƯA TEST | |
| Lỗi Gemini, body chậm, hoàn lượt, đối soát refund lỗi, timeout 15s/20s | CHƯA TEST | |
| AI và Offline +8 đúng một lần mỗi lượt, retry, đổi tab, rút mới | CHƯA TEST | |
| UP/DOWN/UP, ACL/RLS và bảo toàn tarot_sessions | CHƯA TEST | |
| Banner, /privacy, /terms dùng AI máy chủ, không hướng dẫn BYOK | CHƯA TEST | |
| Google Login | CHƯA TEST | |
| Ghép và hủy ghép đôi | CHƯA TEST | |
| Checklist và điểm | CHƯA TEST | |
| Phục hồi kết nối | CHƯA TEST | |
| Story 9:16 | CHƯA TEST | |
| Lịch sử Tarot, xem và xóa | CHƯA TEST | |

**Trước rollout Production**, xác nhận disclosure #14 được duyệt và model hoạt động. Staging d726c50 trả 404 với mặc định và thành công với `GEMINI_MODEL=gemini-flash-lite-latest`.

Đo baseline trước khi thử. Dừng nếu quota chứa dữ liệu ngoài fixture. Rollback App về Offline và xác nhận hết traffic → gỡ Edge → SQL DOWN → UP → Edge đúng SHA → Preview. Đối chiếu tarot_sessions sau từng bước và dọn riêng fixture.


## 7. Phase 7.2 — PWA-A

Mục này áp dụng riêng cho PWA-A trên nền #13 và #14 đã merge. Giữ nguyên bằng chứng lịch sử ở mục 6. Không chạy các bước thay đổi cấu hình, SQL, Edge hay Production trong đợt này.

Ghi riêng từng ca theo mẫu **SHA đầy đủ | URL deployment | ngày giờ | thiết bị, OS, trình duyệt và phiên bản | tab/standalone | thao tác và kết quả thực tế | PASS/FAIL/CHƯA TEST | ảnh hoặc log đã che dữ liệu nhạy cảm**. Bỏ query, fragment, mã OAuth và token khỏi bằng chứng. Khi đổi SHA hoặc origin, chạy lại trên bản mới.

### 7.1. Local — CHƯA TEST trên bản tích hợp PWA-A

- [ ] Chạy `npm test`, `npm run build`, `git diff --check`, ghi mã thoát. Kiểm tra tệp trong dist theo SPEC mục 5, kích thước ảnh, liên kết manifest và apple-touch-icon. Không có đăng ký SW hoặc cache PWA-B.
- [ ] Soát diff để loại trừ secret, thay đổi env, DB, RLS, Auth, hợp đồng dịch vụ và logic điểm. Build local không chứng minh cài đặt hoặc OAuth thành công.

### 7.2. Vercel Preview — CHƯA TEST

- [ ] Đối chiếu SHA với deployment HTTPS và chỉ dùng Supabase Staging `aiovnjaitjtxnyumkohd`. Kiểm tra origin chính xác trong Redirect URLs và quyền truy cập Edge nếu dùng. Dừng nếu thiếu cấu hình hoặc sai đích. Không dùng localhost, wildcard hay Production (kể cả `novemore-staging.vercel.app`).
- [ ] Trước và sau Google OAuth, tải lại Preview và kiểm tra trong DevTools. Trang không bị service worker kiểm soát (`navigator.serviceWorker.controller === null`). Cache Storage của origin không chứa URL OAuth, token hoặc dữ liệu cá nhân. Chỉ ghi kết quả, không lưu URL callback, nội dung cache hay bí mật vào bằng chứng.
- [ ] Manifest và từng icon trả 200, đúng MIME và nội dung, không bị rewrite sang HTML. Kiểm tra scope, URL mở, display, màu và cảnh báo cài đặt. Mở trực tiếp, tải lại và quay lại từ `/`, `/privacy`, `/terms` trước và sau đăng nhập.
- [ ] Với tài khoản thử, kiểm tra quyền truy cập đúng cặp, Realtime giữa hai phiên, cài đặt sau tải lại, banner trước rút Tarot, lịch sử và điểm. Đối chiếu trước/sau mở lại để phát hiện đăng ký lặp, mất dữ liệu hoặc phát sinh lượt và điểm ngoài ý muốn.

### 7.3. Thiết bị thật trên cùng Preview

| Nền tảng | Thao tác và điều kiện đạt | Kết quả |
| --- | --- | --- |
| Android Chrome | Chọn cài ứng dụng, mở từ màn hình chính, kiểm tra tên, icon maskable và cửa sổ standalone. | CHƯA TEST |
| iOS Safari | Kiểm tra đăng nhập trong Safari, dùng Chia sẻ → Thêm vào MH chính, kiểm tra tên và apple-touch-icon. | CHƯA TEST |
| iOS standalone | Mở từ biểu tượng, đăng nhập từ chính ứng dụng và kiểm tra phiên khi quay lại từ Safari. Chỉ Safari có phiên thì ca standalone chưa đạt. | CHƯA TEST |
| Desktop Edge | Cài từ menu Ứng dụng, đóng trình duyệt, mở lại từ hệ điều hành trong cửa sổ riêng, kiểm tra icon và đổi kích thước. | CHƯA TEST |

- [ ] Trên mỗi nền tảng, thử riêng tab và standalone. Đăng nhập Google phải về đúng origin HTTPS Preview ban đầu, đúng tài khoản, không lặp đăng nhập. Tải lại, chuyển nền, đóng hẳn và mở lại trong cùng chế độ phải giữ phiên. Đăng xuất rồi mở lại phải yêu cầu đăng nhập. Ghi rõ nơi nhận callback và nơi có phiên.
- [ ] Trên điện thoại xoay dọc/ngang, mở bàn phím và hộp thoại. Tai thỏ, thanh Home và thanh điều hướng không che nội dung hoặc nút. Không dùng giả lập để đánh PASS thiết bị thật.

### 7.4. Điều kiện merge và phát hành sau này

- [ ] Chỉ đề nghị merge khi các ca 7.1–7.3 đạt trên cùng bản tích hợp, có bằng chứng và review phạm vi. FAIL hoặc CHƯA TEST giữ trạng thái chờ, ghi lỗi và người phụ trách. Không suy diễn PASS từ #13/#14.
- [ ] **Production tương lai — CHƯA TEST.** Sau merge và phê duyệt riêng, ghi deployment ổn định để quay lui, phát hành SHA đã duyệt, kiểm tra cài mới, bản đã cài, OAuth, phiên và dữ liệu trên miền phát hành. Không tự bật AI.
- [ ] Nếu mở ứng dụng lỗi, sai origin, mất phiên hoặc sai dữ liệu, dừng phát hành và khôi phục deployment ổn định. Kiểm tra lại cả tab và biểu tượng đã cài, ghi SHA/URL trước và sau cùng lỗi còn tồn tại. Không xóa dữ liệu người dùng hay rollback DB cho PWA-A.
