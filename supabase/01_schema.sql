-- Prostuti — full schema (content + personal data)
-- Paste this whole file into Supabase → SQL Editor → Run. Safe to re-run.
--
-- Content tables are read-only for signed-in users; only the loader (service role) writes them.

-- ---------------------------------------------------------------- content
create table if not exists public.exams (
  id text primary key,
  exam text not null,
  name text not null,
  name_bn text,
  description text,
  pattern_id text,
  years int[] not null default '{}',
  question_count int not null default 0,
  position int not null default 0
);

create table if not exists public.subjects (
  id text primary key,
  name text not null,
  name_bn text,
  topic_count int not null default 0,
  position int not null default 0
);

create table if not exists public.exam_patterns (
  id text primary key,
  name text not null,
  question_count int not null,
  duration_minutes int not null,
  marks_per_question numeric not null default 1,
  negative_mark_per_wrong numeric not null default 0,
  total_marks numeric,
  pass_percent numeric,
  note text not null default '',
  source text not null default ''
);

create table if not exists public.exam_sets (
  id text primary key,
  track_id text not null references public.exams (id) on delete cascade,
  title text not null,
  year int,
  question_count int not null default 0
);

create table if not exists public.questions (
  id text primary key,
  exam text not null,
  track_id text not null references public.exams (id) on delete cascade,
  exam_set text not null,
  exam_number int,
  year int,
  subject text not null references public.subjects (id) on delete restrict,
  topic text,
  question text not null default '',
  options text[] not null,
  answer int check (answer is null or (answer >= 0 and answer <= 3)),
  answer_letter text,
  explanation text not null default '',
  images text[] not null default '{}',
  explanation_images text[] not null default '{}',
  difficulty text,
  flags text[] not null default '{}',
  duplicate_of text,
  source jsonb not null default '{}'::jsonb,
  constraint questions_four_options check (array_length(options, 1) = 4)
);

create index if not exists questions_track_subject_idx on public.questions (track_id, subject);
create index if not exists questions_exam_set_idx on public.questions (exam_set);
create index if not exists questions_year_idx on public.questions (year);
create index if not exists questions_subject_idx on public.questions (subject);
create index if not exists questions_flags_idx on public.questions using gin (flags);
create index if not exists questions_search_idx on public.questions
  using gin (to_tsvector('simple', coalesce(question, '') || ' ' || coalesce(explanation, '')));
-- Bangla substring search (tsvector does not tokenize Bengali well).
create extension if not exists pg_trgm;
create index if not exists questions_trgm_idx on public.questions using gin (question gin_trgm_ops);

create table if not exists public.syllabus_chapters (
  id text primary key,
  track_id text not null,
  subject_id text not null,
  name text not null,
  position int not null default 0
);

create table if not exists public.syllabus_topics (
  id text primary key,
  chapter_id text not null references public.syllabus_chapters (id) on delete cascade,
  track_id text not null,
  subject_id text not null,
  name text not null,
  position int not null default 0
);

create index if not exists syllabus_chapters_track_idx on public.syllabus_chapters (track_id, subject_id);
create index if not exists syllabus_topics_chapter_idx on public.syllabus_topics (chapter_id);

-- ---------------------------------------------------------------- personal
create table if not exists public.progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  question_id text not null,
  attempts integer not null default 0,
  correct integer not null default 0,
  incorrect integer not null default 0,
  last_result text,
  last_seen_at timestamptz,
  first_seen_at timestamptz,
  review_count integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, question_id)
);

create table if not exists public.bookmarks (
  user_id uuid not null references auth.users (id) on delete cascade,
  question_id text not null,
  note text not null default '',
  created_at timestamptz not null default now(),
  primary key (user_id, question_id)
);

