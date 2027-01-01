import { createClient } from '@supabase/supabase-js';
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
const checklistPrefix = (uid, cid) => `novemore.v2.checklist.${uid}.${cid}.`;
const snapshotKey = s => checklistPrefix(s.user_id, s.couple_id) + s.flow + '.' + s.id;

async function verifyMember(uid, cid) {
  if (!uid || !cid || await me() !== uid) throw Error('Session changed');
  const profile = await DataService.profile(uid);
  if (profile.id !== uid || profile.couple_id !== cid) throw Error('Profile changed');
  const pair = await query(supabase.from('couples').select('*').eq('id', cid).single());
  if (pair.id !== cid || !['active', 'pending'].includes(pair.status) ||
      ![pair.partner_a_id, pair.partner_b_id].includes(uid) || await me() !== uid)
    throw Error('Membership changed');
}

function clearSnapshot(snapshot) {
  try {
    const key = snapshotKey(snapshot);
    if (window.localStorage.getItem(key) !== JSON.stringify(snapshot)) return;
    // Retire the dispatch marker first. A failed payload cleanup cannot undo ACK.
    try { window.localStorage.setItem(key + '.sent', 'retired'); } catch { /* still try deletion */ }
    window.localStorage.removeItem(key + '.sent');
    window.localStorage.removeItem(key);
  } catch { /* storage may have become unavailable */ }
}

const DataService = {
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
  clearSnapshot,
  async recoverChecklist(uid, cid) {
    await verifyMember(uid, cid);
    return DataService.pendingChecklist(uid, cid);
  },
  watchChecklist(uid, cid, refresh) {
    function onStorage({ key }) {
      if (key === null || key.startsWith(checklistPrefix(uid, cid))) refresh();
    }
    const target = window;
    target.addEventListener('storage', onStorage);
    return () => target.removeEventListener('storage', onStorage);
  },
  pendingChecklist(uid, cid) {
    // Never treat an unreadable pending record as consent to create again.
    const storage = window.localStorage;
    const snapshots = [];
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key) throw Error('Storage changed');
      if (!key.startsWith(checklistPrefix(uid, cid)) || !key.endsWith('.sent')) continue;
      const marker = storage.getItem(key);
      if (marker === 'retired') continue;
      const payload = key.slice(0, -5);
      const s = JSON.parse(storage.getItem(payload));
      if (s?.user_id === uid && s.couple_id === cid && payload === snapshotKey(s) &&
          s.pending === true && Number.isSafeInteger(s.version) && s.version >= 0 &&
          [s.flow, s.id].every(value => /^[0-9a-f-]{36}$/i.test(value)) &&
          typeof s.title === 'string' && s.title && s.title === s.title.trim() &&
          marker === s.id) snapshots.push(s);
      else throw Error('Invalid pending snapshot');
    }
    return snapshots.sort((a, b) => b.created - a.created);
  },
  async addChecklistItem(uid, cid, draft, current) {
    let snapshot;
    let blocked;
    let prepared = false;
    let dispatched = false;
    const ready = () => current() && navigator.onLine !== false;
    try {
      if (!ready() || !draft.title.trim()) throw Error('Not ready');
      await verifyMember(uid, cid);
      snapshot = {
        user_id: uid, couple_id: cid, flow: draft.flow || crypto.randomUUID(),
        id: crypto.randomUUID(), version: draft.version, title: draft.title.trim(),
        pending: true, created: Date.now(),
      };
      const key = snapshotKey(snapshot);
      // The SDK can await credentials after insert(). Guard the actual fetch.
      const client = createClient(supabaseUrl, supabaseAnonKey, {
        accessToken: async () => {
          const { data: { session } } = await supabase.auth.getSession();
          if (session?.user.id !== uid || !session.access_token) throw Error('Session changed');
          return session.access_token;
        },
        global: {
          fetch(url, init) {
            if (dispatched || !ready()) throw Error('Cancelled');
            const storage = window.localStorage;
            if (storage.getItem(key) !== null || storage.getItem(key + '.sent') !== null ||
                !writeStored(key, snapshot)) throw Error('Snapshot unavailable');
            prepared = true;
            if (storage.getItem(key) !== JSON.stringify(snapshot) || !ready())
              throw Error('Snapshot unavailable');
            // Consent covers only the exact records seen before confirmation.
            blocked = { state: 'unreadable' };
            const pending = DataService.pendingChecklist(uid, cid);
            if (pending.some(item => !draft.confirmed?.includes(JSON.stringify(item)))) {
              blocked = { state: 'changed', pending };
              throw Error('New pending operation');
            }
            blocked = null;
            // An interrupted preparation alone never means an ACK was lost.
            storage.setItem(key + '.sent', snapshot.id);
            if (storage.getItem(key + '.sent') !== snapshot.id ||
                storage.getItem(key) !== JSON.stringify(snapshot) || !ready()) throw Error('Cancelled');
            dispatched = true;
            return fetch(url, init);
          },
        },
      });
      const { error, status } = await client.from('checklist_items')
        .insert({ couple_id: cid, title: snapshot.title, created_by: uid })
        .abortSignal(AbortSignal.timeout(20000)).retry(false);
      // Only a structured database rejection is definitive after dispatch.
      if (dispatched && status >= 400 && status < 500 && /^(22|23|42)[A-Z0-9]{3}$/.test(error?.code)) {
        clearSnapshot(snapshot);
        return { state: 'rejected' };
      }
      if (error) throw error;
      clearSnapshot(snapshot);
      return { state: 'saved' };
    } catch {
      if (dispatched) return { state: 'unknown', snapshot };
      if (prepared) clearSnapshot(snapshot);
      return blocked || { state: 'unsent' };
    }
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
