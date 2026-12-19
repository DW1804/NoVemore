import { supabase } from '../lib/supabaseClient';

import { INITIAL_COUNCIL_POSTS } from '../data/councilMockData.js';

const NS = 'novemore.v2';


const KEYS = {
  user: `${NS}.user`,
  checklist: `${NS}.checklist`,
  intimacy: `${NS}.intimacy`,
  settings: `${NS}.settings`,
  tarot: `${NS}.tarot`,
  photos: `${NS}.photos`,
  councilPosts: `${NS}.council_posts`,
  councilInteractions: `${NS}.council_interactions`,
};

const COUNCIL_POST_POINTS = 5;
const COUNCIL_COMMENT_POINTS = 5;
const ANONYMOUS_AUTHOR = 'Thành viên ẩn danh';
const cleanText = (value) => String(value ?? '').trim();
const comparableText = (value) => cleanText(value).normalize('NFC').replace(/\s+/g, ' ').toLocaleLowerCase('vi');


const LEGACY_KEYS = ['novemore.v1.user', 'novemore.v1.checklist', 'novemore.v1.intimacy'];

const CHECK_POINTS = 5;
const CARD_POINTS = 10;
const TAROT_POINTS = 8;
const PHOTO_POINTS = 10;
const LOG_LIMIT = 40;
const TAROT_HISTORY_LIMIT = 20;

