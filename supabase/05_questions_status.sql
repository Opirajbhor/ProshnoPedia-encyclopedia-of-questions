-- ---------------------------------------------------------------------------
-- 05_questions_status.sql — draft vs published questions
--
-- Run once in the Supabase SQL editor, after 01–04.
-- Until it runs the app treats every question as published (nothing breaks);
-- the draft toggle simply has no column to store itself in.
--
-- A draft is written by the admin panel for review: it must not appear in
-- practice, exams, analytics, or any count.
-- ---------------------------------------------------------------------------

alter table public.questions
  add column if not exists status text not null default 'published';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'questions_status_check'
  ) then
    alter table public.questions
      add constraint questions_status_check check (status in ('draft', 'published'));
  end if;
end $$;

create index if not exists questions_status_idx on public.questions (status);
create index if not exists questions_track_status_idx on public.questions (track_id, status);

-- Counters: drafts are not part of the question bank.
create or replace function public.refresh_counts()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.exams e
     set question_count = coalesce((
       select count(*) from public.questions q
        where q.track_id = e.id and q.status = 'published'
     ), 0);

  update public.exam_sets s
     set question_count = coalesce((
       select count(*) from public.questions q
        where q.track_id = s.track_id and q.exam_set = s.title and q.status = 'published'
     ), 0);

  update public.subjects s
     set topic_count = coalesce((select count(*) from public.syllabus_topics t where t.subject_id = s.id), 0);
end;
$$;

-- Question pools (practice + exams) and the compact analytics index.
create or replace function public.get_track_questions(p_track text)
returns jsonb
language sql
security definer
set search_path = public
stable
as $$
  select coalesce(jsonb_agg(to_jsonb(q) order by q.exam_number nulls last, q.id), '[]'::jsonb)
    from public.questions q
   where q.track_id = p_track
     and q.status = 'published';
$$;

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
  from public.questions q
  where q.status = 'published';
$$;

-- Manifest: every count and flag tally ignores drafts.
create or replace function public.get_manifest()
returns jsonb
language sql
security definer
set search_path = public
stable
as $$
  with published as (
    select * from public.questions where status = 'published'
  ),
  flag_counts as (
    select f as flag, count(*) as n
      from published q, unnest(q.flags) as f
     group by f
  ),
  dupes as (
    select count(*) filter (where duplicate_of is not null) as questions,
           count(distinct duplicate_of) as groups
      from published
  )
  select jsonb_build_object(
    'version', '2.1.0-db',
    'generatedAt', now(),
    'counts', jsonb_build_object(
      'total', (select count(*) from published),
      'bcs', (select count(*) from published where exam = 'BCS'),
      'ntrca', (select count(*) from published where exam = 'NTRCA')
    ),
    'tracks', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id, 'exam', e.exam, 'name', e.name, 'nameBn', coalesce(e.name_bn, ''),
        'description', coalesce(e.description, ''), 'patternId', coalesce(e.pattern_id, ''),
        'subjects', coalesce((
          select jsonb_agg(distinct q.subject)
            from published q where q.track_id = e.id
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
            from (select track_id, count(*) n from published q2
                   where q2.subject = s.id group by track_id) c
        ), '{}'::jsonb)
      ) order by s.position)
      from public.subjects s
    ), '[]'::jsonb),
    'flags', jsonb_build_object(
      'total', (select count(*) from published where cardinality(flags) > 0),
      'byFlag', coalesce((select jsonb_object_agg(flag, n) from flag_counts), '{}'::jsonb)
    ),
    'duplicates', jsonb_build_object(
      'groups', coalesce((select groups from dupes), 0),
      'questions', coalesce((select questions from dupes), 0)
    ),
    'sources', coalesce((select jsonb_agg(distinct source) from published), '[]'::jsonb)
  );
$$;

select count(*) as drafts_so_far from public.questions where status = 'draft';
