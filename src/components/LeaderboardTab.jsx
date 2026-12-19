import { useState, useEffect } from 'react';
import { ChevronRight, Crown, Heart, Info, Medal, Sparkles, Trophy, Users } from 'lucide-react';
import PageHeader from './PageHeader';
import DataService from '../services/DataService';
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
          <div key={row.key} className="flex min-w-0 w-1/3 flex-col items-center">
            <span
              className={`mb-1.5 grid h-8 w-8 place-items-center rounded-full text-[11px] font-bold shadow-card ${meta.badge}`}
            >
              {row.rank}
            </span>
            {isFirst && <Crown className="mb-0.5 h-4 w-4 text-blush-400" />}
            <p className="max-w-full truncate px-1 text-center text-[11.5px] font-bold text-cocoa-800">{row.name}</p>
            <p className="text-[10px] font-semibold text-blush-500">{row.score}</p>
            <div
              className={`mt-1.5 w-full rounded-t-xl ${heights[row.rank === 1 ? 1 : row.rank === 2 ? 0 : 2]} ${
                isFirst ? 'bg-gradient-to-t from-blush-300 to-blush-100' : 'bg-gradient-to-t from-lilac-200 to-lilac-50'
              }`}
            />
          </div>
        );
      })}
    </div>
  );
}

export default function LeaderboardTab({ user, points, doneTasks, notify, onOpenSettings, onBack }) {
  const [list, setList] = useState(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let live = true;
    DataService.getLeaderboard()
      .then((data) => {
        if (live) setList(data);
      })
      .catch(() => {
        if (live) {
          setList(false);
          notify('Không tải được bảng xếp hạng', 'error');
        }
      });
    return () => {
      live = false;
    };
  }, [retry, user.couple?.id, points, doneTasks, notify]);
  const rows = (list || []).map((r, i) => ({
    key: r.couple_id,
    name: r.couple_display_name,
    rank: i + 1,
    isMe: r.couple_id === user.couple?.id,
    score: r.total_score,
    days: r.days_together,
    intimacy: r.intimacy_points,
    checklists: r.checklist_done,
  }));
  const me = rows.find((row) => row.isMe);
  const total = rows.length;
  const topPercent = me ? Math.max(1, Math.round((me.rank / total) * 100)) : null;

  return (
    <div>
      <PageHeader
        eyebrow="Xếp hạng"
        title="Bảng xếp hạng cặp đôi"
        desc="Điểm tổng hợp từ số ngày bên nhau, số hoạt động đã hoàn thành và độ thân thiết."
        onBack={onBack}
        right={
          <span className="hidden items-center gap-1.5 rounded-full bg-white/80 px-3 py-1.5 text-[11px] font-semibold text-cocoa-500 shadow-card ring-1 ring-white sm:flex">
            <Users className="h-3.5 w-3.5 text-lilac-400" /> {total} cặp đôi
          </span>
        }
      />

      <button className="mb-3 text-sm" onClick={() => setRetry((n) => n + 1)}>
        Làm mới
      </button>
      {!rows.length ? (
        <p role="status" className="rounded-3xl bg-white p-6 text-center">
          {list === null
            ? 'Đang tải…'
            : list === false
              ? 'Không tải được bảng. Hãy thử lại.'
              : 'Chưa có cặp đôi nào ghép đôi thành công.'}
        </p>
      ) : (
        <>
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
                      strokeDasharray={`${Math.min(100, ((total - me.rank + 1) / total) * 100) * 2.64} 264`}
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
                  <h2 className="mt-1 break-words font-display text-lg font-bold text-cocoa-800">{me.name}</h2>
                  <p className="mt-1 text-[12.5px] text-cocoa-500">
                    {me.score} điểm tổng hợp · nằm trong nhóm <b className="text-cocoa-700">{topPercent}%</b> dẫn đầu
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
                  <h2 className="font-display text-[15px] font-bold text-cocoa-800">
                    Bảng xếp hạng đang ở chế độ tham khảo
                  </h2>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-cocoa-500">
                    Hoàn tất ghép đôi bằng mã mời để tham gia bảng xếp hạng.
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
              <h2 className="font-display text-base font-bold text-cocoa-800">Dẫn đầu</h2>
              <span className="flex items-center gap-1 text-[10.5px] font-semibold text-cocoa-400">
                <Medal className="h-3 w-3 text-blush-300" /> Tổng điểm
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
                      <span className="truncate">{row.name}</span>
                      {row.isMe && (
                        <span className="rounded-full bg-blush-400 px-1.5 py-0.5 text-[8.5px] font-bold uppercase text-white">
                          Bạn
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10.5px] text-cocoa-400">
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

          <p className="mt-4 text-xs">
            Tổng điểm bằng số ngày bên nhau cộng điểm thân thiết và 5 điểm cho mỗi việc đã hoàn thành.
          </p>
        </>
      )}
    </div>
  );
}
