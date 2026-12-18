import { Heart, Sparkles } from 'lucide-react';

export default function BackgroundDecor() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="absolute -left-24 -top-24 h-80 w-80 rounded-full bg-blush-100 blur-3xl opacity-70" />
      <div className="absolute -right-20 top-24 h-72 w-72 rounded-full bg-lilac-100 blur-3xl opacity-80" />
      <div className="absolute bottom-0 left-1/3 h-72 w-96 rounded-full bg-blush-50 blur-3xl opacity-90" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_0%,#FFF6F0_0%,transparent_55%)]" />
      <span className="absolute left-[8%] top-[22%] animate-floaty text-blush-200">
        <Heart className="h-6 w-6" fill="currentColor" />
      </span>
      <span className="absolute right-[12%] top-[58%] animate-floaty text-lilac-200 [animation-delay:1.4s]">
        <Sparkles className="h-5 w-5" />
      </span>
      <span className="absolute right-[26%] top-[12%] animate-floaty text-blush-200 [animation-delay:2.6s]">
        <Heart className="h-4 w-4" fill="currentColor" />
      </span>
    </div>
  );
}
