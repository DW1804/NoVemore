import { Camera, ChevronRight, Clock, HeartHandshake, Moon, MessageSquareHeart, Sparkles, Trophy } from 'lucide-react';
import PageHeader from './PageHeader';

const FEATURES = [
  {
    id: 'tarot',
    title: 'Bói Tarot AI',
    desc: 'Rút 1 hoặc 3 lá, luận giải AI theo đúng câu hỏi của bạn (3 lượt/ngày, hết lượt dùng chế độ Offline).',
    icon: Moon,
    tint: 'from-lilac-100 to-lilac-50',
    iconTint: 'text-lilac-500',
    badge: 'Mới',
    cta: 'Trải bài ngay',
  },
  {
    id: 'photobooth',
    title: 'Giả lập Photobooth',
    desc: 'Chụp 3 khung bằng camera, ghép vào khung pastel/polaroid/film rồi tải về.',
    icon: Camera,
    tint: 'from-blush-100 to-blush-50',
    iconTint: 'text-blush-500',
    badge: 'Mới',
    cta: 'Mở Photobooth',
  },
  {
    id: 'leaderboard',
    title: 'Bảng xếp hạng cặp đôi',
    desc: 'Điểm tổng hợp từ ngày yêu, hoạt động và độ thân thiết — kèm vị trí của bạn.',
    icon: Trophy,
    tint: 'from-cream-100 to-cream-50',
    iconTint: 'text-cocoa-500',
    badge: 'Mới',
    cta: 'Xem xếp hạng',
  },
  {
    id: 'council',
    title: 'Hội đồng tư vấn',
    desc: 'Góc hỏi đáp ẩn danh: chuyện giận nhau, chuyện gia đình, chuyện tương lai — có người lắng nghe.',
    icon: MessageSquareHeart,
    tint: 'from-blush-50 to-lilac-50',
    iconTint: 'text-blush-400',
    badge: 'Mới',
    cta: 'Tham gia hội đồng',
  },
];

export default function DiscoverTab({ onOpen }) {
  return (
    <div>
      <PageHeader
        eyebrow="Phase 2"
        title="Khám phá"
        desc="Các tính năng mới đã mở khoá để hai bạn trải nghiệm cùng nhau."
        right={
          <span className="hidden items-center gap-1.5 rounded-full bg-white/80 px-3 py-1.5 text-[11px] font-semibold text-cocoa-500 shadow-card ring-1 ring-white sm:flex">
            <Sparkles className="h-3.5 w-3.5 text-blush-400" /> 4/4 đã mở
          </span>
        }
      />

      <section className="relative mb-4 overflow-hidden rounded-4xl border border-white/70 bg-gradient-to-br from-lilac-100 via-cream-50 to-blush-100 p-5 shadow-soft sm:p-7">
        <div className="pointer-events-none absolute -right-4 top-1 text-white/50">
          <HeartHandshake className="h-28 w-28" strokeWidth={1.2} />
        </div>
        <div className="relative max-w-md">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/75 px-3 py-1 text-[10.5px] font-bold uppercase tracking-wide text-lilac-500">
            <Sparkles className="h-3 w-3" /> Có gì mới
          </span>
          <h2 className="mt-2.5 font-display text-xl font-bold leading-snug text-cocoa-800">
            Ba cách mới để ở cạnh nhau
          </h2>
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-cocoa-500">
            Trải một lượt Tarot, in một dải ảnh, hoặc xem hai đứa đang ở đâu trên bảng xếp hạng. Tất cả chạy trên thiết
            bị của bạn và không cần tài khoản.
          </p>
        </div>
      </section>

      <div className="grid gap-3.5 sm:grid-cols-2">
        {FEATURES.map((feature) => {
          const Icon = feature.icon;
          const ready = Boolean(feature.cta);
          return (
            <article
              key={feature.id}
              className={`group relative overflow-hidden rounded-4xl border border-white/70 bg-gradient-to-br ${feature.tint} p-5 shadow-card transition ${
                ready ? 'hover:-translate-y-0.5 hover:shadow-soft' : ''
              }`}
            >
              <div className="flex items-start justify-between">
                <span className="grid h-11 w-11 place-items-center rounded-2xl bg-white/85 shadow-card">
                  <Icon className={`h-5 w-5 ${feature.iconTint}`} strokeWidth={2} />
                </span>
                <span
                  className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${
                    ready ? 'bg-blush-400 text-white' : 'bg-white/85 text-cocoa-400'
                  }`}
                >
                  {feature.badge}
                </span>
              </div>

              <h3 className="mt-4 font-display text-base font-bold text-cocoa-800">{feature.title}</h3>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-cocoa-500">{feature.desc}</p>

              {ready ? (
                <button
                  onClick={() => onOpen(feature.id)}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-white/90 px-3.5 py-2 text-[12px] font-bold text-cocoa-700 shadow-card transition hover:bg-white group-hover:text-blush-600"
                >
                  {feature.cta} <ChevronRight className="h-3.5 w-3.5" />
                </button>
              ) : (
                <p className="mt-4 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-cocoa-300">
                  <Clock className="h-3 w-3" /> Đang phát triển
                </p>
              )}
            </article>
          );
        })}
      </div>

      <p className="mt-4 pb-2 text-center text-[10.5px] text-cocoa-400">
        NoVemore Phase 2 · Tarot, Photobooth và Xếp hạng
      </p>
    </div>
  );
}
