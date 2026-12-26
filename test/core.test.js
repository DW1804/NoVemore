import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { LEVELS, levelOf, progressOf } from '../src/lib/intimacy.js';
import { WEIGHTS, buildLeaderboard, components, scoreBreakdown } from '../src/lib/leaderboard.js';
import {
  MILESTONES,
  daysTogether,
  nextMilestone,
  nextMilestones,
  prevMilestone,
} from '../src/lib/milestones.js';
import { STATUSES, isCouple, statusOf } from '../src/lib/constants.js';

async function loadTarotService() {
  // src/services/TarotService.js omits .js extensions on local imports, which Vite
  // resolves but plain Node ESM does not. Rewrite only in memory and stub supabaseClient.
  const tarotDataUrl = new URL('../src/data/tarot.js', import.meta.url).href;
  const supabaseStub =
    'data:text/javascript;base64,' +
    Buffer.from(
      'export const supabase = { auth: { getSession: async () => ({ data: { session: null } }) } };',
      'utf8',
    ).toString('base64');
  const source = readFileSync(new URL('../src/services/TarotService.js', import.meta.url), 'utf8')
    .replace("from '../data/tarot'", `from '${tarotDataUrl}'`)
    .replace("from '../lib/supabaseClient'", `from '${supabaseStub}'`);
  const encoded = Buffer.from(source, 'utf8').toString('base64');
  return import(`data:text/javascript;base64,${encoded}`);
}

test('intimacy: levelOf and progressOf handle all tier boundaries and invalid input', () => {
  assert.equal(levelOf(-5).name, 'Mới chớm nở');
  assert.equal(levelOf(0).name, 'Mới chớm nở');
  assert.equal(levelOf(49).name, 'Mới chớm nở');
  assert.equal(levelOf(50).name, 'Ăn ý');
  assert.equal(levelOf(149).name, 'Ăn ý');
  assert.equal(levelOf(150).name, 'Gắn kết');
  assert.equal(levelOf(299).name, 'Gắn kết');
  assert.equal(levelOf(300).name, 'Tri kỷ');
  assert.equal(levelOf(9999).name, 'Tri kỷ');
  assert.equal(levelOf('not-a-number').name, 'Mới chớm nở');
  assert.equal(levelOf(undefined).name, 'Mới chớm nở');

  const start = progressOf(0);
  assert.equal(start.levelIndex, 0);
  assert.equal(start.pct, 0);
  assert.equal(start.isMax, false);
  assert.equal(start.next.name, 'Ăn ý');
  assert.equal(start.toNext, 50);

  const mid = progressOf(25);
  assert.equal(mid.pct, 50);
  assert.equal(mid.toNext, 25);

  const tierTwo = progressOf(50);
  assert.equal(tierTwo.levelIndex, 1);
  assert.equal(tierTwo.pct, 0);
  assert.equal(tierTwo.toNext, 100);

  const max = progressOf(300);
  assert.equal(max.levelIndex, LEVELS.length - 1);
  assert.equal(max.pct, 100);
  assert.equal(max.isMax, true);
  assert.equal(max.next, null);
  assert.equal(max.toNext, 0);
});

test('leaderboard: weights, sanitization, 1000-scale scoring, tie-breakers and breakdown', () => {
  assert.ok(Math.abs(WEIGHTS.days + WEIGHTS.checklists + WEIGHTS.intimacy - 1) < 1e-12);

  assert.deepEqual(components({ days: -10, checklists: 'abc', points: 42 }), {
    days: 0,
    checklists: 0,
    intimacy: 42,
  });

  const rows = buildLeaderboard({
    couples: [
      { id: 'c1', nameA: 'An', nameB: 'Bình', city: 'HN', days: 100, checklists: 10, points: 200 },
      { id: 'c2', nameA: 'Chi', nameB: 'Dũng', city: 'HCM', days: 50, checklists: 5, points: 100 },
    ],
    user: { nameA: 'Linh', nameB: 'Minh', days: 100, checklists: 10, points: 200 },
  });

  assert.equal(rows.length, 3);
  assert.equal(rows[0].score, 1000);
  assert.equal(rows[1].score, 1000);
  assert.equal(rows[0].rank, 1);
  assert.equal(rows[1].rank, 2);
  assert.equal(rows[2].score, 500);
  assert.equal(rows[2].rank, 3);
  assert.equal(rows.filter((r) => r.isMe).length, 1);

  const tieBroken = buildLeaderboard({
    couples: [
      { id: 'leader', nameA: 'L', nameB: 'M', city: 'DN', days: 100, checklists: 100, points: 100 },
      { id: 'short', nameA: 'A', nameB: 'B', city: 'HN', days: 40, checklists: 80, points: 50 },
      { id: 'long', nameA: 'C', nameB: 'D', city: 'HCM', days: 60, checklists: 48, points: 50 },
    ],
    user: null,
  });
  assert.equal(tieBroken[1].score, tieBroken[2].score);
  assert.equal(tieBroken[1].score, 535);
  assert.equal(tieBroken[1].key, 'long');
  assert.equal(tieBroken[2].key, 'short');

  const breakdown = scoreBreakdown(rows[2]);
  assert.equal(breakdown.length, 3);
  assert.deepEqual(
    breakdown.map((item) => [item.key, item.weight, item.pct]),
    [
      ['days', 0.4, 50],
      ['checklists', 0.25, 50],
      ['intimacy', 0.35, 50],
    ],
  );
});

