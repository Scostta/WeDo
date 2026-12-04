-- tareas.is_overdue and tareas.save_categories (pgTAP). Rolls back at the end.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;
select * from no_plan();

-- is_overdue: «now» is Friday 4 Dec 2026, 12:00 in Madrid (11:00 UTC).
select is(tareas.is_overdue('2026-12-04 10:59+00', false, null, '2026-12-04 11:00+00'), true, 'is_overdue: past due time');
select is(tareas.is_overdue('2026-12-04 11:01+00', false, null, '2026-12-04 11:00+00'), false, 'is_overdue: due later today');
select is(tareas.is_overdue('2026-12-01 10:00+00', false, '2026-12-02 10:00+00', '2026-12-04 11:00+00'), false, 'is_overdue: done tasks never are');
select is(tareas.is_overdue(null, false, null, '2026-12-04 11:00+00'), false, 'is_overdue: undated tasks never are');
select is(tareas.is_overdue('2026-12-03 23:00+00', true, null, '2026-12-04 11:00+00'), false, 'is_overdue: all-day task for today is on time');
select is(tareas.is_overdue('2026-12-02 23:00+00', true, null, '2026-12-04 11:00+00'), true, 'is_overdue: all-day task for yesterday is overdue');
select is(tareas.is_overdue('2026-12-03 23:00+00', true, null, '2026-12-04 22:59+00'), false, 'is_overdue: still on time at 23:59 Madrid');
select is(tareas.is_overdue('2026-12-03 23:00+00', true, null, '2026-12-04 23:00+00'), true, 'is_overdue: overdue from 00:00 Madrid the next day');

-- save_categories fixtures.
insert into auth.users (id, email, aud, role) values
  ('11111111-1111-4111-8111-111111111111', 'member@fn.test', 'authenticated', 'authenticated'),
  ('33333333-3333-4333-8333-333333333333', 'outsider@fn.test', 'authenticated', 'authenticated');
insert into tareas.groups (id, name, invite_code, created_by) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'G', 'FFFF-2345', '11111111-1111-4111-8111-111111111111');
insert into tareas.group_members (group_id, user_id, role, display_name) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '11111111-1111-4111-8111-111111111111', 'admin', 'Member');
insert into tareas.categories (id, group_id, name, color, position) values
  ('c1111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Casa', 'teal', 0),
  ('c2222222-2222-4222-8222-222222222222', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Compra', 'amber', 1);
insert into tareas.tasks (id, group_id, title, assignee_id, category_id, created_by) values
  ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'T',
   '11111111-1111-4111-8111-111111111111', 'c2222222-2222-4222-8222-222222222222', '11111111-1111-4111-8111-111111111111');

create function pg_temp.login(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
$$;

select pg_temp.login('11111111-1111-4111-8111-111111111111');

-- Rename + recolor Casa, drop Compra, add Coche, in that order.
select lives_ok($$
  select tareas.save_categories('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '[
    {"id": "c1111111-1111-4111-8111-111111111111", "name": "Hogar", "color": "lime"},
    {"name": "Coche", "color": "slate"}
  ]'::jsonb)
$$, 'save_categories: member saves the list');
select results_eq(
  $$ select name, color, position from tareas.categories where group_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' order by position $$,
  $$ values ('Hogar'::text, 'lime'::text, 0), ('Coche'::text, 'slate'::text, 1) $$,
  'save_categories: renamed, deleted and created in order'
);
select is((select category_id from tareas.tasks where id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'), null,
  'save_categories: tasks of a deleted category go to «Sin categoría»');

-- All or nothing: an invalid color in the list changes nothing.
select throws_ok($$
  select tareas.save_categories('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '[
    {"id": "c1111111-1111-4111-8111-111111111111", "name": "Otra", "color": "lime"},
    {"name": "Mala", "color": "purple"}
  ]'::jsonb)
$$, '23514', null, 'save_categories: invalid color fails');
select results_eq(
  $$ select name from tareas.categories where group_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' order by position $$,
  $$ values ('Hogar'::text), ('Coche'::text) $$,
  'save_categories: a failed save leaves the categories as they were'
);

reset role;
select pg_temp.login('33333333-3333-4333-8333-333333333333');
select throws_ok($$ select tareas.save_categories('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '[]'::jsonb) $$,
  '42501', null, 'save_categories: outsiders cannot use it');

select * from finish();
rollback;
