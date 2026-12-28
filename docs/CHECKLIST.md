# NoVemore — PR #13 (7.1) · Draft / HOLD

Cần review độc lập của Dot và bằng chứng trên cùng SHA của Preview và Staging `aiovnjaitjtxnyumkohd`. Kết quả local không thay thế kiểm thử thật. Ghi SHA, môi trường và bằng chứng tại [RELEASE_CHECKLIST](RELEASE_CHECKLIST.md), mục 6, gồm cả sáu ca hồi quy bắt buộc.

## Bảy nhóm kiểm thử AI Tarot

Base sau #14 là `35f4d3229b97ab1d1034932da2fdf43236c90988`. Kết quả d726c50 chỉ là lịch sử. Ghi kết quả từng ca ở [PR #13](https://github.com/DW1804/NoVemore/pull/13) kèm SHA, URL chính xác, giờ ICT và bằng chứng đã ẩn bí mật. Bảng này là trạng thái trước nghiệm thu.

| Nội dung | Trạng thái | Bằng chứng |
| --- | --- | --- |
| CI, test, build, Deno check, quét secret và dọn BYOK giữ settings/lịch sử | CHƯA TEST | |
| JWT thiếu/sai 401, giả user_id, origin 403 và preflight | CHƯA TEST | |
| Payload sai 400 trước quota, Unicode và rút 1/3 lá trên màn hình 390px | CHƯA TEST | |
| Trên 3 request song song chỉ 3 gọi AI, 429 Offline 0/3, reset ICT | CHƯA TEST | |
| Lỗi Gemini, body chậm, hoàn lượt, đối soát refund lỗi, timeout 15s/20s | CHƯA TEST | |
| AI và Offline +8 đúng một lần mỗi lượt, retry, đổi tab, rút mới | CHƯA TEST | |
| UP/DOWN/UP, ACL/RLS và bảo toàn tarot_sessions | CHƯA TEST | |

Đối chiếu [SPEC §4.3](SPEC.md) khi kiểm thử Gemini. Xác nhận server dùng `gemini-2.5-flash` khi `GEMINI_MODEL` không được đặt hoặc là chuỗi rỗng (`""`). Server không gọi `trim()` nên dùng nguyên giá trị nếu chuỗi chỉ chứa khoảng trắng. Khi hoàn lượt, phản hồi Offline có `remaining_quota: null`.

## Phase 5 — GO WITH CONDITIONS

Giữ 8 PASS, 0 FAIL. Hai ca thiếu bằng chứng không tạo ngoại lệ cho PR #13.

| Nội dung | Trạng thái |
| --- | --- |
| Đo riêng độ trễ thêm việc checklist theo cả hai chiều | CHƯA TEST |
| Loại trừ polling 15 giây khi xóa việc chưa tick | CHƯA TEST |
