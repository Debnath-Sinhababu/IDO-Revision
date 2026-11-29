-- IDO Study Hub schema. Run this file once in the Supabase SQL Editor
-- (Dashboard → SQL → New query → paste → Run).
--
-- Adding a table later:
-- 1. Create it with a user_id column and the checks you need.
-- 2. Add its name to the owner-policy loop below.
-- 3. Add assign_user_id, and set_updated_at if it has updated_at.
-- 4. Grant anon and authenticated access at the bottom of this file.
-- There is no sign-in. public.current_owner() is a fixed id unless a session exists.
-- Subjects themselves are rows. No schema change is required to add one.

create extension if not exists pgcrypto;
create extension if not exists pg_trgm;
set search_path = public, extensions;

-- ---------------------------------------------------------------------------
-- Triggers and guards
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $fn$
begin
  new.updated_at = now();
  return new;
end;
$fn$;

create or replace function public.current_owner()
returns uuid
language sql
stable
set search_path = public
as $fn$
  select coalesce(auth.uid(), '00000000-0000-4000-8000-000000000001'::uuid);
$fn$;

create or replace function public.assign_user_id()
returns trigger
language plpgsql
set search_path = public
as $fn$
begin
  if public.current_owner() is null then
    raise exception 'Not authenticated';
  end if;
  if tg_op = 'INSERT' then
    new.user_id = public.current_owner();
  elsif new.user_id is distinct from old.user_id then
    raise exception 'Not authenticated';
  end if;
  return new;
end;
$fn$;

create or replace function public.owner_of(p_table text, p_id uuid)
returns uuid
language plpgsql
stable
set search_path = public
as $fn$
declare
  v_owner uuid;
begin
  if p_table not in (
    'subjects', 'topics', 'classes', 'source_files', 'study_notes', 'facts',
    'memory_tricks', 'mcq_questions', 'mcq_options', 'revision_items',
    'revision_sessions', 'quiz_sessions', 'quiz_attempts'
  ) then
    raise exception 'Related record was not found';
  end if;
  execute format('select user_id from public.%I where id = $1', p_table)
    into v_owner
    using p_id;
  return v_owner;
end;
$fn$;

create or replace function public.assert_parent_owner()
returns trigger
language plpgsql
set search_path = public
as $fn$
declare
  i integer := 0;
  v_column text;
  v_table text;
  v_id uuid;
  v_owner uuid;
  v_row jsonb;
begin
  v_row := to_jsonb(new);
  while i < tg_nargs loop
    v_column := tg_argv[i];
    v_table := tg_argv[i + 1];
    v_id := nullif(v_row ->> v_column, '')::uuid;
    if v_id is not null then
      v_owner := public.owner_of(v_table, v_id);
      if v_owner is distinct from public.current_owner() then
        raise exception 'Related record was not found';
      end if;
    end if;
    i := i + 2;
  end loop;
  return new;
end;
$fn$;

create or replace function public.assign_subject_id()
returns trigger
language plpgsql
set search_path = public
as $fn$
declare
  v_subject uuid;
  v_topic_subject uuid;
begin
  if new.class_id is not null then
    select subject_id into v_subject from public.classes where id = new.class_id;
  elsif new.topic_id is not null then
    select subject_id into v_subject from public.topics where id = new.topic_id;
  else
    raise exception 'Import stopped: a class or topic is required';
  end if;

  if v_subject is null then
    raise exception 'Related record was not found';
  end if;
  new.subject_id := v_subject;

  if new.topic_id is not null and new.class_id is not null then
    select subject_id into v_topic_subject from public.topics where id = new.topic_id;
    if v_topic_subject is distinct from v_subject then
      raise exception 'Topic and class must belong to the same subject';
    end if;
  end if;
  return new;
end;
$fn$;

create or replace function public.class_topics_same_subject()
returns trigger
language plpgsql
set search_path = public
as $fn$
declare
  v_class_subject uuid;
  v_topic_subject uuid;
begin
  select subject_id into v_class_subject from public.classes where id = new.class_id;
  select subject_id into v_topic_subject from public.topics where id = new.topic_id;
  if v_class_subject is null or v_topic_subject is null or v_class_subject <> v_topic_subject then
    raise exception 'Topic and class must belong to the same subject';
  end if;
  return new;
end;
$fn$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  name text not null,
  description text not null default '',
  sort_order integer not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint subjects_name_not_blank check (char_length(trim(name)) > 0)
);

create table public.topics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  name text not null,
  description text not null default '',
  sort_order integer not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint topics_name_not_blank check (char_length(trim(name)) > 0)
);

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  title text not null,
  class_number integer,
  description text not null default '',
  status text not null default 'not_started',
  estimated_minutes integer,
  sort_order integer not null default 0,
  archived_at timestamptz,
  last_studied_at timestamptz,
  last_opened_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint classes_title_not_blank check (char_length(trim(title)) > 0),
  constraint classes_status_check check (
    status in ('not_started', 'in_progress', 'study_pack_ready', 'completed')
  ),
  constraint classes_minutes_check check (estimated_minutes is null or estimated_minutes >= 0)
);

create table public.class_topics (
  class_id uuid not null references public.classes (id) on delete cascade,
  topic_id uuid not null references public.topics (id) on delete cascade,
  user_id uuid not null,
  primary key (class_id, topic_id)
);

create table public.source_files (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  file_name text not null,
  storage_path text not null unique,
  mime_type text not null,
  size_bytes bigint not null,
  checksum text,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint source_files_size_check check (size_bytes >= 0),
  constraint source_files_name_check check (char_length(trim(file_name)) > 0)
);

