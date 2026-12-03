-- ---------------------------------------------------------------------------
-- 03_learned.sql — mark a question as "learned"
--
-- Run this once in the Supabase SQL editor (project → SQL editor → paste → Run).
-- The app keeps working before it is run: the learned mark is simply not saved.
--
-- "Learned" is kept separate from practice data on purpose: reading an answer
-- must never count as an attempt, a correct answer or a wrong one.
-- ---------------------------------------------------------------------------

alter table public.progress
  add column if not exists learned_at timestamptz;

comment on column public.progress.learned_at is
  'Set when the answer has been read and marked learned. Independent of attempts/correct/incorrect.';
