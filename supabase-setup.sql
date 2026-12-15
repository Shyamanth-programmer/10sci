-- Science X progress: paste once into Supabase Dashboard → SQL Editor → Run.
-- No credentials belong in this file or your public GitHub repository.
create table if not exists public.science_x_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  item_key text not null check (length(item_key) between 1 and 180),
  value jsonb,
  updated_at timestamptz not null default now(),
  constraint science_x_progress_pkey primary key (user_id, item_key)
);

alter table public.science_x_progress enable row level security;

-- Every authenticated student can access ONLY their own progress rows.
drop policy if exists "Students read own progress" on public.science_x_progress;
create policy "Students read own progress"
  on public.science_x_progress for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists "Students insert own progress" on public.science_x_progress;
create policy "Students insert own progress"
  on public.science_x_progress for insert to authenticated
  with check ((select auth.uid()) = user_id);
drop policy if exists "Students update own progress" on public.science_x_progress;
create policy "Students update own progress"
  on public.science_x_progress for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
drop policy if exists "Students delete own progress" on public.science_x_progress;
create policy "Students delete own progress"
  on public.science_x_progress for delete to authenticated
  using ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.science_x_progress to authenticated;
revoke all on public.science_x_progress from anon;

create or replace function public.science_x_update_timestamp()
returns trigger language plpgsql as $$
begin new.updated_at=now();return new;end;$$;

drop trigger if exists science_x_updated_at on public.science_x_progress;
create trigger science_x_updated_at before update on public.science_x_progress
for each row execute function public.science_x_update_timestamp();
