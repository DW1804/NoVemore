import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import {
  COUNCIL_LIMITS,
  councilTextLength,
  parseCouncilError,
  trimCouncilText,
  validateCouncilComment,
  validateCouncilPost,
} from '../src/lib/councilValidation.js';

async function setupDb() {
  const db = new PGlite();
  const schema = readFileSync('supabase/schema.sql', 'utf8');
  const up = readFileSync('supabase/phase6_2_council_antispam.sql', 'utf8');
  const down = readFileSync('supabase/phase6_2_council_antispam_down.sql', 'utf8');
  await db.exec(`create role anon; create role authenticated; create schema auth;
    create table auth.users(id uuid primary key, email text, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('app.uid', true), '')::uuid$$;
    grant usage on schema auth to authenticated, anon;`);
  await db.exec(schema);
  await db.exec(
    `insert into auth.users select ('00000000-0000-0000-0000-00000000000'||i)::uuid, 't'||i||'@example.com', '{}' from generate_series(1,3) i`,
  );
  return { db, up, down };
}

test('PR 6.2 councilValidation: trim matches PostgreSQL, mock lengths pass, retry_after parses', () => {
  assert.equal(trimCouncilText(' \t\n\r\u00A0Xin chào\u00A0\n '), 'Xin chào');
  assert.equal(validateCouncilPost({ title: '\n\t\u00A0', content: 'abc' }).ok, false);
  assert.equal(validateCouncilPost({ title: 'ok', content: ' \u00A0\r\n' }).ok, false);
  assert.equal(
    validateCouncilPost({ title: 'a'.repeat(COUNCIL_LIMITS.titleMax + 1), content: 'ok' }).ok,
    false,
  );
  assert.equal(
    validateCouncilPost({ title: 'ok', content: 'a'.repeat(COUNCIL_LIMITS.postContentMax + 1) }).ok,
    false,
  );
  assert.equal(
    validateCouncilComment('a'.repeat(COUNCIL_LIMITS.commentContentMax + 1)).ok,
    false,
  );

  // PostgreSQL char_length counts scalar values, so astral emoji use one code point.
  assert.equal(councilTextLength(' 🩷 '), 1);
  assert.equal(validateCouncilPost({ title: '🩷'.repeat(150), content: 'ok' }).ok, true);
  assert.equal(validateCouncilPost({ title: '🩷'.repeat(151), content: 'ok' }).ok, false);
  assert.equal(validateCouncilComment('🩷'.repeat(1000)).ok, true);
  assert.equal(validateCouncilComment('🩷'.repeat(1001)).ok, false);
  assert.equal(parseCouncilError({ code: 'NV429', retryAfterSec: 25 }).retryAfterSec, 25);
  assert.equal(parseCouncilError({ code: '42501', message: 'permission denied for table internal' }).message, 'Không thể lưu hoặc đồng bộ. Vui lòng thử lại.');

  // Representative mock lengths (49-70 title / 54-153 content) must pass
  assert.equal(validateCouncilPost({ title: 'x'.repeat(49), content: 'y'.repeat(54) }).ok, true);
  assert.equal(validateCouncilPost({ title: 'x'.repeat(70), content: 'y'.repeat(153) }).ok, true);

  const parsed = parseCouncilError({
    code: 'NV429',
    message: 'Bạn thao tác quá nhanh. Vui lòng chờ 27 giây.',
    detail: 'retry_after=27',
  });
  assert.equal(parsed.code, 'NV429');
  assert.equal(parsed.retryAfterSec, 27);
});

