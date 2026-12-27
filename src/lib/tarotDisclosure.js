export function tarotDisclosure(service) {
  const server = typeof service.requestTarot === 'function';
  const flow = server
    ? 'Trình duyệt gửi câu hỏi, mã và chiều lá bài cùng mã đăng nhập (JWT) đến Supabase Edge. Máy chủ dùng khóa riêng để xác thực với Google Gemini và gửi câu hỏi cùng tên, vị trí, chiều và ý nghĩa lá bài. Ứng dụng không tự gửi tên hiển thị, trạng thái quan hệ, ID người dùng hay JWT cho Google.'
    : 'Nếu bạn nhập khóa Gemini cá nhân, trình duyệt lưu khóa cục bộ và gửi trực tiếp đến Google để xác thực. Khi luận giải, Google Gemini nhận tên hiển thị của bạn và đối phương (nếu có), trạng thái quan hệ, câu hỏi và thông tin lá bài.';
  const fallback = server
    ? 'Tối đa 3 lượt AI mỗi ngày (giờ Việt Nam). Khi hết lượt hoặc AI không khả dụng, ứng dụng dùng mẫu Offline.'
    : 'Khi không có khóa hoặc AI không khả dụng, ứng dụng dùng mẫu Offline.';
  const history = 'Khi bạn đăng nhập, lịch sử Tarot vẫn được lưu trên Supabase, kể cả khi dùng mẫu Offline.';
  const warning = 'Câu hỏi có thể chứa thông tin cá nhân. Đừng nhập dữ liệu nhạy cảm.';

  return {
    banner: [flow, warning, fallback, history],
    privacy: [
      flow,
      server
        ? 'Supabase dùng JWT để xác thực tài khoản và theo dõi số lượt AI theo tài khoản mỗi ngày.'
        : 'Khóa được lưu trong localStorage (novemore.v2.settings). Khi kiểm tra kết nối, trình duyệt cũng gửi khóa đến Google. Thông tin lá bài gồm tên, vị trí, chiều, từ khóa và ý nghĩa gốc.',
      warning,
      fallback,
      history,
    ],
    terms: [
      server
        ? 'NoVemore sử dụng khóa Gemini của máy chủ. Bạn không cần cung cấp khóa cá nhân.'
        : 'Nếu tự nhập khóa Gemini (BYOK), bạn chịu trách nhiệm về hạn mức và chi phí phát sinh với nhà cung cấp API.',
      fallback,
      history,
      warning,
    ],
    server,
  };
}
