export const LEVELS = [
  {
    name: 'Mới chớm nở',
    min: 0,
    max: 50,
    emoji: '🌱',
    note: 'Những bước đầu tiên, nhẹ nhàng và nhiều tò mò.',
  },
  {
    name: 'Ăn ý',
    min: 50,
    max: 150,
    emoji: '🫶',
    note: 'Đã bắt đầu hiểu nhau mà không cần nói nhiều.',
  },
  {
    name: 'Gắn kết',
    min: 150,
    max: 300,
    emoji: '💞',
    note: 'Có một sợi dây khiến hai người muốn ở lại.',
  },
  {
    name: 'Tri kỷ',
    min: 300,
    max: Infinity,
    emoji: '💎',
    note: 'Hiểu đến mức chỉ cần một ánh mắt là đủ.',
  },
];

export function levelOf(points = 0) {
  const value = Math.max(0, Number(points) || 0);
  return LEVELS.find((level) => value >= level.min && value < level.max) || LEVELS[LEVELS.length - 1];
}

export function progressOf(points = 0) {
  const value = Math.max(0, Number(points) || 0);
  const level = levelOf(value);
  const index = LEVELS.indexOf(level);
  const isMax = level.max === Infinity;
  const span = isMax ? 1 : level.max - level.min;
  const pct = isMax ? 100 : Math.min(100, Math.round(((value - level.min) / span) * 100));
  const next = isMax ? null : LEVELS[index + 1] || null;
  return {
    level,
    levelIndex: index,
    pct,
    isMax,
    next,
    toNext: isMax || !next ? 0 : level.max - value,
  };
}
