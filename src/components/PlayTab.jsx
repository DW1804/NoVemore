import { useEffect, useMemo, useState } from 'react';
import { Check, Quote, RotateCcw, Shuffle, Smartphone, Sparkles } from 'lucide-react';
import { decksFor } from '../data/decks';

const shuffle = (items) => {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};

export default function PlayTab({ user, onCardDone }) {
  const decks = useMemo(() => decksFor(user.status), [user.status]);
  const [deckId, setDeckId] = useState(decks[0].id);
  const activeDeck = decks.find((deck) => deck.id === deckId) || decks[0];

  const [order, setOrder] = useState(() => shuffle(decks[0].cards));
  const [index, setIndex] = useState(0);
  const [turn, setTurn] = useState(0);
  const [played, setPlayed] = useState(0);

  useEffect(() => {
    if (!decks.some((deck) => deck.id === deckId)) setDeckId(decks[0].id);
  }, [decks, deckId]);

  useEffect(() => {
    setOrder(shuffle(activeDeck.cards));
    setIndex(0);
    setTurn((value) => value + 1);
  }, [activeDeck.id]);

  const card = order[index] || activeDeck.cards[0];
  const isLast = index >= order.length - 1;

  const drawNext = () => {
    if (isLast) {
      setOrder(shuffle(activeDeck.cards));
      setIndex(0);
    } else {
      setIndex((value) => value + 1);
    }
    setTurn((value) => value + 1);
  };

  const complete = () => {
    onCardDone();
    setPlayed((value) => value + 1);
  };

  return (
    <div className="space-y-5">
      <section className="rounded-4xl border border-white/70 bg-white/80 p-4 shadow-card backdrop-blur sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-base font-bold text-cocoa-800">Bộ câu hỏi & trò chơi</h1>
            <p className="mt-0.5 text-xs text-cocoa-400">Chơi chung trên một thiết bị — chuyền tay nhau trả lời</p>
          </div>
          <span className="hidden shrink-0 items-center gap-1.5 rounded-full bg-lilac-50 px-3 py-1.5 text-[11px] font-semibold text-lilac-500 sm:flex">
            <Smartphone className="h-3.5 w-3.5" /> Pass & Play
          </span>
        </div>

        <div className="no-scrollbar -mx-1 mt-4 flex gap-2 overflow-x-auto px-1 pb-1">
          {decks.map((deck) => {
            const active = deck.id === activeDeck.id;
            return (
              <button
                key={deck.id}
                onClick={() => setDeckId(deck.id)}
                aria-pressed={active}
                className={`shrink-0 rounded-2xl border px-3.5 py-2.5 text-left transition ${
                  active
                    ? 'border-blush-300 bg-blush-50 shadow-card'
                    : 'border-cream-200 bg-white/70 hover:border-blush-200'
                }`}
              >
                <span className="flex items-center gap-1.5 text-[13px] font-semibold text-cocoa-800">
                  <span>{deck.emoji}</span>
                  {deck.name}
                </span>
                <span className="mt-0.5 block text-[11px] text-cocoa-400">{deck.cards.length} thẻ</span>
              </button>
            );
          })}
        </div>
      </section>

      <section
        key={`${activeDeck.id}-${turn}`}
        className={`relative animate-card-in overflow-hidden rounded-4xl border border-white/70 bg-gradient-to-br ${activeDeck.gradient} p-6 shadow-soft sm:p-9`}
      >
        <Quote className="pointer-events-none absolute -right-3 -top-3 h-20 w-20 text-blush-200/70" fill="currentColor" strokeWidth={0} />

        <div className="relative flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/75 px-3 py-1 text-[11px] font-semibold text-cocoa-600">
            <Sparkles className="h-3 w-3 text-blush-400" /> {activeDeck.name}
          </span>
          <div className="flex items-center gap-2">
            {card.type && (
              <span
                className={`rounded-full px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-wide ${
                  card.type === 'Thách'
                    ? 'bg-blush-400 text-white'
                    : 'bg-white text-cocoa-600 ring-2 ring-lilac-100'
                }`}
              >
                {card.type}
              </span>
            )}
            <span className="rounded-full bg-white/90 ring-1 ring-white px-2.5 py-1 text-[11px] font-semibold text-cocoa-500">
              {index + 1}/{order.length}
            </span>
          </div>
        </div>

        <div className="relative flex min-h-[190px] items-center py-8 sm:min-h-[230px]">
          <p className="text-balance font-display text-[21px] font-semibold leading-[1.45] text-cocoa-800 sm:text-[26px]">
            {card.text}
          </p>
        </div>

        <div className="relative flex items-center justify-between border-t border-white/70 pt-4 text-[11px] text-cocoa-400">
          <span>{activeDeck.tagline}</span>
          <span className="hidden sm:inline">Chuyền máy cho người tiếp theo →</span>
        </div>
      </section>

      <div className="grid gap-2.5 sm:grid-cols-[1.2fr_1fr]">
        <button
          onClick={drawNext}
          className="flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blush-400 to-blush-500 px-5 py-3.5 text-sm font-semibold text-white shadow-soft transition hover:brightness-105 active:scale-[0.99]"
        >
          {isLast ? <RotateCcw className="h-4 w-4" /> : <Shuffle className="h-4 w-4" />}
          {isLast ? 'Xáo lại bộ thẻ' : 'Rút thẻ tiếp theo'}
        </button>
        <button
          onClick={complete}
          className="flex items-center justify-center gap-2 rounded-2xl border border-blush-200 bg-white px-5 py-3.5 text-sm font-semibold text-blush-500 shadow-card transition hover:bg-blush-50 active:scale-[0.99]"
        >
          <Check className="h-4 w-4" strokeWidth={3} />
          Đã cùng nhau hoàn thành <span className="text-[11px] font-bold">+10</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white/60 px-4 py-3 text-[12px] text-cocoa-400 ring-1 ring-white">
        <span>
          Đã chơi <b className="text-cocoa-700">{played}</b> thẻ trong phiên này
        </span>
        <span className="text-cocoa-300">Trả lời thật lòng, không cần đúng sai.</span>
      </div>
    </div>
  );
}
