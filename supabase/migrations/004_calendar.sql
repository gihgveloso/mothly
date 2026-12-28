-- Mothly, My week: colours for each part of life, repetitions and birthdays, routines with their own days,
-- and what comes from a calendar file.
-- Paste into Supabase > SQL Editor and run, after 003 and before publishing the new version.
-- Nothing saved changes, and the version already published keeps working. Running it twice is harmless.

create table if not exists public.series (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null check (length(title) between 1 and 200),
  time text check (time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  duration_min int not null default 30 check (duration_min between 1 and 1440),
  kind text not null default 'flexible' check (kind in ('fixed', 'flexible')),
  life text check (life in ('study', 'work', 'family', 'sport', 'home', 'me')),
  every text not null check (every in ('week', 'month', 'year')),
  -- For every week: 1 is Monday and 7 is Sunday.
  weekdays int[] not null default '{}' check (weekdays <@ array[1, 2, 3, 4, 5, 6, 7]),
  starts_on date not null,
  ends_on date,
  birthday boolean not null default false
);
create index if not exists series_by_user on public.series (user_id);

-- The days in which something that repeats was removed or went elsewhere.
create table if not exists public.series_skips (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  series_id uuid not null references public.series on delete cascade,
  date date not null,
  primary key (user_id, series_id, date)
);

-- Which days a routine belongs to, and the days in which it was removed or went elsewhere, also ahead of time.
alter table public.routines
  add column if not exists weekdays int[] not null default '{1,2,3,4,5,6,7}' check (weekdays <@ array[1, 2, 3, 4, 5, 6, 7]);
create table if not exists public.routine_skips (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  routine_id uuid not null references public.routines on delete cascade,
  date date not null,
  primary key (user_id, routine_id, date)
);

alter table public.tasks
  add column if not exists life text check (life in ('study', 'work', 'family', 'sport', 'home', 'me')),
  add column if not exists series_id uuid references public.series on delete set null,
  add column if not exists source_uid text check (length(source_uid) between 1 and 400);
create unique index if not exists tasks_once_per_series on public.tasks (user_id, series_id, date);
create unique index if not exists tasks_once_per_source on public.tasks (user_id, source_uid, date);

-- Each row belongs to one person, and only that person can see or change it.
do $$
declare t text;
begin
  foreach t in array array['series', 'series_skips', 'routine_skips'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format(
      'create policy "own rows" on public.%I for all to authenticated
         using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- The same rule as occursOn in the app: the 31st, or 29 February, falls on the last day of a shorter month.
create or replace function public.occurs_on(s public.series, d date) returns boolean
language sql immutable security invoker set search_path = '' as $$
  select d >= s.starts_on and (s.ends_on is null or d <= s.ends_on) and case s.every
    when 'week' then extract(isodow from d)::int = any (s.weekdays)
    else (s.every = 'month' or extract(month from d) = extract(month from s.starts_on))
      and extract(day from d) = least(
        extract(day from s.starts_on),
        extract(day from (date_trunc('month', d::timestamp) + interval '1 month - 1 day')))
  end
$$;

-- Opens a day: creates its log and copies the routines of that weekday into it, once.
-- What repeats joins every time the day is opened, unless that day was skipped.
create or replace function public.ensure_day(d date) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.day_logs (user_id, date) values (auth.uid(), d) on conflict do nothing;
  update public.day_logs set routines_added = true
    where user_id = auth.uid() and date = d and not routines_added;
  if found then
    insert into public.tasks (user_id, date, title, time, duration_min, kind, routine_id)
      select auth.uid(), d, r.title, r.time, r.duration_min, r.kind, r.id
      from public.routines r where r.user_id = auth.uid() and extract(isodow from d)::int = any (r.weekdays)
        and not exists (select 1 from public.routine_skips k where k.routine_id = r.id and k.date = d)
      on conflict do nothing;
  end if;
  insert into public.tasks (user_id, date, title, time, duration_min, kind, life, series_id)
    select auth.uid(), d, s.title, s.time, s.duration_min, s.kind, s.life, s.id
    from public.series s
    where s.user_id = auth.uid() and public.occurs_on(s, d)
      and not exists (select 1 from public.series_skips k where k.series_id = s.id and k.date = d)
    on conflict do nothing;
end $$;

-- Saves a list of {table, before, after}, all or nothing.
-- A task that no longer looks like `before` was changed somewhere else: the call fails with
-- 'conflict', or, when undoing (skip_conflicts), that task is left alone and counted.
-- Day logs and day extras change field by field; water, pages and steps move by the difference.
-- List items are only added, or taken back. A task that leaves its day leaves a skip behind, so its series
-- or routine doesn't bring it back; and coming back to that day takes the skip away.
-- Versions of the app from before the calendar don't send life, series_id or source_uid: those stay as they are.
create or replace function public.apply_changes(changes jsonb, skip_conflicts boolean default false) returns int
language plpgsql security invoker set search_path = '' as $$
declare
  c jsonb;
  b public.tasks;
  a public.tasks;
  lb public.day_logs;
  la public.day_logs;
  eb public.day_extras;
  ea public.day_extras;
  item public.list_items;
  t public.tasks;
  s public.series;
  goes_to uuid;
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

    elsif c->>'table' = 'day_extras' then
      eb := jsonb_populate_record(null::public.day_extras, c->'before');
      ea := jsonb_populate_record(null::public.day_extras, c->'after');
      insert into public.day_extras (user_id, date) values (auth.uid(), ea.date) on conflict do nothing;
      update public.day_extras e set
        pages = least(5000, greatest(0, e.pages + ea.pages - eb.pages)),
        steps = least(200000, greatest(0, e.steps + ea.steps - eb.steps)),
        workout = case when ea.workout is distinct from eb.workout then ea.workout else e.workout end,
        quest = case when ea.quest is distinct from eb.quest
          and (not skip_conflicts or e.quest is not distinct from eb.quest) then ea.quest else e.quest end,
        quest_done = case when ea.quest_done is distinct from eb.quest_done then ea.quest_done else e.quest_done end
      where e.user_id = auth.uid() and e.date = ea.date;

    elsif c->>'table' = 'list_items' then
      if c->'after' <> 'null'::jsonb then
        item := jsonb_populate_record(null::public.list_items, c->'after');
        insert into public.list_items (id, user_id, list, title, done)
          values (item.id, auth.uid(), item.list, item.title, item.done);
        continue;
      end if;
      item := jsonb_populate_record(null::public.list_items, c->'before');
      delete from public.list_items l
        where l.id = item.id and row(l.list, l.title, l.done) is not distinct from row(item.list, item.title, item.done);
      if not found then
        if not skip_conflicts then
          raise exception 'conflict' using errcode = 'PT409';
        end if;
        skipped := skipped + 1;
      end if;

    elsif c->>'table' = 'series' then
      if c->'after' = 'null'::jsonb then
        delete from public.series x where x.id = (c->'before'->>'id')::uuid;
        continue;
      end if;
      s := jsonb_populate_record(null::public.series, c->'after');
      if c->'before' = 'null'::jsonb then
        insert into public.series (id, user_id, title, time, duration_min, kind, life, every, weekdays, starts_on, ends_on, birthday)
          values (s.id, auth.uid(), s.title, s.time, s.duration_min, s.kind, s.life, s.every, s.weekdays, s.starts_on, s.ends_on, s.birthday);
      else
        update public.series x set
          title = s.title, time = s.time, duration_min = s.duration_min, kind = s.kind, life = s.life, every = s.every,
          weekdays = s.weekdays, starts_on = s.starts_on, ends_on = s.ends_on, birthday = s.birthday
        where x.id = s.id;
      end if;

    elsif c->>'table' = 'tasks' then
      b := jsonb_populate_record(null::public.tasks, nullif(c->'before', 'null'::jsonb));
      a := jsonb_populate_record(null::public.tasks, nullif(c->'after', 'null'::jsonb));
      -- The routine may have been deleted since this task was read.
      a.routine_id := (select r.id from public.routines r where r.id = a.routine_id);
      a.series_id := (select x.id from public.series x where x.id = a.series_id);

      if b.id is null then
        insert into public.tasks (id, user_id, date, title, time, duration_min, kind, window_start, window_end, done, routine_id,
            life, series_id, source_uid)
          values (a.id, auth.uid(), a.date, a.title, a.time, a.duration_min, a.kind, a.window_start, a.window_end, a.done, a.routine_id,
            a.life, a.series_id, a.source_uid);
        delete from public.series_skips k where k.series_id = a.series_id and k.date = a.date;
        delete from public.routine_skips k where k.routine_id = a.routine_id and k.date = a.date;
        continue;
      end if;

      select x.* into t from public.tasks x
        where x.id = b.id
          and row(x.date, x.title, x.time, x.duration_min, x.kind, x.window_start, x.window_end, x.done)
            is not distinct from row(b.date, b.title, b.time, b.duration_min, b.kind, b.window_start, b.window_end, b.done)
        for update;
      if not found then
        if not skip_conflicts then
          raise exception 'conflict' using errcode = 'PT409';
        end if;
        skipped := skipped + 1;
      elsif a.id is null then
        delete from public.tasks x where x.id = b.id;
        if t.series_id is not null then
          insert into public.series_skips (user_id, series_id, date) values (auth.uid(), t.series_id, t.date) on conflict do nothing;
        end if;
        if t.routine_id is not null then
          insert into public.routine_skips (user_id, routine_id, date) values (auth.uid(), t.routine_id, t.date) on conflict do nothing;
        end if;
      else
        goes_to := case
          when c->'after' ? 'series_id' then a.series_id
          when a.date is distinct from t.date then null
          else t.series_id end;
        update public.tasks x set
          date = a.date, title = a.title, time = a.time, duration_min = a.duration_min, kind = a.kind,
          window_start = a.window_start, window_end = a.window_end, done = a.done, routine_id = a.routine_id,
          life = case when c->'after' ? 'life' then a.life else x.life end,
          source_uid = case when c->'after' ? 'source_uid' then a.source_uid else x.source_uid end,
          series_id = goes_to
        where x.id = b.id;
        delete from public.series_skips k where k.series_id = goes_to and k.date = a.date;
        delete from public.routine_skips k where k.routine_id = a.routine_id and k.date = a.date;
        if t.routine_id is not null and (a.routine_id is distinct from t.routine_id or a.date is distinct from t.date) then
          insert into public.routine_skips (user_id, routine_id, date) values (auth.uid(), t.routine_id, t.date) on conflict do nothing;
        end if;
        if t.series_id is not null and (goes_to is distinct from t.series_id or a.date is distinct from t.date) then
          insert into public.series_skips (user_id, series_id, date) values (auth.uid(), t.series_id, t.date) on conflict do nothing;
        end if;
      end if;

    else
      raise exception 'unknown table';
    end if;
  end loop;
  return skipped;
end $$;

revoke all on function public.occurs_on(public.series, date), public.ensure_day(date), public.apply_changes(jsonb, boolean) from public, anon;
grant execute on function public.occurs_on(public.series, date), public.ensure_day(date), public.apply_changes(jsonb, boolean) to authenticated;

-- So that the API sees the new columns right away.
notify pgrst, 'reload schema';
