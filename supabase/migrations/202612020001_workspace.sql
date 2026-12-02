create table if not exists public.sudoku_sessions (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null check (length(id) between 1 and 140),
  revision uuid not null,
  payload jsonb not null check (jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 1200000),
  primary key (user_id, id)
);

create table if not exists public.sudoku_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  entry_key text not null check (length(entry_key) between 1 and 160),
  completed_at bigint not null check (completed_at between 1 and 9007199254740991),
  primary key (user_id, entry_key)
);

alter table public.sudoku_sessions enable row level security;
alter table public.sudoku_progress enable row level security;
revoke all on public.sudoku_sessions, public.sudoku_progress from anon, authenticated;
grant select, insert, update on public.sudoku_sessions to authenticated;
grant select, insert on public.sudoku_progress to authenticated;

create policy sudoku_sessions_read on public.sudoku_sessions
  for select to authenticated using ((select auth.uid()) = user_id);
create policy sudoku_sessions_create on public.sudoku_sessions
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy sudoku_sessions_write on public.sudoku_sessions
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy sudoku_progress_read on public.sudoku_progress
  for select to authenticated using ((select auth.uid()) = user_id);
create policy sudoku_progress_create on public.sudoku_progress
  for insert to authenticated with check ((select auth.uid()) = user_id);

create or replace function public.delete_sudoku_account()
returns void language plpgsql security definer set search_path = '' as $$
declare account_id uuid := auth.uid();
begin
  if account_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  delete from auth.users where id = account_id;
end;
$$;

revoke all on function public.delete_sudoku_account() from public;
grant execute on function public.delete_sudoku_account() to authenticated;
