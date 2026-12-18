const DAY = 24 * 60 * 60 * 1000;

export const MILESTONES = [
  { days: 30, label: '1 tháng' },
  { days: 60, label: '2 tháng' },
  { days: 91, label: '3 tháng' },
  { days: 100, label: '100 ngày' },
  { days: 182, label: '6 tháng' },
  { days: 200, label: '200 ngày' },
  { days: 300, label: '300 ngày' },
  { days: 365, label: '1 năm' },
  { days: 500, label: '500 ngày' },
  { days: 548, label: '18 tháng' },
  { days: 700, label: '700 ngày' },
  { days: 730, label: '2 năm' },
  { days: 1000, label: '1000 ngày' },
  { days: 1095, label: '3 năm' },
  { days: 1460, label: '4 năm' },
  { days: 1500, label: '1500 ngày' },
  { days: 1825, label: '5 năm' },
  { days: 2000, label: '2000 ngày' },
  { days: 2190, label: '6 năm' },
  { days: 2500, label: '2500 ngày' },
  { days: 2555, label: '7 năm' },
  { days: 2920, label: '8 năm' },
  { days: 3000, label: '3000 ngày' },
  { days: 3285, label: '9 năm' },
  { days: 3500, label: '3500 ngày' },
  { days: 3650, label: '10 năm' },
  { days: 4000, label: '4000 ngày' },
  { days: 4380, label: '12 năm' },
  { days: 4500, label: '4500 ngày' },
  { days: 5000, label: '5000 ngày' },
  { days: 5475, label: '15 năm' },
  { days: 6000, label: '6000 ngày' },
  { days: 7300, label: '20 năm' },
  { days: 10000, label: '10000 ngày' },
];

const startOfDay = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());

export function daysTogether(startDate) {
  if (!startDate) return 0;
  const start = new Date(startDate);
  if (Number.isNaN(start.getTime())) return 0;
  const diff = Math.round((startOfDay(new Date()) - startOfDay(start)) / DAY);
  return Math.max(0, diff) + 1;
}

export function nextMilestones(days, limit = 3) {
  return MILESTONES.filter((item) => item.days >= days).slice(0, limit);
}

export function nextMilestone(days) {
  return nextMilestones(days, 1)[0] || null;
}

export function prevMilestone(days) {
  const passed = MILESTONES.filter((item) => item.days <= days);
  return passed.length ? passed[passed.length - 1] : null;
}

export function formatDate(iso) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function todayISO() {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}
