import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeTarotQuestion,
  normalizeTarotCards,
  validateTarotPayload,
  stripLegacyByokFields,
} from '../src/lib/tarotValidation.js';

test('tarot question sanitization and validation', () => {
  assert.equal(sanitizeTarotQuestion('  Hello\u00A0World  \t\n '), 'Hello World');
  assert.equal(sanitizeTarotQuestion(123), '');

  const valid = validateTarotPayload({
    question: 'Người ấy đang nghĩ gì?',
    cards: [{ card_id: 0, is_reversed: false }],
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.question, 'Người ấy đang nghĩ gì?');

  const tooLong = validateTarotPayload({
    question: 'a'.repeat(301),
    cards: [{ card_id: 0, is_reversed: false }],
  });
  assert.equal(tooLong.valid, false);

  const duplicateCards = validateTarotPayload({
    question: 'Câu hỏi',
    cards: [
      { card_id: 0, is_reversed: false },
      { card_id: 0, is_reversed: true },
    ],
  });
  assert.equal(duplicateCards.valid, false);
});

test('tarot card normalization and legacy BYOK cleanup', () => {
  const normalized = normalizeTarotCards([{ cardId: 5, reversed: true }]);
  assert.deepEqual(normalized, [{ card_id: 5, is_reversed: true, position: 'single' }]);

  const { cleaned, changed } = stripLegacyByokFields({ geminiApiKey: 'AIza123', geminiModel: 'auto', poseGuide: true });
  assert.equal(changed, true);
  assert.deepEqual(cleaned, { poseGuide: true });
});