test('milestones: catalog integrity, day counting, next/prev lookup and date formatting', () => {
  assert.equal(MILESTONES.length, 34);
  for (let i = 1; i < MILESTONES.length; i++) {
    assert.ok(MILESTONES[i].days > MILESTONES[i - 1].days, `MILESTONES[${i}] must be strictly ascending`);
    assert.ok(MILESTONES[i].label.trim().length > 0);
  }

  assert.equal(daysTogether(''), 0);
  assert.equal(daysTogether(null), 0);
  assert.equal(daysTogether('invalid-date'), 0);

  // milestones.js parses ISO YYYY-MM-DD as UTC midnight then compares in local TZ.
  // Run date-sensitive assertions in a subprocess pinned to Asia/Ho_Chi_Minh and a fixed clock.
  const milestonesUrl = new URL('../src/lib/milestones.js', import.meta.url).href;
  const fixedNow = '2026-02-11T05:00:00.000Z'; // 2026-02-11 12:00:00 +07:00
  const script = `
    import assert from 'node:assert/strict';
    import { daysTogether, formatDate, todayISO } from '${milestonesUrl}';
    const RealDate = Date;
    const FIXED = new RealDate('${fixedNow}').getTime();
    globalThis.Date = class FixedDate extends RealDate {
      constructor(...args) { super(...(args.length ? args : [FIXED])); }
      static now() { return FIXED; }
    };
    assert.equal(todayISO(), '2026-02-11');
    assert.equal(daysTogether('2026-02-11'), 1);
    assert.equal(daysTogether('2026-02-01'), 11);
    assert.equal(daysTogether('2099-01-01'), 1);
    assert.equal(formatDate(''), '—');
    assert.equal(formatDate('not-a-date'), '—');
    assert.match(formatDate('2026-02-01'), /01.*02.*2026/);
    console.log('DATE_CHECKS_OK');
  `;
  const output = execFileSync(process.execPath, ['--input-type=module', '-e', script], {
    env: { ...process.env, TZ: 'Asia/Ho_Chi_Minh' },
    encoding: 'utf8',
  });
  assert.equal(output.trim(), 'DATE_CHECKS_OK');

  assert.deepEqual(
    nextMilestones(30, 3).map((m) => m.days),
    [30, 60, 91],
  );
  assert.equal(nextMilestone(10000).days, 10000);
  assert.equal(nextMilestone(10001), null);
  assert.equal(prevMilestone(29), null);
  assert.equal(prevMilestone(30).days, 30);
  assert.equal(prevMilestone(105).days, 100);
  assert.equal(prevMilestone(10001).days, 10000);
});

test('constants: isCouple and statusOf fallback behavior', () => {
  assert.equal(isCouple('partner'), true);
  assert.equal(isCouple('single'), false);
  assert.equal(isCouple('searching'), false);
  assert.equal(isCouple('undefined'), false);
  assert.equal(isCouple(null), false);

  assert.equal(statusOf('single').id, 'single');
  assert.equal(statusOf('partner').id, 'partner');
  assert.equal(statusOf('unknown').id, STATUSES[1].id);
});

test('TarotService: offline fallback works for 1-card and 3-card spreads without API key', async () => {
  const { requestReading } = await loadTarotService();
  const single = await requestReading({
    question: 'Hai đứa nên đi chơi đâu?',
    cards: [{ cardId: 0, position: 'single', reversed: false }],
    apiKey: '   ',
    model: 'auto',
    userName: 'Linh',
    partnerName: 'Minh',
    status: 'partner',
  });
  assert.equal(single.source, 'offline');
  assert.equal(single.note, 'Chưa đăng nhập — đang dùng bản luận giải Offline.');
  assert.match(single.text, /Hai đứa nên đi chơi đâu\?/);
  assert.match(single.text, /Linh/);
  assert.match(single.text, /Minh/);
  assert.match(single.text, /Kẻ Khờ/);
  assert.match(single.text, /xuôi chiều/);

  const triple = await requestReading({
    question: 'Tuần này ra sao?',
    cards: [
      { cardId: 0, position: 'past', reversed: true },
      { cardId: 1, position: 'present', reversed: false },
      { cardId: 2, position: 'future', reversed: true },
    ],
    apiKey: '',
    model: 'auto',
    userName: 'An',
    partnerName: '',
    status: 'single',
  });
  assert.equal(triple.source, 'offline');
  assert.equal(triple.note, 'Chưa đăng nhập — đang dùng bản luận giải Offline.');
  assert.match(triple.text, /Quá khứ/);
  assert.match(triple.text, /Hiện tại/);
  assert.match(triple.text, /Tương lai/);
  assert.match(triple.text, /ngược chiều/);
  assert.match(triple.text, /2\/3 lá ngược chiều/);
});

test('AuthScreen: embedded in-app WebView regex detects target WebViews only', () => {
  const authScreen = readFileSync(new URL('../src/components/AuthScreen.jsx', import.meta.url), 'utf8');
  const match = authScreen.match(/(\/Zalo\|[^\n]*?\/i)/);
  assert.ok(match, 'Expected embedded WebView regex in AuthScreen.jsx');
  const regexBody = match[1].slice(1, match[1].lastIndexOf('/'));
  const webViewRegex = new RegExp(regexBody, 'i');

  for (const ua of [
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Zalo/24.0',
    'Mozilla/5.0 (Linux; Android 14) Messenger/450.0',
    'Mozilla/5.0 FBAN/FBIOS',
    'Mozilla/5.0 FBAV/450.0',
    'Mozilla/5.0 FB_IAB/FB4A',
    'Mozilla/5.0 Instagram 320.0 Android',
    'Mozilla/5.0 Line/14.0.0',
    'Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36',
  ]) {
    assert.equal(webViewRegex.test(ua), true, `Should detect WebView: ${ua}`);
  }

  for (const ua of [
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Android 14; Mobile; rv:128.0) Gecko/128.0 Firefox/128.0',
  ]) {
    assert.equal(webViewRegex.test(ua), false, `Should not flag standard browser: ${ua}`);
  }
});
