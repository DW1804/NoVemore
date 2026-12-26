import { POSITIONS, TAROT_BY_ID } from '../data/tarot';
import { supabase } from '../lib/supabaseClient';

const offlineReading = ({ question, cards, userName, partnerName }) => {
  const seed = cards.reduce((sum, item) => sum + item.cardId * (item.reversed ? 7 : 3) + (item.position || '').length, 0);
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
    const positionLabel = single ? '' : `${POSITIONS[3].find((position) => position.key === item.position)?.label || ''} · `;
    const orientationLabel = item.reversed ? 'ngược chiều' : 'xuôi chiều';
    const keys = (item.reversed ? card.reversed : card.upright).join(', ');
    return `**${positionLabel}${card.name} (${card.roman}) — ${orientationLabel}**\n*Từ khoá: ${keys}.*\n${meaning}`;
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

  const pick = (list, seedVal) => list[Math.abs(seedVal) % list.length];
  return [pick(openers, seed), ...blocks, toneLine, pick(bridges, seed + 3), pick(advices, seed + 5), closer].join('\n\n');
};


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

export async function requestReading({ question, cards, userName, partnerName }) {
  const fallback = offlineReading({ question, cards, userName, partnerName });

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData?.session?.access_token;
    if (!token) {
      return { text: fallback, source: 'offline', note: 'Chưa đăng nhập — đang dùng bản luận giải Offline.' };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);

    const response = await fetch('/functions/v1/tarot-reading', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      signal: controller.signal,
      body: JSON.stringify({ question, cards }),
    });

    clearTimeout(timer);

    if (response.status === 429) {
      const errorJson = await response.json().catch(() => ({}));
      return {
        text: fallback,
        source: 'offline',
        note: errorJson.message || 'Đã hết 3 lượt AI hôm nay — đang hiển thị luận giải Offline.',
      };
    }

    if (!response.ok) {
      const errorJson = await response.json().catch(() => ({}));
      return {
        text: fallback,
        source: 'offline',
        note: errorJson.error || `Lỗi server (${response.status}) — đang hiển thị luận giải Offline.`,
      };
    }

    const data = await response.json();
    return {
      text: data.reading || fallback,
      source: data.source || 'ai',
      note: data.remaining_quota !== undefined ? `Còn ${data.remaining_quota}/3 lượt AI hôm nay` : null,
    };
  } catch (error) {
    console.error('Tarot requestReading error:', error);
    return {
      text: fallback,
      source: 'offline',
      note: error.name === 'AbortError' ? 'Phản hồi quá lâu — đang hiển thị luận giải Offline.' : 'Lỗi kết nối — đang hiển thị luận giải Offline.',
    };
  }
}

export { offlineReading };

