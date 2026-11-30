create table if not exists public.room_profiles (
  id bigint generated always as identity primary key,
  user_id uuid unique not null references auth.users(id) on delete cascade,
  full_name text not null,
  phone text unique not null,
  created_at timestamptz not null default now()
);

create index if not exists room_profiles_user_id_idx on public.room_profiles (user_id);

alter table public.room_profiles enable row level security;

grant select on public.room_profiles to authenticated;

create policy "Users read own profile or admin reads all"
  on public.room_profiles
  for select
  to authenticated
  using ((select auth.uid()) = user_id or (select private.is_room_admin()));
