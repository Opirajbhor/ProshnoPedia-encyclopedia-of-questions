-- ---------------------------------------------------------------------------
-- 04_admin.sql — one admin account that may author content
--
-- Run once in the Supabase SQL editor (project → SQL editor → paste → Run).
-- Until it is run the app hides writing: every content table is read-only for
-- signed-in users (see 01_schema.sql), so inserts would be rejected by RLS.
--
-- Admin = a row in public.admin_users. The app reads its own row to decide
-- whether to show the admin panel; the database checks it again on every write.
-- ---------------------------------------------------------------------------

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null default '',
  created_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;

drop policy if exists "read own admin row" on public.admin_users;
create policy "read own admin row" on public.admin_users for select to authenticated
  using (auth.uid() = user_id);

grant select on public.admin_users to authenticated;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admin_users where user_id = auth.uid());
$$;

grant execute on function public.is_admin() to authenticated;

-- Seed the admin account.
insert into public.admin_users (user_id, email)
select id, coalesce(email, '') from auth.users where email = 'opiraj6@gmail.com'
on conflict (user_id) do nothing;

-- Content write policies: admins only, checked on every row.
do $$
declare
  t text;
begin
  foreach t in array array[
    'questions', 'subjects', 'exams', 'exam_patterns', 'exam_sets',
    'syllabus_chapters', 'syllabus_topics', 'learning_materials'
  ]
  loop
    if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = t) then
      execute format('drop policy if exists "admin write" on public.%I', t);
      execute format(
        'create policy "admin write" on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())',
        t
      );
      execute format('grant insert, update, delete on public.%I to authenticated', t);
    end if;
  end loop;
end $$;

-- Show what the app checks.
select user_id, email from public.admin_users;
