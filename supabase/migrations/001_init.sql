-- Planner, stage 1. Paste into Supabase > SQL Editor and run once.
-- Dates are the day on the person's device; times are HH:mm text on that same clock.

create table public.profiles (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  focus text[] not null default '{}',
  day_start text not null default '07:00' check (day_start ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  water_goal int not null default 8 check (water_goal between 1 and 30)
);

create table public.routines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null check (length(title) between 1 and 200),
  time text check (time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  duration_min int not null default 15 check (duration_min between 1 and 1440),
  kind text not null default 'flexible' check (kind in ('fixed', 'flexible'))
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  date date not null,
  title text not null check (length(title) between 1 and 200),
  time text check (time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  duration_min int not null default 30 check (duration_min between 1 and 1440),
  kind text not null default 'flexible' check (kind in ('fixed', 'flexible')),
  window_start text check (window_start ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  window_end text check (window_end ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  done boolean not null default false,
  routine_id uuid references public.routines on delete set null,
  unique (user_id, routine_id, date)
);
create index tasks_by_day on public.tasks (user_id, date);

create table public.day_logs (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  date date not null,
  water_glasses int not null default 0 check (water_glasses >= 0),
  sleep_min int check (sleep_min between 0 and 1440),
  mood text check (mood in ('stormy', 'rainy', 'cloudy', 'partly', 'sunny')),
  minimum boolean not null default false,
  routines_added boolean not null default false,
  primary key (user_id, date)
);

create table public.inbox (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  text text not null check (length(text) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index inbox_by_user on public.inbox (user_id, created_at);

-- Each row belongs to one person, and only that person can see or change it.
do $$
declare t text;
begin
  foreach t in array array['profiles', 'routines', 'tasks', 'day_logs', 'inbox'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "own rows" on public.%I for all to authenticated
         using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- Opens a day: creates its log and copies the daily routines into it, once.
-- The routines_added mark is what keeps a removed or postponed routine from coming back.
create function public.ensure_day(d date) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.day_logs (user_id, date) values (auth.uid(), d) on conflict do nothing;
  update public.day_logs set routines_added = true
    where user_id = auth.uid() and date = d and not routines_added;
  if found then
    insert into public.tasks (user_id, date, title, time, duration_min, kind, routine_id)
      select auth.uid(), d, r.title, r.time, r.duration_min, r.kind, r.id
      from public.routines r where r.user_id = auth.uid()
      on conflict do nothing;
  end if;
end $$;

-- Saves a list of {table, before, after}, all or nothing.
-- A task that no longer looks like `before` was changed somewhere else: the call fails with
-- 'conflict', or, when undoing (skip_conflicts), that task is left alone and counted.
-- Day logs change field by field, and water moves by the difference.
create function public.apply_changes(changes jsonb, skip_conflicts boolean default false) returns int
language plpgsql security invoker set search_path = '' as $$
declare
  c jsonb;
  b public.tasks;
  a public.tasks;
  lb public.day_logs;
  la public.day_logs;
  skipped int := 0;
begin
  for c in select value from jsonb_array_elements(changes) loop
    if c->>'table' = 'day_logs' then
      lb := jsonb_populate_record(null::public.day_logs, c->'before');
      la := jsonb_populate_record(null::public.day_logs, c->'after');
      insert into public.day_logs (user_id, date) values (auth.uid(), la.date) on conflict do nothing;
      update public.day_logs l set
        water_glasses = greatest(0, l.water_glasses + la.water_glasses - lb.water_glasses),
        sleep_min = case when la.sleep_min is distinct from lb.sleep_min
          and (not skip_conflicts or l.sleep_min is not distinct from lb.sleep_min) then la.sleep_min else l.sleep_min end,
        mood = case when la.mood is distinct from lb.mood
          and (not skip_conflicts or l.mood is not distinct from lb.mood) then la.mood else l.mood end,
        minimum = case when la.minimum is distinct from lb.minimum then la.minimum else l.minimum end
      where l.user_id = auth.uid() and l.date = la.date;

    elsif c->>'table' = 'tasks' then
      b := jsonb_populate_record(null::public.tasks, nullif(c->'before', 'null'::jsonb));
      a := jsonb_populate_record(null::public.tasks, nullif(c->'after', 'null'::jsonb));
      -- The routine may have been deleted since this task was read.
      a.routine_id := (select r.id from public.routines r where r.id = a.routine_id);

      if b.id is null then
        insert into public.tasks (id, user_id, date, title, time, duration_min, kind, window_start, window_end, done, routine_id)
          values (a.id, auth.uid(), a.date, a.title, a.time, a.duration_min, a.kind, a.window_start, a.window_end, a.done, a.routine_id);
        continue;
      end if;

      perform 1 from public.tasks t
        where t.id = b.id
          and row(t.date, t.title, t.time, t.duration_min, t.kind, t.window_start, t.window_end, t.done)
            is not distinct from row(b.date, b.title, b.time, b.duration_min, b.kind, b.window_start, b.window_end, b.done)
        for update;
      if not found then
        if not skip_conflicts then
          raise exception 'conflict' using errcode = 'PT409';
        end if;
        skipped := skipped + 1;
      elsif a.id is null then
        delete from public.tasks t where t.id = b.id;
      else
        update public.tasks t set
          date = a.date, title = a.title, time = a.time, duration_min = a.duration_min, kind = a.kind,
          window_start = a.window_start, window_end = a.window_end, done = a.done, routine_id = a.routine_id
        where t.id = b.id;
      end if;

    else
      raise exception 'unknown table';
    end if;
  end loop;
  return skipped;
end $$;

revoke all on function public.ensure_day(date), public.apply_changes(jsonb, boolean) from public, anon;
grant execute on function public.ensure_day(date), public.apply_changes(jsonb, boolean) to authenticated;
