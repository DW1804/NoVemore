import test from 'node:test';
import assert from 'node:assert/strict';
import { tarotDisclosure } from '../src/lib/tarotDisclosure.js';

for (const server of [false, true]) {
  test(server ? 'Edge disclosure and Offline fallback' : 'BYOK and keyless Offline disclosure', () => {
    const notice = tarotDisclosure(server ? { requestTarot() {} } : {});
    for (const section of [notice.banner, notice.privacy, notice.terms]) {
      const text = section.join(' ');
      assert.match(text, /nhạy cảm/);
      assert.match(text, /lịch sử Tarot vẫn được lưu trên Supabase, kể cả khi dùng mẫu Offline/);
      if (server) {
        assert.match(text, /3 lượt AI mỗi ngày/);
        assert.doesNotMatch(text, /BYOK|chi phí|localStorage/);
      } else {
        assert.match(text, /không có khóa/);
        assert.doesNotMatch(text, /3 lượt|JWT|Supabase Edge/);
      }
    }
    for (const section of [notice.banner, notice.privacy]) {
      assert.match(section.join(' '), server
        ? /JWT.*Supabase Edge.*Google Gemini.*không tự gửi.*ID người dùng hay JWT/
        : /lưu khóa cục bộ.*Google để xác thực.*tên hiển thị.*trạng thái quan hệ/);
    }
    assert.equal(notice.terms.join(' ').includes('chi phí'), !server);
  });
}
