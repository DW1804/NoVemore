import React, { useState, useEffect } from 'react';
import { Sparkles, MessageSquarePlus, Tag } from 'lucide-react';
import DataService from '../services/DataService.js';
import { parseCouncilError } from '../lib/councilValidation.js';
import { formKeyFor, noteSaveEnd, noteSaveStart } from '../lib/draftGuard.js';
import { COUNCIL_GROUPS, COUNCIL_TAGS } from '../data/councilMockData.js';
import PostCard from './council/PostCard.jsx';
import CreatePostModal from './council/CreatePostModal.jsx';
import PostDetailModal from './council/PostDetailModal.jsx';

export default function CouncilTab({ onIntimacyChange }) {
  const [posts, setPosts] = useState([]);
  const [interactions, setInteractions] = useState({ likedPostIds: [], helpfulCommentIds: [] });
  const [selectedGroup, setSelectedGroup] = useState('all');
  const [selectedTag, setSelectedTag] = useState('all');

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [activePostId, setActivePostId] = useState(null);
  const activePost = posts.find((post) => post.id === activePostId);
  const [toastMessage, setToastMessage] = useState(null);

  const [busy, setBusy] = useState(false);
  const lock = React.useRef(false);
  async function refresh(action, message, opts) {
    if (lock.current) return { ok: false, message: 'Đang xử lý, vui lòng chờ.', retryAfterSec: 0 };
    lock.current = true;
    setBusy(true);
    let saved = false;
    try {
      if (action) {
        const save = noteSaveStart();
        try {
          await action();
          saved = true;
        } finally {
          // opts.saveKeys scopes the ACK to the submitted form's key;
          // votes/refresh pass nothing -> [] -> no dirty flag is cleared.
          noteSaveEnd(save.token, saved, opts?.saveKeys ?? []);
        }
        if (message) onIntimacyChange();
      }
      const rows = await DataService.getCouncilPosts();
      setPosts(rows);
      setInteractions({
        likedPostIds: rows.filter((p) => p.liked).map((p) => p.id),
        helpfulCommentIds: rows.flatMap((p) => p.comments.filter((c) => c.helpful).map((c) => c.id)),
      });
      setToastMessage(message);
      return { ok: true };
    } catch (error) {
      if (saved) {
        const msg = 'Đã lưu. Hãy tải lại để xem thay đổi.';
        setToastMessage(msg);
        return { ok: true, message: msg, retryAfterSec: 0 };
      }
      const parsed = parseCouncilError(error);
      setToastMessage(parsed.message);
      return { ok: false, message: parsed.message, retryAfterSec: parsed.retryAfterSec };
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  useEffect(() => {
    refresh();
    const sync = () => refresh();
    window.addEventListener('focus', sync);
    return () => window.removeEventListener('focus', sync);
  }, []);
  useEffect(() => {
    const t = setTimeout(() => setToastMessage(null), 3500);
    return () => clearTimeout(t);
  }, [toastMessage]);
  // The council modals hand back their submitted <form> element; the ACK
  // then clears exactly that form's draft flag — votes clear nothing.
  const handleCreatePost = (data, form) =>
    refresh(() => DataService.createCouncilPost(data), 'Đã đăng bài!', {
      saveKeys: form ? [formKeyFor(form)] : [],
    });
  const handleAddComment = (id, data, form) =>
    refresh(() => DataService.addCouncilComment(id, data), 'Đã gửi bình luận!', {
      saveKeys: form ? [formKeyFor(form)] : [],
    });
  const handleLikePost = (id) => refresh(() => DataService.vote(id, interactions.likedPostIds.includes(id)));
  const handleToggleHelpful = (_, id) =>
    refresh(() => DataService.vote(id, interactions.helpfulCommentIds.includes(id), true));
  const filteredPosts = posts.filter((post) => {
    const matchGroup = selectedGroup === 'all' || post.group === selectedGroup;
    const matchTag = selectedTag === 'all' || (Array.isArray(post.tags) && post.tags.includes(selectedTag));
    return matchGroup && matchTag;
  });
  return (
    <div inert={busy ? '' : undefined} aria-busy={busy} className="max-w-4xl mx-auto px-4 py-6 space-y-6 pb-24">
      <button disabled={busy} onClick={() => refresh()}>
        {busy ? 'Đang đồng bộ…' : 'Làm mới'}
      </button>
      {toastMessage && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-[120] bg-rose-900/90 text-white px-5 py-3 rounded-2xl shadow-lg backdrop-blur-md flex items-center gap-2.5 text-sm font-medium animate-bounce">
          <Sparkles className="w-4 h-4 text-rose-300" />
          <span>{toastMessage}</span>
        </div>
      )}

      <div className="bg-gradient-to-r from-rose-50 via-pink-50 to-purple-50 rounded-3xl p-6 sm:p-8 border border-rose-200/60 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-6">
        <div className="space-y-2 text-center sm:text-left">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-100/80 text-rose-700 text-xs font-semibold">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Góc Lắng Nghe & Gỡ Rối</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900 tracking-tight">
            Hội Đồng Tư Vấn Tình Yêu
          </h1>
          <p className="text-stone-600 text-sm max-w-xl leading-relaxed">
            Nơi chia sẻ tâm sự, lắng nghe góc nhìn đa chiều từ các hội đồng Nam, Nữ, LGBT+ và Góc nhìn khác giới.
          </p>
        </div>

        <button
          onClick={() => setIsCreateOpen(true)}
          className="flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 text-white font-semibold text-sm shadow-md shadow-rose-200 hover:from-rose-600 hover:to-pink-600 transition-all hover:scale-105 shrink-0"
        >
          <MessageSquarePlus className="w-5 h-5" />
          <span>Đặt câu hỏi mới</span>
        </button>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
        {COUNCIL_GROUPS.map((group) => {
          const isActive = selectedGroup === group.id;
          return (
            <button
              key={group.id}
              onClick={() => setSelectedGroup(group.id)}
              className={`px-4 py-2.5 rounded-2xl text-xs font-semibold whitespace-nowrap transition-all shadow-xs ${
                isActive
                  ? 'bg-stone-900 text-white shadow-md'
                  : 'bg-white border border-stone-200 text-stone-700 hover:bg-stone-50'
              }`}
            >
              {group.name}
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
        <span className="text-stone-400 font-medium flex items-center gap-1 shrink-0">
          <Tag className="w-3.5 h-3.5" /> Chủ đề:
        </span>
        <button
          onClick={() => setSelectedTag('all')}
          className={`px-3 py-1.5 rounded-xl font-medium transition-all shrink-0 ${
            selectedTag === 'all'
              ? 'bg-purple-100 text-purple-800 font-semibold'
              : 'bg-white border border-stone-200 text-stone-600 hover:bg-stone-50'
          }`}
        >
          Tất cả tag
        </button>
        {COUNCIL_TAGS.map((tag) => {
          const isActive = selectedTag === tag;
          return (
            <button
              key={tag}
              onClick={() => setSelectedTag(tag)}
              className={`px-3 py-1.5 rounded-xl font-medium transition-all shrink-0 ${
                isActive
                  ? 'bg-purple-100 text-purple-800 font-semibold border border-purple-200'
                  : 'bg-white border border-stone-200 text-stone-600 hover:bg-stone-50'
              }`}
            >
              #{tag}
            </button>
          );
        })}
      </div>

      {busy && !posts.length ? (
        <p role="status">Đang tải bài viết…</p>
      ) : filteredPosts.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {filteredPosts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              isLiked={interactions.likedPostIds.includes(post.id)}
              onLike={handleLikePost}
              onOpenDetail={(p) => setActivePostId(p.id)}
            />
          ))}
        </div>
      ) : (
        <div className="bg-white rounded-3xl border border-stone-200/80 p-12 text-center space-y-4 shadow-sm">
          <div className="w-16 h-16 rounded-full bg-rose-50 text-rose-500 flex items-center justify-center mx-auto text-2xl font-bold">
            💡
          </div>
          <div className="space-y-1">
            <h3 className="font-bold text-stone-900 text-lg">Chưa có bài viết nào</h3>
            <p className="text-stone-500 text-sm max-w-sm mx-auto">
              Không tìm thấy câu hỏi hoặc chia sẻ nào phù hợp với bộ lọc hiện tại. Hãy là người đầu tiên khơi nguồn thảo
              luận!
            </p>
          </div>
          <button
            onClick={() => setIsCreateOpen(true)}
            className="px-5 py-2.5 rounded-xl bg-rose-50 text-rose-700 font-semibold text-xs hover:bg-rose-100 transition-colors inline-flex items-center gap-2"
          >
            <MessageSquarePlus className="w-4 h-4" />
            <span>Đặt câu hỏi ngay</span>
          </button>
        </div>
      )}

      <CreatePostModal isOpen={isCreateOpen} onClose={() => setIsCreateOpen(false)} onSubmit={handleCreatePost} />

      <PostDetailModal
        isOpen={Boolean(activePost)}
        post={activePost}
        onClose={() => setActivePostId(null)}
        liked={activePost ? interactions.likedPostIds.includes(activePost.id) : false}
        onLike={handleLikePost}
        helpfulCommentIds={interactions.helpfulCommentIds}
        onToggleHelpful={handleToggleHelpful}
        onSubmitComment={handleAddComment}
      />
    </div>
  );
}
