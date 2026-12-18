# NoVemore · Phase 2

Không gian giúp các cặp đôi (và người đang tìm hiểu) tăng độ gần gũi. Chạy hoàn toàn trên trình duyệt, không cần backend, không cần tài khoản.

## Chạy

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # build production vào dist/
```

Yêu cầu: Node 18+. Camera cần `localhost` hoặc `https` (giới hạn bảo mật của trình duyệt); nếu không có camera vẫn dùng được bằng cách tải ảnh lên.

## Điều hướng

| | Desktop (≥ md) | Mobile |
| --- | --- | --- |
| Nav | Sidebar cố định 264px bên trái, chia nhóm Không gian / Giải trí / Khác | BottomNav kính mờ, 4 mục chính |
| Phase 2 | Vào trực tiếp từ sidebar | Vào qua trang **Khám phá** (mục "Khám phá" sáng đèn khi đang ở trong) |

Khi ở trạng thái không phải `Người yêu`, mục "Tình trạng cặp đôi" bị ẩn khỏi cả sidebar và bottom nav.

## Cấu trúc

```
src/
  App.jsx                    # routing tab, sidebar/bottomnav, cấp điểm, toast
  services/
    DataService.js           # LỚP DỮ LIỆU DUY NHẤT (localStorage)
    TarotService.js          # luận giải offline + gọi Gemini BYOK
  lib/
    constants.js             # 4 trạng thái quan hệ
    intimacy.js              # 4 cấp độ + tiến trình
    milestones.js            # đếm ngày, cột mốc, format vi-VN
    photobooth.js            # 4 khung canvas, ghép dải ảnh, chụp webcam
    leaderboard.js           # công thức điểm tổng hợp 3 yếu tố
  data/
    decks.js                 # 3 bộ thẻ câu hỏi (31 thẻ)
    tarot.js                 # 22 lá Ẩn Chính + câu hỏi gợi ý
    leaderboard.js           # 10 cặp đôi mẫu
  components/
    Sidebar / BottomNav / PageHeader / Brand / BackgroundDecor / Toast
    Onboarding / CoupleTab / PlayTab / DiscoverTab / SettingsTab / AnniversaryModal
    TarotTab / PhotoboothTab / LeaderboardTab
```

## Lớp dữ liệu

Mọi đọc/ghi `localStorage` nằm trong `src/services/DataService.js`; component không gọi `localStorage` trực tiếp. Khi chuyển sang Supabase chỉ cần thay phần thân của `DataService`.

```js
// hồ sơ & tiến trình
getUser() saveUser(patch) getChecklist() saveChecklist(list)
addChecklistItem(text) toggleChecklistItem(id) removeChecklistItem(id)
getIntimacy() updateIntimacy(delta, reason)
awardChecklist() awardCard() awardTarot() awardPhoto()
getStats()

// Phase 2
getSettings() saveSettings(patch) getApiKey() saveApiKey(key) clearApiKey()
getTarotHistory() addTarotSession(session) clearTarotHistory()
getPhotoStats() addPhotoSession(session)
resetAll()
```

Khoá lưu: `novemore.v2.{user,checklist,intimacy,settings,tarot,photos}`. Dữ liệu Phase 1 (`novemore.v1.*`) được tự động migrate sang v2 một lần.

Không lưu ảnh vào localStorage (chỉ đếm số dải ảnh đã in) để tránh tràn quota.

## Tính năng

### Phase 1 (giữ nguyên)
- Onboarding 4 trạng thái, form người yêu hiện động.
- Đếm ngày yêu + popup kỷ niệm + 3 cột mốc gần nhất.
- Độ thân thiết 4 cấp (Mới chớm nở → Ăn ý → Gắn kết → Tri kỷ).
- Checklist 6 gợi ý, tick +5, thêm/xoá.
- 3 bộ thẻ flashcard pass & play, +10 mỗi thẻ.
- Cài đặt: hồ sơ, chuyển nhanh trạng thái, đặt lại dữ liệu.

### Phase 2
**Tarot tình yêu** — 22 lá Ẩn Chính tiếng Việt (từ khoá xuôi/ngược + ý nghĩa tình yêu). Nhập câu hỏi hoặc chọn gợi ý → rút 1 lá hoặc 3 lá (Quá khứ – Hiện tại – Tương lai) → lật thẻ 3D → luận giải.
- Có Gemini API key: gọi `generateContent` với prompt tiếng Việt, hiển thị tên model.
- Chưa có key / key lỗi / quá 30s: tự động dùng bản luận giải offline sinh từ chính bộ bài, kèm ghi chú lý do. Không bao giờ chặn người dùng.
- Mỗi lượt trải: +8 điểm thân thiết, lưu vào lịch sử (tối đa 20 lượt).

**Photobooth** — webcam qua `getUserMedia` (mirror), hoặc tải ảnh từ máy. 4 khung vẽ bằng Canvas: Pastel Kiss, Polaroid, Film Strip, Lilac Dream — mỗi khung in ngày chụp và chữ NoVemore. Gợi ý tạo dáng (SVG overlay) bật/tắt được. Đếm ngược 3-2-1 + nháy sáng, ghép 3 khung vào dải, tải `.png`. Đủ 3 khung: +10 điểm.
- Từ chối quyền camera, không có camera, camera bận, trình duyệt không hỗ trợ → thông báo rõ ràng + vẫn tải ảnh lên được.

**Bảng xếp hạng** — 10 cặp mẫu + chèn vị trí người dùng khi ở trạng thái `Người yêu`.
Điểm tổng hợp 0–1000, chuẩn hoá theo cặp cao nhất trong bảng:

```
score = 400 × (ngày / max ngày) + 250 × (việc / max việc) + 350 × (điểm / max điểm)
```

Kèm podium top 3, bảng đầy đủ và phần giải thích trọng số cho người dùng.

## BYOK & quyền riêng tư

API key Gemini do người dùng tự dán trong **Cài đặt → Trợ lý AI (BYOK)**, lưu bằng `DataService` trong `localStorage` máy đó và chỉ gửi trực tiếp tới `generativelanguage.googleapis.com`. Không có server trung gian, không có key mặc định trong mã nguồn.
Model mặc định là `auto`: ứng dụng đọc `GET /v1beta/models` để chọn model Flash khả dụng, nên không gãy khi Google đổi tên model.
