import { POSITIONS, TAROT_BY_ID } from '../data/tarot.js';
import { normalizeTarotCards, validateTarotPayload } from '../lib/tarotValidation.js';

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


export async function requestReading(input, request) {
  const cards = normalizeTarotCards(input.cards);
  const checked = validateTarotPayload({ question: input.question, cards });
  const result = checked.valid && request ? await request({ question: checked.question, cards }) : null;
  const count = result?.source === 'quota_exceeded' ? 0 : result?.source === 'ai' ? result.remaining_quota : null;
  const quota = Number.isInteger(count) && count >= 0 && count <= 3 ? `Còn ${count}/3 lượt AI hôm nay` : '';
  if (result?.source === 'ai' && typeof result.reading === 'string' && result.reading.trim()) {
    return { source: 'ai', text: result.reading.trim(), note: quota };
  }
  return {
    source: 'offline',
    text: offlineReading(input),
    note: quota ? `${quota} — đang hiển thị luận giải Offline` : 'AI chưa khả dụng — đang hiển thị luận giải Offline.',
  };
}

export { offlineReading };
