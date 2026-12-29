import React, { useEffect, useState } from 'react';
import { X, AlertCircle } from 'lucide-react';
import { COUNCIL_LIMITS, councilTextLength, trimCouncilText, validateCouncilPost } from '../../lib/councilValidation.js';

const GROUPS = {
  men: 'Hội đồng Nam',
  women: 'Hội đồng Nữ',
  lgbt: 'LGBT+ / Queer',
  opposite: 'Góc nhìn khác giới',
};

export default function CreatePostModal({ isOpen, onClose, onSubmit }) {
  const [group, setGroup] = useState('men');
  const [tags, setTags] = useState([]);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [isAnon, setIsAnon] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  if (!isOpen) return null;

  const canSubmit = Boolean(trimCouncilText(title) && trimCouncilText(content)) && !submitting && cooldown === 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/40 backdrop-blur-sm">
      <div className="bg-[#FFFBF7] border border-rose-200/60 rounded-3xl w-full max-w-lg shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-6 py-4 border-b border-rose-100 flex items-center justify-between bg-white/60">
          <h2 className="text-lg font-bold text-stone-900">Đặt câu hỏi / Chia sẻ</h2>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-stone-100 text-stone-500 flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (submitting || cooldown > 0) return;
            const check = validateCouncilPost({ title, content });
            if (!check.ok) {
              setErrorMsg(check.error);
              return;
            }
            setErrorMsg('');
            setSubmitting(true);
            try {
              const result = await onSubmit(
                {
                  group,
                  tags,
                  title: check.title,
                  content: check.content,
                  anonymous: isAnon,
                },
                e.currentTarget,
              );
              if (!result || result === false) return;
              if (typeof result === 'object' && result.ok === false) {
                setErrorMsg(result.message || 'Không thể đăng bài. Vui lòng thử lại.');
                if (result.retryAfterSec > 0) setCooldown(result.retryAfterSec);
                return;
              }
              setTitle('');
              setContent('');
              setTags([]);
              setErrorMsg('');
              onClose();
            } finally {
              setSubmitting(false);
            }
          }}
          className="p-6 overflow-y-auto space-y-4 flex-1"
        >
          <div>
            <label className="block text-xs font-semibold text-stone-700 uppercase tracking-wider mb-2">Hội Đồng</label>
            <div className="grid grid-cols-2 gap-2">
              {Object.entries(GROUPS).map(([id, name]) => (
                <button
                  type="button"
                  key={id}
                  onClick={() => setGroup(id)}
                  className={`px-3 py-2.5 rounded-xl text-xs font-medium border text-left ${group === id ? 'bg-rose-50 border-rose-300 text-rose-700' : 'bg-white border-stone-200 text-stone-700'}`}
                >
                  {name}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 uppercase tracking-wider mb-2">
              Chủ đề (tối đa 3)
            </label>
            <div className="flex flex-wrap gap-2">
              {['Tài chính', 'Ghen tuông', 'Yêu xa', 'Cờ đỏ', 'Tâm lý', 'Giao tiếp'].map((t) => {
                const sel = tags.includes(t);
                return (
                  <button
                    type="button"
                    key={t}
                    onClick={() => {
                      if (sel) setTags(tags.filter((x) => x !== t));
                      else if (tags.length < 3) setTags([...tags, t]);
                    }}
                    className={`text-xs px-3 py-1.5 rounded-lg font-medium border ${sel ? 'bg-purple-100 border-purple-300 text-purple-700' : 'bg-white border-stone-200 text-stone-600'}`}
                  >
                    #{t}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 uppercase tracking-wider mb-2">
              Tiêu đề * ({councilTextLength(title)}/{COUNCIL_LIMITS.titleMax})
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Tiêu đề câu hỏi..."
              className="w-full px-4 py-2.5 rounded-xl border border-stone-200 focus:border-rose-400 text-sm bg-white outline-none"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 uppercase tracking-wider mb-2">
              Nội dung * ({councilTextLength(content)}/{COUNCIL_LIMITS.postContentMax})
            </label>
            <textarea
              rows={3}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Chia sẻ nội dung..."
              className="w-full px-4 py-2.5 rounded-xl border border-stone-200 focus:border-rose-400 text-sm bg-white outline-none resize-none"
              required
            />
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl bg-white border border-stone-200">
            <span className="text-xs font-medium text-stone-700">Đăng ẩn danh (với người đọc)</span>
            <input
              type="checkbox"
              checked={isAnon}
              onChange={(e) => setIsAnon(e.target.checked)}
              className="w-4 h-4 text-rose-600 rounded cursor-pointer"
            />
          </div>

          {errorMsg && (
            <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
              <span>
                {errorMsg}
                {cooldown > 0 ? ` (còn ${cooldown} giây)` : ''}
              </span>
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl border border-stone-200 text-stone-600 text-sm"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-rose-500 to-pink-500 text-white text-sm font-semibold shadow-md shadow-rose-200 disabled:opacity-50"
            >
              {submitting ? 'Đang đăng…' : cooldown > 0 ? `Chờ ${cooldown}s` : 'Đăng bài'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
