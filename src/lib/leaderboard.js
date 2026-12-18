export const WEIGHTS = {
  days: 0.4,
  checklists: 0.25,
  intimacy: 0.35,
};

const safe = (value) => (Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : 0);

export function components(row) {
  return {
    days: safe(row.days),
    checklists: safe(row.checklists),
    intimacy: safe(row.points),
  };
}

export function buildLeaderboard({ couples, user }) {
  const rows = couples.map((couple) => ({
    key: couple.id,
    nameA: couple.nameA,
    nameB: couple.nameB,
    city: couple.city,
    isMe: false,
    ...components(couple),
  }));

  if (user) {
    rows.push({
      key: 'me',
      nameA: user.nameA,
      nameB: user.nameB,
      city: 'Của bạn',
      isMe: true,
      ...components(user),
    });
  }

  const max = rows.reduce(
    (acc, row) => ({
      days: Math.max(acc.days, row.days),
      checklists: Math.max(acc.checklists, row.checklists),
      intimacy: Math.max(acc.intimacy, row.intimacy),
    }),
    { days: 1, checklists: 1, intimacy: 1 }
  );

  const scored = rows.map((row) => {
    const ratio = {
      days: row.days / (max.days || 1),
      checklists: row.checklists / (max.checklists || 1),
      intimacy: row.intimacy / (max.intimacy || 1),
    };
    const score = Math.round(
      1000 * (ratio.days * WEIGHTS.days + ratio.checklists * WEIGHTS.checklists + ratio.intimacy * WEIGHTS.intimacy)
    );
    return { ...row, ratio, score };
  });

  scored.sort((a, b) => b.score - a.score || b.days - a.days || b.intimacy - a.intimacy);

  return scored.map((row, index) => ({ ...row, rank: index + 1 }));
}

export function scoreBreakdown(row) {
  return [
    { key: 'days', label: 'Ngày yêu', value: row.days, weight: WEIGHTS.days, pct: Math.round(row.ratio.days * 100) },
    {
      key: 'checklists',
      label: 'Checklist',
      value: row.checklists,
      weight: WEIGHTS.checklists,
      pct: Math.round(row.ratio.checklists * 100),
    },
    {
      key: 'intimacy',
      label: 'Thân thiết',
      value: row.intimacy,
      weight: WEIGHTS.intimacy,
      pct: Math.round(row.ratio.intimacy * 100),
    },
  ];
}