create table if not exists public.topic_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  track_id text not null,
  subject_id text not null,
  topic_id text not null,
  status text not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table if not exists public.topic_notes (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  content text not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table if not exists public.attempts (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  payload jsonb not null,
  started_at timestamptz not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table if not exists public.settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- RLS
alter table public.exams enable row level security;
alter table public.subjects enable row level security;
alter table public.exam_patterns enable row level security;
alter table public.exam_sets enable row level security;
alter table public.questions enable row level security;
alter table public.syllabus_chapters enable row level security;
alter table public.syllabus_topics enable row level security;

alter table public.progress enable row level security;
alter table public.bookmarks enable row level security;
alter table public.topic_progress enable row level security;
alter table public.topic_notes enable row level security;
alter table public.attempts enable row level security;
alter table public.settings enable row level security;

drop policy if exists "read content" on public.exams;
create policy "read content" on public.exams for select to authenticated using (true);
drop policy if exists "read content" on public.subjects;
create policy "read content" on public.subjects for select to authenticated using (true);
drop policy if exists "read content" on public.exam_patterns;
create policy "read content" on public.exam_patterns for select to authenticated using (true);
drop policy if exists "read content" on public.exam_sets;
create policy "read content" on public.exam_sets for select to authenticated using (true);
drop policy if exists "read content" on public.questions;
create policy "read content" on public.questions for select to authenticated using (true);
drop policy if exists "read content" on public.syllabus_chapters;
create policy "read content" on public.syllabus_chapters for select to authenticated using (true);
drop policy if exists "read content" on public.syllabus_topics;
create policy "read content" on public.syllabus_topics for select to authenticated using (true);

drop policy if exists "own rows" on public.progress;
create policy "own rows" on public.progress for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "own rows" on public.bookmarks;
create policy "own rows" on public.bookmarks for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "own rows" on public.topic_progress;
create policy "own rows" on public.topic_progress for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "own rows" on public.topic_notes;
create policy "own rows" on public.topic_notes for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "own rows" on public.attempts;
create policy "own rows" on public.attempts for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "own rows" on public.settings;
create policy "own rows" on public.settings for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

grant select on public.exams, public.subjects, public.exam_patterns, public.exam_sets,
  public.questions, public.syllabus_chapters, public.syllabus_topics to authenticated;
grant select, insert, update, delete on public.progress, public.bookmarks, public.topic_progress,
  public.topic_notes, public.attempts, public.settings to authenticated;

-- ---------------------------------------------------------------- RPCs
-- Recompute denormalised counters after an import.
create or replace function public.refresh_counts()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.exams e
     set question_count = coalesce((select count(*) from public.questions q where q.track_id = e.id), 0);

  update public.exam_sets s
     set question_count = coalesce((select count(*) from public.questions q where q.track_id = s.track_id and q.exam_set = s.title), 0);

  update public.subjects s
     set topic_count = coalesce((select count(*) from public.syllabus_topics t where t.subject_id = s.id), 0);
end;
$$;

-- Everything the app needs to boot, in one round-trip.
create or replace function public.get_manifest()
returns jsonb
language sql
security definer
set search_path = public
stable
as $$
  with flag_counts as (
    select f as flag, count(*) as n
      from public.questions q, unnest(q.flags) as f
     group by f
  ),
  dupes as (
    select count(*) filter (where duplicate_of is not null) as questions,
           count(distinct duplicate_of) as groups
      from public.questions
  )
  select jsonb_build_object(
    'version', '2.0.0-db',
    'generatedAt', now(),
    'counts', jsonb_build_object(
      'total', (select count(*) from public.questions),
      'bcs', (select count(*) from public.questions where exam = 'BCS'),
      'ntrca', (select count(*) from public.questions where exam = 'NTRCA')
    ),
    'tracks', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id, 'exam', e.exam, 'name', e.name, 'nameBn', coalesce(e.name_bn, ''),
        'description', coalesce(e.description, ''), 'patternId', coalesce(e.pattern_id, ''),
        'subjects', coalesce((
          select jsonb_agg(distinct q.subject)
            from public.questions q where q.track_id = e.id
        ), '[]'::jsonb),
        'years', to_jsonb(e.years), 'questionCount', e.question_count
      ) order by e.position)
      from public.exams e
    ), '[]'::jsonb),
    'subjects', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'name', s.name, 'nameBn', s.name_bn, 'topics', s.topic_count,
        'counts', coalesce((
          select jsonb_object_agg(c.track_id, c.n)
            from (select track_id, count(*) n from public.questions q2
                   where q2.subject = s.id group by track_id) c
        ), '{}'::jsonb)
      ) order by s.position)
      from public.subjects s
    ), '[]'::jsonb),
    'flags', jsonb_build_object(
      'total', (select count(*) from public.questions where cardinality(flags) > 0),
      'byFlag', coalesce((select jsonb_object_agg(flag, n) from flag_counts), '{}'::jsonb)
    ),
    'duplicates', jsonb_build_object(
      'groups', coalesce((select groups from dupes), 0),
      'questions', coalesce((select questions from dupes), 0)
    ),
    'sources', coalesce((
      select jsonb_agg(distinct source) from public.questions
    ), '[]'::jsonb)
  );
$$;

create or replace function public.get_patterns()
returns jsonb
language sql
security definer
set search_path = public
stable
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id, 'name', name, 'questionCount', question_count,
    'durationMinutes', duration_minutes, 'marksPerQuestion', marks_per_question,
    'negativeMarkPerWrong', negative_mark_per_wrong, 'totalMarks', total_marks,
    'passPercent', pass_percent, 'note', note, 'source', source
  ) order by id), '[]'::jsonb)
  from public.exam_patterns;
$$;

create or replace function public.get_syllabus(p_track text)
returns jsonb
language sql
security definer
set search_path = public
stable
as $$
  select jsonb_build_object(
    'trackId', p_track,
    'title', 'Syllabus',
    'source', '',
    'note', '',
    'subjects', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'name', s.name, 'nameBn', s.name_bn,
        'chapters', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', c.id, 'name', c.name, 'nameBn', null,
            'topics', coalesce((
              select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'nameBn', null)
                               order by t.position)
                from public.syllabus_topics t where t.chapter_id = c.id
            ), '[]'::jsonb)
          ) order by c.position)
          from public.syllabus_chapters c
          where c.track_id = p_track and c.subject_id = s.id
        ), '[]'::jsonb)
      ) order by s.position)
      from public.subjects s
      where exists (select 1 from public.syllabus_chapters c2
                     where c2.track_id = p_track and c2.subject_id = s.id)
    ), '[]'::jsonb)
  );
$$;

create or replace function public.get_track_questions(p_track text)
returns jsonb
language sql
security definer
set search_path = public
stable
as $$
  select coalesce(jsonb_agg(to_jsonb(q) order by q.exam_number nulls last, q.id), '[]'::jsonb)
    from public.questions q
   where q.track_id = p_track;
$$;

-- Compact per-question index for analytics (no question text).
create or replace function public.get_inventory()
returns jsonb
language sql
security definer
set search_path = public
stable
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', q.id, 'track', q.track_id, 'subject', q.subject, 'examSet', q.exam_set,
    'year', q.year, 'topic', q.topic, 'flags', q.flags
  )), '[]'::jsonb)
  from public.questions q;
$$;
