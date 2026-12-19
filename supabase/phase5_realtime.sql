-- PostgreSQL 15+. Run after schema.sql in a disposable staging database.
-- The existing task_score trigger updates couples on every checklist DELETE,
-- even for zero points. Never route deletes using old.couple_id.
begin;
do $$
declare
  target text;
begin
  foreach target in array array['checklist_items', 'couples', 'profiles'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = target
    ) then
      if target = 'profiles' then
        -- A dissolved couple is no longer readable. Observe own membership only.
        alter publication supabase_realtime add table public.profiles (id, couple_id);
      else
        execute format('alter publication supabase_realtime add table public.%I', target);
      end if;
    end if;
  end loop;
end $$;
alter table public.checklist_items replica identity full;
commit;
