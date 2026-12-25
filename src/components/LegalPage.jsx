import { ArrowLeft, FileText, Mail, ShieldCheck } from 'lucide-react';
import BackgroundDecor from './BackgroundDecor';
import Brand from './Brand';

export const CONTACT_EMAIL = 'dvanvu114@gmail.com';

export function resolveLegalRoute(pathname = '') {
  const clean = String(pathname).replace(/\/+$/, '') || '/';
  if (clean === '/privacy') return 'privacy';
  if (clean === '/terms') return 'terms';
  return null;
}

const PRIVACY_SECTIONS = [
  {
    title: '1. Tài khoản và xác thực',
    items: [
      'NoVemore sử dụng Supabase Auth để hỗ trợ đăng nhập bằng Email/mật khẩu hoặc Google OAuth (lưu tại auth.users).',
      'Ứng dụng không tự lưu mật khẩu dạng văn bản thuần trên trình duyệt hay cơ sở dữ liệu ứng dụng.',
    ],
  },
  {
    title: '2. Dữ liệu hồ sơ và cặp đôi',
    items: [
      'Hồ sơ cá nhân (bảng profiles): tên hiển thị (display_name), URL ảnh đại diện (avatar_url), trạng thái mối quan hệ (relationship_status) và mã liên kết cặp đôi (couple_id).',
      'Không gian cặp đôi (bảng couples): mã mời 6 ký tự (invite_code), ngày bắt đầu yêu (start_date), điểm thân thiết (intimacy_points) và trạng thái (pending, active, dissolved).',
    ],
  },
  {
    title: '3. Checklist, Tarot và bộ đếm hoạt động',
    items: [
      'Checklist hoạt động (bảng checklist_items): tiêu đề việc cần làm, trạng thái hoàn thành, người tạo và người đánh dấu hoàn thành.',
      'Lịch sử Tarot (bảng tarot_sessions): câu hỏi, kiểu trải bài (1 hoặc 3 lá), dữ liệu lá bài (cards_json) và nội dung luận giải (reading_text). Giao diện hiển thị tối đa 20 lượt gần nhất do chính bạn tạo. Theo quyền truy cập máy chủ, người đang liên kết cùng cặp với bạn cũng có thể đọc các lượt gắn với cặp đó; lượt không gắn với cặp chỉ chủ sở hữu được đọc. Sau khi hủy ghép đôi, quyền truy cập theo cặp cũ chấm dứt.',
      'Bộ đếm hoạt động (bảng activity_counters): số thẻ bài câu hỏi đã hoàn thành (cards_completed) và số dải ảnh đã tạo (photo_strips_created).',
    ],
  },
  {
    title: '4. Hội đồng tư vấn',
    items: [
      'Bài viết, bình luận, lượt thích và lượt đánh dấu hữu ích được lưu trong các bảng council_posts, council_comments, council_likes và council_helpful.',
      'Khi bạn bật chế độ ẩn danh, tên của bạn được ẩn với người đọc (hiển thị là "Thành viên ẩn danh") thông qua view council_feed. Hệ thống vẫn lưu author_id ở bảng gốc phía máy chủ để phân quyền và chống lạm dụng.',
    ],
  },
  {
    title: '5. Photobooth — không lưu ảnh',
    items: [
      'Ảnh chụp camera và dải ảnh xuất ra (bao gồm khung Story 9:16) chỉ được xử lý trực tiếp trên HTML5 Canvas tại thiết bị của bạn.',
      'NoVemore không tải lên và không lưu ảnh Photobooth trên cơ sở dữ liệu, Supabase Storage hay localStorage. Hệ thống chỉ ghi nhận số lượng dải ảnh đã tạo (photo_strips_created).',
    ],
  },
  {
    title: '6. Khóa Gemini API (BYOK) và dữ liệu gửi tới Google Gemini',
    items: [
      'Lưu trữ khóa: Nếu bạn tự nhập khóa Gemini API cho tính năng Bói Tarot, khóa chỉ được lưu cục bộ trong localStorage (novemore.v2.settings) trên chính trình duyệt đó và không được lưu trên máy chủ NoVemore.',
      'Truyền khóa xác thực: Khi bạn dùng tính năng luận giải AI hoặc kiểm tra kết nối Gemini, trình duyệt sẽ gửi trực tiếp khóa API này tới dịch vụ Google Gemini để xác thực yêu cầu.',
      'Dữ liệu gửi tới Google Gemini khi luận giải AI: tên hiển thị của bạn (nếu có), tên đối phương (nếu có), trạng thái mối quan hệ, câu hỏi bạn nhập và thông tin các lá bài đã rút (tên lá bài, vị trí, chiều xuôi/ngược, từ khoá và ý nghĩa gốc). Việc xử lý các dữ liệu này ở phía Google chịu sự điều chỉnh theo chính sách của Google.',
      'Phạm vi chế độ demo offline của Tarot: mặc định ứng dụng không yêu cầu khóa API và tạo nội dung luận giải Tarot bằng bộ mẫu offline có sẵn trên thiết bị (hoặc tự chuyển về mẫu offline nếu gọi Gemini lỗi/quá hạn). Lưu ý: chế độ offline này chỉ áp dụng cho bước tạo lời giải Tarot; khi đang đăng nhập, kết quả phiên Tarot vẫn được lưu vào bảng tarot_sessions trên Supabase (xem mục 3).',
    ],
  },
  {
    title: '7. Quyền kiểm soát và liên hệ',
    items: [
      'Bạn có thể chỉnh sửa hồ sơ, hủy ghép đôi trong mục Cài đặt, xóa từng lượt Tarot của mình còn trong phạm vi truy cập hoặc xóa khóa Gemini cục bộ ngay trên thiết bị.',
      `Mọi thắc mắc hoặc yêu cầu xóa dữ liệu tài khoản, vui lòng liên hệ quản trị viên qua email: ${CONTACT_EMAIL}.`,
    ],
  },
];