create table public.class_sources (
  class_id uuid not null references public.classes (id) on delete cascade,
  source_file_id uuid not null references public.source_files (id) on delete cascade,
  user_id uuid not null,
  note text not null default '',
  primary key (class_id, source_file_id)
);

create table public.study_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  class_id uuid not null unique references public.classes (id) on delete cascade,
  quick_concept_notes text not null default '',
  one_minute_revision text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.facts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  class_id uuid not null references public.classes (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  topic_id uuid references public.topics (id) on delete set null,
  title text not null,
  value text not null default '',
  category text not null default 'Other',
  year integer,
  importance text not null default 'medium',
  confidence text not null default 'not_rated',
  memory_trick text not null default '',
  source_file_id uuid references public.source_files (id) on delete set null,
  source_file_name text not null default '',
  page_start integer,
  page_end integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint facts_title_check check (char_length(trim(title)) > 0),
  constraint facts_importance_check check (importance in ('high', 'medium', 'low')),
  constraint facts_confidence_check check (confidence in ('easy', 'moderate', 'difficult', 'not_rated')),
  constraint facts_page_check check (
    (page_start is null and page_end is null)
    or (page_start > 0 and page_end >= page_start)
  )
);

create table public.memory_tricks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  class_id uuid not null references public.classes (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  topic_id uuid references public.topics (id) on delete set null,
  title text not null,
  trick_type text not null default 'other',
  mnemonic text not null default '',
  explanation text not null default '',
  importance text not null default 'medium',
  source_file_id uuid references public.source_files (id) on delete set null,
  source_file_name text not null default '',
  page_start integer,
  page_end integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tricks_title_check check (char_length(trim(title)) > 0),
  constraint tricks_importance_check check (importance in ('high', 'medium', 'low')),
  constraint tricks_page_check check (
    (page_start is null and page_end is null)
    or (page_start > 0 and page_end >= page_start)
  )
);

create table public.memory_trick_facts (
  trick_id uuid not null references public.memory_tricks (id) on delete cascade,
  fact_id uuid not null references public.facts (id) on delete cascade,
  user_id uuid not null,
  primary key (trick_id, fact_id)
);

create table public.mcq_questions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  class_id uuid not null references public.classes (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  topic_id uuid references public.topics (id) on delete set null,
  question text not null,
  correct_option text not null,
  explanation text not null default '',
  difficulty text not null default 'medium',
  tags text[] not null default '{}',
  source_file_id uuid references public.source_files (id) on delete set null,
  source_file_name text not null default '',
  page_start integer,
  page_end integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint mcq_question_check check (char_length(trim(question)) > 0),
  constraint mcq_correct_check check (correct_option in ('A', 'B', 'C', 'D')),
  constraint mcq_difficulty_check check (difficulty in ('easy', 'medium', 'hard')),
  constraint mcq_page_check check (
    (page_start is null and page_end is null)
    or (page_start > 0 and page_end >= page_start)
  )
);

create table public.mcq_options (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  question_id uuid not null references public.mcq_questions (id) on delete cascade,
  option_key text not null,
  option_text text not null,
  unique (question_id, option_key),
  constraint mcq_option_key_check check (option_key in ('A', 'B', 'C', 'D')),
  constraint mcq_option_text_check check (char_length(trim(option_text)) > 0)
);

-- Class-level rows keep topic_id null. The partial unique indexes leave room
-- for a later topic-level schedule without mixing it into the class calendar.
create table public.revision_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  class_id uuid references public.classes (id) on delete cascade,
  topic_id uuid references public.topics (id) on delete cascade,
  first_studied_at timestamptz,
  last_revised_at timestamptz,
  next_due_at timestamptz,
  session_count integer not null default 0,
  latest_recall text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint revision_target_check check (class_id is not null or topic_id is not null),
  constraint revision_recall_check check (
    latest_recall is null or latest_recall in ('difficult', 'moderate', 'easy')
  ),
  constraint revision_sessions_check check (session_count >= 0)
);

create table public.revision_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  revision_item_id uuid not null references public.revision_items (id) on delete cascade,
  reviewed_at timestamptz not null default now(),
  recall_rating text not null,
  interval_days integer not null,
  notes text not null default '',
  constraint revision_session_rating_check check (recall_rating in ('difficult', 'moderate', 'easy')),
  constraint revision_session_interval_check check (interval_days between 1 and 365)
);

create table public.quiz_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  mode text not null,
  scoring_mode text not null,
  subject_id uuid references public.subjects (id) on delete set null,
  class_id uuid references public.classes (id) on delete set null,
  topic_id uuid references public.topics (id) on delete set null,
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  question_count integer not null default 0,
  correct_count integer not null default 0,
  incorrect_count integer not null default 0,
  unanswered_count integer not null default 0,
  score numeric(8, 2) not null default 0,
  question_ids uuid[] not null default '{}',
  draft_answers jsonb not null default '{}'::jsonb,
  current_index integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint quiz_mode_check check (mode in ('class', 'topic', 'subject', 'mixed', 'wrong', 'due')),
  constraint quiz_scoring_check check (scoring_mode in ('practice', 'exam')),
  constraint quiz_index_check check (current_index >= 0)
);

create table public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  session_id uuid not null references public.quiz_sessions (id) on delete cascade,
  question_id uuid not null references public.mcq_questions (id) on delete cascade,
  selected_option text,
  is_correct boolean not null default false,
  answered_at timestamptz,
  constraint quiz_attempt_option_check check (
    selected_option is null or selected_option in ('A', 'B', 'C', 'D')
  )
);

