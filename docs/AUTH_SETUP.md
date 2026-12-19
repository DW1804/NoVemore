# Hướng dẫn Cấu hình Supabase & Google Login cho NoVemore

Tài liệu này hướng dẫn chi tiết các bước thiết lập cơ sở dữ liệu Supabase, kích hoạt Row Level Security (RLS) và cấu hình xác thực Google OAuth cho dự án **NoVemore**.

---

## Bước 1: Tạo Dự án trên Supabase
1. Truy cập [Supabase Dashboard](https://app.supabase.com/) và tạo một Project mới.
2. Lưu lại **Project URL** và **anon public API key** (sẽ dùng cho file `.env`).

---

## Bước 2: Chạy SQL Schema trong SQL Editor
1. Trong Supabase Dashboard, chuyển đến tab **SQL Editor**.
2. Nhấn **New Query**, sau đó sao chép toàn bộ nội dung từ file `supabase/schema.sql` của dự án dán vào ô soạn thảo.
3. Nhấn **Run** để thực thi. Câu lệnh sẽ tự động:
   - Tạo toàn bộ 8 bảng (`profiles`, `couples`, `checklist_items`, `tarot_sessions`, `activity_counters`, `council_posts`, `council_comments`, `council_likes`).
   - Thiết lập Trigger tự động tạo `profiles` khi có user mới (`auth.users`), tự trích xuất tên và avatar từ Google metadata.
   - Tạo các hàm helper `SECURITY DEFINER` và các hàm RPC (`join_couple_by_code`, `unpair_couple`).
   - Tạo View `leaderboard_view` cho bảng xếp hạng cặp đôi.
   - Bật RLS 100% các bảng và thiết lập chính sách truy cập bảo mật.
   - Chèn dữ liệu mẫu (8 bài viết Hội đồng tư vấn) an toàn (`ON CONFLICT DO NOTHING`).

---

## Bước 3: Cấu hình Google OAuth Login
Để đăng nhập bằng Google hoạt động mượt mà:

### 1. Trên Google Cloud Console (hoặc Google Developers Console):
1. Truy cập [Google Cloud Console](https://console.cloud.google.com/).
2. Tạo hoặc chọn một Project.
3. Vào **APIs & Services** > **OAuth consent screen** (chọn loại *External*, điền tên ứng dụng "NoVemore", email liên hệ).
4. Vào **Credentials** > **Create Credentials** > **OAuth client ID**.
5. Chọn Application type là **Web application**.
6. Tại **Authorized redirect URIs**, thêm đường dẫn callback của Supabase:
   `https://<project-ref>.supabase.co/auth/v1/callback`
   *(Thay `<project-ref>` bằng mã dự án Supabase của bạn)*.
7. Nhấn **Create** và lưu lại **Client ID** và **Client Secret**.

### 2. Trên Supabase Dashboard:
1. Vào **Authentication** > **Providers**.
2. Bật (Enable) nhà cung cấp **Google**.
3. Dán **Client ID** và **Client Secret** từ Google Cloud Console vào.
4. Lưu cấu hình (Save).
5. Vào **Authentication** > **URL Configuration**:
   - Cấu hình **Site URL**: `http://localhost:5173` (hoặc URL production sau này).
   - Thêm các **Redirect URLs** cho phép (ví dụ: `http://localhost:5173/**`).

---

## Bước 4: Thiết lập Biến môi trường Cục bộ
1. Tạo file `.env` tại thư mục gốc của dự án `D:/NoVemore` (dựa trên mẫu `.env.example`).
2. Điền thông tin thực tế của bạn:
   ```env
   VITE_SUPABASE_URL=https://<project-ref>.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJhbGciOi...
   ```
3. File `.env` đã được cấu hình trong `.gitignore` để tránh lộ thông tin bảo mật lên Git.
