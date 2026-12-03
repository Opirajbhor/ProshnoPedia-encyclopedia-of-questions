-- Learning materials (notes + curated links) per syllabus topic.
-- Run once in the Supabase SQL editor after 01_schema.sql. Safe to re-run.

create table if not exists public.learning_materials (
  id text primary key,
  topic_key text not null,          -- e.g. ntrca:bangla:bangla-c1-t1 (exam:subject:topic)
  exam_scope text not null,         -- bcs | ntrca
  track_id text not null,           -- ntrca-school (also serves ntrca-school2)
  subject_id text not null,
  kind text not null default 'note' check (kind in ('note', 'link')),
  title text not null,
  summary text not null default '',
  content text not null default '',
  source_name text,
  source_url text,
  position int not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists learning_materials_topic_idx on public.learning_materials (topic_key, position);
create index if not exists learning_materials_scope_idx on public.learning_materials (exam_scope, subject_id);

alter table public.learning_materials enable row level security;

drop policy if exists "read content" on public.learning_materials;
create policy "read content" on public.learning_materials
  for select to authenticated using (true);

grant select on public.learning_materials to authenticated;
