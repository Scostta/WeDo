-- RLS tests (pgTAP). Run with `pnpm test:db`. Everything rolls back at the end.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;

select * from no_plan();

-- ---------------------------------------------------------------------------
-- Fixtures (as postgres, RLS bypassed): admin + member in group G, an outsider,
-- and a second group H the member doesn't belong to.
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, aud, role) values
  ('11111111-1111-4111-8111-111111111111', 'admin@rls.test', 'authenticated', 'authenticated'),
  ('22222222-2222-4222-8222-222222222222', 'member@rls.test', 'authenticated', 'authenticated'),
  ('33333333-3333-4333-8333-333333333333', 'outsider@rls.test', 'authenticated', 'authenticated');

insert into tareas.groups (id, name, invite_code, created_by) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'G', 'GGGG-2345', '11111111-1111-4111-8111-111111111111'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'H', 'HHHH-2345', '33333333-3333-4333-8333-333333333333');

insert into tareas.group_members (group_id, user_id, role, display_name) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '11111111-1111-4111-8111-111111111111', 'admin', 'Admin'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '22222222-2222-4222-8222-222222222222', 'member', 'Member'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '33333333-3333-4333-8333-333333333333', 'admin', 'Outsider');

insert into tareas.categories (id, group_id, name, color) values
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Casa', 'teal'),
  ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Otra', 'pink');

insert into tareas.tasks (id, group_id, title, assignee_id, category_id, created_by) values
  ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Tarea G',
   '22222222-2222-4222-8222-222222222222', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
   '11111111-1111-4111-8111-111111111111');

insert into tareas.task_steps (task_id, text) values ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'Paso');
insert into tareas.task_comments (task_id, user_id, body) values
  ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', '11111111-1111-4111-8111-111111111111', 'Hola');

