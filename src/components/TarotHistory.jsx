import TarotCardArt from './TarotCardArt';
import { TAROT_BY_ID } from '../data/tarot';
import { useEffect, useRef, useState } from 'react';
import DataService from '../services/DataService';

const dateLabel = value => new Date(value).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' });

export default function TarotHistory({ revision, onDelete }) {
  const [rows, setRows] = useState(null);
  const [attempt, retry] = useState(0);
  const [selected, select] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const lock = useRef(false);
  const dialog = useRef(null);

  useEffect(() => {
    let active = true;
    setRows(null);
    DataService.getTarotHistory().then(
      data => { if (active) setRows(data); },
      () => { if (active) setRows(false); },
    );
    return () => { active = false; };
  }, [revision, attempt]);

  async function remove(id) {
    if (lock.current) return;
    lock.current = true;
    setDeleting(true);
    try {
      if (await onDelete(id)) retry(n => n + 1);
    } finally {
      lock.current = false;
      setDeleting(false);
    }
  }

  return (
    <details className="mb-4 rounded-3xl bg-lilac-50 p-4 text-sm text-cocoa-700">
      <summary className="cursor-pointer font-bold">Lịch sử Tarot · 20 lượt gần nhất</summary>
      {rows === null && <p role="status" className="mt-3">Đang tải lịch sử…</p>}
      {rows === false && (
        <p role="alert" className="mt-3">Không tải được lịch sử. <button className="underline" onClick={() => retry(n => n + 1)}>Thử lại</button></p>
      )}
      {rows?.length === 0 && <p className="mt-3">Bạn chưa có lượt Tarot nào.</p>}
      {rows && rows.map(row => (
        <div key={row.id} className="mt-2 flex items-center gap-2 rounded-2xl bg-white pl-3">
          <button className="min-w-0 flex-1 py-3 text-left" onClick={() => {
            select(row);
            dialog.current.showModal();
          }}>
            <span className="text-xs text-cocoa-700">{dateLabel(row.created_at)} · {row.spread_type === 'single' ? 1 : 3} lá</span>
            <span className="block truncate font-semibold">{row.question || 'Không có câu hỏi'}</span>
          </button>
          <button disabled={deleting} className="p-3 text-cocoa-700 disabled:cursor-wait" onClick={() => remove(row.id)}>Xóa</button>
        </div>
      ))}
      <dialog ref={dialog} onClose={() => select(null)}
        className="m-auto max-h-[80dvh] w-[90vw] max-w-lg overflow-y-auto rounded-3xl bg-cream p-5 text-cocoa-800 backdrop:bg-stone-900/40">
        {selected && (
          <div className="space-y-3 [overflow-wrap:anywhere]">
            <div className="flex items-center justify-between">
              <span>{dateLabel(selected.created_at)}</span>
              <button autoFocus className="rounded-xl bg-white p-3 font-bold" onClick={() => dialog.current.close()}>Đóng</button>
            </div>
            <h3 className="text-lg font-bold">{selected.question || 'Không có câu hỏi'}</h3>
            <ol className="rounded-2xl bg-blush-50 p-3">
              {Array.isArray(selected.cards_json) && selected.cards_json.map((card, i) => {
                const cardId = card?.cardId ?? card?.card_id;
                const entry = Number.isInteger(cardId) ? TAROT_BY_ID[cardId] : null;
                const name = card?.name || entry?.name || 'Lá bài';
                return (
                  <li key={i} className="flex items-center gap-3 py-2">
                    <TarotCardArt
                      cardId={cardId}
                      name={name}
                      arcana={entry?.arcana}
                      roman={entry?.roman}
                      emoji={entry?.emoji}
                      reversed={card?.reversed}
                      className="w-14 shrink-0 text-2xl"
                    />
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className="min-w-0 font-semibold">
                        {i + 1}. {name}
                      </span>
                      <span
                        className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-cocoa-800 ${
                          card?.reversed ? 'bg-lilac-200' : 'bg-blush-200'
                        }`}
                      >
                        {card?.reversed ? 'Ngược' : 'Xuôi'}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ol>
            <p className="whitespace-pre-wrap leading-relaxed">{selected.reading_text}</p>
          </div>
        )}
      </dialog>
    </details>
  );
}
