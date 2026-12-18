[HANDOFF_BLOCK]
### Mục tiêu (Goal)
Xây dựng hoàn chỉnh Tab "Hội đồng tư vấn" (Local-First) cho ứng dụng NoVemore: cho phép lọc theo nhóm giới tính/xu hướng tính dục và tag chủ đề, xem 10 bài mẫu tiếng Việt, đăng câu hỏi mới (ẩn danh/công khai), bình luận, thả tim/hữu ích và cộng điểm thân thiết qua `DataService.js`, mở khóa cho cả 4 trạng thái mối quan hệ.

### Tech Stack / Công cụ
- Frontend: React (Vite), Tailwind CSS, `lucide-react` (Theme Pastel ấm áp `#FFFBF7`, `#FDA4AF`, `#DDD6FE`, chữ nâu cocoa).
- Storage: `localStorage` độc quyền qua `src/services/DataService.js` (namespace `novemore.v2.*`).
- Thực thi: Cline (VS Code) chạy lần lượt từng Prompt (T1 -> T4); Codex dự phòng nếu phát sinh bug phức tạp.

### Danh sách Task (T1, T2, T3, T4)
- **T1 (Data & Service):** Tạo `src/data/councilMockData.js` (10 bài mẫu) và bổ sung 6 hàm + 2 key `novemore.v2.council_*` vào `DataService.js`. *Đầu ra:* Service đọc/ghi/cộng điểm hoạt động, không ảnh hưởng dữ liệu Phase 1 & 2.
- **T2 (UI Components):** Tạo `PostCard.jsx`, `CreatePostModal.jsx`, `PostDetailModal.jsx` trong `src/components/council/`. *Đầu ra:* 3 component chuẩn theme, responsive Desktop/Mobile, không gọi `localStorage` trực tiếp.
- **T3 (Page Integration):** Tạo trang `CouncilPage` tích hợp bộ lọc nhóm/tag, các modal và kết nối `DataService`. *Đầu ra:* Luồng xem/lọc/đăng bài/bình luận/thả tim chạy mượt và lưu bền vững sau khi F5.
- **T4 (Navigation & Build):** Mở khóa tab trên Sidebar (Desktop) và trang Khám phá (Mobile) cho cả 4 trạng thái mối quan hệ, chạy `npm run build` kiểm tra. *Đầu ra:* App build xanh, không vỡ layout cũ.

### Rủi ro cần lưu ý
- **Ghi đè `localStorage`:** Phải dùng key mới (`novemore.v2.council_*`) và kiểm tra kỹ hàm khởi tạo Mock Data để không reset dữ liệu khi người dùng F5.
- **Spam cộng điểm:** Cần check `council_interactions` khi thả tim/hữu ích để tránh người dùng bấm đi bấm lại lấy điểm thân thiết vô hạn.
- **Responsive Mobile:** Thanh lọc nhóm hội đồng có 5 mục nên bắt buộc dùng `overflow-x-auto` (cuộn ngang) để không bị vỡ dòng xấu trên màn hình điện thoại nhỏ.
[/HANDOFF_BLOCK]