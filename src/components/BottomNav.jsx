export default function BottomNav({ tabs, active, onChange }) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:hidden">
      <div className="mx-auto flex max-w-md items-center justify-between gap-1 rounded-3xl border border-white/70 bg-white/85 p-1.5 shadow-soft backdrop-blur-xl">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = active === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => onChange(tab.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex flex-1 flex-col items-center gap-1 rounded-2xl px-1 py-2 text-[10px] font-semibold transition ${
                isActive ? 'bg-blush-50 text-blush-500' : 'text-cocoa-400 hover:text-cocoa-600'
              }`}
            >
              <Icon className="h-[18px] w-[18px]" strokeWidth={isActive ? 2.4 : 2} />
              {tab.short}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
