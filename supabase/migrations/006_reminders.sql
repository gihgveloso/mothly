-- Mothly, meds with meals, reminders, steps from the iPhone.
-- Paste into Supabase > SQL Editor and run, after 005 and before publishing the new version.
-- Nothing saved changes, and the version already published keeps working. Running it twice is harmless.

-- What a routine goes with, and how many minutes before its time it reminds. Null means no reminder.
-- The time of the meal is written in the routine too, so nothing else needs to know about meals.
alter table public.routines
  add column if not exists anchor text check (anchor in ('breakfast', 'lunch', 'dinner', 'bed')),
  add column if not exists remind_min int check (remind_min between 0 and 1440);
alter table public.series add column if not exists remind_min int check (remind_min between 0 and 1440);
alter table public.tasks add column if not exists remind_min int check (remind_min between 0 and 1440);

-- What only the database itself uses. Nobody who signs in can reach it.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- Opens a day for someone: creates its log and copies the routines of that weekday into it, once.
-- What repeats joins every time the day is opened, unless that day was skipped.
create or replace function private.open_day(uid uuid, d date) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.day_logs (user_id, date) values (uid, d) on conflict do nothing;
  update public.day_logs set routines_added = true
    where user_id = uid and date = d and not routines_added;
  if found then
    insert into public.tasks (user_id, date, title, time, duration_min, kind, routine_id, remind_min)
      select uid, d, r.title, r.time, r.duration_min, r.kind, r.id, r.remind_min
      from public.routines r where r.user_id = uid and extract(isodow from d)::int = any (r.weekdays)
        and not exists (select 1 from public.routine_skips k where k.routine_id = r.id and k.date = d)
      on conflict do nothing;
  end if;
  insert into public.tasks (user_id, date, title, time, duration_min, kind, life, series_id, remind_min)
    select uid, d, s.title, s.time, s.duration_min, s.kind, s.life, s.id, s.remind_min
    from public.series s
    where s.user_id = uid and public.occurs_on(s, d)
      and not exists (select 1 from public.series_skips k where k.series_id = s.id and k.date = d)
    on conflict do nothing;
end $$;

-- The app opens only the days of whoever is signed in. It runs as its owner to reach the function above.
create or replace function public.ensure_day(d date) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'signed out' using errcode = '42501';
  end if;
  perform private.open_day(auth.uid(), d);
end $$;

-- The phones and computers that asked for reminders. The time zone is checked here because one that
-- doesn't exist would stop the reminders of everyone.
create table if not exists public.push_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  endpoint text not null unique check (endpoint like 'https://%' and length(endpoint) <= 1000),
  p256dh text not null check (length(p256dh) between 1 and 200),
  auth text not null check (length(auth) between 1 and 200),
  tz text not null check (length(tz) <= 64 and timezone(tz, '2027-01-01 00:00+00'::timestamptz) is not null),
  -- Off: the lock screen says that there is something, not what.
  show_names boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists push_devices_by_user on public.push_devices (user_id);

-- The code that lets the shortcut of the iPhone write steps, one for each person. Only its hash is kept here.
create table if not exists public.step_tokens (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  used_at timestamptz
);

