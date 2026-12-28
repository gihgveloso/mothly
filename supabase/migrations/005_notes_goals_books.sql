-- Mothly, Notes, Goals and the bookshelf: details in each note, goals with a year and a small step, and books.
-- Paste into Supabase > SQL Editor and run, after 004 and before publishing the new version.
-- Nothing saved changes, and the version already published keeps working. Running it twice is harmless.

-- A note is a list item with details. The date of the last change shows when two devices edit the same one.
alter table public.list_items
  add column if not exists details text not null default '' check (length(details) <= 5000),
  add column if not exists updated_at timestamptz not null default now();
create or replace function public.touch() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end $$;
create or replace trigger list_items_touch before update on public.list_items for each row execute function public.touch();

-- The goals written before this are for 2027.
alter table public.goals
  add column if not exists year int not null default 2027 check (year between 2000 and 2200),
  add column if not exists step text not null default '' check (length(step) <= 200),
  add column if not exists done_on date;
alter table public.tasks add column if not exists goal_id uuid references public.goals on delete set null;
create index if not exists tasks_by_goal on public.tasks (goal_id) where goal_id is not null;

create table if not exists public.books (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null check (length(title) between 1 and 200),
  author text not null default '' check (length(author) <= 200),
  pages int check (pages between 1 and 100000),
  page int not null default 0 check (page between 0 and 100000),
  shelf text not null default 'want' check (shelf in ('want', 'reading', 'finished')),
  finished_on date,
  created_at timestamptz not null default now()
);
create index if not exists books_by_user on public.books (user_id, created_at);

-- Each row belongs to one person, and only that person can see or change it.
alter table public.books enable row level security;
drop policy if exists "own rows" on public.books;
create policy "own rows" on public.books for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.books from anon;
grant select, insert, update, delete on public.books to authenticated;

-- Saves a list of {table, before, after}, all or nothing.
-- A task that no longer looks like `before` was changed somewhere else: the call fails with
-- 'conflict', or, when undoing (skip_conflicts), that task is left alone and counted.
-- Day logs and day extras change field by field; water, pages and steps move by the difference.
-- List items are only added, or taken back. A task that leaves its day leaves a skip behind, so its series
-- or routine doesn't bring it back; and coming back to that day takes the skip away.
-- The page of a book moves by the difference too, and its other fields only if they changed.
-- Older versions of the app don't send life, series_id, source_uid or goal_id: those stay as they are.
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
  kb public.books;
  ka public.books;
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
        insert into public.list_items (id, user_id, list, title, done, details)
          values (item.id, auth.uid(), item.list, item.title, item.done, coalesce(item.details, ''));
        continue;
      end if;
      item := jsonb_populate_record(null::public.list_items, c->'before');
      delete from public.list_items l
        where l.id = item.id and row(l.list, l.title, l.done, l.details)
          is not distinct from row(item.list, item.title, item.done, coalesce(item.details, ''));
      if not found then
        if not skip_conflicts then
          raise exception 'conflict' using errcode = 'PT409';
        end if;
        skipped := skipped + 1;
      end if;

    elsif c->>'table' = 'books' then
      kb := jsonb_populate_record(null::public.books, c->'before');
      ka := jsonb_populate_record(null::public.books, c->'after');
      update public.books k set
        page = least(coalesce(k.pages, 100000), greatest(0, k.page + ka.page - kb.page)),
        shelf = case when ka.shelf is distinct from kb.shelf
          and (not skip_conflicts or k.shelf = kb.shelf) then ka.shelf else k.shelf end,
        finished_on = case when ka.finished_on is distinct from kb.finished_on
          and (not skip_conflicts or k.finished_on is not distinct from kb.finished_on) then ka.finished_on else k.finished_on end
      where k.id = ka.id;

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
      a.goal_id := (select g.id from public.goals g where g.id = a.goal_id);
      a.series_id := (select x.id from public.series x where x.id = a.series_id);

      if b.id is null then
        insert into public.tasks (id, user_id, date, title, time, duration_min, kind, window_start, window_end, done, routine_id,
            life, series_id, source_uid, goal_id)
          values (a.id, auth.uid(), a.date, a.title, a.time, a.duration_min, a.kind, a.window_start, a.window_end, a.done, a.routine_id,
            a.life, a.series_id, a.source_uid, a.goal_id);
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
          goal_id = case when c->'after' ? 'goal_id' then a.goal_id else x.goal_id end,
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

revoke all on function public.touch(), public.apply_changes(jsonb, boolean) from public, anon;
grant execute on function public.apply_changes(jsonb, boolean) to authenticated;

-- So that the API sees the new columns right away.
notify pgrst, 'reload schema';
