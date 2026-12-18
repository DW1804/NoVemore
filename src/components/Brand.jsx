import { Heart, Sparkles } from 'lucide-react';

export default function Brand({ compact = false }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="relative grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-blush-300 to-blush-500 text-white shadow-card">
        <Heart className="h-5 w-5" fill="currentColor" strokeWidth={0} />
        <Sparkles className="absolute -right-1 -top-1 h-3.5 w-3.5 text-lilac-400" fill="currentColor" />
      </span>
      <span className="leading-tight">
        <span className="block font-display text-lg font-bold tracking-tight text-cocoa-800">NoVemore</span>
        {!compact && <span className="block text-[11px] font-medium text-cocoa-400">Gần nhau hơn mỗi ngày</span>}
      </span>
    </div>
  );
}
