import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

test('Phase 4 – authenticated workflows and data isolation', async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const sql = readFileSync('supabase/schema.sql', 'utf8');
  const query = async (q) => (await db.query(q)).rows;
  const first = async (q) => (await query(q))[0];
  const count = async (table) => (await first('select count(*) n from ' + table)).n;
  const login = (n) => db.exec("set role authenticated; set app.uid='00000000-0000-0000-0000-00000000000" + n + "'");
  await db.exec(`create role anon; create role authenticated; create schema auth;
 create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb);
 create function auth.uid() returns uuid language sql stable as $$select current_setting('app.uid',true)::uuid$$;
 grant usage on schema auth to authenticated;`);
  await db.exec(sql);
  await db.exec(
    `insert into auth.users select ('00000000-0000-0000-0000-00000000000'||i)::uuid,'Test'||i||'@example.com','{}' from generate_series(1,3) i`,
  );
  await login(1);
  await query("select record_activity('card')");
  const pair = await first('select * from create_pending_couple(current_date)');
  assert.equal(await count('checklist_items'), 6);
  assert.equal(await count('leaderboard_view'), 0);
  await db.exec('reset role');
  await db.exec(sql);
  const migration = readFileSync('supabase/phase5_realtime.sql', 'utf8');
  const snapshot = () => query('select * from couples join checklist_items on couples.id=checklist_items.couple_id order by checklist_items.id');
  const before = await snapshot();
  await db.exec('create publication supabase_realtime');
  await db.exec(migration);
  await db.exec(migration);
  assert.deepEqual(await snapshot(), before);
  assert.equal((await query("select * from pg_publication_tables where pubname='supabase_realtime'")).length, 3);
  await login(2);
  await query("select join_couple_by_code('" + pair.invite_code + "')");
  assert.equal(await count('profiles'), 2);
  assert.equal(await count('checklist_items'), 6);
  await query(
    'update checklist_items set is_completed=true,completed_by=auth.uid() where id=(select id from checklist_items limit 1)',
  );
  await query("select record_activity('photo')");
  await query(
    "insert into tarot_sessions(user_id,couple_id,cards_json,reading_text) values(auth.uid(),get_my_couple_id(),'[]','reading')",
  );
  assert.equal((await first('select * from leaderboard_view')).intimacy_points, 23);
  await query(
    "insert into council_posts(author_id,title,content,topic_tag,group_category,is_anonymous) values(auth.uid(),'title','body','Tâm lý|Ghen tuông','men',true)",
  );
  await login(1);
  assert.equal(await count('tarot_sessions'), 1);
  assert.equal((await db.query('delete from tarot_sessions returning id')).affectedRows, 0);
  await query(
    "insert into council_comments(post_id,author_id,content,is_anonymous) select id,auth.uid(),'reply',true from council_feed",
  );
  await query('insert into council_likes(post_id,user_id) select id,auth.uid() from council_feed');
  assert.equal((await first('select * from council_feed')).liked, true);
  await login(3);
  const post = await first('select * from council_feed');
  assert.equal(post.author, 'Thành viên ẩn danh');
  assert.equal(post.comments[0].author, post.author);
  assert.equal(post.likesCount, 1);
  assert.equal(post.liked, false);
  assert.equal(await count('profiles'), 1);
  for (const table of ['checklist_items', 'couples', 'tarot_sessions']) assert.equal(await count(table), 0);
  for (const stmt of [
    'delete from checklist_items',
    'delete from tarot_sessions',
    'update couples set start_date=current_date',
    'update checklist_items set is_completed=false',
  ])
    assert.equal((await db.query(stmt)).affectedRows, 0);
  for (const stmt of [
    'select * from council_posts',
    'select * from council_comments',
    'delete from couples',
    'update tarot_sessions set reading_text=null',
    'update profiles set couple_id=null',
  ])
    await assert.rejects(query(stmt), { code: '42501' });
  await login(2);
  assert.equal((await db.query('delete from tarot_sessions where user_id=auth.uid() returning id')).affectedRows, 1);
  assert.equal(await count('tarot_sessions'), 0);
  await query('select unpair_couple()');
  await login(1);
  assert.equal(await count('couples'), 0);
  assert.equal(await count('leaderboard_view'), 0);
  assert.equal(await count('checklist_items'), 0);
});
