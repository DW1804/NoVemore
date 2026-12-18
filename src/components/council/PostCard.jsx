import React from 'react';
import { Heart, MessageCircle, Sparkles } from 'lucide-react';

const GROUP_BADGE_STYLES = {
  men: 'bg-blue-50 text-blue-700 border-blue-200',
  women: 'bg-rose-50 text-rose-700 border-rose-200',
  lgbt: 'bg-purple-50 text-purple-700 border-purple-200',
  opposite: 'bg-amber-50 text-amber-700 border-amber-200',
};

const GROUP_NAMES = {
  men: 'Hội đồng Nam',
  women: 'Hội đồng Nữ',
  lgbt: 'LGBT+ / Queer',
  opposite: 'Góc nhìn khác giới',
};

export default function PostCard({ post, isLiked = false, onLike, onOpenDetail }) {
  if (!post) return null;

  const groupStyle = GROUP_BADGE_STYLES[post.group] || 'bg-stone-100 text-stone-700 border-stone-200';
  const groupLabel = GROUP_NAMES[post.group] || 'Hội đồng';

  return (
    <div
      onClick={() => onOpenDetail && onOpenDetail(post)}
      className="bg-white rounded-2xl border border-stone-200/80 p-5 shadow-sm hover:shadow-md hover:border-rose-200 transition-all cursor-pointer flex flex-col justify-between group"
    >
      <div>
        {/* Top: Group Badge & Tags */}
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <span className={`text-xs px-2.5 py-1 rounded-full font-medium border ${groupStyle}`}>
            {groupLabel}
          </span>
          {Array.isArray(post.tags) &&
            post.tags.map((tag, idx) => (
              <span
                key={idx}
                className="text-xs px-2 py-0.5 rounded-md bg-stone-100 text-stone-600 font-normal"
              >
                #{tag}
              </span>
            ))}
        </div>

        {/* Title */}
        <h3 className="font-semibold text-stone-900 text-base md:text-lg group-hover:text-rose-600 transition-colors line-clamp-2 mb-2">
          {post.title}
        </h3>

        {/* Content Preview */}
        <p className="text-stone-600 text-sm line-clamp-3 mb-4 leading-relaxed">
          {post.content}
        </p>
      </div>

      {/* Footer: Author & Interactions */}
      <div className="pt-3 border-t border-stone-100 flex items-center justify-between text-xs text-stone-500">
        <div className="flex items-center gap-1.5">
          <span className="w-6 h-6 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center font-bold text-xs">
            {(post.author || 'A').charAt(0).toUpperCase()}
          </span>
          <span className="font-medium text-stone-700">{post.author || 'Thành viên ẩn danh'}</span>
        </div>

        <div className="flex items-center gap-4" onClick={(e) => e.stopPropagation()}>
          <button
            onClick={() => onLike && onLike(post.id)}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full transition-all ${
              isLiked
                ? 'bg-rose-50 text-rose-600 font-medium'
                : 'hover:bg-stone-100 text-stone-600'
            }`}
          >
            <Heart className={`w-4 h-4 ${isLiked ? 'fill-rose-500 text-rose-500' : ''}`} />
            <span>{post.likesCount || 0}</span>
          </button>

          <div
            onClick={() => onOpenDetail && onOpenDetail(post)}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-full hover:bg-stone-100 text-stone-600 transition-all cursor-pointer"
          >
            <MessageCircle className="w-4 h-4 text-stone-500" />
            <span>{Array.isArray(post.comments) ? post.comments.length : 0}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
