-- Mothly, stage 2: what a sentence says also reaches Reading, Steps and My lists, with undo.
-- Paste into Supabase > SQL Editor and run, after 002 and before publishing the new version.
-- It only teaches apply_changes two more tables. Nothing saved changes, and the version already published keeps working.

-- Saves a list of {table, before, after}, all or nothing.
-- A task that no longer looks like `before` was changed somewhere else: the call fails with
-- 'conflict', or, when undoing (skip_conflicts), that task is left alone and counted.
-- Day logs and day extras change field by field; water, pages and steps move by the difference.
-- List items are only added, or taken back.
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

revoke all on function public.apply_changes(jsonb, boolean) from public, anon;
grant execute on function public.apply_changes(jsonb, boolean) to authenticated;
