import React, { useState } from 'react';
import { X, Heart, ThumbsUp, Send } from 'lucide-react';

const GROUPS = { men: 'Hội đồng Nam', women: 'Hội đồng Nữ', lgbt: 'LGBT+ / Queer', opposite: 'Góc nhìn khác giới' };

export default function PostDetailModal({
  isOpen,
  post,
  onClose,
  liked,
  onLike,
  helpfulCommentIds = [],
  onToggleHelpful,
  onSubmitComment,
}) {
  const [text, setText] = useState('');
  const [isAnon, setIsAnon] = useState(true);

  if (!isOpen || !post) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/40 backdrop-blur-sm">
      <div className="bg-[#FFFBF7] border border-rose-200/60 rounded-3xl w-full max-w-2xl shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-6 py-4 border-b border-rose-100 flex items-center justify-between bg-white/60">
          <span className="text-xs px-2.5 py-1 rounded-full font-medium bg-rose-50 text-rose-700 border border-rose-200">
            {GROUPS[post.group] || 'Hội đồng'}
          </span>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-stone-100 text-stone-500 flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          <div>
            <div className="flex flex-wrap gap-2 mb-2">
              {Array.isArray(post.tags) &&
                post.tags.map((t, i) => (
                  <span key={i} className="text-xs px-2 py-0.5 rounded-md bg-stone-100 text-stone-600">
                    #{t}
                  </span>
                ))}
            </div>

            <h2 className="text-xl font-bold text-stone-900 mb-3">{post.title}</h2>
            <div className="text-xs text-stone-500 font-medium mb-4">{post.author || 'Thành viên ẩn danh'}</div>

            <p className="text-stone-700 text-sm leading-relaxed whitespace-pre-line bg-white p-4 rounded-2xl border border-stone-200/60">
              {post.content}
            </p>

            <div className="mt-4">
              <button
                onClick={() => onLike && onLike(post.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium ${liked ? 'bg-rose-50 text-rose-600' : 'bg-white border border-stone-200 text-stone-600'}`}
              >
                <Heart className={`w-4 h-4 ${liked ? 'fill-rose-500 text-rose-500' : ''}`} />
                <span>{post.likesCount || 0} Thả tim</span>
              </button>
            </div>
          </div>

          <hr className="border-stone-200" />

          <div>
            <h3 className="font-bold text-stone-900 text-sm mb-4">Bình luận ({post.comments?.length || 0})</h3>
            <div className="space-y-3 mb-6">
              {post.comments?.length > 0 ? (
                post.comments.map((cmt) => {
                  const isH = helpfulCommentIds.includes(cmt.id);
                  return (
                    <div key={cmt.id} className="bg-white p-4 rounded-2xl border border-stone-200/80 space-y-2">
                      <span className="font-semibold text-xs text-stone-800">{cmt.author || 'Ẩn danh'}</span>
                      <p className="text-xs text-stone-700">{cmt.content}</p>
                      <div className="flex justify-end">
                        <button
                          onClick={() => onToggleHelpful(post.id, cmt.id)}
                          className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium ${isH ? 'bg-amber-50 text-amber-700 border border-amber-200' : 'bg-stone-50 text-stone-600 border border-stone-200'}`}
                        >
                          <ThumbsUp className={`w-3 h-3 ${isH ? 'fill-amber-500 text-amber-500' : ''}`} />
                          <span>Hữu ích ({cmt.helpfulCount || 0})</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              ) : (
                <p className="text-xs text-stone-400 italic text-center py-4">Chưa có bình luận nào.</p>
              )}
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!text.trim()) return;
                if (!(await onSubmitComment(post.id, { content: text.trim(), anonymous: isAnon }))) return;
                setText('');
              }}
              className="bg-white p-4 rounded-2xl border border-stone-200 space-y-3"
            >
              <textarea
                rows={2}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Viết bình luận..."
                className="w-full text-xs text-stone-900 bg-transparent outline-none resize-none"
              />
              <div className="flex items-center justify-between pt-2 border-t border-stone-100">
                <label className="flex items-center gap-2 text-xs text-stone-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isAnon}
                    onChange={(e) => setIsAnon(e.target.checked)}
                    className="w-3.5 h-3.5 text-rose-600 rounded"
                  />
                  <span>Ẩn danh</span>
                </label>
                <button
                  type="submit"
                  disabled={!text.trim()}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-rose-500 to-pink-500 text-white text-xs font-semibold shadow-sm disabled:opacity-50 flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Gửi</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
