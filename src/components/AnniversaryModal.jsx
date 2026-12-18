import { useEffect, useState } from 'react';
import { Heart } from 'lucide-react';
import { daysTogether, nextMilestone } from '../lib/milestones';

export default function AnniversaryModal({ user, onClose }) {
  const [sparks, setSparks] = useState([]);

  useEffect(() => {
    setSparks(
      Array.from({ length: 14 }, (_, index) => ({
        id: index,
        left: 6 + Math.random() * 88,
        delay: Math.random() * 1.6,
        size: 10 + Math.random() * 16,
      }))
    );
    const onKey = (event) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const days = daysTogether(user.startDate);
  const milestone = nextMilestone(days);
  const isToday = milestone ? milestone.days === days : false;
  const remaining = milestone ? Math.max(0, milestone.days - days) : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Thông báo kỷ niệm"
      className="fixed inset-0 z-50 flex items-center justify-center px-4"
    >
      <div className="absolute inset-0 bg-cocoa-900/30 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-sm animate-pop overflow-hidden rounded-4xl bg-gradient-to-br from-blush-100 via-white to-lilac-100 p-7 text-center shadow-soft">
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {sparks.map((spark) => (
            <Heart
              key={spark.id}
              className="absolute bottom-10 animate-heart-float text-blush-300"
              style={{ left: `${spark.left}%`, animationDelay: `${spark.delay}s`, width: spark.size, height: spark.size }}
              fill="currentColor"
              strokeWidth={0}
            />
          ))}
        </div>

        <div className="relative">
          <span className="mx-auto mb-4 grid h-16 w-16 animate-floaty place-items-center rounded-full bg-white/80 text-3xl shadow-card">
            {isToday ? '🎉' : '💌'}
          </span>

          <h2 className="font-display text-xl font-bold text-cocoa-800">
            {isToday ? 'Hôm nay là một ngày đặc biệt!' : 'Sắp đến một cột mốc rồi!'}
          </h2>

          <p className="mt-2 text-sm leading-relaxed text-cocoa-600">
            {isToday ? (
              <>
                Hai bạn vừa tròn <b className="text-blush-500">{milestone.label}</b> bên nhau. Cảm ơn vì đã cùng nhau đi
                đến đây nhé.
              </>
            ) : (
              <>
                Còn <b className="text-blush-500">{remaining} ngày</b> nữa là{' '}
                <b className="text-blush-500">{milestone ? milestone.label : 'kỷ niệm tiếp theo'}</b> của{' '}
                {user.name || 'hai bạn'} và {user.partnerName || 'người ấy'}. Một buổi hẹn nhỏ thì sao?
              </>
            )}
          </p>

          <div className="mt-5 rounded-2xl bg-white/70 px-4 py-3 text-sm text-cocoa-600 ring-1 ring-white">
            Đang bên nhau <b className="text-cocoa-800">{days}</b> ngày
            {milestone && !isToday && <span className="text-cocoa-400"> · còn {remaining} ngày tới {milestone.label}</span>}
          </div>

          <button
            onClick={onClose}
            className="mt-5 w-full rounded-2xl bg-cocoa-800 px-5 py-3 text-sm font-semibold text-cream-50 transition hover:bg-cocoa-900 active:scale-[0.99]"
          >
            Đóng lại và đi hẹn hò thôi
          </button>
        </div>
      </div>
    </div>
  );
}
