import { watchCouple } from './coupleSync';
import { supabase, supabaseUrl, supabaseAnonKey } from '../lib/supabaseClient';
import { validateCouncilComment, validateCouncilPost, parseCouncilError } from '../lib/councilValidation';
import { stripLegacyByokFields } from '../lib/tarotValidation';

const KEYS = { settings: 'novemore.v2.settings' };
const CHECK_POINTS = 5;
const CARD_POINTS = 10;
const TAROT_POINTS = 8;
const PHOTO_POINTS = 10;
const TAROT_HISTORY_LIMIT = 20;

const DEFAULT_SETTINGS = {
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

async function query(request) {
  const { data, error } = await request;
  if (error) throw error;
  return data;
}
async function me() {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw Error('Vui lòng đăng nhập lại');
  return data.session.user.id;
}
// Separate keys prevent a late login or revocation result from overwriting
// a newer lock. Settings reset must never remove the logout boundary.
let memoryLock = null;
const LOCK = 'novemore.v2.authLock';
const GRANT = 'novemore.v2.authGrant';
const REVOKED = 'novemore.v2.authRevoked';
const INTENT = 'novemore.v2.oauthIntent';
const DataService = {
  authBoundary() {
    return { lock: memoryLock || read(LOCK, null), grant: read(GRANT, null), revoked: read(REVOKED, null) };
  },
  lockAccount(epoch) {
    const saved = writeStored(LOCK, epoch);
    memoryLock = saved ? null : epoch;
    drop(GRANT);
    if (!saved && typeof BroadcastChannel !== 'undefined') {
      const channel = new BroadcastChannel('novemore-auth-lock');
      channel.postMessage(epoch);
      channel.close();
    }
    return saved;
  },
  grantAccount(epoch, userId) {
    if (memoryLock || read(LOCK, null) !== epoch) return false;
    const existing = read(GRANT, null);
    if (epoch && existing?.epoch === epoch) return existing.userId === userId;
    return !epoch || writeStored(GRANT, { epoch, userId });
  },
  markRevoked(epoch) {
    if (read(LOCK, null) === epoch) writeStored(REVOKED, epoch);
  },
  watchBoundary(callback) {
    const changed = (e) => {
      if (!e.key || [LOCK, GRANT, REVOKED].includes(e.key)) callback();
    };
    window.addEventListener('storage', changed);
    const channel = typeof BroadcastChannel === 'undefined'
      ? null : new BroadcastChannel('novemore-auth-lock');
    if (channel) channel.onmessage = ({ data }) => {
      memoryLock = data;
      callback();
    };
    return () => {
      window.removeEventListener('storage', changed);
      channel?.close();
    };
  },
  beginOAuth(epoch) {
    if (epoch) window.sessionStorage.setItem(INTENT, epoch);
  },
  takeOAuthIntent() {
    try {
      const epoch = window.sessionStorage.getItem(INTENT);
      window.sessionStorage.removeItem(INTENT);
      return epoch;
    } catch {
      return null;
    }
  },
  watchCouple(id, coupleId, refresh, leave) {
    return watchCouple(supabase, id, coupleId, refresh, leave);
  },
  profile(id) {
    return query(supabase.from('profiles').select('*').eq('id', id).single());
  },
  async snapshot(id) {
    const profile = await this.profile(id);
    const cid = profile.couple_id;
    const couple = cid ? await query(supabase.from('couples').select('*').eq('id', cid).single()) : null;
    const other = couple && (couple.partner_a_id === id ? couple.partner_b_id : couple.partner_a_id);
    const [partner, items, history, stats] = await Promise.all([
      other ? this.profile(other) : null,
      cid
        ? query(supabase.from('checklist_items').select('*').eq('couple_id', cid).order('created_at').order('id'))
        : [],
      query(supabase.from('tarot_sessions').select('id').eq('user_id', id).limit(TAROT_HISTORY_LIMIT)),
      query(supabase.from('activity_counters').select('photo_strips_created,cards_completed').eq('user_id', id)),
    ]);
    return {
      user: {
        id,
        name: profile.display_name || '',
        avatarUrl: profile.avatar_url || '',
        status: cid
          ? 'partner'
          : profile.relationship_status === 'complicated'
            ? 'undefined'
            : profile.relationship_status === 'single'
              ? 'single'
              : 'searching',
        partnerName: partner?.display_name || '',
        couple,
        startDate: couple?.start_date || '',
        onboarded: !!(cid || profile.relationship_status),
      },
      checklist: items.map((i) => ({ id: i.id, text: i.title, done: i.is_completed, completedBy: i.completed_by })),
      intimacy: { points: couple?.intimacy_points || 0, log: [] },
      tarotCount: history.length,
      photoStats: { count: stats.reduce((n, r) => n + r.photo_strips_created, 0) },
    };
  },
  async saveUser(patch) {
    const id = await me();
    const values = {};
    if (patch.name !== undefined) values.display_name = patch.name.trim();
    if (patch.avatarUrl !== undefined) values.avatar_url = patch.avatarUrl.trim() || null;
    if (patch.status)
      values.relationship_status = {
        partner: 'in_relationship',
        undefined: 'complicated',
        single: 'single',
        searching: 'searching',
      }[patch.status];
    const profile = await query(supabase.from('profiles').update(values).eq('id', id).select().single());
    if (profile.couple_id && patch.startDate)
      await query(
        supabase
          .from('couples')
          .update({ start_date: patch.startDate })
          .eq('id', profile.couple_id)
          .select('id')
          .single(),
      );
  },
  async addChecklistItem(cid, title) {
    await query(
      supabase.from('checklist_items').insert({ couple_id: cid, title: title.trim(), created_by: await me() }),
    );
  },
  async toggleChecklistItem({ id, done }) {
    await query(
      supabase
        .from('checklist_items')
        .update({ is_completed: !done, completed_by: done ? null : await me() })
        .eq('id', id)
        .eq('is_completed', done)
        .select('id')
        .single(),
    );
  },
  removeChecklistItem(id) {
    return query(supabase.from('checklist_items').delete().eq('id', id).select('id').single());
  },
  activity(kind) {
    return query(supabase.rpc('record_activity', { kind }));
  },
  async requestTarot(payload) {
    const controller = new AbortController();
    const deadline = Date.now() + 20_000;
    const timer = setTimeout(() => controller.abort(), 20_000);
    const { signal } = controller;
    async function send() {
      const { data, error } = await supabase.auth.getSession();
      const token = data?.session?.access_token;
      if (error || !token) return null;
      signal.throwIfAborted();
      const response = await fetch(new URL('/functions/v1/tarot-reading', supabaseUrl), {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          apikey: supabaseAnonKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal,
      });
      if (response.status === 429) return { source: 'quota_exceeded', remaining_quota: 0 };
      if (!response.ok) return null;
      const result = await response.json();
      return Date.now() < deadline ? result : null;
    }
    try {
      return await Promise.race([
        send(),
        new Promise(resolve => signal.addEventListener('abort', () => resolve(null), { once: true })),
      ]);
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  },
  async getTarotHistory(id) {
    id ??= await me();
    return query(
      supabase
        .from('tarot_sessions')
        .select('*')
        .eq('user_id', id)
        .order('created_at', { ascending: false })
        .limit(TAROT_HISTORY_LIMIT),
    );
  },
  async deleteTarotSession(id) {
    const owner = await me();
    return query(supabase.from('tarot_sessions').delete().eq('user_id', owner).eq('id', id).select('id').single());
  },
  async addTarotSession(session, cid) {
    await query(
      supabase
        .from('tarot_sessions')
        .insert({
          user_id: await me(),
          couple_id: cid || null,
          question: session.question,
          spread_type: session.spread === 1 ? 'single' : 'three',
          cards_json: session.cards,
          reading_text: session.text,
        }),
    );
  },
  getSettings() {
    const stored = read(KEYS.settings, {});
    const { cleaned, changed } = stripLegacyByokFields(stored);
    if (changed) writeStored(KEYS.settings, cleaned);
    return { ...DEFAULT_SETTINGS, ...cleaned };
  },

  saveSettings(patch) {
    const settings = DataService.getSettings();
    for (const key of Object.keys(DEFAULT_SETTINGS)) if (key in patch) settings[key] = patch[key];
    return write(KEYS.settings, settings);
  },

  getCouncilPosts() {
    return query(supabase.from('council_feed').select('*').order('createdAt', { ascending: false }));
  },
  async createCouncilPost({ group, tags, title, content, anonymous }) {
    const check = validateCouncilPost({ title, content });
    if (!check.ok) {
      const err = new Error(check.error);
      err.code = 'NV400';
      throw err;
    }
    const { error } = await supabase
      .from('council_posts')
      .insert({
        author_id: await me(),
        group_category: group,
        topic_tag: tags.join('|'),
        title: check.title,
        content: check.content,
        is_anonymous: anonymous,
      });
    if (error) {
      const parsed = parseCouncilError(error);
      const err = new Error(parsed.message);
      err.code = parsed.code;
      err.retryAfterSec = parsed.retryAfterSec;
      throw err;
    }
  },
  async addCouncilComment(post_id, { content, anonymous }) {
    const check = validateCouncilComment(content);
    if (!check.ok) {
      const err = new Error(check.error);
      err.code = 'NV400';
      throw err;
    }
    const { error } = await supabase
      .from('council_comments')
      .insert({ author_id: await me(), post_id, content: check.content, is_anonymous: anonymous });
    if (error) {
      const parsed = parseCouncilError(error);
      const err = new Error(parsed.message);
      err.code = parsed.code;
      err.retryAfterSec = parsed.retryAfterSec;
      throw err;
    }
  },
  async vote(id, active, helpful = false) {
    const row = { user_id: await me(), [helpful ? 'comment_id' : 'post_id']: id };
    const table = supabase.from(helpful ? 'council_helpful' : 'council_likes');
    await query(active ? table.delete().match(row) : table.insert(row));
  },
  getLeaderboard() {
    return query(
      supabase.from('leaderboard_view').select('*').order('total_score', { ascending: false }).order('couple_id'),
    );
  },
  async createPendingCouple(startDate) {
    const { data, error } = await supabase.rpc('create_pending_couple', { started: startDate });
    return error
      ? { ok: false, message: 'Không tạo được mã. Hãy tải lại và thử lại.' }
      : { ok: true, couple: data, inviteCode: data.invite_code };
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
      return { ok: true, data };
    } catch (error) {
      console.error('unpairCouple error:', error);
      return { ok: false, message: error.message || 'Có lỗi xảy ra khi hủy ghép đôi.' };
    }
  },

  resetAll() {
    Object.values(KEYS).forEach(drop);

    return true;
  },
};

export { CHECK_POINTS, CARD_POINTS, TAROT_POINTS, PHOTO_POINTS, DEFAULT_CHECKLIST_TEXT, DEFAULT_SETTINGS };
export default DataService;
