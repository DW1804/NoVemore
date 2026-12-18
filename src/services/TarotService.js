import { POSITIONS, TAROT_BY_ID } from '../data/tarot';

const BASE = 'https://generativelanguage.googleapis.com/v1beta';
const MODEL_CHAIN = ['gemini-flash-latest', 'gemini-2.5-flash', 'gemini-2.0-flash'];
const MODEL_CACHE = new Map();

const pick = (list, seed) => list[Math.abs(seed) % list.length];

const hashOf = (cards) =>
  cards.reduce((sum, item) => sum + item.cardId * (item.reversed ? 7 : 3) + item.position.length, 0);

function orientation(card) {
  return card.reversed ? 'ngược chiều' : 'xuôi chiều';
}

function cardKeywords(card) {
  const keys = card.reversed ? card.reversed : card.upright;
  return keys.join(', ');
}

function offlineReading({ question, cards, userName, partnerName }) {
  const seed = hashOf(cards);
  const names = partnerName ? `${userName} và ${partnerName}` : userName;
  const single = cards.length === 1;

  const openers = [
    `Câu hỏi bạn mang tới — “${question}” — không phải câu hỏi dễ. Nhưng lá bài mở ra ở đây cho thấy bạn đã đi đủ xa để dám hỏi nó.`,
    `“${question}” là điều mà ${names} đang thật sự muốn hiểu. Bộ bài không trả lời thay bạn, nhưng nó chỉ ra chỗ đang cần được nhìn.`,
    `Trước khi trả lời “${question}”, hãy để bộ bài nhắc một điều: điều bạn đang cảm thấy đã là một phần của câu trả lời.`,
  ];

  const blocks = cards.map((item) => {
    const card = TAROT_BY_ID[item.cardId];
    const meaning = item.reversed ? card.loveRev : card.loveUp;
    const positionLabel = single ? '' : `${POSITIONS[3].find((position) => position.key === item.position).label} · `;
    return `**${positionLabel}${card.name} (${card.roman}) — ${orientation(item)}**\n*Từ khoá: ${cardKeywords(card)}.*\n${meaning}`;
  });

  const reversedCount = cards.filter((item) => item.reversed).length;
  const toneLine =
    reversedCount === 0
      ? 'Cả bộ bài đều ngả xuôi chiều — năng lượng đang thuận, và phần lớn việc cần làm nằm ở việc đi tiếp chứ không phải sửa lại.'
      : reversedCount === cards.length
        ? 'Toàn bộ lá bài đều ngược chiều. Đây không phải điềm xấu: nó thường có nghĩa là câu trả lời đang nằm bên trong bạn, chưa phải ở phía người kia.'
        : `${reversedCount}/${cards.length} lá ngược chiều — có một phần câu chuyện đang bị giữ lại, và phần đó thường là điều bạn ngại nói ra nhất.`;

  const middle = cards[Math.floor(cards.length / 2)];
  const middleCard = TAROT_BY_ID[middle.cardId];
  const highlight = middle.reversed ? middleCard.loveRev.split('.')[0] : middleCard.loveUp.split('.')[0];

  const bridges = [
    `Điều đáng chú ý nhất là ${middleCard.name}: ${highlight.toLowerCase()}. Đó là sợi chỉ nối các lá bài lại với nhau, và cũng là chỗ bạn nên bắt đầu nếu muốn điều gì đó thay đổi.`,
    `${middleCard.name} đang ở giữa câu chuyện: ${highlight.toLowerCase()}. Khi lá này xuất hiện, thường không phải để báo điềm, mà để nhắc bạn nhìn đúng chỗ.`,
    `Nếu chỉ được giữ một lá từ lượt trải này, hãy giữ ${middleCard.name} — ${highlight.toLowerCase()}. Mọi lá còn lại đang nói cùng một điều theo cách khác.`,
  ];

  const advices = [
    `Gợi ý cho ${names}: đừng cố giải quyết toàn bộ câu chuyện trong một lần. Chọn một việc nhỏ, làm thật, rồi để mọi thứ tự mở ra. Một buổi tối không điện thoại, một câu hỏi thật lòng, một lời cảm ơn cụ thể — đủ để bộ bài này thành sự thật.`,
    `Việc cần làm không lớn: nói ra điều bạn đang nghĩ, bằng giọng bình thường, vào lúc cả hai đều đang rảnh lòng. Bộ bài này không đòi bạn phải hoàn hảo, chỉ đòi bạn có mặt.`,
    `Hãy để ${names} có một khoảng lặng chung — không màn hình, không kế hoạch. Câu trả lời cho “${question}” thường xuất hiện ở những lúc không ai cố tìm nó.`,
  ];

  const closer =
    'Bộ bài chỉ nói về hiện tại, còn lựa chọn thì luôn thuộc về bạn. Nếu điều này đúng, hãy giữ lại một câu để nhắc mình trong tuần.';

  return [pick(openers, seed), ...blocks, toneLine, pick(bridges, seed + 3), pick(advices, seed + 5), closer].join('\n\n');
}

