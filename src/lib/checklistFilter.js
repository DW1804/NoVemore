export function normalizeChecklistText(value) {
  return String(value ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/đ/g, 'd')
    .trim()
    .replace(/\s+/g, ' ');
}

export function countChecklist(items) {
  const done = items.filter((item) => item.done).length;
  return { all: items.length, pending: items.length - done, done };
}

export function filterChecklist(items, { query = '', status = 'all' } = {}) {
  const keyword = normalizeChecklistText(query);
  return items.filter((item) => {
    if (status === 'pending' && item.done) return false;
    if (status === 'done' && !item.done) return false;
    return !keyword || normalizeChecklistText(item.text).includes(keyword);
  });
}
