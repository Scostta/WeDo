-- Notifications: created by triggers (assigned, done, comment) and by the
-- every-minute tick (reminders, daily digest). Every notification is stored
-- for the bell; push is just another way of delivering it (see lib/push).

-- The next occurrence of a repeating task points to the one it comes from:
-- no «te han asignado» for it, and a cheap way to avoid duplicates.
alter table tareas.tasks
  add column repeat_of uuid references tareas.tasks (id) on delete set null;
create index on tareas.tasks (repeat_of) where repeat_of is not null;

alter table tareas.notifications
  -- One notification per key («reminder:<task>:<user>:<due>», «digest:<user>:<day>»).
  add column dedupe_key text unique,
  -- Push handled (sent, or skipped by preferences/age). Null: pending.
  add column pushed_at timestamptz,
  -- «Aceptar» on an assignment.
  add column responded_at timestamptz;
create index on tareas.notifications (created_at) where pushed_at is null;
grant update (responded_at) on tareas.notifications to authenticated;

alter publication supabase_realtime add table tareas.notifications;

-- Display name of someone in a group (for the notification text).
create function tareas.member_name(p_group uuid, p_user uuid) returns text
language sql stable security definer set search_path = '' as $$
  select display_name from tareas.group_members where group_id = p_group and user_id = p_user;
$$;
revoke execute on function tareas.member_name(uuid, uuid) from public, anon, authenticated;

-- Assigned (new task or new person, never to yourself; not for the next
-- occurrence of a repeating task) and done (to the people taking part:
-- creator, assignee and commenters, except whoever completed it).
-- Changes made without a signed-in person (seed, scripts) notify nobody.
create function tareas.notify_task_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  base jsonb := jsonb_build_object(
    'actor_id', actor,
    'actor_name', tareas.member_name(new.group_id, actor),
    'title', new.title,
    'due_at', new.due_at,
    'all_day', new.all_day
  );
begin
  if actor is null then
    return new;
  end if;

  if (tg_op = 'INSERT' and new.repeat_of is null or tg_op = 'UPDATE' and new.assignee_id is distinct from old.assignee_id)
     and new.assignee_id is distinct from actor then
    insert into tareas.notifications (user_id, group_id, type, task_id, payload)
    values (new.assignee_id, new.group_id, 'assigned', new.id, base);
  end if;

  if tg_op = 'UPDATE' and old.done_at is null and new.done_at is not null then
    insert into tareas.notifications (user_id, group_id, type, task_id, payload)
    select p.user_id, new.group_id, 'done', new.id, base
    from (
      select new.created_by as user_id
      union select new.assignee_id
      union select c.user_id from tareas.task_comments c where c.task_id = new.id
    ) p
    where p.user_id is not null
      and p.user_id is distinct from actor
      and exists (select 1 from tareas.group_members m where m.group_id = new.group_id and m.user_id = p.user_id);
  end if;
  return new;
end;
$$;

create trigger notify_task_change
after insert or update of assignee_id, done_at on tareas.tasks
for each row execute function tareas.notify_task_change();

-- Comment on my tasks: to the assignee and the creator, except the author.
create function tareas.notify_comment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  t tareas.tasks;
begin
  if auth.uid() is null then
    return new; -- seed, scripts: nobody to notify about
  end if;
  select * into t from tareas.tasks where id = new.task_id;
  insert into tareas.notifications (user_id, group_id, type, task_id, payload)
  select p.user_id, t.group_id, 'comment', t.id, jsonb_build_object(
    'actor_id', new.user_id,
    'actor_name', tareas.member_name(t.group_id, new.user_id),
    'title', t.title,
    'comment', left(new.body, 140)
  )
  from (select t.assignee_id as user_id union select t.created_by) p
  where p.user_id is not null
    and p.user_id <> new.user_id
    and exists (select 1 from tareas.group_members m where m.group_id = t.group_id and m.user_id = p.user_id);
  return new;
end;
$$;

create trigger notify_comment
after insert on tareas.task_comments
for each row execute function tareas.notify_comment();

revoke execute on function tareas.notify_task_change(), tareas.notify_comment() from public, anon, authenticated;