const TERMS_SECTIONS = [
  {
    title: '1. Phạm vi dịch vụ',
    items: [
      'NoVemore là ứng dụng không gian số dành cho cá nhân và cặp đôi, hiện vận hành ở giai đoạn thử nghiệm (Closed Beta).',
      'Nội dung Bói Tarot và chia sẻ trên Hội đồng tư vấn chỉ mang tính giải trí và tham khảo, không thay thế tư vấn tâm lý, y tế hoặc pháp lý chuyên nghiệp.',
    ],
  },
  {
    title: '2. Tài khoản và ghép đôi',
    items: [
      'Bạn chịu trách nhiệm bảo mật thông tin đăng nhập Email/Google và chỉ chia sẻ mã mời ghép đôi (invite_code) với đúng người mình muốn liên kết.',
      'Khi một trong hai người hủy ghép đôi, cả hai tài khoản sẽ trở về trạng thái độc thân và ngừng quyền truy cập không gian cặp đôi cũ.',
    ],
  },
  {
    title: '3. Quy tắc ứng xử trên Hội đồng tư vấn',
    items: [
      'Không đăng tải nội dung vi phạm pháp luật, thù ghét, quấy rối, spam hoặc tiết lộ thông tin cá nhân nhạy cảm của người khác.',
      'Chế độ ẩn danh chỉ giúp ẩn danh với người đọc trên giao diện, không miễn trừ trách nhiệm khi vi phạm quy tắc cộng đồng.',
    ],
  },
  {
    title: '4. Photobooth và khóa API cá nhân (BYOK)',
    items: [
      'Bạn tự chịu trách nhiệm đối với hình ảnh chụp và chia sẻ từ tính năng Photobooth.',
      'Nếu bạn chủ động nhập khóa Gemini API cá nhân, mọi hạn mức và chi phí phát sinh với nhà cung cấp API thuộc trách nhiệm của bạn.',
    ],
  },
  {
    title: '5. Cập nhật điều khoản và liên hệ',
    items: [
      'Điều khoản sử dụng có thể được cập nhật khi NoVemore bổ sung hoặc điều chỉnh tính năng trong các phiên bản tiếp theo.',
      `Để góp ý hoặc liên hệ về điều khoản sử dụng, vui lòng gửi email tới: ${CONTACT_EMAIL}.`,
    ],
  },
];

