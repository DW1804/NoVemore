export const TAROT_QUESTION_MAX_LENGTH = 300;
export const TAROT_DAILY_LIMIT = 3;
export const LEGACY_BYOK_FIELDS = ['geminiApiKey', 'geminiModel'];

const VALID_POSITIONS = new Set(['single', 'past', 'present', 'future']);

export function sanitizeTarotQuestion(input) {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[\u00A0\u200B-\u200D\uFEFF]/g, ' ')
    .replace(/[\t\r\n]+/g, ' ')
    .trim();
}

export function normalizeTarotCards(cards) {
  if (!Array.isArray(cards)) return [];
  return cards.map((card, index) => {
    const defaultPosition = cards.length === 1 ? 'single' : index === 0 ? 'past' : index === 1 ? 'present' : 'future';
    return {
      card_id: card?.card_id ?? card?.cardId,
      is_reversed: card?.is_reversed ?? card?.reversed,
      position: VALID_POSITIONS.has(card?.position) ? card.position : defaultPosition,
    };
  });
}

export function validateTarotPayload(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { valid: false, error: 'Payload không hợp lệ.' };
  }

  if (typeof body.question !== 'string') {
    return { valid: false, error: 'Câu hỏi phải là chuỗi ký tự.' };
  }

  const question = sanitizeTarotQuestion(body.question);
  if (!question) {
    return { valid: false, error: 'Câu hỏi không được để trống.' };
  }
  if (question.length > TAROT_QUESTION_MAX_LENGTH) {
    return { valid: false, error: `Câu hỏi quá dài (tối đa ${TAROT_QUESTION_MAX_LENGTH} ký tự).` };
  }

  if (!Array.isArray(body.cards) || (body.cards.length !== 1 && body.cards.length !== 3)) {
    return { valid: false, error: 'Số lượng lá bài phải là 1 hoặc 3.' };
  }

  const seen = new Set();
  for (const card of body.cards) {
    if (!card || typeof card !== 'object' || Array.isArray(card)) {
      return { valid: false, error: 'Thông tin lá bài không hợp lệ.' };
    }
    if (typeof card.card_id !== 'number' || !Number.isInteger(card.card_id) || card.card_id < 0 || card.card_id > 21) {
      return { valid: false, error: 'ID lá bài không hợp lệ.' };
    }
    if (typeof card.is_reversed !== 'boolean') {
      return { valid: false, error: 'Trạng thái xuôi/ngược không hợp lệ.' };
    }
    if (seen.has(card.card_id)) {
      return { valid: false, error: 'Các lá bài không được trùng nhau.' };
    }
    if (card.position !== undefined && !VALID_POSITIONS.has(card.position)) {
      return { valid: false, error: 'Vị trí lá bài không hợp lệ.' };
    }
    seen.add(card.card_id);
  }

  return { valid: true, question };
}

export function stripLegacyByokFields(rawSettings) {
  if (!rawSettings || typeof rawSettings !== 'object' || Array.isArray(rawSettings)) {
    return { cleaned: {}, changed: false };
  }
  const cleaned = { ...rawSettings };
  let changed = false;
  for (const field of LEGACY_BYOK_FIELDS) {
    if (field in cleaned) {
      delete cleaned[field];
      changed = true;
    }
  }
  return { cleaned, changed };
}
