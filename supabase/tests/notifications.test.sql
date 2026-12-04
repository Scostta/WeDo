-- Notification triggers and the cron tick (pgTAP). Rolls back at the end.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;
select * from no_plan();

-- Admin A, members B and C in group G; D outside.
insert into auth.users (id, email, aud, role) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'a@n.test', 'authenticated', 'authenticated'),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'b@n.test', 'authenticated', 'authenticated'),
  ('aaaaaaaa-0000-4000-8000-000000000003', 'c@n.test', 'authenticated', 'authenticated'),
  ('aaaaaaaa-0000-4000-8000-000000000004', 'd@n.test', 'authenticated', 'authenticated');
insert into tareas.groups (id, name, invite_code, created_by) values
  ('bbbbbbbb-0000-4000-8000-000000000001', 'G', 'NNNN-2345', 'aaaaaaaa-0000-4000-8000-000000000001');
insert into tareas.group_members (group_id, user_id, role, display_name) values
  ('bbbbbbbb-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'admin', 'Ana'),
  ('bbbbbbbb-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000002', 'member', 'Bea'),
  ('bbbbbbbb-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000003', 'member', 'Carlos');

create function pg_temp.login(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
$$;
create function pg_temp.count(p_user uuid, p_type text) returns integer language sql as $$
  select count(*)::integer from tareas.notifications where user_id = p_user and type = p_type;
$$;

-- Without a signed-in person (seed, scripts) nothing is notified.
insert into tareas.tasks (group_id, title, assignee_id) values
  ('bbbbbbbb-0000-4000-8000-000000000001', 'Sin sesión', 'aaaaaaaa-0000-4000-8000-000000000002');
select is(pg_temp.count('aaaaaaaa-0000-4000-8000-000000000002', 'assigned'), 0, 'no session: seeding tasks notifies nobody');

-- ---------------------------------------------------------------------------
-- Triggers (acting as Ana)
-- ---------------------------------------------------------------------------
select pg_temp.login('aaaaaaaa-0000-4000-8000-000000000001');

insert into tareas.tasks (id, group_id, title, assignee_id) values
  ('cccccccc-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000001', 'Para Bea', 'aaaaaaaa-0000-4000-8000-000000000002'),
  ('cccccccc-0000-4000-8000-000000000002', 'bbbbbbbb-0000-4000-8000-000000000001', 'Para mí', 'aaaaaaaa-0000-4000-8000-000000000001');
reset role;

select is(pg_temp.count('aaaaaaaa-0000-4000-8000-000000000002', 'assigned'), 1, 'assigned: Bea is told about the task Ana gave her');
select is(pg_temp.count('aaaaaaaa-0000-4000-8000-000000000001', 'assigned'), 0, 'assigned: nobody is told about tasks they assign to themselves');
select is(
  (select payload->>'actor_name' from tareas.notifications where user_id = 'aaaaaaaa-0000-4000-8000-000000000002' and type = 'assigned'),
  'Ana', 'assigned: the payload names who did it');

select pg_temp.login('aaaaaaaa-0000-4000-8000-000000000001');
update tareas.tasks set assignee_id = 'aaaaaaaa-0000-4000-8000-000000000003' where id = 'cccccccc-0000-4000-8000-000000000001';
update tareas.tasks set title = 'Para Carlos' where id = 'cccccccc-0000-4000-8000-000000000001';
reset role;
select is(pg_temp.count('aaaaaaaa-0000-4000-8000-000000000003', 'assigned'), 1, 'assigned: reassigning tells the new person');
select is(pg_temp.count('aaaaaaaa-0000-4000-8000-000000000003', 'assigned'), 1, 'assigned: other edits don''t notify again');

-- The next occurrence of a repeating task is not a new assignment.
select pg_temp.login('aaaaaaaa-0000-4000-8000-000000000001');
insert into tareas.tasks (group_id, title, assignee_id, repeat_rule, repeat_of) values
  ('bbbbbbbb-0000-4000-8000-000000000001', 'Para Carlos', 'aaaaaaaa-0000-4000-8000-000000000003', 'daily', 'cccccccc-0000-4000-8000-000000000001');
reset role;
select is(pg_temp.count('aaaaaaaa-0000-4000-8000-000000000003', 'assigned'), 1, 'assigned: not for the next occurrence of a repeating task');

-- Bea comments on Carlos' task (created by Ana): Ana and Carlos are told, not Bea.
select pg_temp.login('aaaaaaaa-0000-4000-8000-000000000002');
insert into tareas.task_comments (task_id, body) values ('cccccccc-0000-4000-8000-000000000001', 'Ya voy yo');
reset role;
select is(pg_temp.count('aaaaaaaa-0000-4000-8000-000000000001', 'comment'), 1, 'comment: the creator is told');
select is(pg_temp.count('aaaaaaaa-0000-4000-8000-000000000003', 'comment'), 1, 'comment: the assignee is told');
select is(pg_temp.count('aaaaaaaa-0000-4000-8000-000000000002', 'comment'), 0, 'comment: the author is not');

-- Carlos completes it: Ana (creator) and Bea (commented) are told, not Carlos.
select pg_temp.login('aaaaaaaa-0000-4000-8000-000000000003');
update tareas.tasks set done_at = now() where id = 'cccccccc-0000-4000-8000-000000000001';
reset role;
select is(pg_temp.count('aaaaaaaa-0000-4000-8000-000000000001', 'done'), 1, 'done: the creator is told');
select is(pg_temp.count('aaaaaaaa-0000-4000-8000-000000000002', 'done'), 1, 'done: people who commented are told');
select is(pg_temp.count('aaaaaaaa-0000-4000-8000-000000000003', 'done'), 0, 'done: whoever completed it is not');

-- RLS: each person sees only their notifications; they can accept, not rewrite.
select pg_temp.login('aaaaaaaa-0000-4000-8000-000000000002');
select is((select count(*)::integer from tareas.notifications where user_id <> 'aaaaaaaa-0000-4000-8000-000000000002'), 0,
  'rls: Bea sees only her notifications');
select lives_ok($$ update tareas.notifications set responded_at = now(), read_at = now() where type = 'assigned' $$,
  'rls: Bea can accept and mark as read');
select throws_ok($$ update tareas.notifications set payload = '{}'::jsonb $$, '42501', null, 'rls: Bea cannot rewrite a notification');
select throws_ok($$ select tareas.cron_tick() $$, '42501', null, 'cron_tick: not callable by users');
reset role;

-- ---------------------------------------------------------------------------
-- cron_tick. «Now»: Friday 4 Dec 2026, 10:00 Madrid (09:00 UTC).
-- cron_tick covers every group, so checks look only at this test's people.
-- ---------------------------------------------------------------------------
create function pg_temp.mine(p_type text) returns integer language sql as $$
  select count(*)::integer from tareas.notifications where type = p_type and user_id::text like 'aaaaaaaa-%';
$$;
delete from tareas.notifications;
insert into tareas.tasks (id, group_id, title, assignee_id, created_by, due_at, all_day, remind_minutes, done_at) values
  -- Due 10:20, remind 30 min before: due now. Created by Ana, for Bea.
  ('dddddddd-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000001', 'Pronto', 'aaaaaaaa-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001', '2026-12-04 09:20+00', false, 30, null),
  -- Due 11:00, remind 30: not yet.
  ('dddddddd-0000-4000-8000-000000000002', 'bbbbbbbb-0000-4000-8000-000000000001', 'Luego', 'aaaaaaaa-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000002', '2026-12-04 10:00+00', false, 30, null),
  -- Done, no reminder, all-day: none of these.
  ('dddddddd-0000-4000-8000-000000000003', 'bbbbbbbb-0000-4000-8000-000000000001', 'Hecha', 'aaaaaaaa-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000002', '2026-12-04 09:20+00', false, 30, now()),
  ('dddddddd-0000-4000-8000-000000000004', 'bbbbbbbb-0000-4000-8000-000000000001', 'Sin aviso', 'aaaaaaaa-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000002', '2026-12-04 09:20+00', false, null, null),
  ('dddddddd-0000-4000-8000-000000000005', 'bbbbbbbb-0000-4000-8000-000000000001', 'Todo el día', 'aaaaaaaa-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000002', '2026-12-03 23:00+00', true, 30, null),
  -- Overdue yesterday, for Carlos.
  ('dddddddd-0000-4000-8000-000000000006', 'bbbbbbbb-0000-4000-8000-000000000001', 'Ayer', 'aaaaaaaa-0000-4000-8000-000000000003', 'aaaaaaaa-0000-4000-8000-000000000003', '2026-12-03 18:00+00', false, null, null);
delete from tareas.notifications; -- the inserts above notified assignments; start clean
insert into tareas.notification_prefs (user_id, daily_digest) values ('aaaaaaaa-0000-4000-8000-000000000003', false);

select lives_ok($$ select tareas.cron_tick('2026-12-04 09:00+00') $$, 'cron_tick: runs');
select is(pg_temp.mine('reminder'), 2, 'cron_tick: reminder for the assignee and the creator');
select is(
  (select array_agg(user_id order by user_id)::text from tareas.notifications where type = 'reminder' and task_id = 'dddddddd-0000-4000-8000-000000000001'),
  '{aaaaaaaa-0000-4000-8000-000000000001,aaaaaaaa-0000-4000-8000-000000000002}', 'cron_tick: reminded Ana (creator) and Bea (assignee)');
select is((select count(*)::integer from tareas.notifications where type = 'reminder' and task_id <> 'dddddddd-0000-4000-8000-000000000001'), 0,
  'cron_tick: no reminder for later, done, without reminder or all-day tasks');
select lives_ok($$ select tareas.cron_tick('2026-12-04 09:01+00') $$, 'cron_tick: runs again');
select is(pg_temp.mine('reminder'), 2, 'cron_tick: running again creates no duplicates');

-- Digest: 10:00 is inside the 9–12 window. Bea has tasks today; Carlos turned it off; Ana has nothing.
select is(
  (select array_agg(user_id)::text from tareas.notifications where type = 'daily_digest' and user_id::text like 'aaaaaaaa-%'),
  '{aaaaaaaa-0000-4000-8000-000000000002}', 'cron_tick: digest only for people with it on and something today');
select is((select (payload->>'today')::int from tareas.notifications where type = 'daily_digest' and user_id = 'aaaaaaaa-0000-4000-8000-000000000002'), 4,
  'cron_tick: digest counts today''s pending tasks');
select lives_ok($$ select tareas.cron_tick('2026-12-04 09:30+00') $$, 'cron_tick: runs later the same morning');
select is(pg_temp.mine('daily_digest'), 1, 'cron_tick: one digest per day');
select lives_ok($$ select tareas.cron_tick('2026-12-05 07:59+00') $$, 'cron_tick: runs early next day');
select is(pg_temp.mine('daily_digest'), 1, 'cron_tick: no digest before 09:00');

select * from finish();
rollback;