export default function LegalPage({ type, onNavigate }) {
  const isPrivacy = type === 'privacy';
  const sections = isPrivacy ? PRIVACY_SECTIONS : TERMS_SECTIONS;
  const Icon = isPrivacy ? ShieldCheck : FileText;

  const go = (event, path) => {
    if (!onNavigate || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    onNavigate(path);
  };

  return (
    <div className="relative min-h-screen bg-cream font-sans text-cocoa-700">
      <BackgroundDecor />
      <div className="relative z-10 mx-auto w-full max-w-3xl px-4 pb-[calc(3rem+env(safe-area-inset-bottom))] pt-6 sm:px-6 sm:pt-10">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <a
            href="/"
            onClick={(event) => go(event, '/')}
            className="inline-flex items-center gap-2 rounded-2xl border border-white/80 bg-white/80 px-3.5 py-2 text-xs font-semibold text-cocoa-600 shadow-card transition hover:border-blush-200 hover:text-blush-500"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Quay lại NoVemore
          </a>
          <Brand compact />
        </header>

        <nav
          aria-label="Trang pháp lý"
          className="mb-5 grid grid-cols-2 gap-2 rounded-3xl border border-white/70 bg-white/75 p-1.5 shadow-card backdrop-blur"
        >
          <a
            href="/privacy"
            onClick={(event) => go(event, '/privacy')}
            aria-current={isPrivacy ? 'page' : undefined}
            className={`rounded-2xl px-3 py-2 text-center text-xs font-semibold transition ${
              isPrivacy
                ? 'bg-blush-400 text-white shadow-card'
                : 'text-cocoa-500 hover:bg-blush-50 hover:text-blush-500'
            }`}
          >
            Chính sách bảo mật
          </a>
          <a
            href="/terms"
            onClick={(event) => go(event, '/terms')}
            aria-current={!isPrivacy ? 'page' : undefined}
            className={`rounded-2xl px-3 py-2 text-center text-xs font-semibold transition ${
              !isPrivacy
                ? 'bg-blush-400 text-white shadow-card'
                : 'text-cocoa-500 hover:bg-blush-50 hover:text-blush-500'
            }`}
          >
            Điều khoản sử dụng
          </a>
        </nav>

        <main className="rounded-4xl border border-white/70 bg-white/85 p-5 shadow-soft backdrop-blur-xl sm:p-8">
          <div className="mb-6 flex items-start gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-blush-100 to-lilac-100 text-blush-500">
              <Icon className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-blush-400">
                Thông tin pháp lý · NoVemore
              </p>
              <h1 className="mt-1 font-display text-2xl font-bold text-cocoa-800 sm:text-3xl">
                {isPrivacy ? 'Chính sách bảo mật' : 'Điều khoản sử dụng'}
              </h1>
              <p className="mt-1.5 text-xs leading-relaxed text-cocoa-500 sm:text-sm">
                {isPrivacy
                  ? 'Mô tả minh bạch các loại dữ liệu NoVemore thực sự lưu trữ và cách bạn kiểm soát dữ liệu của mình.'
                  : 'Các nguyên tắc sử dụng cơ bản khi tham gia không gian NoVemore trong giai đoạn thử nghiệm.'}
              </p>
            </div>
          </div>

          <div className="space-y-4">
            {sections.map((section) => (
              <section
                key={section.title}
                className="rounded-3xl border border-cream-200 bg-cream-50/80 p-4 sm:p-5"
              >
                <h2 className="font-display text-base font-bold text-cocoa-800">{section.title}</h2>
                <ul className="mt-2.5 list-disc space-y-2 pl-5 text-[13px] leading-relaxed text-cocoa-600 sm:text-sm">
                  {section.items.map((item) => (
                    <li key={item} className="break-words">
                      {item}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>

          <footer className="mt-6 flex flex-wrap items-center gap-2 rounded-2xl bg-lilac-50/80 px-4 py-3 text-xs leading-relaxed text-cocoa-600">
            <Mail className="h-4 w-4 shrink-0 text-lilac-500" />
            <span className="break-words">
              Liên hệ quản trị: <strong className="font-semibold text-cocoa-800">{CONTACT_EMAIL}</strong>
            </span>
          </footer>
        </main>
      </div>
    </div>
  );
}
