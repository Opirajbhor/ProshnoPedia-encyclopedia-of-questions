-- ---------------------------------------------------------------------------
-- 06_fix_ordinals.sql — repair wrong ordinal suffixes in paper titles
--
-- Run once in the Supabase SQL editor. Idempotent: safe to run again any time.
--
-- Why fix the stored data and not only the UI: the imported datasets hand-typed
-- the leading ordinal of every paper title and several are wrong in the source —
--   11st BCS / 12nd BCS / 13rd BCS                  (should be 11th, 12th, 13th)
--   102th / 132th / 142th / 182th NTRCA — School-2   (should be 102nd, 132nd, …)
-- A wrong value is wrong everywhere it is written too: exports, filters, links,
-- saved attempt configs, counts. So repair the rows as well as the read path.
--
-- Both tables go through the SAME function, so exam_sets.title and
-- questions.exam_set can never drift apart again.
--
-- Note: in this dataset no paper exists as both the wrong and the right form
-- (there is no separate "11th BCS" beside "11st BCS"), so the updates cannot
-- collide on the exam_sets uniqueness constraint.
-- ---------------------------------------------------------------------------

create or replace function public.fix_ordinal_suffix(t text)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  digits text;
  value int;
  suffix text;
begin
  digits := substring(t from '^(\d+)');
  if digits is null then
    return t;                      -- no leading ordinal: leave untouched
  end if;

  value := digits::int;
  if value % 100 between 11 and 13 then
    suffix := 'th';                -- 11th, 12th, 13th, 111th, 112th …
  else
    suffix := case value % 10
                when 1 then 'st'
                when 2 then 'nd'
                when 3 then 'rd'
                else 'th'
              end;
  end if;

  return regexp_replace(t, '^\d+(st|nd|rd|th)', value::text || suffix);
end $$;

-- 0. Source numbering errors: for four NTRCA — School-2 papers the source put a
--    spurious trailing digit on the exam number (102th/132th/142th/182th are really
--    the 10th, 13th, 14th and 18th exams). Both the raw source form and the
--    already-suffix-repaired form are mapped, so this is safe before or after a run.
create temp table if not exists paper_rename (
  old_title text primary key,
  new_title text not null
) on commit drop;
delete from paper_rename;

insert into paper_rename (old_title, new_title) values
  ('102th NTRCA — School-2', '10th NTRCA — School-2'),
  ('132th NTRCA — School-2', '13th NTRCA — School-2'),
  ('142th NTRCA — School-2', '14th NTRCA — School-2'),
  ('182th NTRCA — School-2', '18th NTRCA — School-2'),
  ('102nd NTRCA — School-2', '10th NTRCA — School-2'),
  ('132nd NTRCA — School-2', '13th NTRCA — School-2'),
  ('142nd NTRCA — School-2', '14th NTRCA — School-2'),
  ('182nd NTRCA — School-2', '18th NTRCA — School-2');

update public.exam_sets e
   set title = r.new_title
  from paper_rename r
 where e.title = r.old_title;

update public.questions q
   set exam_set = r.new_title
  from paper_rename r
 where q.exam_set = r.old_title;

-- 1. Paper titles.
update public.exam_sets
   set title = public.fix_ordinal_suffix(title)
 where title <> public.fix_ordinal_suffix(title);

-- 2. Every question carries the same paper title in exam_set.
update public.questions
   set exam_set = public.fix_ordinal_suffix(exam_set)
 where exam_set <> public.fix_ordinal_suffix(exam_set);

-- ---------------------------------------------------------------------------
-- Verification: both checks must return zero rows.
-- ---------------------------------------------------------------------------
select 'exam_sets still wrong' as check, id, track_id, title
  from public.exam_sets
 where title <> public.fix_ordinal_suffix(title);

select 'questions still wrong' as check, id, exam_set
  from public.questions
 where exam_set <> public.fix_ordinal_suffix(exam_set)
 limit 20;

-- The repaired titles (expect 11th/12th/13th BCS, 102nd/132nd/142nd/182nd NTRCA — School-2).
select track_id, title
  from public.exam_sets
 where title ~ '^(11|12|13|102|132|142|182)(st|nd|rd|th)'
 order by track_id, title;

-- Counts are untouched by this repair.
select 'papers' as relation, count(*) as rows from public.exam_sets
union all
select 'questions', count(*) from public.questions;
