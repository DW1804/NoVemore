import assert from 'node:assert/strict';
import test from 'node:test';

const key = (name) => `novemore.v2.${name}`;
const legacy = (name) => `novemore.v1.${name}`;
let instance = 0;

async function setup(entries = {}, { failWrite, failRead } = {}) {
  const values = new Map(Object.entries(entries).map(([k, v]) => [k, JSON.stringify(v)]));
  const blocked = new Set();
  if (failWrite) blocked.add(failWrite);
  globalThis.window = { localStorage: {
    getItem(k) {
      if (failRead === k) throw new Error('storage blocked');
      return values.get(k) ?? null;
    },
    setItem(k, v) {
      if (blocked.has(k)) throw new Error('storage full');
      values.set(k, v);
    },
    removeItem(k) { values.delete(k); },
  } };
  const reload = async () => (await import(`../src/services/DataService.js?test=${++instance}`)).default;
  return { service: await reload(), values, blocked, reload };
}

test('copies v1 data but never overwrites an existing v2 record', async () => {
  const oldChecklist = [{ id: 'old', done: true }];
  const { service, values } = await setup({
    [legacy('checklist')]: oldChecklist,
    [legacy('user')]: { name: 'Old' },
    [key('user')]: { name: 'Current' },
  });
  assert.deepEqual(service.getChecklist(), oldChecklist);
  assert.equal(service.getUser().name, 'Current');
  assert.equal(values.has(legacy('checklist')), false);
  assert.equal(values.has(legacy('user')), true);
});

test('retains v1 data after a failed write and migrates it on a later load', async () => {
  const oldChecklist = [{ id: 'old', done: true }];
  const { values, blocked, reload } = await setup({ [legacy('checklist')]: oldChecklist }, {
    failWrite: key('checklist'),
  });
  assert.equal(values.has(key('checklist')), false);
  assert.deepEqual(JSON.parse(values.get(legacy('checklist'))), oldChecklist);
  blocked.clear();
  assert.deepEqual((await reload()).getChecklist(), oldChecklist);
  assert.equal(values.has(legacy('checklist')), false);
});

test('a legacy storage read error does not prevent service initialization', async () => {
  const { service, values } = await setup({ [legacy('user')]: { name: 'Old' } }, { failRead: legacy('user') });
  assert.equal(service.getUser().name, '');
  assert.equal(values.has(legacy('user')), true);
});

test('honors anonymous/public for posts and comments, and retains them after reload', async () => {
  const { service, values, reload } = await setup({
    [key('user')]: { name: 'Example profile' },
    [key('intimacy')]: { points: 40, log: [] },
    [key('settings')]: { poseGuide: false },
    [key('tarot')]: [{ id: 'existing-reading' }],
    [key('photos')]: { count: 3 },
    [key('checklist')]: [{ id: 'existing-task', done: true }],
  });
  const before = new Map(values);
  assert.equal(service.getCouncilPosts().length, 10);
  const anon = service.createCouncilPost({ title: 'A', content: 'First post', anonymous: true });
  const pub = service.createCouncilPost({ title: 'B', content: 'Second post', anonymous: false });
  const anonComment = service.addCouncilComment(anon.entry.id, { content: 'First comment', anonymous: true });
  const pubComment = service.addCouncilComment(anon.entry.id, { content: 'Second comment', anonymous: false });
  assert.deepEqual([anon, pub, anonComment, pubComment].map((r) => r.awarded), [5, 5, 5, 5]);
  assert.equal(pubComment.intimacy.points, 60);
  const posts = (await reload()).getCouncilPosts();
  assert.equal(posts.length, 12);
  const fromStorage = posts.find((post) => post.id === anon.entry.id);
  assert.equal(fromStorage.author, 'Thành viên ẩn danh');
  assert.equal(posts.find((post) => post.id === pub.entry.id).author, 'Example profile');
  assert.deepEqual(fromStorage.comments.map((comment) => comment.author), ['Thành viên ẩn danh', 'Example profile']);
  for (const name of ['user', 'settings', 'tarot', 'photos', 'checklist']) {
    assert.equal(values.get(key(name)), before.get(key(name)));
  }
});

test('invalid and duplicate submissions do not award points or create entries', async () => {
  const { service, reload } = await setup();
  assert.equal(service.createCouncilPost({ title: '', content: 'Test' }).reason, 'empty');
  assert.equal(service.addCouncilComment('missing', 'Orphan').reason, 'missing');
  const created = service.createCouncilPost({ title: 'Test', content: 'Same content' });
  const id = created.entry.id;
  assert.equal(service.addCouncilComment(id, '  ').reason, 'empty');
  service.addCouncilComment(id, 'A valid comment');
  const later = await reload();
  assert.equal(later.createCouncilPost({ title: ' TEST ', content: 'same   content' }).reason, 'duplicate');
  assert.equal(later.addCouncilComment(id, 'A VALID   COMMENT').reason, 'duplicate');
  assert.equal(later.getIntimacy().points, 10);
  assert.equal(later.getCouncilPosts().length, 11);
  assert.equal(later.getCouncilPosts().find((post) => post.id === id).comments.length, 1);
});

test('a failed save does not award points or report a successful submission', async () => {
  const { service, blocked } = await setup();
  const postId = service.getCouncilPosts()[0].id;
  blocked.add(key('council_posts'));
  assert.equal(service.createCouncilPost({ title: 'New', content: 'Not saved' }).reason, 'storage');
  assert.equal(service.addCouncilComment(postId, 'Not saved either').reason, 'storage');
  assert.equal(service.getIntimacy().points, 0);
  blocked.clear();
  blocked.add(key('intimacy'));
  const result = service.addCouncilComment(postId, 'Saved but no points');
  assert.equal(result.ok, true);
  assert.equal(result.awarded, 0);
  assert.equal(result.intimacy.points, 0);
});

test('repeated like/helpful toggles do not award points or inflate counts', async () => {
  const { service, reload } = await setup({ [key('intimacy')]: { points: 42, log: [] } });
  const initial = service.getCouncilPosts()[0];
  const comment = initial.comments[0];
  for (let i = 0; i < 50; i += 1) {
    assert.equal(service.toggleLikePost(initial.id).liked, i % 2 === 0);
    assert.equal(service.toggleHelpfulComment(initial.id, comment.id).helpful, i % 2 === 0);
  }
  const later = await reload();
  assert.equal(later.getIntimacy().points, 42);
  assert.equal(later.getCouncilPosts()[0].likesCount, initial.likesCount);
  assert.equal(later.getCouncilPosts()[0].comments[0].helpfulCount, comment.helpfulCount);
  assert.deepEqual(later.getCouncilInteractions(), { likedPostIds: [], helpfulCommentIds: [] });
});