insert into tareas.notifications (user_id, group_id, type) values
  ('11111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'assigned');
insert into tareas.push_subscriptions (user_id, endpoint, p256dh, auth) values
  ('11111111-1111-4111-8111-111111111111', 'https://push.test/admin', 'k', 'a');
insert into tareas.notification_prefs (user_id) values ('11111111-1111-4111-8111-111111111111');

create function pg_temp.login(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
$$;

-- ---------------------------------------------------------------------------
-- Outsider: authenticated, but not a member of G.
-- ---------------------------------------------------------------------------
select pg_temp.login('33333333-3333-4333-8333-333333333333');

select is_empty($$ select 1 from tareas.groups where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' $$, 'outsider: cannot read the group');
select is_empty($$ select 1 from tareas.group_members where group_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' $$, 'outsider: cannot read members');
select is_empty($$ select 1 from tareas.categories where group_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' $$, 'outsider: cannot read categories');
select is_empty($$ select 1 from tareas.tasks where group_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' $$, 'outsider: cannot read tasks');
select is_empty($$ select 1 from tareas.task_steps $$, 'outsider: cannot read steps');
select is_empty($$ select 1 from tareas.task_comments $$, 'outsider: cannot read comments');
select is_empty($$ select 1 from tareas.my_groups where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' $$, 'outsider: group not in my_groups');
select is_empty($$ select 1 from tareas.notifications $$, 'outsider: cannot read others'' notifications');
select is_empty($$ select 1 from tareas.push_subscriptions $$, 'outsider: cannot read others'' push subscriptions');
select is_empty($$ select 1 from tareas.notification_prefs $$, 'outsider: cannot read others'' prefs');

select throws_ok($$ insert into tareas.groups (name, invite_code) values ('X', 'XXXX-2345') $$, '42501', null, 'outsider: cannot insert groups directly');
select throws_ok($$ insert into tareas.group_members (group_id, user_id, display_name) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '33333333-3333-4333-8333-333333333333', 'Yo') $$, '42501', null, 'outsider: cannot add themselves as member');
select throws_ok($$ insert into tareas.categories (group_id, name, color) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'X', 'teal') $$, '42501', null, 'outsider: cannot create categories');
select throws_ok($$ insert into tareas.tasks (group_id, title, assignee_id) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'X', '22222222-2222-4222-8222-222222222222') $$, '42501', null, 'outsider: cannot create tasks');
select throws_ok($$ insert into tareas.task_steps (task_id, text) values ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'X') $$, '42501', null, 'outsider: cannot add steps');
select throws_ok($$ insert into tareas.task_comments (task_id, body) values ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'X') $$, '42501', null, 'outsider: cannot comment');
select throws_ok($$ insert into tareas.notification_prefs (user_id) values ('11111111-1111-4111-8111-111111111111') $$, '42501', null, 'outsider: cannot write others'' prefs');
select throws_ok($$ insert into tareas.push_subscriptions (user_id, endpoint, p256dh, auth) values ('11111111-1111-4111-8111-111111111111', 'https://push.test/x', 'k', 'a') $$, '42501', null, 'outsider: cannot write others'' push subscriptions');

select is_empty($$ update tareas.groups set name = 'hack' where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' returning 1 $$, 'outsider: cannot rename the group');
select is_empty($$ update tareas.group_members set display_name = 'hack' where group_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' returning 1 $$, 'outsider: cannot edit members');
select is_empty($$ update tareas.categories set name = 'hack' where group_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' returning 1 $$, 'outsider: cannot edit categories');
select is_empty($$ update tareas.tasks set title = 'hack' where id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee' returning 1 $$, 'outsider: cannot edit tasks');
select is_empty($$ update tareas.task_steps set done = true returning 1 $$, 'outsider: cannot edit steps');
select is_empty($$ update tareas.notifications set read_at = now() returning 1 $$, 'outsider: cannot mark others'' notifications');
select is_empty($$ delete from tareas.tasks where id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee' returning 1 $$, 'outsider: cannot delete tasks');
select is_empty($$ delete from tareas.categories where id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc' returning 1 $$, 'outsider: cannot delete categories');
select is_empty($$ delete from tareas.task_steps returning 1 $$, 'outsider: cannot delete steps');
select is_empty($$ delete from tareas.task_comments returning 1 $$, 'outsider: cannot delete comments');
select is_empty($$ delete from tareas.groups where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' returning 1 $$, 'outsider: cannot delete the group');
select is_empty($$ delete from tareas.push_subscriptions returning 1 $$, 'outsider: cannot delete others'' push subscriptions');

select throws_ok($$ select tareas.join_group('ZZZZ-9999', 'Yo') $$, 'P0002', null, 'join_group: unknown code fails');
select throws_ok($$ select tareas.set_member_role('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '33333333-3333-4333-8333-333333333333', 'admin') $$, '42501', null, 'outsider: cannot make themselves admin');
select throws_ok($$ select tareas.new_invite_code() $$, '42501', null, 'invite code generator is not callable');

-- ---------------------------------------------------------------------------
-- Member (not admin) of G.
-- ---------------------------------------------------------------------------
reset role;
select pg_temp.login('22222222-2222-4222-8222-222222222222');

select is((select count(*) from tareas.tasks)::int, 1, 'member: reads the group tasks');
select is((select count(*) from tareas.task_comments)::int, 1, 'member: reads comments');
select is((select member_count from tareas.my_groups where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')::int, 2, 'member: my_groups counts members');
select lives_ok($$ insert into tareas.categories (group_id, name, color) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Nueva', 'lime') $$, 'member: creates categories');
select lives_ok($$ update tareas.tasks set done_at = now() where id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee' $$, 'member: completes tasks');
select lives_ok($$ update tareas.group_members set display_name = 'Yo mismo' where user_id = '22222222-2222-4222-8222-222222222222' $$, 'member: renames themselves');

select is_empty($$ update tareas.group_members set display_name = 'hack' where user_id = '11111111-1111-4111-8111-111111111111' returning 1 $$, 'member: cannot rename others');
select throws_ok($$ update tareas.group_members set role = 'admin' where user_id = '22222222-2222-4222-8222-222222222222' $$, '42501', null, 'member: cannot change own role directly');
select throws_ok($$ select tareas.set_member_role('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '22222222-2222-4222-8222-222222222222', 'admin') $$, '42501', null, 'member: cannot change roles');
select is_empty($$ update tareas.groups set name = 'hack' where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' returning 1 $$, 'member: cannot rename the group');
select is_empty($$ delete from tareas.groups where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' returning 1 $$, 'member: cannot delete the group');
select throws_ok($$ update tareas.groups set invite_code = 'HACK-2345' $$, '42501', null, 'member: cannot change the invite code');
select throws_ok($$ update tareas.tasks set group_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' $$, '42501', null, 'member: cannot move a task to another group');

select throws_ok($$ insert into tareas.tasks (group_id, title, assignee_id) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'X', '33333333-3333-4333-8333-333333333333') $$, '23503', null, 'tasks: assignee must be a group member');
select throws_ok($$ insert into tareas.tasks (group_id, title, assignee_id, category_id) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'X', '22222222-2222-4222-8222-222222222222', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd') $$, '23503', null, 'tasks: category must be from the same group');
select throws_ok($$ insert into tareas.task_comments (task_id, user_id, body) values ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', '11111111-1111-4111-8111-111111111111', 'Suplantado') $$, '42501', null, 'comments: cannot comment as someone else');
select is_empty($$ update tareas.task_comments set body = 'hack' returning 1 $$, 'comments: cannot edit others'' comments');

-- ---------------------------------------------------------------------------
-- Admin of G.
-- ---------------------------------------------------------------------------
reset role;
select pg_temp.login('11111111-1111-4111-8111-111111111111');

select throws_ok($$ select tareas.set_member_role('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '11111111-1111-4111-8111-111111111111', 'member') $$, 'P0001', null, 'admin: cannot demote the last admin');
select lives_ok($$ select tareas.set_member_role('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '22222222-2222-4222-8222-222222222222', 'admin') $$, 'admin: promotes a member');
select lives_ok($$ update tareas.groups set name = 'G2' where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' $$, 'admin: renames the group');

-- Deleting a category leaves its tasks without category.
select lives_ok($$ delete from tareas.categories where id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc' $$, 'member: deletes a category');
select is((select category_id from tareas.tasks where id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'), null, 'deleted category leaves task with category_id = null');

select isnt_empty($$ delete from tareas.groups where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' returning 1 $$, 'admin: deletes the group');
reset role;
select is((select count(*) from tareas.tasks where group_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')::int, 0, 'deleting the group removes its tasks');

-- ---------------------------------------------------------------------------
-- Joining with a code (outsider joins H's sibling: create a fresh group).
-- ---------------------------------------------------------------------------
select pg_temp.login('33333333-3333-4333-8333-333333333333');
select lives_ok($$ select tareas.create_group('Viaje', 'Yo') $$, 'create_group: works for any signed-in user');
select is((select role from tareas.my_groups where name = 'Viaje'), 'admin', 'create_group: creator is admin');
select matches((select invite_code from tareas.my_groups where name = 'Viaje'), '^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$', 'create_group: generates a valid invite code');

reset role;
select pg_temp.login('22222222-2222-4222-8222-222222222222');
select lives_ok($$ select tareas.join_group(' hhhh 2345 ', 'Yo') $$, 'join_group: accepts code with spaces and lower case');
select is((select role from tareas.my_groups where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), 'member', 'join_group: joins as member');

-- ---------------------------------------------------------------------------
-- anon: no access at all.
-- ---------------------------------------------------------------------------
reset role;
set local role anon;
select throws_ok($$ select 1 from tareas.tasks $$, '42501', null, 'anon: no access to the schema');
select throws_ok($$ select tareas.join_group('HHHH-2345', 'X') $$, '42501', null, 'anon: cannot call join_group');

select * from finish();
rollback;
