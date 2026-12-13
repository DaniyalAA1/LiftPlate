-- One private record per student: their profile, usual hall, ratings, and food log.
-- Run once in the Supabase project's SQL editor.
create table public.user_data (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- The app's key is public, so these rules are what keep each student's record theirs.
alter table public.user_data enable row level security;

create policy "Students read their own record" on public.user_data
  for select to authenticated using (auth.uid() = user_id);

create policy "Students add their own record" on public.user_data
  for insert to authenticated with check (auth.uid() = user_id);

create policy "Students change their own record" on public.user_data
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
