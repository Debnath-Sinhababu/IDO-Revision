-- Run this once if 20261126120000_init.sql was applied when the app still
-- required a Supabase user. It lets the anon key read and write this library
-- without a sign-in page. Safe to run again.

create or replace function public.current_owner()
returns uuid
language sql
stable
set search_path = public
as $fn$
  select coalesce(auth.uid(), '00000000-0000-4000-8000-000000000001'::uuid);
$fn$;

-- Study rows no longer require a row in auth.users.
do $drop_auth_fk$
declare
  fk record;
begin
  for fk in
    select n.nspname as schema_name, rel.relname as table_name, c.conname as constraint_name
    from pg_constraint c
    join pg_class rel on rel.oid = c.conrelid
    join pg_namespace n on n.oid = rel.relnamespace
    join pg_class frel on frel.oid = c.confrelid
    join pg_namespace fns on fns.oid = frel.relnamespace
    where c.contype = 'f'
      and fns.nspname = 'auth'
      and frel.relname = 'users'
      and n.nspname = 'public'
  loop
    execute format(
      'alter table %I.%I drop constraint %I',
      fk.schema_name,
      fk.table_name,
      fk.constraint_name
    );
  end loop;
end
$drop_auth_fk$;

do $rewrite$
declare
  fn_oid oid;
  def text;
begin
  for fn_oid in
    select p.oid
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prokind = 'f'
      and p.proname <> 'current_owner'
  loop
    def := pg_get_functiondef(fn_oid);
    if def like '%auth.uid()%' then
      execute replace(def, 'auth.uid()', 'public.current_owner()');
    end if;
  end loop;
end
$rewrite$;

do $policies$
declare
  t text;
begin
  foreach t in array array[
    'subjects', 'topics', 'classes', 'class_topics', 'source_files', 'class_sources',
    'study_notes', 'facts', 'memory_tricks', 'memory_trick_facts', 'mcq_questions',
    'mcq_options', 'revision_items', 'revision_sessions', 'quiz_sessions',
    'quiz_attempts', 'user_settings'
  ]
  loop
    execute format('drop policy if exists owner_access on public.%I', t);
    execute format(
      'create policy owner_access on public.%I for all to anon, authenticated using (user_id = public.current_owner()) with check (user_id = public.current_owner())',
      t
    );
  end loop;
end
$policies$;

grant select, insert, update, delete on
  public.subjects, public.topics, public.classes, public.class_topics,
  public.source_files, public.class_sources, public.study_notes, public.facts,
  public.memory_tricks, public.memory_trick_facts, public.mcq_questions,
  public.mcq_options, public.revision_items, public.revision_sessions,
  public.quiz_sessions, public.quiz_attempts, public.user_settings
to anon, authenticated;
grant select on public.class_study_counts to anon, authenticated;

grant execute on function public.current_owner() to anon, authenticated;
grant execute on function public.set_updated_at() to anon, authenticated;
grant execute on function public.assign_user_id() to anon, authenticated;
grant execute on function public.owner_of(text, uuid) to anon, authenticated;
grant execute on function public.assert_parent_owner() to anon, authenticated;
grant execute on function public.assign_subject_id() to anon, authenticated;
grant execute on function public.class_topics_same_subject() to anon, authenticated;
grant execute on function public.ensure_topic(uuid, uuid, text) to anon, authenticated;
grant execute on function public.match_source_file(uuid, text) to anon, authenticated;
grant execute on function public.import_study_pack(uuid, text, boolean, jsonb) to anon, authenticated;
grant execute on function public.record_revision(uuid, text, integer, timestamptz, text) to anon, authenticated;
grant execute on function public.assert_owned_ids(text, jsonb) to anon, authenticated;
grant execute on function public.insert_backup_rows(text, jsonb) to anon, authenticated;
grant execute on function public.restore_backup(text, jsonb) to anon, authenticated;

drop policy if exists "study files read own" on storage.objects;
drop policy if exists "study files insert own" on storage.objects;
drop policy if exists "study files update own" on storage.objects;
drop policy if exists "study files delete own" on storage.objects;

create policy "study files read own" on storage.objects
  for select to anon, authenticated
  using (
    bucket_id = 'ido-study-files'
    and (storage.foldername(name))[1] = public.current_owner()::text
  );

create policy "study files insert own" on storage.objects
  for insert to anon, authenticated
  with check (
    bucket_id = 'ido-study-files'
    and (storage.foldername(name))[1] = public.current_owner()::text
  );

create policy "study files update own" on storage.objects
  for update to anon, authenticated
  using (
    bucket_id = 'ido-study-files'
    and (storage.foldername(name))[1] = public.current_owner()::text
  )
  with check (
    bucket_id = 'ido-study-files'
    and (storage.foldername(name))[1] = public.current_owner()::text
  );

create policy "study files delete own" on storage.objects
  for delete to anon, authenticated
  using (
    bucket_id = 'ido-study-files'
    and (storage.foldername(name))[1] = public.current_owner()::text
  );
