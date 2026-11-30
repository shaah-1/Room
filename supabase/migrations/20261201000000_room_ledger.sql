-- Room Ledger schema for Supabase Postgres
create schema if not exists private;

create table if not exists public.room_settings (
  key text primary key,
  value text not null
);

create table if not exists public.room_admins (
  id bigint generated always as identity primary key,
  user_id uuid unique not null references auth.users(id) on delete cascade,
  username text unique not null,
  display_name text not null,
  role text not null default 'admin',
  created_at timestamptz not null default now()
);

create table if not exists public.room_roommates (
  id bigint generated always as identity primary key,
  name text unique not null,
  role_label text not null default 'Roommate',
  custom_rent integer,
  active boolean not null default true,
  sort_order integer not null default 0
);

create table if not exists public.room_meals (
  date date not null,
  roommate_id bigint not null references public.room_roommates(id) on delete cascade,
  morning boolean not null default false,
  afternoon boolean not null default false,
  night boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by text,
  primary key (date, roommate_id)
);

create index if not exists room_meals_roommate_id_idx on public.room_meals (roommate_id);

create table if not exists public.room_settlements (
  cycle_key text not null,
  roommate_id bigint not null references public.room_roommates(id) on delete cascade,
  paid boolean not null default false,
  paid_at timestamptz,
  updated_by text,
  primary key (cycle_key, roommate_id)
);

create index if not exists room_settlements_roommate_id_idx on public.room_settlements (roommate_id);

create table if not exists public.room_extra_expenses (
  id bigint generated always as identity primary key,
  cycle_key text not null,
  title text not null,
  amount integer not null check (amount > 0),
  category text not null default 'Utilities',
  split_among bigint[],
  paid_by text,
  created_at timestamptz not null default now(),
  created_by text
);

create index if not exists room_extra_expenses_cycle_key_idx on public.room_extra_expenses (cycle_key);

create table if not exists public.room_audit_log (
  id bigint generated always as identity primary key,
  actor text not null,
  action text not null,
  details text,
  created_at timestamptz not null default now()
);

create or replace function private.is_room_admin()
returns boolean
language sql
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.room_admins
    where user_id = (select auth.uid())
  );
$$;

revoke execute on function private.is_room_admin() from public, anon;
grant execute on function private.is_room_admin() to authenticated;

alter table public.room_settings enable row level security;
alter table public.room_admins enable row level security;
alter table public.room_roommates enable row level security;
alter table public.room_meals enable row level security;
alter table public.room_settlements enable row level security;
alter table public.room_extra_expenses enable row level security;
alter table public.room_audit_log enable row level security;

grant usage on schema public to anon, authenticated;
grant select on public.room_settings, public.room_roommates, public.room_meals, public.room_settlements, public.room_extra_expenses, public.room_audit_log to anon, authenticated;
grant insert, update, delete on public.room_settings, public.room_roommates, public.room_meals, public.room_settlements, public.room_extra_expenses to authenticated;
grant insert on public.room_audit_log to authenticated;
grant select on public.room_admins to authenticated;
grant usage, select on all sequences in schema public to authenticated;

create policy "Public read room_settings" on public.room_settings for select to anon, authenticated using (true);
create policy "Public read room_roommates" on public.room_roommates for select to anon, authenticated using (true);
create policy "Public read room_meals" on public.room_meals for select to anon, authenticated using (true);
create policy "Public read room_settlements" on public.room_settlements for select to anon, authenticated using (true);
create policy "Public read room_extra_expenses" on public.room_extra_expenses for select to anon, authenticated using (true);
create policy "Public read room_audit_log" on public.room_audit_log for select to anon, authenticated using (true);

create policy "Admins insert room_settings" on public.room_settings for insert to authenticated with check ((select private.is_room_admin()));
create policy "Admins update room_settings" on public.room_settings for update to authenticated using ((select private.is_room_admin())) with check ((select private.is_room_admin()));
create policy "Admins delete room_settings" on public.room_settings for delete to authenticated using ((select private.is_room_admin()));

create policy "Admins insert room_roommates" on public.room_roommates for insert to authenticated with check ((select private.is_room_admin()));
create policy "Admins update room_roommates" on public.room_roommates for update to authenticated using ((select private.is_room_admin())) with check ((select private.is_room_admin()));
create policy "Admins delete room_roommates" on public.room_roommates for delete to authenticated using ((select private.is_room_admin()));

create policy "Admins insert room_meals" on public.room_meals for insert to authenticated with check ((select private.is_room_admin()));
create policy "Admins update room_meals" on public.room_meals for update to authenticated using ((select private.is_room_admin())) with check ((select private.is_room_admin()));
create policy "Admins delete room_meals" on public.room_meals for delete to authenticated using ((select private.is_room_admin()));

create policy "Admins insert room_settlements" on public.room_settlements for insert to authenticated with check ((select private.is_room_admin()));
create policy "Admins update room_settlements" on public.room_settlements for update to authenticated using ((select private.is_room_admin())) with check ((select private.is_room_admin()));
create policy "Admins delete room_settlements" on public.room_settlements for delete to authenticated using ((select private.is_room_admin()));

create policy "Admins insert room_extra_expenses" on public.room_extra_expenses for insert to authenticated with check ((select private.is_room_admin()));
create policy "Admins update room_extra_expenses" on public.room_extra_expenses for update to authenticated using ((select private.is_room_admin())) with check ((select private.is_room_admin()));
create policy "Admins delete room_extra_expenses" on public.room_extra_expenses for delete to authenticated using ((select private.is_room_admin()));

create policy "Admins insert room_audit_log" on public.room_audit_log for insert to authenticated with check ((select private.is_room_admin()));
create policy "Admins read room_admins" on public.room_admins for select to authenticated using ((select private.is_room_admin()));

insert into public.room_settings (key, value) values
  ('room_title', 'Our Room — Ledger'),
  ('room_subtitle', 'Dormitory Record'),
  ('meal_price', '40'),
  ('rent_per_person', '2200'),
  ('due_day', '10'),
  ('default_pin_active', 'true')
on conflict (key) do nothing;

insert into public.room_roommates (name, role_label, active, sort_order) values
  ('Shahid', 'Roommate', true, 0),
  ('Adwaid', 'Roommate', true, 1),
  ('Sajil', 'Roommate', true, 2),
  ('Shahanan', 'Roommate', true, 3)
on conflict (name) do nothing;
