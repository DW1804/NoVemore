import DataService from '../services/DataService';
import { useLayoutEffect, useRef, useState } from 'react';
import { Bell, CalendarDays, Check, CheckCircle2, Heart, Plus, Search, Sparkles, Trash2, Trophy, X } from 'lucide-react';
import { countChecklist, filterChecklist } from '../lib/checklistFilter';
import { daysTogether, formatDate, nextMilestones } from '../lib/milestones';
import { progressOf, LEVELS } from '../lib/intimacy';

function MilestoneRow({ milestone, days }) {
  const total = Math.max(1, milestone.days);
  const pct = Math.min(100, Math.round((days / total) * 100));
  return (
    <div className="flex items-center gap-3">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-lilac-100 text-[13px] font-bold text-cocoa-600">
        {milestone.days - days}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <p className="truncate text-[13px] font-semibold text-cocoa-700">{milestone.label}</p>
          <p className="shrink-0 text-[11px] text-cocoa-600">còn {milestone.days - days} ngày</p>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-cream-200">
          <div
            className="h-full rounded-full bg-gradient-to-r from-lilac-300 to-blush-300 motion-safe:transition-all motion-safe:duration-700"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    </div>
  );
}

const warning = 'Chưa xác nhận được kết quả lưu. Vui lòng kiểm tra danh sách trước khi thêm lại.';
const unreadable = 'Chưa gửi hoạt động. Không thể đọc trạng thái lưu trước đó. Vui lòng kiểm tra bộ nhớ trình duyệt.';
const unsent = 'Chưa gửi hoạt động. Hãy kiểm tra kết nối và bộ nhớ trình duyệt.';

// Owned by Workspace so switching tabs cannot release the lock or lose edits.
export function useChecklistDraft(uid, cid, reload, notify, profile, departed) {
  const scope = useRef(null);
  const inputRef = useRef(null);
  const [view, setView] = useState({ title: '', unresolved: [] });

  useLayoutEffect(() => {
    const session = { title: '', version: 0, unresolved: [], restoring: !!cid };
    scope.current = session;
    setView({ ...session });
    return () => { scope.current = null; };
  }, [uid, cid]);

  useLayoutEffect(() => {
    const session = scope.current;
    if (!cid || session.restored || session.reading) return;
    session.reading = true;
    DataService.recoverChecklist(uid, cid).then(items => {
      if (scope.current !== session) return;
      session.restored = true;
      session.restoring = false;
      session.message = '';
      session.unresolved = items;
      if (!session.version && items.length) session.title = items[0].title;
    }).catch(() => {
      session.message = 'Không thể kiểm tra lần lưu trước. Hãy kết nối lại trước khi gửi.';
    }).finally(() => {
      session.reading = false;
      if (scope.current === session) setView({ ...session });
    });
  }, [uid, cid, profile]);

  useLayoutEffect(() => {
    if (!cid) return;
    const session = scope.current;
    function refresh() {
      if (!session.restored || scope.current !== session) return;
      if (session.sending) {
        session.refreshAfterSend = refresh;
        return;
      }
      try {
        session.unresolved = DataService.pendingChecklist(uid, cid);
        if (session.message === unreadable) session.message = '';
      } catch {
        session.message = unreadable;
      }
      setView({ ...session });
    }
    return DataService.watchChecklist(uid, cid, refresh);
  }, [uid, cid]);

  function edit(title) {
    const session = scope.current;
    session.version++;
    session.title = title;
    if (!session.restoring) session.message = '';
    setView({ ...session });
  }

  async function submit() {
    const session = scope.current;
    if (!session || session.sending || session.restoring || !session.title.trim()) return;
    session.sending = true;
    setView({ ...session });
    const { version, title } = session;
    const active = () => session === scope.current && departed?.current !== cid;
    const current = () => active() && session.version === version;
    try {
      try {
        session.unresolved = DataService.pendingChecklist(uid, cid);
      } catch {
        session.message = unreadable;
        return;
      }
      const confirmedItems = session.unresolved.map(item => JSON.stringify(item));
      if (session.unresolved.length) {
        const confirmed = window.confirm(warning + '\nTạo lại có thể gây trùng hoạt động. Bạn vẫn muốn tiếp tục?');
        if (active()) inputRef.current?.focus();
        if (!confirmed) return;
      }
      if (!current()) return;
      session.flow ||= globalThis.crypto?.randomUUID?.();
      const result = await DataService.addChecklistItem(uid, cid, {
        version, title, flow: session.flow, confirmed: confirmedItems,
      }, current);
      if (!active()) return;
      if (result.state === 'saved') {
        if (current()) edit('');
        notify('Đã thêm hoạt động');
      } else if (result.state === 'unreadable' || result.state === 'changed') {
        if (result.pending) session.unresolved = result.pending;
        session.message = result.pending ? 'Chưa gửi hoạt động. Hãy kiểm tra lần lưu mới từ tab khác.' : unreadable;
        return;
      } else if (result.state === 'unknown') {
        session.unresolved = [result.snapshot, ...session.unresolved];
        session.message = '';
      } else {
        session.message = result.state === 'rejected'
          ? 'Máy chủ đã từ chối lưu hoạt động. Bản nháp vẫn được giữ.'
          : unsent;
        return;
      }
      void reload();
    } finally {
      session.sending = false;
      session.refreshAfterSend?.();
      session.refreshAfterSend = null;
      if (session === scope.current) setView({ ...session });
    }
  }

  function dismiss(item) {
    const session = scope.current;
    DataService.clearSnapshot(item);
    inputRef.current?.focus();
    session.unresolved = session.unresolved.filter(s => s.id !== item.id);
    setView({ ...session });
  }
  return { ...view, inputRef, edit, submit, dismiss };
}

