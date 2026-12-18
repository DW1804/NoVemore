import { ArrowLeft } from 'lucide-react';

export default function PageHeader({ eyebrow, title, desc, onBack, right, tone = 'blush' }) {
  const accent = tone === 'lilac' ? 'text-lilac-500' : tone === 'cocoa' ? 'text-cocoa-500' : 'text-blush-400';

  return (
    <div className="mb-5 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          {onBack && (
            <button
              onClick={onBack}
              aria-label="Quay lại"
              className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white text-cocoa-500 shadow-card ring-1 ring-white transition hover:text-blush-500 md:hidden"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
            </button>
          )}
          {eyebrow && (
            <p className={`text-[11px] font-semibold uppercase tracking-[0.14em] ${accent}`}>{eyebrow}</p>
          )}
        </div>
        <h1 className="mt-1 font-display text-xl font-bold leading-snug text-cocoa-800 sm:text-[22px]">{title}</h1>
        {desc && <p className="mt-1 max-w-xl text-[12.5px] leading-relaxed text-cocoa-400">{desc}</p>}
      </div>
      {right && <div className="shrink-0">{right}</div>}
    </div>
  );
}