test('PR 6.2 SQL anti-spam: all 5 criteria, idempotency, symmetric DOWN, UPDATE guard', async (t) => {
  const { db, up, down } = await setupDb();
  t.after(() => db.close());

  const login = (n) =>
    db.exec(`reset role; set role authenticated; set app.uid='00000000-0000-0000-0000-00000000000${n}'`);

  // Pair user 1 & 2 so we can verify +5 intimacy_points is NOT awarded on blocked writes
  await login(1);
  const pair = (await db.query('select * from create_pending_couple(current_date)')).rows[0];
  await login(2);
  await db.query(`select join_couple_by_code('${pair.invite_code}')`);
  const points = async () =>
    Number((await db.query('select intimacy_points from couples where id=$1', [pair.id])).rows[0].intimacy_points);

  // (5) Idempotent UP (run twice with no error)
  await db.exec('reset role');
  await db.exec(up);
  await db.exec(up);

  // (1) Empty / whitespace-only (\n\t\u00A0) / too-long rejected
  await login(1);
  const basePts = await points();
  for (const [title, content] of [
    ['', 'valid content'],
    [' \t\n\r\u00A0 ', 'valid content'],
    ['valid title', ' \t\n\r\u00A0 '],
    ['a'.repeat(151), 'valid content'],
    ['🩷'.repeat(151), 'valid content'],
    ['valid title', 'b'.repeat(2001)],
  ]) {
    await assert.rejects(
      db.query(
        'insert into council_posts(author_id,title,content,topic_tag,group_category,is_anonymous) values(auth.uid(),$1,$2,$3,$4,true)',
        [title, content, 'Tâm lý', 'men'],
      ),
      { code: 'NV400' },
    );
  }
  assert.equal(await points(), basePts);

  // (2) Public + anonymous spam & delete-then-repost blocked; another user unaffected
  await db.query(
    "insert into council_posts(author_id,title,content,topic_tag,group_category,is_anonymous) values(auth.uid(),'  Bài đầu tiên  ','Nội dung hợp lệ','Tâm lý','men',false)",
  );
  const post1 = (await db.query('select id from council_feed order by "createdAt" desc limit 1')).rows[0];
  const afterPost1 = await points();
  assert.equal(afterPost1, basePts + 5);

  // Consecutive anonymous post within cooldown blocked (with retry_after in message/detail)
  await assert.rejects(
    db.query(
      "insert into council_posts(author_id,title,content,topic_tag,group_category,is_anonymous) values(auth.uid(),'Bài spam 2','Nội dung spam','Tâm lý','men',true)",
    ),
    (err) => err.code === 'NV429' && /chờ \d+ giây/.test(err.message),
  );
  // (3) Blocked write did NOT add +5 points
  assert.equal(await points(), afterPost1);

  // Delete the post as superuser, then verify user 1 is STILL blocked from reposting
  await db.exec('reset role');
  await db.query('delete from council_posts where id=$1', [post1.id]);
  await login(1);
  await assert.rejects(
    db.query(
      "insert into council_posts(author_id,title,content,topic_tag,group_category,is_anonymous) values(auth.uid(),'Đăng lại sau xóa','Nội dung','Tâm lý','men',true)",
    ),
    { code: 'NV429' },
  );
  assert.equal(await points(), afterPost1);

  // Another user (user 2) is NOT affected
  await login(2);
  await db.query(
    "insert into council_posts(author_id,title,content,topic_tag,group_category,is_anonymous) values(auth.uid(),'Bài user 2','Nội dung user 2','Tâm lý','women',true)",
  );
  const post2 = (await db.query('select id from council_feed order by "createdAt" desc limit 1')).rows[0];
  assert.equal(await points(), afterPost1 + 5);

  // Comment cooldown & empty/too-long checks
  await assert.rejects(
    db.query('insert into council_comments(post_id,author_id,content,is_anonymous) values($1,auth.uid(),$2,true)', [
      post2.id,
      ' \t\n\u00A0 ',
    ]),
    { code: 'NV400' },
  );
  await assert.rejects(
    db.query('insert into council_comments(post_id,author_id,content,is_anonymous) values($1,auth.uid(),$2,true)', [
      post2.id,
      'c'.repeat(1001),
    ]),
    { code: 'NV400' },
  );
  await db.query('insert into council_comments(post_id,author_id,content,is_anonymous) values($1,auth.uid(),$2,true)', [
    post2.id,
    'Bình luận hợp lệ',
  ]);
  const afterComment = await points();
  assert.equal(afterComment, afterPost1 + 10);
  await assert.rejects(
    db.query('insert into council_comments(post_id,author_id,content,is_anonymous) values($1,auth.uid(),$2,false)', [
      post2.id,
      'Spam bình luận',
    ]),
    { code: 'NV429' },
  );
  assert.equal(await points(), afterComment);

  // (4) council_feed does NOT expose author_id & authenticated cannot SELECT raw tables
  await login(3);
  const feedRow = (await db.query('select * from council_feed limit 1')).rows[0];
  assert.equal('author_id' in feedRow, false);
  assert.equal(feedRow.author, 'Thành viên ẩn danh');
  for (const stmt of ['select * from council_posts', 'select * from council_comments', 'select * from council_rate_limits']) {
    await assert.rejects(db.query(stmt), { code: '42501' });
  }

  // Verify UPDATE author_id / created_at is blocked by trigger even as superuser
  await db.exec('reset role');
  await assert.rejects(
    db.query("update council_posts set author_id='00000000-0000-0000-0000-000000000001' where id=$1", [post2.id]),
    { code: '42501' },
  );
  await assert.rejects(
    db.query("update council_posts set created_at=now() - interval '1 day' where id=$1", [post2.id]),
    { code: '42501' },
  );

  // (5) Symmetric DOWN removes all objects cleanly
  await db.exec(down);
  const leftovers = await db.query(`
    select proname as name from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname in ('council_trim','enforce_council_antispam')
    union all
    select tablename from pg_tables where schemaname='public' and tablename='council_rate_limits'
    union all
    select conname from pg_constraint where conname in (
      'council_posts_likes_nonneg','council_posts_title_len',
      'council_posts_content_len','council_comments_content_len'
    )
    union all
    select tgname from pg_trigger where tgname in ('council_posts_antispam','council_comments_antispam')
  `);
  assert.equal(leftovers.rows.length, 0);
});

