import { useMemo } from 'react';
import { ChevronRight, Crown, Heart, Info, Medal, Sparkles, Trophy, Users } from 'lucide-react';
import PageHeader from './PageHeader';
import { MOCK_COUPLES } from '../data/leaderboard';
import { WEIGHTS, buildLeaderboard } from '../lib/leaderboard';
import { daysTogether } from '../lib/milestones';
import { isCouple } from '../lib/constants';

const RANK_TONE = {
  1: { badge: 'bg-gradient-to-br from-blush-300 to-blush-500 text-white', label: 'Quán quân' },
  2: { badge: 'bg-gradient-to-br from-lilac-200 to-lilac-400 text-white', label: 'Á quân' },
  3: { badge: 'bg-gradient-to-br from-cocoa-200 to-cocoa-400 text-white', label: 'Hạng ba' },
};

function Podium({ rows }) {
  const order = [rows[1], rows[0], rows[2]].filter(Boolean);
  const heights = { 0: 'h-16', 1: 'h-24', 2: 'h-12' };

  return (
    <div className="flex items-end justify-center gap-2">
      {order.map((row) => {
        const meta = RANK_TONE[row.rank];
        const isFirst = row.rank === 1;
        return (
          <div key={row.key} className="flex w-1/3 flex-col items-center">
            <span className={`mb-1.5 grid h-8 w-8 place-items-center rounded-full text-[11px] font-bold shadow-card ${meta.badge}`}>
              {row.rank}
            </span>
            {isFirst && <Crown className="mb-0.5 h-4 w-4 text-blush-400" />}
            <p className="max-w-full truncate px-1 text-center text-[11.5px] font-bold text-cocoa-800">
              {row.nameA} & {row.nameB}
            </p>
            <p className="text-[10px] font-semibold text-blush-500">{row.score}</p>
            <div
              className={`mt-1.5 w-full rounded-t-xl ${heights[row.rank === 1 ? 1 : row.rank === 2 ? 0 : 2]} ${
                isFirst
                  ? 'bg-gradient-to-t from-blush-300 to-blush-100'
                  : 'bg-gradient-to-t from-lilac-200 to-lilac-50'
              }`}
            />
          </div>
        );
      })}
    </div>
  );
}