function buildPrompt({ question, cards, userName, partnerName, status }) {
  const spread = cards
    .map((item) => {
      const card = TAROT_BY_ID[item.cardId];
      const position = POSITIONS[3].find((entry) => entry.key === item.position)?.label || 'Lá bài';
      const keys = (item.reversed ? card.reversed : card.upright).join(', ');
      const meaning = item.reversed ? card.loveRev : card.loveUp;
      return `- Vị trí ${position}: ${card.name} (${card.arcana}, ${card.roman}) — ${item.reversed ? 'NGƯỢC chiều' : 'XUÔI chiều'}. Từ khoá: ${keys}. Ý nghĩa gốc: ${meaning}`;
    })
    .join('\n');

  return [
    'Bạn là người luận giải Tarot tình yêu cho ứng dụng NoVemore — giọng văn ấm áp, tinh tế, gần gũi, không mê tín cực đoan, không phán xét, không hứa hẹn tuyệt đối.',
    `Người hỏi: ${userName || 'một bạn trẻ'}.${partnerName ? ` Người ấy: ${partnerName}.` : ''} Trạng thái: ${status}.`,
    `Câu hỏi: “${question}”`,
    'Các lá bài đã rút:',
    spread,
    '',
    'Hãy viết bài luận giải bằng tiếng Việt, độ dài 220–320 từ, chia thành 3 phần rõ ràng: "Điều bộ bài đang nói", "Điều đáng chú ý" và "Một việc nên làm". Không dùng markdown heading, chỉ dùng đoạn văn; mỗi lá bài phải được nhắc tên và chiều xuôi/ngược. Kết thúc bằng một hành động cụ thể, nhỏ và làm được ngay trong tuần này. Không dùng từ ngữ tuyệt đối kiểu "chắc chắn", "100%".',
  ].join('\n');
}

async function readError(response) {
  try {
    const data = await response.json();
    return data?.error?.message || `HTTP ${response.status}`;
  } catch (error) {
    return `HTTP ${response.status}`;
  }
}

async function listModels(apiKey) {
  const response = await fetch(`${BASE}/models?key=${encodeURIComponent(apiKey)}&pageSize=200`);
  if (!response.ok) throw new Error(await readError(response));
  const data = await response.json();
  return (data?.models || []).filter((model) =>
    (model.supportedGenerationMethods || []).includes('generateContent')
  );
}

async function resolveModel(apiKey, preferred) {
  if (preferred && preferred !== 'auto') return preferred;
  if (MODEL_CACHE.has(apiKey)) return MODEL_CACHE.get(apiKey);

  const models = await listModels(apiKey);
  const clean = (name) => String(name || '').replace(/^models\//, '');
  const usable = models.filter(
    (model) => !/embedding|aqa|imagen|veo|tts|live|vision|learnlm/i.test(model.name)
  );
  const ranked =
    usable.find((model) => /flash/i.test(model.name) && !/lite|thinking/i.test(model.name)) ||
    usable.find((model) => /flash/i.test(model.name)) ||
    usable.find((model) => /pro/i.test(model.name)) ||
    usable[0];

  if (!ranked) throw new Error('Tài khoản này chưa có model Gemini khả dụng.');
  const resolved = clean(ranked.name);
  MODEL_CACHE.set(apiKey, resolved);
  return resolved;
}

async function generate(apiKey, model, prompt, signal) {
  const response = await fetch(`${BASE}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.95, topP: 0.95, maxOutputTokens: 1024 },
      safetySettings: [
        { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_ONLY_HIGH' },
        { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_ONLY_HIGH' },
        { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_ONLY_HIGH' },
        { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_ONLY_HIGH' },
      ],
    }),
  });

  if (!response.ok) {
    const error = new Error(await readError(response));
    error.status = response.status;
    throw error;
  }

  const data = await response.json();
  if (data?.promptFeedback?.blockReason) {
    throw new Error('Nội dung bị bộ lọc an toàn chặn. Hãy hỏi lại theo cách nhẹ nhàng hơn.');
  }

  const text = (data?.candidates?.[0]?.content?.parts || [])
    .map((part) => part?.text || '')
    .join('')
    .trim();

  if (!text) throw new Error('Gemini trả về nội dung rỗng. Hãy thử lại.');
  return text;
}

export async function requestReading({ question, cards, apiKey, model, userName, partnerName, status }) {
  const fallback = offlineReading({ question, cards, userName, partnerName });
  const key = String(apiKey || '').trim();

  if (!key) {
    return { text: fallback, source: 'offline', note: null };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);

  try {
    const resolved = await resolveModel(key, model);
    const text = await generate(key, resolved, buildPrompt({ question, cards, userName, partnerName, status }), controller.signal);
    return { text, source: 'ai', note: resolved };
  } catch (error) {
    const message =
      error.name === 'AbortError'
        ? 'Gemini phản hồi quá lâu nên mình chuyển sang bản luận giải có sẵn.'
        : `Không gọi được Gemini (${error.message}). Mình dùng bản luận giải có sẵn để bạn không bị gián đoạn.`;
    return { text: fallback, source: 'offline', note: message };
  } finally {
    clearTimeout(timer);
  }
}

export async function testConnection(apiKey, model) {
  const key = String(apiKey || '').trim();
  if (!key) throw new Error('Bạn chưa nhập API key.');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);

  try {
    const resolved = await resolveModel(key, model);
    const response = await fetch(
      `${BASE}/models/${encodeURIComponent(resolved)}:generateContent?key=${encodeURIComponent(key)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: 'Trả lời đúng một từ: OK' }] }],
          generationConfig: { temperature: 0, maxOutputTokens: 8 },
        }),
      }
    );
    if (!response.ok) throw new Error(await readError(response));
    MODEL_CACHE.set(key, resolved);
    return { model: resolved };
  } finally {
    clearTimeout(timer);
  }
}

export { offlineReading };
