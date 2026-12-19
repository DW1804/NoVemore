import { ChevronRight, Heart, Sparkles } from 'lucide-react';
import Brand from './Brand';
import { levelOf, progressOf } from '../lib/intimacy';
import { statusOf } from '../lib/constants';

export default function Sidebar({ groups, active, onChange, user, points }) {
  const progress = progressOf(points);

  return (
    <aside className="fixed left-0 top-0 z-30 hidden h-screen w-[264px] flex-col border-r border-white/70 bg-white/60 px-4 py-5 backdrop-blur-xl md:flex">
      <div className="px-2">
        <Brand />
      </div>

      <div className="mt-5 rounded-3xl bg-gradient-to-br from-blush-50 via-white to-lilac-50 p-3.5 ring-1 ring-white">
        <div className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white text-sm font-bold text-blush-500 shadow-card">
            {(user.name || '?').slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0">
            <p className="truncate text-[13px] font-bold text-cocoa-800">
              {user.name || 'Bạn'}
              {user.status === 'partner' && user.partnerName ? ` & ${user.partnerName}` : ''}
            </p>
            <p className="truncate text-[11px] text-cocoa-400">
              {user.status === 'partner'
                ? `${levelOf(points).emoji} ${levelOf(points).name}`
                : statusOf(user.status).label}
            </p>
          </div>
        </div>

        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/80">
          <div
            className="h-full rounded-full bg-gradient-to-r from-blush-300 to-lilac-400 transition-all duration-700"
            style={{ width: `${Math.max(progress.pct, 4)}%` }}
          />
        </div>
        <p className="mt-1.5 flex items-center justify-between gap-2 text-[10.5px] font-medium text-cocoa-400">
          <span className="flex min-w-0 items-center gap-1 truncate">
            <Heart className="h-2.5 w-2.5 shrink-0 text-blush-400" fill="currentColor" strokeWidth={0} /> {points} điểm
          </span>
          <span className="shrink-0 whitespace-nowrap">{progress.isMax ? 'MAX' : `→ ${progress.next.name}`}</span>
        </p>
      </div>

      <nav className="no-scrollbar mt-5 flex-1 space-y-5 overflow-y-auto pb-2">
        {groups.map((group) => (
          <div key={group.title}>
            <p className="mb-1.5 px-3 text-[10.5px] font-bold uppercase tracking-[0.14em] text-cocoa-300">
              {group.title}
            </p>
            <div className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = active === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => onChange(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`group flex w-full items-center gap-2.5 rounded-2xl px-3 py-2.5 text-left transition ${
                      isActive
                        ? 'bg-gradient-to-r from-blush-100 to-lilac-50 text-cocoa-800 shadow-card ring-1 ring-white'
                        : 'text-cocoa-500 hover:bg-white/80 hover:text-cocoa-700'
                    }`}
                  >
                    <span
                      className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl transition ${
                        isActive
                          ? 'bg-white text-blush-500 shadow-card'
                          : 'bg-cream-100 text-cocoa-400 group-hover:bg-white'
                      }`}
                    >
                      <Icon className="h-4 w-4" strokeWidth={isActive ? 2.4 : 2} />
                    </span>
                    <span className={`flex-1 truncate text-[13px] ${isActive ? 'font-bold' : 'font-medium'}`}>
                      {item.label}
                    </span>
                    {item.badge ? (
                      <span className="rounded-full bg-blush-400 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white">
                        {item.badge}
                      </span>
                    ) : (
                      isActive && <ChevronRight className="h-3.5 w-3.5 text-blush-400" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="mt-2 rounded-2xl bg-cream-100/80 px-3.5 py-3">
        <p className="flex items-center gap-1.5 text-[10.5px] font-semibold text-cocoa-500">
          <Sparkles className="h-3 w-3 text-lilac-400" /> NoVemore Phase 2
        </p>
        <p className="mt-1 text-[10.5px] leading-relaxed text-cocoa-400">
          Tarot, Photobooth và Xếp hạng đã mở khoá. Hồ sơ đồng bộ theo tài khoản.
        </p>
      </div>
    </aside>
  );
}