create table public.user_settings (
  user_id uuid primary key,
  subjects_seeded boolean not null default false,
  revision_schedule jsonb not null default '{"difficultDays":1,"moderateDays":3,"easyGrowth":[7,15,30],"lowAccuracyPercent":60,"highAccuracyPercent":85,"repeatedMissThreshold":2}'::jsonb,
  exam_scoring jsonb not null default '{"correct":1,"incorrect":-0.25,"unanswered":0}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------

create unique index subjects_active_name
  on public.subjects (user_id, lower(trim(name)))
  where archived_at is null;

create unique index topics_active_name
  on public.topics (subject_id, lower(trim(name)))
  where archived_at is null;

create unique index classes_active_number
  on public.classes (subject_id, class_number)
  where class_number is not null and archived_at is null;

create unique index revision_items_one_class
  on public.revision_items (class_id)
  where class_id is not null and topic_id is null;

create unique index revision_items_one_topic
  on public.revision_items (topic_id)
  where topic_id is not null and class_id is null;

create index subjects_user_sort on public.subjects (user_id, sort_order);
create index topics_subject_sort on public.topics (subject_id, sort_order);
create index classes_subject_sort on public.classes (subject_id, sort_order);
create index classes_user_opened on public.classes (user_id, last_opened_at desc);
create index facts_class on public.facts (class_id);
create index facts_subject on public.facts (subject_id);
create index facts_user_category on public.facts (user_id, category);
create index tricks_class on public.memory_tricks (class_id);
create index mcq_class on public.mcq_questions (class_id);
create index mcq_subject on public.mcq_questions (subject_id);
create index mcq_topic on public.mcq_questions (topic_id);
create index revision_user_due on public.revision_items (user_id, next_due_at);
create index attempts_question on public.quiz_attempts (question_id);
create index attempts_session on public.quiz_attempts (session_id);
create index attempts_user_time on public.quiz_attempts (user_id, answered_at desc);
create index source_user_checksum on public.source_files (user_id, checksum);

create index facts_title_trgm on public.facts using gin (title gin_trgm_ops);
create index facts_value_trgm on public.facts using gin (value gin_trgm_ops);
create index classes_title_trgm on public.classes using gin (title gin_trgm_ops);
create index topics_name_trgm on public.topics using gin (name gin_trgm_ops);
create index subjects_name_trgm on public.subjects using gin (name gin_trgm_ops);
create index mcq_question_trgm on public.mcq_questions using gin (question gin_trgm_ops);
create index tricks_title_trgm on public.memory_tricks using gin (title gin_trgm_ops);
create index tricks_mnemonic_trgm on public.memory_tricks using gin (mnemonic gin_trgm_ops);
create index notes_quick_trgm on public.study_notes using gin (quick_concept_notes gin_trgm_ops);
create index sources_name_trgm on public.source_files using gin (file_name gin_trgm_ops);

-- ---------------------------------------------------------------------------
-- Row triggers
-- ---------------------------------------------------------------------------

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
    execute format('drop trigger if exists trg_assign_user on public.%I', t);
    execute format(
      'create trigger trg_assign_user before insert or update on public.%I for each row execute function public.assign_user_id()',
      t
    );
  end loop;

  foreach t in array array[
    'subjects', 'topics', 'classes', 'source_files', 'study_notes', 'facts',
    'memory_tricks', 'mcq_questions', 'revision_items', 'quiz_sessions', 'user_settings'
  ]
  loop
    execute format('drop trigger if exists trg_set_updated_at on public.%I', t);
    execute format(
      'create trigger trg_set_updated_at before update on public.%I for each row execute function public.set_updated_at()',
      t
    );
  end loop;
end
$policies$;

create trigger trg_assert_parent before insert or update on public.topics
  for each row execute function public.assert_parent_owner('subject_id', 'subjects');
create trigger trg_assert_parent before insert or update on public.classes
  for each row execute function public.assert_parent_owner('subject_id', 'subjects');
create trigger trg_assert_parent before insert or update on public.class_topics
  for each row execute function public.assert_parent_owner('class_id', 'classes', 'topic_id', 'topics');
create trigger trg_same_subject before insert or update on public.class_topics
  for each row execute function public.class_topics_same_subject();
create trigger trg_assert_parent before insert or update on public.class_sources
  for each row execute function public.assert_parent_owner('class_id', 'classes', 'source_file_id', 'source_files');
create trigger trg_assert_parent before insert or update on public.study_notes
  for each row execute function public.assert_parent_owner('class_id', 'classes');
create trigger trg_assert_parent before insert or update on public.facts
  for each row execute function public.assert_parent_owner('class_id', 'classes', 'topic_id', 'topics', 'source_file_id', 'source_files');
create trigger trg_assign_subject before insert or update on public.facts
  for each row execute function public.assign_subject_id();
create trigger trg_assert_parent before insert or update on public.memory_tricks
  for each row execute function public.assert_parent_owner('class_id', 'classes', 'topic_id', 'topics', 'source_file_id', 'source_files');
create trigger trg_assign_subject before insert or update on public.memory_tricks
  for each row execute function public.assign_subject_id();
create trigger trg_assert_parent before insert or update on public.memory_trick_facts
  for each row execute function public.assert_parent_owner('trick_id', 'memory_tricks', 'fact_id', 'facts');
create trigger trg_assert_parent before insert or update on public.mcq_questions
  for each row execute function public.assert_parent_owner('class_id', 'classes', 'topic_id', 'topics', 'source_file_id', 'source_files');
create trigger trg_assign_subject before insert or update on public.mcq_questions
  for each row execute function public.assign_subject_id();
create trigger trg_assert_parent before insert or update on public.mcq_options
  for each row execute function public.assert_parent_owner('question_id', 'mcq_questions');
create trigger trg_assert_parent before insert or update on public.revision_items
  for each row execute function public.assert_parent_owner('subject_id', 'subjects', 'class_id', 'classes', 'topic_id', 'topics');
create trigger trg_assign_subject before insert or update on public.revision_items
  for each row execute function public.assign_subject_id();
create trigger trg_assert_parent before insert or update on public.revision_sessions
  for each row execute function public.assert_parent_owner('revision_item_id', 'revision_items');
create trigger trg_assert_parent before insert or update on public.quiz_sessions
  for each row execute function public.assert_parent_owner('subject_id', 'subjects', 'class_id', 'classes', 'topic_id', 'topics');
create trigger trg_assert_parent before insert or update on public.quiz_attempts
  for each row execute function public.assert_parent_owner('session_id', 'quiz_sessions', 'question_id', 'mcq_questions');

-- ---------------------------------------------------------------------------
-- Access
-- ---------------------------------------------------------------------------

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
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('drop policy if exists owner_access on public.%I', t);
    execute format(
      'create policy owner_access on public.%I for all to anon, authenticated using (user_id = public.current_owner()) with check (user_id = public.current_owner())',
      t
    );
  end loop;
end
$policies$;

create view public.class_study_counts
with (security_invoker = true) as
select
  c.id as class_id,
  c.user_id,
  c.subject_id,
  (select count(*) from public.facts f where f.class_id = c.id) as fact_count,
  (select count(*) from public.facts f where f.class_id = c.id and f.importance = 'high') as high_fact_count,
  (select count(*) from public.facts f where f.class_id = c.id and f.importance = 'medium') as medium_fact_count,
  (select count(*) from public.memory_tricks t where t.class_id = c.id) as trick_count,
  (select count(*) from public.mcq_questions q where q.class_id = c.id) as mcq_count,
  coalesce((
    select length(trim(n.quick_concept_notes)) + length(trim(n.one_minute_revision))
    from public.study_notes n
    where n.class_id = c.id
  ), 0)::integer as note_chars
from public.classes c;

-- ---------------------------------------------------------------------------
-- Study-pack import. The app validates JSON first; this write is one transaction.
-- ---------------------------------------------------------------------------

create or replace function public.ensure_topic(p_subject_id uuid, p_class_id uuid, p_name text)
returns table (out_id uuid, out_created boolean)
language plpgsql
set search_path = public
as $fn$
declare
  v_name text := trim(coalesce(p_name, ''));
  v_id uuid;
begin
  if public.current_owner() is null then
    raise exception 'Not authenticated';
  end if;
  if v_name = '' then
    out_id := null;
    out_created := false;
    return next;
    return;
  end if;
  if not exists (
    select 1 from public.classes
    where id = p_class_id and subject_id = p_subject_id and user_id = public.current_owner()
  ) then
    raise exception 'Class not found';
  end if;

  select id into v_id
  from public.topics
  where subject_id = p_subject_id
    and user_id = public.current_owner()
    and archived_at is null
    and lower(trim(name)) = lower(v_name)
  limit 1;

  if v_id is null then
    insert into public.topics (user_id, subject_id, name, sort_order)
    values (
      public.current_owner(),
      p_subject_id,
      v_name,
      coalesce((select max(sort_order) + 1 from public.topics where subject_id = p_subject_id), 0)
    )
    returning id into v_id;
    out_created := true;
  else
    out_created := false;
  end if;

  insert into public.class_topics (class_id, topic_id, user_id)
  values (p_class_id, v_id, public.current_owner())
  on conflict do nothing;

  out_id := v_id;
  return next;
end;
$fn$;

create or replace function public.match_source_file(p_class_id uuid, p_file_name text)
returns uuid
language sql
stable
set search_path = public
as $fn$
  select sf.id
  from public.source_files sf
  where sf.user_id = public.current_owner()
    and char_length(trim(coalesce(p_file_name, ''))) > 0
    and lower(sf.file_name) = lower(trim(p_file_name))
  order by exists (
    select 1 from public.class_sources cs
    where cs.source_file_id = sf.id and cs.class_id = p_class_id
  ) desc, sf.created_at desc
  limit 1;
$fn$;

create or replace function public.import_study_pack(
  p_class_id uuid,
  p_mode text,
  p_skip_duplicates boolean,
  p_pack jsonb
) returns jsonb
language plpgsql
set search_path = public
as $fn$
declare
  v_user uuid := public.current_owner();
  v_subject uuid;
  v_facts_inserted integer := 0;
  v_facts_skipped integer := 0;
  v_tricks_inserted integer := 0;
  v_tricks_skipped integer := 0;
  v_mcqs_inserted integer := 0;
  v_mcqs_skipped integer := 0;
  v_topics_created integer := 0;
  v_fact jsonb;
  v_trick jsonb;
  v_mcq jsonb;
  v_topic_name text;
  v_topic_id uuid;
  v_created boolean;
  v_fact_id uuid;
  v_trick_id uuid;
  v_mcq_id uuid;
  v_title text;
  v_quick text;
  v_sheet text;
  v_linked text;
begin
  if v_user is null then
    raise exception 'Not authenticated';
  end if;
  if p_mode not in ('merge', 'replace') then
    raise exception 'Import stopped: choose merge or replace';
  end if;

  select subject_id into v_subject
  from public.classes
  where id = p_class_id and user_id = v_user and archived_at is null;
  if v_subject is null then
    raise exception 'Class not found';
  end if;

  if p_mode = 'replace' then
    delete from public.mcq_questions where class_id = p_class_id and user_id = v_user;
    delete from public.memory_tricks where class_id = p_class_id and user_id = v_user;
    delete from public.facts where class_id = p_class_id and user_id = v_user;
  end if;

  v_quick := coalesce(p_pack #>> '{notes,quickConceptNotes}', '');
  v_sheet := coalesce(p_pack #>> '{notes,oneMinuteRevision}', '');
  insert into public.study_notes (user_id, class_id, quick_concept_notes, one_minute_revision)
  values (v_user, p_class_id, v_quick, v_sheet)
  on conflict (class_id) do update set
    quick_concept_notes = case
      when p_mode = 'replace' then excluded.quick_concept_notes
      when excluded.quick_concept_notes = '' then study_notes.quick_concept_notes
      when study_notes.quick_concept_notes = '' then excluded.quick_concept_notes
      else study_notes.quick_concept_notes || E'\n\n---\n\n' || excluded.quick_concept_notes
    end,
    one_minute_revision = case
      when p_mode = 'replace' then excluded.one_minute_revision
      when excluded.one_minute_revision = '' then study_notes.one_minute_revision
      when study_notes.one_minute_revision = '' then excluded.one_minute_revision
      else study_notes.one_minute_revision || E'\n\n---\n\n' || excluded.one_minute_revision
    end;

  for v_topic_name in
    select jsonb_array_elements_text(coalesce(p_pack -> 'topics', '[]'::jsonb))
  loop
    select result.out_id, result.out_created
      into v_topic_id, v_created
    from public.ensure_topic(v_subject, p_class_id, v_topic_name) as result;
    if v_created then
      v_topics_created := v_topics_created + 1;
    end if;
  end loop;

  for v_fact in
    select value from jsonb_array_elements(coalesce(p_pack -> 'facts', '[]'::jsonb))
  loop
    v_title := trim(coalesce(v_fact ->> 'title', ''));
    if v_title = '' then
      raise exception 'Import stopped: a fact is missing a title';
    end if;
    if coalesce(v_fact ->> 'importance', 'medium') not in ('high', 'medium', 'low') then
      raise exception 'Import stopped: invalid importance on fact %', left(v_title, 80);
    end if;
    if coalesce(v_fact ->> 'confidence', 'not_rated') not in ('easy', 'moderate', 'difficult', 'not_rated') then
      raise exception 'Import stopped: invalid confidence on fact %', left(v_title, 80);
    end if;
    if p_mode = 'merge' and p_skip_duplicates and exists (
      select 1 from public.facts
      where class_id = p_class_id
        and lower(trim(title)) = lower(v_title)
        and lower(trim(value)) = lower(trim(coalesce(v_fact ->> 'value', '')))
    ) then
      v_facts_skipped := v_facts_skipped + 1;
      continue;
    end if;

    select result.out_id into v_topic_id
    from public.ensure_topic(v_subject, p_class_id, coalesce(v_fact ->> 'topic', '')) as result;

    insert into public.facts (
      user_id, class_id, subject_id, topic_id, title, value, category, year,
      importance, confidence, memory_trick, source_file_id, source_file_name,
      page_start, page_end
    ) values (
      v_user,
      p_class_id,
      v_subject,
      v_topic_id,
      v_title,
      coalesce(v_fact ->> 'value', ''),
      coalesce(nullif(trim(coalesce(v_fact ->> 'category', '')), ''), 'Other'),
      nullif(v_fact ->> 'year', '')::integer,
      coalesce(v_fact ->> 'importance', 'medium'),
      coalesce(v_fact ->> 'confidence', 'not_rated'),
      coalesce(v_fact ->> 'memoryTrick', ''),
      public.match_source_file(p_class_id, coalesce(v_fact ->> 'sourceFileName', '')),
      coalesce(v_fact ->> 'sourceFileName', ''),
      nullif(v_fact ->> 'pageStart', '')::integer,
      nullif(v_fact ->> 'pageEnd', '')::integer
    );
    v_facts_inserted := v_facts_inserted + 1;
  end loop;

  for v_trick in
    select value from jsonb_array_elements(coalesce(p_pack -> 'memoryTricks', '[]'::jsonb))
  loop
    v_title := trim(coalesce(v_trick ->> 'title', ''));
    if v_title = '' then
      raise exception 'Import stopped: a memory trick is missing a title';
    end if;
    if p_mode = 'merge' and p_skip_duplicates and exists (
      select 1 from public.memory_tricks
      where class_id = p_class_id and lower(trim(title)) = lower(v_title)
    ) then
      v_tricks_skipped := v_tricks_skipped + 1;
      continue;
    end if;

    select result.out_id into v_topic_id
    from public.ensure_topic(v_subject, p_class_id, coalesce(v_trick ->> 'topic', '')) as result;

    insert into public.memory_tricks (
      user_id, class_id, subject_id, topic_id, title, trick_type, mnemonic,
      explanation, importance, source_file_id, source_file_name, page_start, page_end
    ) values (
      v_user,
      p_class_id,
      v_subject,
      v_topic_id,
      v_title,
      coalesce(nullif(trim(coalesce(v_trick ->> 'trickType', '')), ''), 'other'),
      coalesce(v_trick ->> 'mnemonic', ''),
      coalesce(v_trick ->> 'explanation', ''),
      coalesce(v_trick ->> 'importance', 'medium'),
      public.match_source_file(p_class_id, coalesce(v_trick ->> 'sourceFileName', '')),
      coalesce(v_trick ->> 'sourceFileName', ''),
      nullif(v_trick ->> 'pageStart', '')::integer,
      nullif(v_trick ->> 'pageEnd', '')::integer
    )
    returning id into v_trick_id;
    v_tricks_inserted := v_tricks_inserted + 1;

    for v_linked in
      select jsonb_array_elements_text(coalesce(v_trick -> 'factTitles', '[]'::jsonb))
    loop
      insert into public.memory_trick_facts (trick_id, fact_id, user_id)
      select v_trick_id, f.id, v_user
      from public.facts f
      where f.class_id = p_class_id and lower(trim(f.title)) = lower(trim(v_linked))
      on conflict do nothing;
    end loop;
  end loop;

  for v_mcq in
    select value from jsonb_array_elements(coalesce(p_pack -> 'mcqs', '[]'::jsonb))
  loop
    v_title := trim(coalesce(v_mcq ->> 'question', ''));
    if v_title = '' then
      raise exception 'Import stopped: an MCQ is missing its question';
    end if;
    if jsonb_array_length(coalesce(v_mcq -> 'options', '[]'::jsonb)) <> 4
      or coalesce(v_mcq ->> 'correctOption', '') not in ('A', 'B', 'C', 'D') then
      raise exception 'Import stopped: an MCQ needs four options and a correct option';
    end if;
    if p_mode = 'merge' and p_skip_duplicates and exists (
      select 1 from public.mcq_questions
      where class_id = p_class_id and lower(trim(question)) = lower(v_title)
    ) then
      v_mcqs_skipped := v_mcqs_skipped + 1;
      continue;
    end if;

    select result.out_id into v_topic_id
    from public.ensure_topic(v_subject, p_class_id, coalesce(v_mcq ->> 'topic', '')) as result;

    insert into public.mcq_questions (
      user_id, class_id, subject_id, topic_id, question, correct_option, explanation,
      difficulty, tags, source_file_id, source_file_name, page_start, page_end
    ) values (
      v_user,
      p_class_id,
      v_subject,
      v_topic_id,
      v_title,
      v_mcq ->> 'correctOption',
      coalesce(v_mcq ->> 'explanation', ''),
      coalesce(v_mcq ->> 'difficulty', 'medium'),
      coalesce((
        select array_agg(value)
        from jsonb_array_elements_text(coalesce(v_mcq -> 'tags', '[]'::jsonb))
      ), '{}'::text[]),
      public.match_source_file(p_class_id, coalesce(v_mcq ->> 'sourceFileName', '')),
      coalesce(v_mcq ->> 'sourceFileName', ''),
      nullif(v_mcq ->> 'pageStart', '')::integer,
      nullif(v_mcq ->> 'pageEnd', '')::integer
    )
    returning id into v_mcq_id;

    insert into public.mcq_options (user_id, question_id, option_key, option_text)
    select v_user, v_mcq_id, opt ->> 'key', opt ->> 'text'
    from jsonb_array_elements(v_mcq -> 'options') opt;
    v_mcqs_inserted := v_mcqs_inserted + 1;
  end loop;

  if not exists (select 1 from public.facts where class_id = p_class_id)
    and not exists (select 1 from public.mcq_questions where class_id = p_class_id)
    and not exists (select 1 from public.memory_tricks where class_id = p_class_id)
    and not exists (
      select 1 from public.study_notes
      where class_id = p_class_id
        and (char_length(trim(quick_concept_notes)) > 0 or char_length(trim(one_minute_revision)) > 0)
    ) then
    update public.classes
      set status = 'not_started'
      where id = p_class_id and status = 'study_pack_ready';
  else
    update public.classes
      set status = 'study_pack_ready'
      where id = p_class_id and status in ('not_started', 'in_progress');
  end if;

  return jsonb_build_object(
    'factsInserted', v_facts_inserted,
    'factsSkipped', v_facts_skipped,
    'tricksInserted', v_tricks_inserted,
    'tricksSkipped', v_tricks_skipped,
    'mcqsInserted', v_mcqs_inserted,
    'mcqsSkipped', v_mcqs_skipped,
    'topicsCreated', v_topics_created
  );
end;
$fn$;

create or replace function public.record_revision(
  p_class_id uuid,
  p_recall text,
  p_interval_days integer,
  p_next_due timestamptz,
  p_notes text
) returns uuid
language plpgsql
set search_path = public
as $fn$
declare
  v_user uuid := public.current_owner();
  v_item uuid;
  v_subject uuid;
begin
  if v_user is null then
    raise exception 'Not authenticated';
  end if;
  if p_recall not in ('difficult', 'moderate', 'easy') then
    raise exception 'Choose a recall rating';
  end if;
  if p_interval_days < 1 or p_interval_days > 365 then
    raise exception 'Import stopped: revision interval must be between 1 and 365 days';
  end if;

  select subject_id into v_subject
  from public.classes
  where id = p_class_id and user_id = v_user and archived_at is null;
  if v_subject is null then
    raise exception 'Class not found';
  end if;

  insert into public.revision_items (
    user_id, subject_id, class_id, topic_id, first_studied_at, last_revised_at,
    next_due_at, session_count, latest_recall
  ) values (
    v_user, v_subject, p_class_id, null, now(), now(), p_next_due, 1, p_recall
  )
  on conflict (class_id) where class_id is not null and topic_id is null
  do update set
    first_studied_at = coalesce(revision_items.first_studied_at, now()),
    last_revised_at = now(),
    next_due_at = excluded.next_due_at,
    session_count = revision_items.session_count + 1,
    latest_recall = excluded.latest_recall
  returning id into v_item;

  insert into public.revision_sessions (
    user_id, revision_item_id, reviewed_at, recall_rating, interval_days, notes
  ) values (
    v_user, v_item, now(), p_recall, p_interval_days, coalesce(p_notes, '')
  );

  update public.classes
  set
    last_studied_at = now(),
    status = case
      when status = 'completed' then 'completed'
      when status in ('not_started', 'study_pack_ready') then 'in_progress'
      else status
    end
  where id = p_class_id and user_id = v_user;

  return v_item;
end;
$fn$;

-- Full backup restore. Merge inserts new ids and leaves existing rows.
-- Replace deletes this account's study rows, then inserts the file.
-- Storage objects are not deleted. Columns added later are restored when the
-- backup contains them, because rows are loaded with jsonb_populate_recordset.
create or replace function public.assert_owned_ids(p_table text, p_rows jsonb)
returns void
language plpgsql
set search_path = public
as $fn$
declare
  v_count integer;
begin
  if p_table not in (
    'subjects', 'topics', 'classes', 'source_files', 'study_notes', 'facts',
    'memory_tricks', 'mcq_questions', 'mcq_options', 'revision_items',
    'revision_sessions', 'quiz_sessions', 'quiz_attempts'
  ) then
    raise exception 'Backup stopped: unsupported backup table';
  end if;
  execute format(
    'select count(*) from public.%I t
     where t.id in (
       select (value ->> ''id'')::uuid
       from jsonb_array_elements($1) value
       where nullif(value ->> ''id'', '''') is not null
     )
     and t.user_id <> public.current_owner()',
    p_table
  )
  into v_count
  using coalesce(p_rows, '[]'::jsonb);
  if v_count > 0 then
    raise exception 'Backup contains records that belong to another account';
  end if;
end;
$fn$;

create or replace function public.insert_backup_rows(p_table text, p_rows jsonb)
returns void
language plpgsql
set search_path = public
as $fn$
declare
  v_rows jsonb;
begin
  if public.current_owner() is null then
    raise exception 'Not authenticated';
  end if;
  if p_table not in (
    'subjects', 'topics', 'classes', 'source_files', 'study_notes', 'facts',
    'memory_tricks', 'mcq_questions', 'mcq_options', 'revision_items',
    'revision_sessions', 'quiz_sessions', 'quiz_attempts'
  ) then
    raise exception 'Backup stopped: unsupported backup table';
  end if;

  select coalesce(
    jsonb_agg(item || jsonb_build_object('user_id', to_jsonb(public.current_owner()))),
    '[]'::jsonb
  )
  into v_rows
  from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) item;

  execute format(
    'insert into public.%1$I select * from jsonb_populate_recordset(null::public.%1$I, $1) on conflict (id) do nothing',
    p_table
  )
  using v_rows;
end;
$fn$;

create or replace function public.restore_backup(p_mode text, p_backup jsonb)
returns jsonb
language plpgsql
set search_path = public
as $fn$
declare
  v_user uuid := public.current_owner();
begin
  if v_user is null then
    raise exception 'Not authenticated';
  end if;
  if p_mode not in ('merge', 'replace') then
    raise exception 'Backup stopped: choose merge or replace';
  end if;
  if coalesce(p_backup ->> 'schemaVersion', '') <> '1.0'
    or coalesce(p_backup ->> 'exportType', '') <> 'full-backup' then
    raise exception 'Backup stopped: this file is not an IDO Study Hub 1.0 full backup';
  end if;

  perform public.assert_owned_ids('subjects', p_backup -> 'subjects');
  perform public.assert_owned_ids('topics', p_backup -> 'topics');
  perform public.assert_owned_ids('classes', p_backup -> 'classes');
  perform public.assert_owned_ids('source_files', p_backup -> 'source_files');
  perform public.assert_owned_ids('study_notes', p_backup -> 'study_notes');
  perform public.assert_owned_ids('facts', p_backup -> 'facts');
  perform public.assert_owned_ids('memory_tricks', p_backup -> 'memory_tricks');
  perform public.assert_owned_ids('mcq_questions', p_backup -> 'mcq_questions');
  perform public.assert_owned_ids('mcq_options', p_backup -> 'mcq_options');
  perform public.assert_owned_ids('revision_items', p_backup -> 'revision_items');
  perform public.assert_owned_ids('revision_sessions', p_backup -> 'revision_sessions');
  perform public.assert_owned_ids('quiz_sessions', p_backup -> 'quiz_sessions');
  perform public.assert_owned_ids('quiz_attempts', p_backup -> 'quiz_attempts');

  if p_mode = 'replace' then
    delete from public.quiz_attempts where user_id = v_user;
    delete from public.quiz_sessions where user_id = v_user;
    delete from public.revision_sessions where user_id = v_user;
    delete from public.revision_items where user_id = v_user;
    delete from public.memory_trick_facts where user_id = v_user;
    delete from public.mcq_options where user_id = v_user;
    delete from public.memory_tricks where user_id = v_user;
    delete from public.mcq_questions where user_id = v_user;
    delete from public.facts where user_id = v_user;
    delete from public.study_notes where user_id = v_user;
    delete from public.class_sources where user_id = v_user;
    delete from public.class_topics where user_id = v_user;
    delete from public.classes where user_id = v_user;
    delete from public.topics where user_id = v_user;
    delete from public.subjects where user_id = v_user;
    delete from public.source_files where user_id = v_user;
  end if;

  perform public.insert_backup_rows('subjects', p_backup -> 'subjects');
  perform public.insert_backup_rows('topics', p_backup -> 'topics');
  perform public.insert_backup_rows('classes', p_backup -> 'classes');
  perform public.insert_backup_rows('source_files', p_backup -> 'source_files');

  insert into public.class_topics (class_id, topic_id, user_id)
  select (item ->> 'class_id')::uuid, (item ->> 'topic_id')::uuid, v_user
  from jsonb_array_elements(coalesce(p_backup -> 'class_topics', '[]'::jsonb)) item
  on conflict (class_id, topic_id) do nothing;

  insert into public.class_sources (class_id, source_file_id, user_id, note)
  select (item ->> 'class_id')::uuid, (item ->> 'source_file_id')::uuid, v_user, coalesce(item ->> 'note', '')
  from jsonb_array_elements(coalesce(p_backup -> 'class_sources', '[]'::jsonb)) item
  on conflict (class_id, source_file_id) do update set note = excluded.note;

  perform public.insert_backup_rows('study_notes', p_backup -> 'study_notes');
  perform public.insert_backup_rows('facts', p_backup -> 'facts');
  perform public.insert_backup_rows('memory_tricks', p_backup -> 'memory_tricks');

  insert into public.memory_trick_facts (trick_id, fact_id, user_id)
  select (item ->> 'trick_id')::uuid, (item ->> 'fact_id')::uuid, v_user
  from jsonb_array_elements(coalesce(p_backup -> 'memory_trick_facts', '[]'::jsonb)) item
  on conflict (trick_id, fact_id) do nothing;

  perform public.insert_backup_rows('mcq_questions', p_backup -> 'mcq_questions');
  perform public.insert_backup_rows('mcq_options', p_backup -> 'mcq_options');
  perform public.insert_backup_rows('revision_items', p_backup -> 'revision_items');
  perform public.insert_backup_rows('revision_sessions', p_backup -> 'revision_sessions');
  perform public.insert_backup_rows('quiz_sessions', p_backup -> 'quiz_sessions');
  perform public.insert_backup_rows('quiz_attempts', p_backup -> 'quiz_attempts');

  insert into public.user_settings (user_id, subjects_seeded, revision_schedule, exam_scoring)
  values (
    v_user,
    true,
    coalesce(
      p_backup #> '{settings,revision_schedule}',
      '{"difficultDays":1,"moderateDays":3,"easyGrowth":[7,15,30],"lowAccuracyPercent":60,"highAccuracyPercent":85,"repeatedMissThreshold":2}'::jsonb
    ),
    coalesce(
      p_backup #> '{settings,exam_scoring}',
      '{"correct":1,"incorrect":-0.25,"unanswered":0}'::jsonb
    )
  )
  on conflict (user_id) do update set
    subjects_seeded = true,
    revision_schedule = excluded.revision_schedule,
    exam_scoring = excluded.exam_scoring;

  return jsonb_build_object('restored', true, 'mode', p_mode);
end;
$fn$;

revoke all on all tables in schema public from anon;
grant select, insert, update, delete on
  public.subjects, public.topics, public.classes, public.class_topics,
  public.source_files, public.class_sources, public.study_notes, public.facts,
  public.memory_tricks, public.memory_trick_facts, public.mcq_questions,
  public.mcq_options, public.revision_items, public.revision_sessions,
  public.quiz_sessions, public.quiz_attempts, public.user_settings
to anon, authenticated;
grant select on public.class_study_counts to anon, authenticated;

revoke all on function public.set_updated_at() from public, anon;
revoke all on function public.assign_user_id() from public, anon;
revoke all on function public.owner_of(text, uuid) from public, anon;
revoke all on function public.assert_parent_owner() from public, anon;
revoke all on function public.assign_subject_id() from public, anon;
revoke all on function public.class_topics_same_subject() from public, anon;
grant execute on function public.current_owner() to anon, authenticated;
grant execute on function public.set_updated_at() to anon, authenticated;
grant execute on function public.assign_user_id() to anon, authenticated;
grant execute on function public.owner_of(text, uuid) to anon, authenticated;
grant execute on function public.assert_parent_owner() to anon, authenticated;
grant execute on function public.assign_subject_id() to anon, authenticated;
grant execute on function public.class_topics_same_subject() to anon, authenticated;

revoke all on function public.ensure_topic(uuid, uuid, text) from public, anon;
revoke all on function public.match_source_file(uuid, text) from public, anon;
revoke all on function public.import_study_pack(uuid, text, boolean, jsonb) from public, anon;
revoke all on function public.record_revision(uuid, text, integer, timestamptz, text) from public, anon;
revoke all on function public.assert_owned_ids(text, jsonb) from public, anon;
revoke all on function public.insert_backup_rows(text, jsonb) from public, anon;
revoke all on function public.restore_backup(text, jsonb) from public, anon;
grant execute on function public.ensure_topic(uuid, uuid, text) to anon, authenticated;
grant execute on function public.match_source_file(uuid, text) to anon, authenticated;
grant execute on function public.import_study_pack(uuid, text, boolean, jsonb) to anon, authenticated;
grant execute on function public.record_revision(uuid, text, integer, timestamptz, text) to anon, authenticated;
grant execute on function public.assert_owned_ids(text, jsonb) to anon, authenticated;
grant execute on function public.insert_backup_rows(text, jsonb) to anon, authenticated;
grant execute on function public.restore_backup(text, jsonb) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Private file bucket. Paths are {user id}/{file id}/{filename}.
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'ido-study-files',
  'ido-study-files',
  false,
  52428800,
  array[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'text/plain',
    'text/markdown'
  ]
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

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
