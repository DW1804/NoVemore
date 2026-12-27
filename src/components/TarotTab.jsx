import TarotHistory from './TarotHistory';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Bot, Sparkles, KeyRound, Loader2, RefreshCw, Shuffle, Wand2, ChevronRight, Moon, Info } from 'lucide-react';
import PageHeader from './PageHeader';
import { POSITIONS, SUGGESTED_QUESTIONS, TAROT_CARDS, TAROT_BY_ID } from '../data/tarot';
import { requestReading } from '../services/TarotService';

const pickRandom = (count) => {
  const pool = [...TAROT_CARDS];
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count).map((card) => ({
    cardId: card.id,
    reversed: Math.random() < 0.34,
  }));
};

function RichText({ text }) {
  const blocks = String(text || '')
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);

  return (
    <div className="space-y-3">
      {blocks.map((block, blockIndex) => (
        <p key={blockIndex} className="whitespace-pre-line text-[13.5px] leading-[1.75] text-cocoa-600">
          {block
            .split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g)
            .filter(Boolean)
            .map((chunk, index) => {
              if (chunk.startsWith('**') && chunk.endsWith('**')) {
                return (
                  <b key={index} className="font-bold text-cocoa-800">
                    {chunk.slice(2, -2)}
                  </b>
                );
              }
              if (chunk.startsWith('*') && chunk.endsWith('*')) {
                return (
                  <i key={index} className="text-cocoa-400">
                    {chunk.slice(1, -1)}
                  </i>
                );
              }
              return <span key={index}>{chunk}</span>;
            })}
        </p>
      ))}
    </div>
  );
}

