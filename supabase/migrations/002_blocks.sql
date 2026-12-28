-- Mothly, the blocks of the Today screen. Paste into Supabase > SQL Editor and run once, after 001.
-- It only adds tables: nothing already saved changes. The cycle is not here on purpose, it stays on the device.

-- Which blocks are on the page, in which order, and the small goals of each one.
create table public.settings (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  data jsonb not null default '{}' check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 20000)
);

create table public.day_extras (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  date date not null,
  steps int not null default 0 check (steps between 0 and 200000),
  pages int not null default 0 check (pages between 0 and 5000),
  workout boolean not null default false,
  quest int check (quest >= 0),
  quest_done boolean not null default false,
  primary key (user_id, date)
);

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null check (length(title) between 1 and 200),
  why text not null default '' check (length(why) <= 500),
  if_text text not null default '' check (length(if_text) <= 500),
  then_text text not null default '' check (length(then_text) <= 500),
  created_at timestamptz not null default now()
);
create index goals_by_user on public.goals (user_id, created_at);

create table public.list_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  list text not null check (length(list) between 1 and 40),
  title text not null check (length(title) between 1 and 300),
  done boolean not null default false,
  created_at timestamptz not null default now()
);
create index list_items_by_user on public.list_items (user_id, created_at);

-- Each row belongs to one person, and only that person can see or change it.
do $$
declare t text;
begin
  foreach t in array array['settings', 'day_extras', 'goals', 'list_items'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "own rows" on public.%I for all to authenticated
         using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;