const uid = (prefix = 'i') =>
  `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

const DEFAULT_USER = {
  name: '',
  status: 'searching',
  partnerName: '',
  startDate: '',
  onboarded: false,
};

const DEFAULT_SETTINGS = {
  geminiApiKey: '',
  geminiModel: 'auto',
  poseGuide: true,
  frameId: 'pastel',
};

const DEFAULT_CHECKLIST_TEXT = [
  'Nấu một bữa tối cùng nhau',
  'Đi dạo 30 phút không dùng điện thoại',
  'Viết 3 điều mình thích ở đối phương',
  'Cùng xem lại những bức ảnh đầu tiên',
  'Chọn một bài hát làm "bài hát của hai đứa"',
  'Nhắn cho nhau một lời cảm ơn trong ngày',
];

const DEFAULT_INTIMACY = { points: 0, log: [] };

function read(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return fallback;
    const parsed = JSON.parse(raw);
    return parsed === null || parsed === undefined ? fallback : parsed;
  } catch (error) {
    return fallback;
  }
}

function writeStored(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function write(key, value) {
  writeStored(key, value);
  return value;
}

function drop(key) {
  try {
    window.localStorage.removeItem(key);
  } catch (error) {
    /* noop */
  }
}

function seedChecklist() {
  return DEFAULT_CHECKLIST_TEXT.map((text) => ({
    id: uid('task'),
    text,
    done: false,
    createdAt: new Date().toISOString(),
  }));
}

function migrateLegacy() {
  LEGACY_KEYS.forEach((legacyKey) => {
    try {
      const storage = window.localStorage;
      const raw = storage.getItem(legacyKey);
      if (raw === null) return;
      const target = `${NS}.${legacyKey.split('.').pop()}`;
      if (storage.getItem(target) !== null) return;
      storage.setItem(target, raw);
      // Preserve the v1 value unless the exact copy can be read back.
      if (storage.getItem(target) === raw) drop(legacyKey);
    } catch {
      // Leave the legacy value available for a later migration attempt.
    }
  });
}

function councilAuthor(anonymous) {
  return anonymous === false ? DataService.getUser().name || ANONYMOUS_AUTHOR : ANONYMOUS_AUTHOR;
}

function councilAward(entry, points, reason) {
  const previous = DataService.getIntimacy().points;
  DataService.updateIntimacy(points, reason);
  const intimacy = DataService.getIntimacy();
  return { ok: true, entry, intimacy, awarded: intimacy.points - previous };
}

migrateLegacy();

const DataService = {
  getUser() {
    return { ...DEFAULT_USER, ...read(KEYS.user, {}) };
  },

  saveUser(patch) {
    return write(KEYS.user, { ...DataService.getUser(), ...patch });
  },

  isOnboarded() {
    return DataService.getUser().onboarded === true;
  },

  getChecklist() {
    const stored = read(KEYS.checklist, null);
    if (!Array.isArray(stored)) return write(KEYS.checklist, seedChecklist());
    return stored;
  },

  saveChecklist(list) {
    return write(KEYS.checklist, Array.isArray(list) ? list : []);
  },

  addChecklistItem(text) {
    const trimmed = String(text || '').trim();
    if (!trimmed) return DataService.getChecklist();
    const list = [
      ...DataService.getChecklist(),
      { id: uid('task'), text: trimmed, done: false, createdAt: new Date().toISOString() },
    ];
    return DataService.saveChecklist(list);
  },

  toggleChecklistItem(id) {
    let delta = 0;
    const list = DataService.getChecklist().map((item) => {
      if (item.id !== id) return item;
      const done = !item.done;
      delta = done ? CHECK_POINTS : -CHECK_POINTS;
      return { ...item, done, doneAt: done ? new Date().toISOString() : null };
    });
    DataService.saveChecklist(list);
    return { checklist: list, delta };
  },

  removeChecklistItem(id) {
    const list = DataService.getChecklist().filter((item) => item.id !== id);
    return DataService.saveChecklist(list);
  },

  getIntimacy() {
    const stored = read(KEYS.intimacy, DEFAULT_INTIMACY);
    return {
      points: Number(stored?.points) || 0,
      log: Array.isArray(stored?.log) ? stored.log : [],
    };
  },

  updateIntimacy(delta, reason = '') {
    const current = DataService.getIntimacy();
    const points = Math.max(0, current.points + Number(delta || 0));
    const applied = points - current.points;
    const log = applied
      ? [{ id: uid('log'), reason, delta: applied, at: new Date().toISOString() }, ...current.log].slice(
          0,
          LOG_LIMIT
        )
      : current.log;
    return write(KEYS.intimacy, { points, log });
  },

  awardChecklist(points = CHECK_POINTS) {
    return DataService.updateIntimacy(points, 'Hoàn thành một hoạt động trong checklist');
  },

  awardCard(points = CARD_POINTS) {
    return DataService.updateIntimacy(points, 'Hoàn thành một thẻ câu hỏi');
  },

  awardTarot(points = TAROT_POINTS) {
    return DataService.updateIntimacy(points, 'Trải một lượt Tarot tình yêu');
  },

  awardPhoto(points = PHOTO_POINTS) {
    return DataService.updateIntimacy(points, 'In một dải ảnh Photobooth');
  },

  getStats() {
    const checklist = DataService.getChecklist();
    return {
      totalTasks: checklist.length,
      doneTasks: checklist.filter((item) => item.done).length,
      points: DataService.getIntimacy().points,
    };
  },

  getSettings() {
    const stored = read(KEYS.settings, {});
    return { ...DEFAULT_SETTINGS, ...stored };
  },

  saveSettings(patch) {
    return write(KEYS.settings, { ...DataService.getSettings(), ...patch });
  },

  getApiKey() {
    return DataService.getSettings().geminiApiKey;
  },

  saveApiKey(key) {
    return DataService.saveSettings({ geminiApiKey: String(key || '').trim() });
  },

  clearApiKey() {
    return DataService.saveSettings({ geminiApiKey: '', geminiModel: DEFAULT_SETTINGS.geminiModel });
  },

  getTarotHistory() {
    const stored = read(KEYS.tarot, []);
    return Array.isArray(stored) ? stored : [];
  },

  addTarotSession(session) {
    const entry = {
      id: uid('tarot'),
      at: new Date().toISOString(),
      ...session,
    };
    const history = [entry, ...DataService.getTarotHistory()].slice(0, TAROT_HISTORY_LIMIT);
    write(KEYS.tarot, history);
    return entry;
  },

  clearTarotHistory() {
    return write(KEYS.tarot, []);
  },

  getPhotoStats() {
    const stored = read(KEYS.photos, { count: 0, lastAt: null });
    return {
      count: Number(stored?.count) || 0,
      lastAt: stored?.lastAt || null,
    };
  },

  addPhotoSession(session = {}) {
    const current = DataService.getPhotoStats();
    const next = {
      count: current.count + 1,
      lastAt: new Date().toISOString(),
      frameId: session.frameId || null,
      shots: Number(session.shots) || 0,
    };
    write(KEYS.photos, next);
    return next;
  },

  getCouncilPosts() {
    const stored = read(KEYS.councilPosts, null);
    if (!Array.isArray(stored)) {
      return write(KEYS.councilPosts, INITIAL_COUNCIL_POSTS);
    }
    return stored;
  },

  saveCouncilPosts(posts) {
    return write(KEYS.councilPosts, Array.isArray(posts) ? posts : []);
  },

  getCouncilInteractions() {
    const stored = read(KEYS.councilInteractions, null);
    if (!stored || typeof stored !== 'object') {
      const defaultInteractions = { likedPostIds: [], helpfulCommentIds: [] };
      return write(KEYS.councilInteractions, defaultInteractions);
    }
    return {
      likedPostIds: Array.isArray(stored.likedPostIds) ? stored.likedPostIds : [],
      helpfulCommentIds: Array.isArray(stored.helpfulCommentIds) ? stored.helpfulCommentIds : [],
    };
  },

  saveCouncilInteractions(interactions) {
    return write(KEYS.councilInteractions, interactions);
  },

  createCouncilPost(postData = {}) {
    const title = cleanText(postData.title);
    const content = cleanText(postData.content);
    if (!title || !content) return { ok: false, reason: 'empty' };

    const posts = DataService.getCouncilPosts();
    const duplicate = posts.some((post) =>
      post.id?.startsWith('cpost_') && comparableText(post.title) === comparableText(title)
      && comparableText(post.content) === comparableText(content)
    );
    if (duplicate) return { ok: false, reason: 'duplicate' };

    const newPost = {
      id: uid('cpost'),
      group: postData.group || 'all',
      tags: Array.isArray(postData.tags) ? postData.tags : [],
      title,
      content,
      author: councilAuthor(postData.anonymous),
      likesCount: 0,
      helpfulCount: 0,
      createdAt: new Date().toISOString(),
      comments: [],
    };
    if (!writeStored(KEYS.councilPosts, [newPost, ...posts])) return { ok: false, reason: 'storage' };
    return councilAward(newPost, COUNCIL_POST_POINTS, 'Tạo bài viết mới trong Góc Hội Đồng');
  },

  addCouncilComment(postId, commentData) {
    const content = cleanText(typeof commentData === 'string' ? commentData : commentData?.content);
    if (!content) return { ok: false, reason: 'empty' };

    const posts = DataService.getCouncilPosts();
    const postIndex = posts.findIndex((post) => post.id === postId);
    if (postIndex === -1) return { ok: false, reason: 'missing' };
    const post = posts[postIndex];
    const comments = post.comments || [];
    const duplicate = comments.some((comment) =>
      comment.id?.startsWith('ccmt_') && comparableText(comment.content) === comparableText(content)
    );
    if (duplicate) return { ok: false, reason: 'duplicate' };

    const newComment = {
      id: uid('ccmt'),
      author: councilAuthor(commentData?.anonymous),
      content,
      helpfulCount: 0,
      createdAt: new Date().toISOString(),
    };
    const updatedPosts = [...posts];
    updatedPosts[postIndex] = { ...post, comments: [...comments, newComment] };
    if (!writeStored(KEYS.councilPosts, updatedPosts)) return { ok: false, reason: 'storage' };
    return councilAward(newComment, COUNCIL_COMMENT_POINTS, 'Gửi bình luận trong Góc Hội Đồng');
  },

  toggleLikePost(postId) {
    const posts = DataService.getCouncilPosts();
    const interactions = DataService.getCouncilInteractions();
    const likedSet = new Set(interactions.likedPostIds);
    const isLiked = likedSet.has(postId);

    if (isLiked) {
      likedSet.delete(postId);
    } else {
      likedSet.add(postId);
    }

    const updatedPosts = posts.map((post) => {
      if (post.id !== postId) return post;
      const currentLikes = Number(post.likesCount) || 0;
      const likesCount = isLiked ? Math.max(0, currentLikes - 1) : currentLikes + 1;
      return { ...post, likesCount };
    });

    DataService.saveCouncilPosts(updatedPosts);
    DataService.saveCouncilInteractions({
      ...interactions,
      likedPostIds: Array.from(likedSet),
    });

    return { liked: !isLiked, posts: updatedPosts };
  },

  toggleHelpfulComment(postId, commentId) {
    const posts = DataService.getCouncilPosts();
    const interactions = DataService.getCouncilInteractions();
    const helpfulSet = new Set(interactions.helpfulCommentIds);
    const isHelpful = helpfulSet.has(commentId);

    if (isHelpful) {
      helpfulSet.delete(commentId);
    } else {
      helpfulSet.add(commentId);
    }

    const updatedPosts = posts.map((post) => {
      if (post.id !== postId) return post;
      const comments = (post.comments || []).map((cmt) => {
        if (cmt.id !== commentId) return cmt;
        const currentHelpful = Number(cmt.helpfulCount) || 0;
        const helpfulCount = isHelpful ? Math.max(0, currentHelpful - 1) : currentHelpful + 1;
        return { ...cmt, helpfulCount };
      });
      return { ...post, comments };
    });

    DataService.saveCouncilPosts(updatedPosts);
    DataService.saveCouncilInteractions({
      ...interactions,
      helpfulCommentIds: Array.from(helpfulSet),
    });

    return { helpful: !isHelpful, posts: updatedPosts };
  },
  // ============================================================================
  // PHASE 4: SUPABASE COUPLE PAIRING & INVITE CODE METHODS
  // ============================================================================

  async createPendingCouple(startDate) {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { ok: false, reason: 'unauthenticated', message: 'Bạn chưa đăng nhập.' };

      // 1. Generate 6-char code (A-Z, 0-9 excluding O/0/I/1)
      const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      let inviteCode = '';
      for (let i = 0; i < 6; i++) {
        inviteCode += chars.charAt(Math.floor(Math.random() * chars.length));
      }

      // 2. Insert into couples table
      const { data: coupleData, error: coupleError } = await supabase
        .from('couples')
        .insert({
          partner_a_id: user.id,
          invite_code: inviteCode,
          start_date: startDate || new Date().toISOString().split('T')[0],
          status: 'pending',
          intimacy_points: 0,
        })
        .select()
        .single();

      if (coupleError) throw coupleError;

      // 3. Update caller profile with couple_id
      const { error: profileError } = await supabase
        .from('profiles')
        .update({
          couple_id: coupleData.id,
          relationship_status: 'in_relationship',
        })
        .eq('id', user.id);

      if (profileError) throw profileError;

      // Also update local storage user state
      const currentUser = DataService.getUser();
      DataService.saveUser({
        ...currentUser,
        status: 'partner',
        startDate: coupleData.start_date,
      });

      return { ok: true, couple: coupleData, inviteCode };
    } catch (error) {
      console.error('createPendingCouple error:', error);
      return { ok: false, message: error.message || 'Không thể tạo mã mời.' };
    }
  },

  async joinCoupleByCode(code) {
    try {
      const cleanCode = String(code || '').trim();
      if (!cleanCode) {
        return { ok: false, message: 'Vui lòng nhập mã mời 6 ký tự.' };
      }

      const { data, error } = await supabase.rpc('join_couple_by_code', { code: cleanCode });
      if (error) {
        let msg = error.message;
        if (msg.includes('Mã mời không hợp lệ') || msg.includes('not found')) {
          msg = 'Mã mời không đúng hoặc đã hết hạn ghép đôi.';
        } else if (msg.includes('tự nhập mã mời') || msg.includes('partner_a_id')) {
          msg = 'Bạn không thể tự nhập mã mời do chính mình tạo ra.';
        } else if (msg.includes('đủ thành viên') || msg.includes('already full')) {
          msg = 'Cặp đôi này đã đủ thành viên.';
        } else if (msg.includes('thuộc về một cặp đôi')) {
          msg = 'Bạn đã thuộc về một cặp đôi rồi!';
        }
        return { ok: false, message: msg };
      }

      // Refresh local user state
      const currentUser = DataService.getUser();
      DataService.saveUser({
        ...currentUser,
        status: 'partner',
      });

      return { ok: true, data };
    } catch (error) {
      console.error('joinCoupleByCode error:', error);
      return { ok: false, message: error.message || 'Có lỗi xảy ra khi tham gia mã mời.' };
    }
  },

  async unpairCouple() {
    try {
      const { data, error } = await supabase.rpc('unpair_couple');
      if (error) {
        return { ok: false, message: error.message || 'Không thể hủy ghép đôi.' };
      }

      // Reset local user relationship status
      const currentUser = DataService.getUser();
      DataService.saveUser({
        ...currentUser,
        status: 'single',
        partnerName: '',
        startDate: '',
      });

      return { ok: true, data };
    } catch (error) {
      console.error('unpairCouple error:', error);
      return { ok: false, message: error.message || 'Có lỗi xảy ra khi hủy ghép đôi.' };
    }
  },


  resetAll() {
    Object.values(KEYS).forEach(drop);
    LEGACY_KEYS.forEach(drop);
    return true;
  },
};


export {
  CHECK_POINTS,
  CARD_POINTS,
  TAROT_POINTS,
  PHOTO_POINTS,
  DEFAULT_CHECKLIST_TEXT,
  DEFAULT_SETTINGS,
};
export default DataService;