-- Each row belongs to one person, and only that person can see or change it.
do $$
declare t text;
begin
  foreach t in array array['push_devices', 'step_tokens'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format(
      'create policy "own rows" on public.%I for all to authenticated
         using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- What each device was already told. Another time for the same task is another reminder.
create table if not exists private.sent (
  device_id uuid not null references public.push_devices on delete cascade,
  task_id uuid not null references public.tasks on delete cascade,
  due timestamp not null,
  -- The request that took it, to read the answer in the next minute.
  request_id bigint,
  primary key (device_id, task_id, due)
);
create index if not exists sent_by_task on private.sent (task_id);
create index if not exists sent_by_request on private.sent (request_id);

-- The minute a reminder is for, on the clock of the person. More than ten minutes later it is not worth it.
create or replace function private.due_at(d date, at_time text, remind_min int) returns timestamp
language sql stable security invoker set search_path = '' as $$
  select d + at_time::time - make_interval(mins => remind_min)
$$;
create or replace function private.is_due(due timestamp, clock timestamp) returns boolean
language sql immutable security invoker set search_path = '' as $$
  select coalesce(due <= clock and due > clock - interval '10 minutes', false)
$$;

-- Marks what is due and returns it, one message for each device, each one once.
-- A day that the app didn't open yet is opened when something in it is due, or the routine would not be there.
create or replace function private.claim_reminders(moment timestamptz default now())
returns table (endpoint text, p256dh text, auth text, title text, body text, tag text)
language plpgsql security invoker set search_path = '' as $$
#variable_conflict use_column
declare
  one record;
begin
  delete from private.sent s where s.due < timezone('UTC', moment) - interval '3 days';

  for one in
    select distinct p.user_id, x.d
    from public.push_devices p
    cross join lateral (select timezone(p.tz, moment) as clock) c
    cross join lateral (values (c.clock::date), (c.clock::date + 1)) x(d)
    where exists (
        select 1 from public.routines r
        where r.user_id = p.user_id and extract(isodow from x.d)::int = any (r.weekdays)
          and private.is_due(private.due_at(x.d, r.time, r.remind_min), c.clock))
      or exists (
        select 1 from public.series s
        where s.user_id = p.user_id and private.is_due(private.due_at(x.d, s.time, s.remind_min), c.clock) and public.occurs_on(s, x.d))
  loop
    perform private.open_day(one.user_id, one.d);
  end loop;

  return query
    with due as (
      select p.id as device_id, t.id as task_id, private.due_at(t.date, t.time, t.remind_min) as due
      from public.push_devices p
      cross join lateral (select timezone(p.tz, moment) as clock) c
      join public.tasks t on t.user_id = p.user_id and t.date in (c.clock::date, c.clock::date + 1)
      where not t.done and private.is_due(private.due_at(t.date, t.time, t.remind_min), c.clock)
        and not exists (
          select 1 from private.sent s
          where s.device_id = p.id and s.task_id = t.id and s.due = private.due_at(t.date, t.time, t.remind_min))
      order by due
      limit 100
    ), marked as (
      insert into private.sent (device_id, task_id, due) select device_id, task_id, due from due
      on conflict do nothing
      returning device_id, task_id
    )
    select p.endpoint, p.p256dh, p.auth,
      case when p.show_names then t.title else 'Mothly' end,
      case when not p.show_names then 'Something in your day, ' when t.remind_min > 0 then 'Coming up at ' else '' end || t.time,
      t.id::text
    from marked m
    join public.push_devices p on p.id = m.device_id
    join public.tasks t on t.id = m.task_id;
end $$;

-- Reads what the app answered: devices that no longer exist are forgotten, and what could not be sent
-- is free to go again in the next minute, while it is still worth it.
create or replace function private.read_answers() returns void
language plpgsql security invoker set search_path = '' as $$
declare
  one record;
  answer jsonb;
begin
  for one in
    select r.id, r.status_code, r.content from net._http_response r
    where r.id in (select s.request_id from private.sent s where s.request_id is not null)
  loop
    begin
      answer := case when one.status_code = 200 then one.content::jsonb end;
    exception when others then
      answer := null;
    end;
    if jsonb_typeof(answer->'failed') = 'array' and jsonb_typeof(answer->'gone') = 'array' then
      delete from private.sent s using public.push_devices p
        where s.request_id = one.id and p.id = s.device_id and answer->'failed' ? p.endpoint;
      delete from public.push_devices p using private.sent s
        where s.request_id = one.id and p.id = s.device_id and answer->'gone' ? p.endpoint;
      update private.sent s set request_id = null where s.request_id = one.id;
    else
      delete from private.sent s where s.request_id = one.id;
    end if;
  end loop;
end $$;

-- Every minute. The address of the app and the secret they share are in the Vault, never in this file.
create or replace function private.send_reminders() returns void
language plpgsql security invoker set search_path = '' as $$
declare
  address text := (select v.decrypted_secret from vault.decrypted_secrets v where v.name = 'mothly_push_url');
  secret text := (select v.decrypted_secret from vault.decrypted_secrets v where v.name = 'mothly_push_secret');
  messages jsonb;
  request bigint;
begin
  if coalesce(address, '') = '' or coalesce(secret, '') = '' then
    return;
  end if;
  perform private.read_answers();
  select jsonb_agg(to_jsonb(c)) into messages from private.claim_reminders() c;
  if messages is null then
    return;
  end if;
  request := net.http_post(
    url := address,
    body := messages,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', secret),
    timeout_milliseconds := 25000
  );
  update private.sent s set request_id = request
    from public.push_devices p, jsonb_array_elements(messages) m
    where p.id = s.device_id and p.endpoint = m->>'endpoint' and s.task_id = (m->>'tag')::uuid and s.request_id is null;
end $$;

-- The only thing that works without signing in. With the right code it writes the steps of a day, never fewer than
-- there were, and nothing else. With a wrong one it does nothing, and answers the same.
create or replace function public.log_steps(token text, day date, steps numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare
  who uuid;
begin
  if log_steps.day is null or log_steps.steps is null or abs(log_steps.day - timezone('UTC', now())::date) > 2 then
    return;
  end if;
  update public.step_tokens k set used_at = now()
    where k.token_hash = encode(sha256(convert_to(log_steps.token, 'UTF8')), 'hex')
    returning k.user_id into who;
  if who is null then
    return;
  end if;
  insert into public.day_extras as e (user_id, date, steps)
    values (who, log_steps.day, least(200000, greatest(0, round(log_steps.steps)))::int)
    on conflict (user_id, date) do update set steps = greatest(e.steps, excluded.steps);
end $$;

-- Saves a list of {table, before, after}, all or nothing. The same as in 005, and now with remind_min.
-- Older versions of the app don't send it, and then it stays as it is.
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
        insert into public.series (id, user_id, title, time, duration_min, kind, life, every, weekdays, starts_on, ends_on, birthday, remind_min)
          values (s.id, auth.uid(), s.title, s.time, s.duration_min, s.kind, s.life, s.every, s.weekdays, s.starts_on, s.ends_on, s.birthday, s.remind_min);
      else
        update public.series x set
          title = s.title, time = s.time, duration_min = s.duration_min, kind = s.kind, life = s.life, every = s.every,
          weekdays = s.weekdays, starts_on = s.starts_on, ends_on = s.ends_on, birthday = s.birthday,
          remind_min = case when c->'after' ? 'remind_min' then s.remind_min else x.remind_min end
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
            life, series_id, source_uid, goal_id, remind_min)
          values (a.id, auth.uid(), a.date, a.title, a.time, a.duration_min, a.kind, a.window_start, a.window_end, a.done, a.routine_id,
            a.life, a.series_id, a.source_uid, a.goal_id, a.remind_min);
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
          remind_min = case when c->'after' ? 'remind_min' then a.remind_min else x.remind_min end,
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

revoke all on all tables in schema private from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;
revoke all on function public.ensure_day(date), public.apply_changes(jsonb, boolean) from public, anon, authenticated;
grant execute on function public.ensure_day(date), public.apply_changes(jsonb, boolean) to authenticated;
revoke all on function public.log_steps(text, date, numeric) from public;
grant execute on function public.log_steps(text, date, numeric) to anon, authenticated;

-- The clock that calls send_reminders, and the piece that reaches the app. Both come with Supabase.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    grant usage on schema cron to postgres;
    grant all privileges on all tables in schema cron to postgres;
    create extension if not exists pg_net with schema extensions;
    perform cron.schedule('mothly-reminders', '* * * * *', 'select private.send_reminders()');
    -- Each run leaves a line behind: two days of them are enough.
    perform cron.schedule('mothly-tidy', '30 6 * * *', 'delete from cron.job_run_details where end_time < now() - interval ''2 days''');
  end if;
end $$;

-- So that the API sees the new columns right away.
notify pgrst, 'reload schema';