test('Unicode preflight, seed callers without RLS, and both hourly caps', async (t) => {
  const { db, up } = await setupDb();
  t.after(() => db.close());
  const uid = '00000000-0000-0000-0000-000000000001';
  const blank = '\u3000\u00a0';
  assert.equal(trimCouncilText(blank), '');
  const post = (title) => `insert into council_posts(author_id,title,content,topic_tag,group_category)
    values('${uid}','${title}','ok','test','men')`;
  const comment = (content) => `insert into council_comments(author_id,post_id,content)
    values('${uid}',(select id from council_posts limit 1),'${content}')`;
  await db.exec(post(blank));
  await assert.rejects(db.exec(up), /Invalid legacy council_posts/);
  await db.exec("rollback; update council_posts set title='ok'");
  await db.exec(comment(blank));
  await assert.rejects(db.exec(up), /Invalid legacy council_comments/);
  await db.exec('rollback; delete from council_comments');
  await db.exec(up);
  await db.exec(`alter table council_posts disable row level security;
    grant insert on council_posts to anon, authenticated;
    set role postgres`);
  await db.exec(post('seed'));
  for (const sql of [post(blank), comment(blank), "update council_posts set content='" + blank + "'"]) {
    await assert.rejects(db.exec(sql), { code: '23514' });
  }
  for (const role of ['authenticated', 'anon']) {
    await db.exec('set role ' + role);
    assert.equal((await db.query('select auth.uid() as uid')).rows[0].uid, null);
    await assert.rejects(db.exec(post('seed')), { code: '42501', message: /đăng nhập/ });
  }
  await db.exec(`reset role; set app.uid='${uid}'`);
  for (const [action, insert, cap, cooldown] of [
    ['post', post, 5, 30],
    ['comment', comment, 15, 10],
  ]) {
    await assert.rejects(db.exec(insert(blank)), { code: 'NV400' });
    await db.exec(insert(blank + 'ok' + blank));
    const write = insert('ok');
    await db.exec(`update council_rate_limits set window_count=${cap - 1},
      last_at=now()-interval '1 minute', window_started_at=now()-interval '10 minutes'
      where action='${action}'`);
    await db.exec(write);
    for (const [age, elapsed, expected] of [[600, 0, 3000], [600, 60, 3000], [3598, 0, cooldown]]) {
      await db.exec(`update council_rate_limits set last_at=now()-interval '${elapsed} seconds',
        window_started_at=now()-interval '${age} seconds' where action='${action}'`);
      await assert.rejects(db.exec(write), { code: 'NV429', detail: 'retry_after=' + expected });
    }
    await db.exec(`update council_rate_limits set last_at=now()-interval '1 minute',
      window_started_at=now()-interval '1 hour' where action='${action}'`);
    await db.exec(write);
  }
});