-- The every-minute tick (called by /api/cron/tick with the service role).
-- Idempotent: dedupe_key makes a second run a no-op.
--  * Reminders `remind_minutes` before a timed task is due, to its assignee
--    and its creator (not for done or all-day tasks, nor more than 1 h late).
--  * Daily digest between 09:00 and 12:00 Madrid time, once a day, to whoever
--    has it on (default: on) and something due today or overdue.
create function tareas.cron_tick(p_now timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  reminders integer;
  digests integer := 0;
  v_local_now timestamp := p_now at time zone 'Europe/Madrid';
  v_today date := (p_now at time zone 'Europe/Madrid')::date;
begin
  insert into tareas.notifications (user_id, group_id, type, task_id, payload, dedupe_key)
  select p.user_id, t.group_id, 'reminder', t.id,
    jsonb_build_object('title', t.title, 'due_at', t.due_at, 'remind_minutes', t.remind_minutes),
    format('reminder:%s:%s:%s', t.id, p.user_id, extract(epoch from t.due_at)::bigint)
  from tareas.tasks t
  cross join lateral (select t.assignee_id as user_id union select t.created_by) p
  where t.done_at is null
    and not t.all_day
    and t.remind_minutes is not null
    and t.due_at - make_interval(mins => t.remind_minutes) <= p_now
    and t.due_at > p_now - interval '1 hour'
    and p.user_id is not null
    and exists (select 1 from tareas.group_members m where m.group_id = t.group_id and m.user_id = p.user_id)
  on conflict (dedupe_key) do nothing;
  get diagnostics reminders = row_count;

  if v_local_now::time >= time '09:00' and v_local_now::time < time '12:00' then
    insert into tareas.notifications (user_id, group_id, type, task_id, payload, dedupe_key)
    select s.user_id, null, 'daily_digest', null,
      jsonb_build_object('today', s.today, 'overdue', s.overdue, 'day', v_today),
      format('digest:%s:%s', s.user_id, v_today)
    from (
      select t.assignee_id as user_id,
        count(*) filter (where (t.due_at at time zone 'Europe/Madrid')::date = v_today) as today,
        count(*) filter (where tareas.is_overdue(t.due_at, t.all_day, t.done_at, p_now)) as overdue
      from tareas.tasks t
      where t.done_at is null and t.due_at is not null
      group by t.assignee_id
    ) s
    left join tareas.notification_prefs np on np.user_id = s.user_id
    where coalesce(np.daily_digest, true) and (s.today > 0 or s.overdue > 0)
    on conflict (dedupe_key) do nothing;
    get diagnostics digests = row_count;
  end if;

  return jsonb_build_object('reminders', reminders, 'digests', digests);
end;
$$;
revoke execute on function tareas.cron_tick(timestamptz) from public, anon, authenticated;
grant execute on function tareas.cron_tick(timestamptz) to service_role;

-- A browser can only push to one person: saving its subscription moves it to
-- whoever is signed in now (someone else may have used the same browser).
create function tareas.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  delete from tareas.push_subscriptions where endpoint = p_endpoint;
  insert into tareas.push_subscriptions (user_id, endpoint, p256dh, auth)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth);
end;
$$;
revoke execute on function tareas.save_push_subscription(text, text, text) from public, anon;
grant execute on function tareas.save_push_subscription(text, text, text) to authenticated;

-- The clock: pg_cron calls /api/cron/tick every minute through pg_net.
-- URL and secret come from Vault (wedo_cron_url, wedo_cron_secret); while
-- they aren't set, the job does nothing. Locally: `pnpm cron:local`.
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

create function tareas.request_tick() returns void
language plpgsql security definer set search_path = '' as $$
declare
  url text;
  secret text;
begin
  select decrypted_secret into url from vault.decrypted_secrets where name = 'wedo_cron_url';
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'wedo_cron_secret';
  if url is null or secret is null then
    return;
  end if;
  perform net.http_post(
    url := url,
    headers := jsonb_build_object('Authorization', 'Bearer ' || secret, 'Content-Type', 'application/json'),
    body := '{}'::jsonb,
    timeout_milliseconds := 25000
  );
end;
$$;
revoke execute on function tareas.request_tick() from public, anon, authenticated;

select cron.schedule('wedo-tick', '* * * * *', 'select tareas.request_tick()');