export default function LeaderboardTab({ user, points, doneTasks, onOpenSettings, onBack }) {
  const couple = isCouple(user.status);

  const rows = useMemo(
    () =>
      buildLeaderboard({
        couples: MOCK_COUPLES,
        user: couple
          ? {
              nameA: user.name || 'Bạn',
              nameB: user.partnerName || 'Người ấy',
              days: daysTogether(user.startDate),
              checklists: doneTasks,
              points,
            }
          : null,
      }),
    [couple, user.name, user.partnerName, user.startDate, doneTasks, points]
  );

  const me = rows.find((row) => row.isMe);
  const total = rows.length;
  const topPercent = me ? Math.max(1, Math.round((me.rank / total) * 100)) : null;

  return (
    <div>
      <PageHeader
        eyebrow="Phase 2 · Xếp hạng"
        title="Bảng xếp hạng cặp đôi"
        desc="Điểm tổng hợp từ số ngày bên nhau, số hoạt động đã hoàn thành và độ thân thiết. Dữ liệu các cặp khác là mẫu để tham khảo."
        onBack={onBack}
        right={
          <span className="hidden items-center gap-1.5 rounded-full bg-white/80 px-3 py-1.5 text-[11px] font-semibold text-cocoa-500 shadow-card ring-1 ring-white sm:flex">
            <Users className="h-3.5 w-3.5 text-lilac-400" /> {total} cặp đôi
          </span>
        }
      />

      {me ? (
        <section className="relative overflow-hidden rounded-4xl border border-white/70 bg-gradient-to-br from-blush-100 via-cream-50 to-lilac-100 p-5 shadow-soft sm:p-7">
          <div className="pointer-events-none absolute -right-3 -top-4 text-white/50">
            <Trophy className="h-24 w-24" />
          </div>

          <div className="relative flex flex-wrap items-center gap-4">
            <div className="relative grid h-24 w-24 shrink-0 place-items-center">
              <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90">
                <circle cx="50" cy="50" r="42" fill="none" stroke="rgba(255,255,255,0.75)" strokeWidth="9" />
                <circle
                  cx="50"
                  cy="50"
                  r="42"
                  fill="none"
                  stroke="#FB7185"
                  strokeWidth="9"
                  strokeLinecap="round"
                  strokeDasharray={`${Math.min(100, (me.score / 1000) * 100) * 2.64} 264`}
                />
              </svg>
              <div className="text-center">
                <p className="font-display text-xl font-bold leading-none text-cocoa-800">#{me.rank}</p>
                <p className="mt-0.5 text-[9.5px] font-semibold uppercase tracking-wide text-cocoa-400">/{total}</p>
              </div>
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-blush-500">
                {me.rank <= 3 ? RANK_TONE[me.rank].label : 'Vị trí của bạn'}
              </p>
              <h2 className="mt-1 font-display text-lg font-bold text-cocoa-800">
                {me.nameA} & {me.nameB}
              </h2>
              <p className="mt-1 text-[12.5px] text-cocoa-500">
                {me.score} điểm tổng hợp · nằm trong nhóm{' '}
                <b className="text-cocoa-700">{topPercent}%</b> dẫn đầu
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <span className="rounded-full bg-white/80 px-2.5 py-1 text-[10.5px] font-semibold text-cocoa-600">
                  {me.days} ngày yêu
                </span>
                <span className="rounded-full bg-white/80 px-2.5 py-1 text-[10.5px] font-semibold text-cocoa-600">
                  {me.checklists} hoạt động
                </span>
                <span className="rounded-full bg-white/80 px-2.5 py-1 text-[10.5px] font-semibold text-cocoa-600">
                  {me.intimacy} điểm thân thiết
                </span>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <section className="rounded-4xl border border-white/70 bg-white/85 p-5 shadow-card backdrop-blur">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-lilac-50 text-lilac-400">
              <Heart className="h-4 w-4" />
            </span>
            <div className="flex-1">
              <h2 className="font-display text-[15px] font-bold text-cocoa-800">Bảng xếp hạng đang ở chế độ tham khảo</h2>
              <p className="mt-1 text-[12.5px] leading-relaxed text-cocoa-500">
                Bạn chỉ được xếp hạng khi ở trạng thái <b className="text-cocoa-700">Người yêu</b> — vì bảng này tính
                theo số ngày bên nhau. Chuyển trạng thái trong Cài đặt nếu muốn thấy vị trí của mình.
              </p>
              <button
                onClick={onOpenSettings}
                className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl bg-blush-400 px-3 py-1.5 text-[11.5px] font-bold text-white shadow-card transition hover:bg-blush-500"
              >
                Mở Cài đặt <ChevronRight className="h-3 w-3" />
              </button>
            </div>
          </div>
        </section>
      )}

      <section className="mt-4 rounded-4xl border border-white/70 bg-white/85 p-5 shadow-card backdrop-blur">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-cocoa-800">Top 3 tuần này</h2>
          <span className="flex items-center gap-1 text-[10.5px] font-semibold text-cocoa-400">
            <Medal className="h-3 w-3 text-blush-300" /> Bảng mẫu
          </span>
        </div>
        <div className="mt-3">
          <Podium rows={rows} />
        </div>
      </section>

      <section className="mt-4 overflow-hidden rounded-4xl border border-white/70 bg-white/85 shadow-card backdrop-blur">
        <div className="flex items-center justify-between px-5 pb-2 pt-5">
          <h2 className="font-display text-base font-bold text-cocoa-800">Toàn bộ bảng</h2>
          <span className="text-[10.5px] text-cocoa-400">Ngày · Việc · Điểm</span>
        </div>

        <ul className="divide-y divide-cream-200/70">
          {rows.map((row) => (
            <li
              key={row.key}
              className={`flex items-center gap-3 px-4 py-3 transition sm:px-5 ${
                row.isMe ? 'bg-blush-50/80' : 'hover:bg-cream-50/70'
              }`}
            >
              <span
                className={`grid h-7 w-7 shrink-0 place-items-center rounded-xl text-[11px] font-bold ${
                  RANK_TONE[row.rank] ? RANK_TONE[row.rank].badge : 'bg-cream-100 text-cocoa-500'
                }`}
              >
                {row.rank}
              </span>

              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 truncate text-[13px] font-bold text-cocoa-800">
                  {row.nameA} & {row.nameB}
                  {row.isMe && (
                    <span className="rounded-full bg-blush-400 px-1.5 py-0.5 text-[8.5px] font-bold uppercase text-white">
                      Bạn
                    </span>
                  )}
                </p>
                <p className="mt-0.5 flex items-center gap-1.5 text-[10.5px] text-cocoa-400">
                  <span>{row.days} ngày</span>
                  <span className="text-cocoa-200">·</span>
                  <span>{row.checklists} việc</span>
                  <span className="text-cocoa-200">·</span>
                  <span>{row.intimacy} điểm</span>
                </p>
              </div>

              <div className="text-right">
                <p className="font-display text-[13.5px] font-bold text-cocoa-800">{row.score}</p>
                <p className="text-[9px] uppercase tracking-wide text-cocoa-300">điểm</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {me && (
        <section className="mt-4 rounded-4xl border border-white/70 bg-white/85 p-5 shadow-card backdrop-blur">
          <h2 className="font-display text-base font-bold text-cocoa-800">Điểm của bạn được tính thế nào?</h2>
          <p className="mt-1 text-[11.5px] leading-relaxed text-cocoa-400">
            Mỗi yếu tố được chuẩn hoá theo cặp cao nhất trong bảng rồi nhân trọng số. Tổng tối đa 1000 điểm.
          </p>

          <div className="mt-3 space-y-2.5">
            {[
              { key: 'days', label: 'Ngày bên nhau', value: me.days, weight: WEIGHTS.days, pct: Math.round(me.ratio.days * 100) },
              {
                key: 'checklists',
                label: 'Hoạt động hoàn thành',
                value: me.checklists,
                weight: WEIGHTS.checklists,
                pct: Math.round(me.ratio.checklists * 100),
              },
              {
                key: 'intimacy',
                label: 'Độ thân thiết',
                value: me.intimacy,
                weight: WEIGHTS.intimacy,
                pct: Math.round(me.ratio.intimacy * 100),
              },
            ].map((item) => (
              <div key={item.key}>
                <div className="flex items-baseline justify-between text-[11.5px]">
                  <span className="font-semibold text-cocoa-600">
                    {item.label} <span className="text-cocoa-300">· {Math.round(item.weight * 100)}%</span>
                  </span>
                  <span className="font-bold text-cocoa-700">
                    {item.value} <span className="text-[10px] font-medium text-cocoa-300">({item.pct}%)</span>
                  </span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-cream-200">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-blush-300 to-lilac-400 transition-all duration-700"
                    style={{ width: `${Math.max(item.pct, 3)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <p className="mt-3 flex items-start gap-1.5 rounded-2xl bg-cream-100 px-3.5 py-2.5 text-[11px] leading-relaxed text-cocoa-500">
            <Info className="mt-0.5 h-3 w-3 shrink-0 text-lilac-300" />
            Công thức: 400 × (ngày / ngày cao nhất) + 250 × (việc / việc cao nhất) + 350 × (điểm / điểm cao nhất). Bảng
            xếp hạng cộng đồng thật sẽ có ở Phase 3.
          </p>
        </section>
      )}

      <p className="mt-4 flex items-center justify-center gap-1.5 pb-2 text-[10.5px] text-cocoa-400">
        <Sparkles className="h-3 w-3 text-blush-300" /> Dữ liệu 10 cặp đôi còn lại là dữ liệu mẫu để thử nghiệm.
      </p>
    </div>
  );
}