function CardFace({ item, position, revealed, index }) {
  const card = TAROT_BY_ID[item.cardId];
  const positionLabel = position ? POSITIONS[3].find((entry) => entry.key === item.position)?.label : null;

  return (
    <div className="flex flex-col items-center gap-2">
      {positionLabel && (
        <span className="rounded-full bg-white/80 px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-wide text-cocoa-500 shadow-card ring-1 ring-white">
          {positionLabel}
        </span>
      )}

      <div className="w-full [perspective:1400px]">
        <div
          className="relative aspect-[3/4] w-full transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] [transform-style:preserve-3d]"
          style={{ transform: revealed ? 'rotateY(0deg)' : 'rotateY(180deg)', transitionDelay: `${index * 120}ms` }}
        >
          {/* front */}
          <div className="absolute inset-0 overflow-hidden rounded-2xl border border-white bg-gradient-to-br from-white via-blush-50 to-lilac-100 p-3 shadow-soft [backface-visibility:hidden]">
            <div className="flex h-full flex-col">
              <div className="flex items-center justify-between gap-1">
                <span className="font-display text-[10px] font-bold tracking-widest text-cocoa-300">{card.roman}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[8.5px] font-bold uppercase tracking-wide ${
                    item.reversed ? 'bg-lilac-200 text-lilac-500' : 'bg-blush-200 text-blush-600'
                  }`}
                >
                  {item.reversed ? 'Ngược' : 'Xuôi'}
                </span>
              </div>

              <div className="flex flex-1 items-center justify-center">
                <span className="text-[30px] leading-none drop-shadow-sm sm:text-[42px]">{card.emoji}</span>
              </div>

              <div className="border-t border-white/80 pt-1.5 sm:pt-2">
                <p className="font-display text-[11px] font-bold leading-tight text-cocoa-800 sm:text-[13px]">
                  {card.name}
                </p>
                <p className="mt-0.5 hidden truncate text-[9.5px] italic text-cocoa-400 sm:block">{card.arcana}</p>
                <p className="mt-1 hidden text-[9px] leading-snug text-cocoa-500 sm:block">
                  {(item.reversed ? card.reversed : card.upright).slice(0, 2).join(' · ')}
                </p>
              </div>
            </div>
          </div>

          {/* back */}
          <div className="absolute inset-0 overflow-hidden rounded-2xl bg-gradient-to-br from-lilac-300 via-lilac-400 to-blush-400 p-2 shadow-soft [backface-visibility:hidden] [transform:rotateY(180deg)]">
            <div className="flex h-full flex-col items-center justify-center rounded-xl border border-white/50 border-dashed">
              <Moon className="h-6 w-6 text-white/90" />
              <p className="mt-1.5 font-display text-[9px] font-bold uppercase tracking-[0.2em] text-white/90">
                NoVemore
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function TarotTab({ user, apiKey, model, onDelete, onSession, onOpenSettings, onBack }) {
  const [revision, setRevision] = useState(0);
  const [step, setStep] = useState('ask');
  const [question, setQuestion] = useState('');
  const [spread, setSpread] = useState(3);
  const [drawn, setDrawn] = useState([]);
  const [revealed, setRevealed] = useState(0);
  const [reading, setReading] = useState({ loading: false, text: '', source: null, note: null });
  const timers = useRef([]);
  const requestId = useRef(0);

  const clearTimers = () => {
    timers.current.forEach((timer) => clearTimeout(timer));
    timers.current = [];
  };

  useEffect(() => clearTimers, []);

  const positions = useMemo(() => (spread === 1 ? ['single'] : ['past', 'present', 'future']), [spread]);

  const runReading = async (payload, activeSpread) => {
    const id = requestId.current + 1;
    requestId.current = id;
    setReading({ loading: true, text: '', source: null, note: null });

    const result = await requestReading({
      question: payload.question,
      cards: payload.cards.map((card, index) => ({ ...card, position: positions[index] })),
      apiKey,
      model,
      userName: user.name,
      partnerName: user.partnerName,
      status: user.status,
    });

    if (requestId.current !== id) return;
    setReading({ loading: false, ...result });
    setStep('result');
    const saved = await onSession({
      text: result.text,
      question: payload.question,
      spread: activeSpread,
      source: result.source,
      cards: payload.cards.map((card, index) => ({
        ...card,
        position: positions[index],
        name: TAROT_BY_ID[card.cardId].name,
      })),
    });
    if (saved) setRevision(value => value + 1);
  };

  const draw = (event) => {
    event?.preventDefault();
    const trimmed = question.trim();
    if (!trimmed) return;

    clearTimers();
    const cards = pickRandom(spread);
    setDrawn(cards);
    setRevealed(0);
    setStep('draw');
    setReading({ loading: false, text: '', source: null, note: null });

    cards.forEach((_, index) => {
      timers.current.push(setTimeout(() => setRevealed(index + 1), 420 + index * 620));
    });

    const revealTime = 420 + (cards.length - 1) * 620 + 700;
    timers.current.push(
      setTimeout(() => {
        setStep('result');
        runReading({ question: trimmed, cards }, spread);
      }, revealTime),
    );
  };

  const again = () => {
    clearTimers();
    setStep('ask');
    setDrawn([]);
    setRevealed(0);
    setReading({ loading: false, text: '', source: null, note: null });
  };

  return (
    <div>
      <PageHeader
        eyebrow="Phase 2 · Tarot"
        title="Bói Tarot tình yêu"
        desc="Hỏi một điều bạn đang phân vân, rút bài, rồi đọc phần luận giải. Không cần API key vẫn chạy được."
        onBack={onBack}
        right={
          <div className="hidden items-center gap-1.5 rounded-full bg-white/80 px-3 py-1.5 text-[11px] font-semibold text-cocoa-500 shadow-card ring-1 ring-white sm:flex">
            {apiKey ? (
              <>
                <Sparkles className="h-3.5 w-3.5 text-blush-400" /> Gemini đã kết nối
              </>
            ) : (
              <>
                <Bot className="h-3.5 w-3.5 text-lilac-400" /> Chế độ có sẵn
              </>
            )}
          </div>
        }
      />

      <TarotHistory revision={revision} onDelete={onDelete} />

      {step === 'ask' && (
        <div className="animate-fade-up space-y-4">
          <form
            onSubmit={draw}
            className="rounded-4xl border border-white/70 bg-white/80 p-5 shadow-card backdrop-blur sm:p-6"
          >
            <label className="mb-2 flex items-center gap-1.5 text-[11.5px] font-bold uppercase tracking-wide text-cocoa-400">
              <Wand2 className="h-3.5 w-3.5 text-blush-400" /> Câu hỏi của bạn
            </label>
            <textarea
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              rows={3}
              placeholder="Ví dụ: Người ấy đang cảm thấy thế nào về mình?"
              className="w-full resize-none rounded-2xl border border-cream-200 bg-white/90 px-4 py-3 text-[14px] leading-relaxed text-cocoa-800 placeholder:text-cocoa-300 outline-none transition focus:border-blush-300 focus:ring-4 focus:ring-blush-100"
            />

            <div className="mt-3 flex flex-wrap gap-1.5">
              {SUGGESTED_QUESTIONS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setQuestion(item)}
                  className="rounded-full border border-cream-200 bg-white/70 px-3 py-1.5 text-[11.5px] font-medium text-cocoa-500 transition hover:border-blush-200 hover:bg-blush-50 hover:text-blush-600"
                >
                  {item}
                </button>
              ))}
            </div>

            <div className="mt-5 rounded-2xl bg-cream-100/90 p-3">
              <p className="mb-2 px-1 text-[11px] font-bold uppercase tracking-wide text-cocoa-400">Cách trải bài</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {[
                  { value: 1, title: 'Một lá', desc: 'Trả lời nhanh cho câu hỏi hôm nay' },
                  { value: 3, title: 'Ba lá', desc: 'Quá khứ · Hiện tại · Tương lai' },
                ].map((option) => {
                  const active = spread === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setSpread(option.value)}
                      aria-pressed={active}
                      className={`flex items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 text-left transition ${
                        active
                          ? 'border-blush-300 bg-white shadow-card'
                          : 'border-transparent bg-white/60 hover:bg-white'
                      }`}
                    >
                      <span
                        className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl text-[13px] font-bold ${
                          active ? 'bg-blush-400 text-white' : 'bg-cream-200 text-cocoa-500'
                        }`}
                      >
                        {option.value}
                      </span>
                      <span>
                        <span className="block text-[12.5px] font-bold text-cocoa-800">{option.title}</span>
                        <span className="block text-[10.5px] text-cocoa-400">{option.desc}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-lilac-100 bg-lilac-50/70 px-3.5 py-3">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-lilac-400" />
              <p className="text-[13px] leading-relaxed text-cocoa-700">
                Nếu bạn đã thêm Gemini API key: khi rút bài, trình duyệt gửi trực tiếp tới Google Gemini — tên hiển thị,
                tên đối phương (nếu có), trạng thái mối quan hệ, câu hỏi và thông tin lá bài. Khóa API chỉ lưu cục bộ
                trong trình duyệt (không lên máy chủ NoVemore), nhưng vẫn được gửi kèm tới Google để xác thực khi gọi
                Gemini. Luận giải chỉ mang tính tham khảo và giải trí, không phải tư vấn chuyên môn.{' '}
                <a href="/privacy" className="font-semibold text-cocoa-700 underline underline-offset-2">
                  Chính sách bảo mật
                </a>
              </p>
            </div>

            <button
              type="submit"
              disabled={!question.trim()}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-lilac-400 to-blush-400 px-5 py-3.5 text-sm font-semibold text-white shadow-soft transition hover:brightness-105 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Shuffle className="h-4 w-4" /> Xáo bài và rút {spread === 1 ? '1 lá' : '3 lá'}
            </button>
          </form>

          {!apiKey && (
            <div className="flex items-start gap-2.5 rounded-3xl border border-lilac-100 bg-lilac-50/70 p-4">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-lilac-400" />
              <div className="flex-1">
                <p className="text-[12.5px] font-semibold text-cocoa-700">Bạn đang ở chế độ luận giải có sẵn</p>
                <p className="mt-0.5 text-[11.5px] leading-relaxed text-cocoa-500">
                  Nội dung được sinh từ chính bộ bài và câu hỏi của bạn — đủ để cảm nhận. Muốn luận giải sâu hơn bằng
                  Gemini, thêm API key cá nhân (miễn phí).
                </p>
                <button
                  onClick={onOpenSettings}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-[11.5px] font-bold text-lilac-500 shadow-card transition hover:bg-lilac-50"
                >
                  <KeyRound className="h-3.5 w-3.5" /> Thêm Gemini API key
                  <ChevronRight className="h-3 w-3" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {step !== 'ask' && (
        <div className="animate-fade-up space-y-4">
          <div className="rounded-4xl border border-white/70 bg-gradient-to-br from-lilac-100 via-white to-blush-100 p-5 shadow-soft sm:p-6">
            <p className="text-[11px] font-bold uppercase tracking-wide text-cocoa-400">Câu hỏi đã hỏi</p>
            <p className="mt-1 font-display text-[15px] font-semibold leading-snug text-cocoa-800">
              “{question.trim()}”
            </p>

            <div className={`mt-5 grid gap-3 ${spread === 1 ? 'mx-auto max-w-[190px] grid-cols-1' : 'grid-cols-3'}`}>
              {drawn.map((item, index) => (
                <CardFace
                  key={`${item.cardId}-${index}`}
                  item={{ ...item, position: positions[index] }}
                  position={spread === 3}
                  revealed={revealed > index}
                  index={index}
                />
              ))}
            </div>

            {step === 'draw' && (
              <p className="mt-4 flex items-center justify-center gap-2 text-[11.5px] font-medium text-cocoa-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Đang lật bài…
              </p>
            )}
          </div>

          {step === 'result' && drawn.length > 0 && (
            <>
              <div className="rounded-4xl border border-white/70 bg-white/85 p-5 shadow-card backdrop-blur sm:p-6">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-base font-bold text-cocoa-800">Luận giải</h2>
                  <span
                    className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-wide ${
                      reading.source === 'ai' ? 'bg-blush-50 text-blush-500' : 'bg-lilac-50 text-lilac-500'
                    }`}
                  >
                    {reading.source === 'ai' ? <Sparkles className="h-3 w-3" /> : <Bot className="h-3 w-3" />}
                    {reading.loading ? 'Đang viết…' : reading.source === 'ai' ? 'Gemini AI' : 'Có sẵn'}
                  </span>
                </div>

                {reading.loading ? (
                  <div className="space-y-2.5">
                    {[100, 92, 96, 70].map((width, index) => (
                      <div
                        key={index}
                        className="h-3 animate-pulse rounded-full bg-cream-200"
                        style={{ width: `${width}%` }}
                      />
                    ))}
                    <p className="pt-1 text-[11.5px] text-cocoa-400">
                      {apiKey ? 'Gemini đang đọc bộ bài của bạn…' : 'Đang ghép luận giải từ bộ bài…'}
                    </p>
                  </div>
                ) : (
                  <RichText text={reading.text} />
                )}

                {reading.note && (
                  <p className="mt-3 rounded-2xl bg-cream-100 px-3.5 py-2.5 text-[11.5px] leading-relaxed text-cocoa-500">
                    {reading.source === 'ai' ? `Model: ${reading.note}` : reading.note}
                  </p>
                )}
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <button
                  onClick={again}
                  className="flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-lilac-400 to-blush-400 px-5 py-3.5 text-sm font-semibold text-white shadow-soft transition hover:brightness-105 active:scale-[0.99]"
                >
                  <RefreshCw className="h-4 w-4" /> Hỏi câu khác
                </button>
                <button
                  onClick={() => draw()}
                  className="flex items-center justify-center gap-2 rounded-2xl border border-lilac-200 bg-white px-5 py-3.5 text-sm font-semibold text-lilac-500 shadow-card transition hover:bg-lilac-50 active:scale-[0.99]"
                >
                  <Shuffle className="h-4 w-4" /> Rút lại cùng câu hỏi
                </button>
              </div>

              <div className="flex items-start gap-2 rounded-2xl bg-white/60 px-4 py-3 text-[11px] leading-relaxed text-cocoa-400 ring-1 ring-white">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-lilac-300" />
                Bộ bài chỉ gợi mở, không phán xét và không thay thế quyết định của bạn. Lá bài ngẫu nhiên — điều còn lại
                là cách bạn đọc nó.
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