export default function CoupleTab({
  user,
  checklist,
  intimacy,
  onToggle,
  composer,
  onRemove,
  onPreviewAnniversary,
  onGoSettings,
  busy = false,
}) {
  const draft = composer.title;
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const coupleInfo = user.couple;
  const hasDate = Boolean(user.startDate || coupleInfo?.start_date);
  const activeStartDate = coupleInfo?.start_date || user.startDate;
  const days = daysTogether(activeStartDate);
  const upcoming = nextMilestones(days, 3);
  const nearest = upcoming[0];
  const progress = progressOf(intimacy.points);
  const counts = countChecklist(checklist);
  const visibleItems = filterChecklist(checklist, { query, status });

  const submit = (event) => {
    event.preventDefault();
    if (!busy) return composer.submit();
  };

  const isPending = coupleInfo?.status === 'pending';

  return (
    <div className="space-y-5 [&_button]:min-h-10 [&_button]:min-w-10 [&_input]:min-h-10 [&_:focus-visible]:ring-2 [&_:focus-visible]:ring-cocoa-600 [&_:focus-visible]:ring-offset-1">
      {isPending && (
        <section className="rounded-3xl bg-white p-5 text-center">
          Mã mời của bạn <strong className="tracking-widest">{coupleInfo.invite_code}</strong>
          <p>Gửi mã này cho người ấy để ghép đôi.</p>
        </section>
      )}
      <section className="relative overflow-hidden rounded-4xl border border-white/70 bg-gradient-to-br from-blush-100 via-cream-50 to-lilac-100 p-6 shadow-soft sm:p-8">
        <div className="pointer-events-none absolute -right-6 -top-8 text-blush-200/70">
          <Heart className="h-32 w-32" fill="currentColor" strokeWidth={0} />
        </div>
        <div className="pointer-events-none absolute bottom-0 left-1/3 text-lilac-200/60">
          <Heart className="h-20 w-20" fill="currentColor" strokeWidth={0} />
        </div>

        <div className="relative">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/70 px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-cocoa-600">
            <Sparkles className="h-3 w-3" /> Chuyện của hai đứa
          </span>

          <p className="mt-4 text-sm font-medium text-cocoa-600">Chúng mình đã bên nhau</p>

          {hasDate ? (
            <>
              <div className="mt-1 flex items-end gap-2">
                <span className="bg-gradient-to-br from-cocoa-800 to-cocoa-600 bg-clip-text font-display text-[64px] font-bold leading-none text-transparent sm:text-[76px]">
                  {days}
                </span>
                <span className="pb-2 text-lg font-semibold text-cocoa-600">ngày</span>
              </div>
              <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-cocoa-600">
                <Heart className="h-3.5 w-3.5 text-blush-400" fill="currentColor" strokeWidth={0} />
                <span className="font-semibold text-cocoa-800">{user.name}</span>
                <span className="text-cocoa-600">&</span>
                <span className="font-semibold text-cocoa-800">{user.partnerName || 'người ấy'}</span>
                <span className="text-cocoa-600">·</span>
                <span className="text-cocoa-600">từ {formatDate(user.startDate)}</span>
              </p>
            </>
          ) : (
            <div className="mt-2">
              <p className="font-display text-xl font-bold text-cocoa-800">Chưa có ngày bắt đầu</p>
              <p className="mt-1 text-sm text-cocoa-600">Thêm ngày hai bạn bắt đầu để mình đếm giúp nhé.</p>
              <button
                onClick={onGoSettings}
                className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-cocoa-700 shadow-card motion-safe:transition hover:bg-blush-50"
              >
                <CalendarDays className="h-3.5 w-3.5" /> Thiết lập ngay
              </button>
            </div>
          )}

          {hasDate && nearest && (
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2 rounded-2xl bg-white/75 px-3.5 py-2.5 ring-1 ring-white">
                <CalendarDays className="h-4 w-4 text-lilac-500" />
                <span className="text-[13px] text-cocoa-600">
                  Còn <b className="text-cocoa-800">{nearest.days - days}</b> ngày tới{' '}
                  <b className="text-cocoa-600">{nearest.label}</b>
                </span>
              </div>
              <button
                onClick={onPreviewAnniversary}
                className="inline-flex items-center gap-1.5 rounded-2xl bg-cocoa-800 px-3.5 py-2.5 text-[13px] font-semibold text-cream-50 motion-safe:transition hover:bg-cocoa-900 motion-safe:active:scale-[0.98]"
              >
                <Bell className="h-3.5 w-3.5" /> Xem thử thông báo kỷ niệm
              </button>
            </div>
          )}
        </div>
      </section>

      {hasDate && (
        <section className="rounded-4xl border border-white/70 bg-white/80 p-5 shadow-card backdrop-blur sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-cocoa-800">Cột mốc sắp tới</h2>
            <span className="text-[11px] font-medium text-cocoa-600">3 mốc gần nhất</span>
          </div>
          <div className="space-y-3.5">
            {upcoming.map((milestone) => (
              <MilestoneRow key={milestone.days} milestone={milestone} days={days} />
            ))}
          </div>
        </section>
      )}

      <section className="rounded-4xl border border-white/70 bg-white/80 p-5 shadow-card backdrop-blur sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-cocoa-800">Độ thân thiết</h2>
            <p className="mt-0.5 text-xs text-cocoa-600">Tăng dần khi hai bạn hoàn thành hoạt động và chơi câu hỏi</p>
          </div>
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-blush-50 text-lg">
            {progress.level.emoji}
          </span>
        </div>

        <div className="mt-4 flex items-end justify-between">
          <p className="font-display text-xl font-bold text-cocoa-800">{progress.level.name}</p>
          <p className="text-sm font-semibold text-cocoa-600">
            {intimacy.points}
            <span className="text-xs font-medium"> điểm</span>
          </p>
        </div>

        <div className="mt-2.5 h-3 overflow-hidden rounded-full bg-cream-200">
          <div
            className="h-full rounded-full bg-gradient-to-r from-blush-300 via-blush-400 to-lilac-400 motion-safe:transition-all motion-safe:duration-700 ease-out"
            style={{ width: `${Math.max(progress.pct, 3)}%` }}
          />
        </div>

        <div className="mt-2 flex items-center justify-between text-[11px] text-cocoa-600">
          <span>
            Cấp {progress.levelIndex + 1}/{LEVELS.length}
          </span>
          <span>
            {progress.isMax ? 'Cấp cao nhất rồi 💎' : `còn ${progress.toNext} điểm để lên ${progress.next.name}`}
          </span>
        </div>

        <p className="mt-3 rounded-2xl bg-cream-100 px-3.5 py-2.5 text-[12.5px] leading-relaxed text-cocoa-600">
          {progress.level.note}
        </p>

        <div className="mt-3 flex items-center gap-2 text-[11px] font-medium text-cocoa-600">
          <Trophy className="h-3.5 w-3.5 text-blush-300" />
          Đã hoàn thành {counts.done}/{counts.all} hoạt động
        </div>
      </section>

      <section className="rounded-4xl border border-white/70 bg-white/80 p-5 shadow-card backdrop-blur sm:p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-bold text-cocoa-800">Checklist hoạt động</h2>
            <p className="mt-0.5 text-xs text-cocoa-600">Mỗi việc tick xong là +5 điểm thân thiết</p>
          </div>
          <span className="rounded-full bg-blush-50 px-2.5 py-1 text-[11px] font-semibold text-cocoa-800">
            {counts.done}/{counts.all}
          </span>
        </div>

        <div className="relative mt-4">
          <Search className="pointer-events-none absolute left-3 top-3 h-5 w-5 text-cocoa-600" />
          <input
            type="search"
            aria-label="Tìm hoạt động trong checklist"
            placeholder="Tìm hoạt động…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setQuery('');
            }}
            className="h-11 w-full rounded-2xl border border-cream-200 bg-white px-11 text-cocoa-800 placeholder:text-cocoa-600 outline-none [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              aria-label="Xóa từ khóa tìm kiếm"
              onClick={() => setQuery('')}
              className="absolute right-0.5 top-0.5 grid place-items-center rounded-full text-cocoa-700 hover:bg-blush-50"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div role="group" aria-label="Lọc trạng thái checklist" className="mt-2 flex flex-wrap gap-1">
          {Object.entries({ all: 'Tất cả', pending: 'Chưa hoàn thành', done: 'Đã hoàn thành' }).map(([key, label]) => (
            <button
              key={key}
              aria-pressed={status === key}
              onClick={() => setStatus(key)}
              className="grow rounded-xl bg-cream-100 px-2 text-xs font-semibold text-cocoa-800 hover:bg-blush-50 aria-pressed:bg-blush-200"
            >
              {label} ({counts[key]})
            </button>
          ))}
        </div>

        <ul className="mt-4 space-y-2">
          {visibleItems.map((item) => (
            <li
              key={item.id}
              className={`group flex items-center gap-1.5 rounded-2xl border px-3 py-2.5 motion-safe:transition ${
                item.done ? 'border-blush-100 bg-blush-50/60' : 'border-cream-200 bg-white/60 hover:border-blush-200'
              }`}
            >
              <button
                onClick={() => onToggle(item.id)}
                disabled={busy}
                aria-pressed={item.done}
                aria-label={item.done ? 'Bỏ hoàn thành' : 'Đánh dấu hoàn thành'}
                className="group/tick grid h-10 w-10 shrink-0 place-items-center rounded-xl motion-safe:transition"
              >
                <span
                  aria-hidden="true"
                  className={`grid h-[22px] w-[22px] place-items-center rounded-md border motion-safe:transition ${
                    item.done
                      ? 'border-blush-300 bg-blush-100 text-cocoa-800'
                      : 'border-cocoa-500 bg-white text-transparent group-hover/tick:border-blush-300'
                  }`}
                >
                  <Check className="h-3.5 w-3.5" strokeWidth={3} />
                </span>
              </button>

              <span
                className={`min-w-0 flex-1 [overflow-wrap:anywhere] text-[13.5px] leading-snug motion-safe:transition ${
                  item.done ? 'text-cocoa-600 line-through' : 'text-cocoa-700'
                }`}
              >
                {item.text}
              </span>

              <button
                onClick={() => {
                  if (window.confirm(`Xóa hoạt động “${item.text}”?`)) onRemove(item.id);
                }}
                disabled={busy}
                aria-label="Xoá hoạt động"
                className="grid shrink-0 place-items-center rounded-lg text-cocoa-600 motion-safe:transition hover:bg-blush-100 hover:text-cocoa-800"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}

          {checklist.length === 0 && (
            <li className="rounded-2xl border border-dashed border-cream-200 px-4 py-6 text-center text-[13px] text-cocoa-600">
              Chưa có hoạt động nào. Thêm một việc nhỏ để bắt đầu nhé.
            </li>
          )}
          {checklist.length > 0 && visibleItems.length === 0 && (
            <li className="py-4 text-center text-sm text-cocoa-700">
              <p>Không tìm thấy hoạt động phù hợp.</p>
              <button
                className="mt-2 rounded-full bg-blush-100 px-4 font-semibold text-cocoa-800"
                onClick={() => {
                  setQuery('');
                  setStatus('all');
                }}
              >
                Đặt lại bộ lọc
              </button>
            </li>
          )}
        </ul>

        {composer.message && <p role="alert" className="mt-3 text-sm text-cocoa-800">{composer.message}</p>}
        {composer.unresolved.length > 0 && (
          <div className="mt-3 rounded-2xl bg-cream-100 p-3 text-sm text-cocoa-800">
            <p role="alert">{warning}</p>
            {composer.unresolved.map(item => (
              <div key={item.id} className="mt-1 flex flex-wrap items-center gap-2">
                <span className="min-w-0 flex-1 break-words">{item.title}</span>
                <button type="button" className="font-semibold" onClick={() => composer.edit(item.title)}>Dùng nháp</button>
                <button type="button" disabled={composer.sending} onClick={() => composer.dismiss(item)}>Đã kiểm tra</button>
              </div>
            ))}
          </div>
        )}
        <form onSubmit={submit} className="mt-3 flex items-center gap-2">
          <input
            ref={composer.inputRef}
            value={draft}
            enterKeyHint="done"
            aria-label="Hoạt động mới"
            onChange={(event) => composer.edit(event.target.value)}
            placeholder="Thêm hoạt động…"
            className="min-w-0 flex-1 rounded-2xl border border-cream-200 bg-white/80 px-3.5 py-2.5 text-base text-cocoa-800 placeholder:text-cocoa-600 outline-none"
          />
          <button
            type="submit"
            disabled={busy || composer.sending || composer.restoring || !draft.trim()}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-blush-200 text-cocoa-800 shadow-card motion-safe:transition hover:bg-blush-300 motion-safe:active:scale-95 disabled:opacity-40"
            aria-label="Thêm hoạt động"
          >
            <Plus className="h-4 w-4" strokeWidth={2.6} />
          </button>
        </form>

        <p className="mt-3 flex items-center gap-1.5 text-[11px] text-cocoa-600">
          <CheckCircle2 className="h-3.5 w-3.5 text-lilac-300" />
          Mẹo: chọn việc nhỏ, làm thật, rồi mới tick.
        </p>
      </section>
    </div>
  );
}
