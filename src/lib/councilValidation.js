export const COUNCIL_LIMITS = {
  titleMax: 150,
  postContentMax: 2000,
  commentContentMax: 1000,
  postCooldownSec: 30,
  commentCooldownSec: 10,
};

// SQL btrim uses the ECMAScript WhiteSpace and LineTerminator set.
export function trimCouncilText(value) {
  return String(value ?? '').trim();
}

export function validateCouncilPost({ title, content }) {
  const cleanTitle = trimCouncilText(title);
  const cleanContent = trimCouncilText(content);
  if (!cleanTitle) return { ok: false, error: 'Tiêu đề không được để trống.' };
  if (cleanTitle.length > COUNCIL_LIMITS.titleMax) {
    return { ok: false, error: `Tiêu đề tối đa ${COUNCIL_LIMITS.titleMax} ký tự.` };
  }
  if (!cleanContent) return { ok: false, error: 'Nội dung không được để trống.' };
  if (cleanContent.length > COUNCIL_LIMITS.postContentMax) {
    return { ok: false, error: `Nội dung tối đa ${COUNCIL_LIMITS.postContentMax} ký tự.` };
  }
  return { ok: true, title: cleanTitle, content: cleanContent };
}

export function validateCouncilComment(content) {
  const cleanContent = trimCouncilText(content);
  if (!cleanContent) return { ok: false, error: 'Bình luận không được để trống.' };
  if (cleanContent.length > COUNCIL_LIMITS.commentContentMax) {
    return { ok: false, error: `Bình luận tối đa ${COUNCIL_LIMITS.commentContentMax} ký tự.` };
  }
  return { ok: true, content: cleanContent };
}

export function parseCouncilError(error) {
  const rawMessage = String(error?.message || '');
  const rawDetail = String(error?.detail || error?.details || '');
  const detailMatch = rawDetail.match(/retry_after=(\d+)/i);
  const messageMatch = rawMessage.match(/chờ\s+(\d+)\s+giây/i);
  const retryAfterSec = detailMatch ? Number(detailMatch[1]) : messageMatch ? Number(messageMatch[1]) : 0;

  if (error?.code === 'NV429' || retryAfterSec > 0) {
    return {
      code: 'NV429',
      retryAfterSec,
      message: retryAfterSec > 0 ? `Bạn thao tác quá nhanh. Vui lòng chờ ${retryAfterSec} giây.` : rawMessage,
    };
  }
  if (error?.code === 'NV400') {
    return { code: 'NV400', retryAfterSec: 0, message: rawMessage };
  }
  return {
    code: error?.code || 'UNKNOWN',
    retryAfterSec: 0,
    message: rawMessage || 'Không thể kết nối. Vui lòng thử lại.',
  };
}
