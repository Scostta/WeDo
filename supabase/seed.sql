-- Local sample data: group "Casa" with 4 members, 5 categories and 10 tasks.
-- Sign in as any member with their email; the email lands in Mailpit
-- (http://127.0.0.1:55324). Dates are relative to the moment of `db reset`.

-- Users (magic link only, so no password).
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change, email_change_token_new
)
select
  '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email, '',
  now(), '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''
from (values
  ('a0000000-0000-4000-8000-000000000001'::uuid, 'patricia@wedo.test'),
  ('a0000000-0000-4000-8000-000000000002'::uuid, 'marcos@wedo.test'),
  ('a0000000-0000-4000-8000-000000000003'::uuid, 'lucia@wedo.test'),
  ('a0000000-0000-4000-8000-000000000004'::uuid, 'andres@wedo.test')
) as u (id, email);

insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), u.id, u.id::text, 'email',
  jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true), now(), now(), now()
from auth.users u
where u.email like '%@wedo.test';

-- Group, members, categories.
insert into tareas.groups (id, name, invite_code, created_by) values
  ('b0000000-0000-4000-8000-000000000001', 'Casa', 'CASA-4KQ7', 'a0000000-0000-4000-8000-000000000001');

insert into tareas.group_members (group_id, user_id, role, display_name) values
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'admin', 'Patricia'),
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002', 'member', 'Marcos'),
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003', 'member', 'Lucía'),
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000004', 'member', 'Andrés');

insert into tareas.categories (id, group_id, name, color, position) values
  ('c0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'Casa', 'teal', 0),
  ('c0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000001', 'Compra', 'amber', 1),
  ('c0000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000001', 'Coche', 'slate', 2),
  ('c0000000-0000-4000-8000-000000000004', 'b0000000-0000-4000-8000-000000000001', 'Planes', 'pink', 3),
  ('c0000000-0000-4000-8000-000000000005', 'b0000000-0000-4000-8000-000000000001', 'Papeleo', 'indigo', 4);

-- Tasks. `d` = today at 00:00 in Europe/Madrid (as a local timestamp).
insert into tareas.tasks (
  id, group_id, title, assignee_id, category_id, due_at, all_day, repeat_rule,
  remind_minutes, done_at, position, created_by
)
select t.id, 'b0000000-0000-4000-8000-000000000001', t.title, t.assignee, t.category,
  case when t.due is null then null else (d.d + t.due) at time zone 'Europe/Madrid' end,
  t.all_day, t.repeat_rule, t.remind,
  case when t.done is null then null else (d.d + t.done) at time zone 'Europe/Madrid' end,
  t.position, 'a0000000-0000-4000-8000-000000000001'
from (select date_trunc('day', now() at time zone 'Europe/Madrid') as d) as d,
(values
  -- Overdue: yesterday 20:00, not done.
  ('d0000000-0000-4000-8000-000000000001'::uuid, 'Arreglar la persiana', 'a0000000-0000-4000-8000-000000000002'::uuid, 'c0000000-0000-4000-8000-000000000001'::uuid, interval '-4 hours', false, null, null::integer, null::interval, 0),
  ('d0000000-0000-4000-8000-000000000002', 'Bajar la basura y el reciclaje', 'a0000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000001', interval '21 hours', false, 'daily', null, null, 1),
  ('d0000000-0000-4000-8000-000000000003', 'Llamar al fontanero', 'a0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', interval '1 day 11 hours', false, null, null, null, 2),
  ('d0000000-0000-4000-8000-000000000004', 'Comprar pan y fruta', 'a0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000002', interval '18 hours 30 minutes', false, null, 30, null, 0),
  -- Done yesterday, repeats weekly.
  ('d0000000-0000-4000-8000-000000000005', 'Hacer la compra semanal', 'a0000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-000000000002', interval '-12 hours', false, 'weekly', null, interval '-11 hours', 1),
  ('d0000000-0000-4000-8000-000000000006', 'Llevar el coche al taller', 'a0000000-0000-4000-8000-000000000004', 'c0000000-0000-4000-8000-000000000003', interval '1 day 9 hours', false, null, 60, null, 0),
  ('d0000000-0000-4000-8000-000000000007', 'Reservar cena del sábado', 'a0000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-000000000004', interval '2 days', true, null, null, null, 0),
  ('d0000000-0000-4000-8000-000000000008', 'Pagar el IBI', 'a0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000005', interval '6 days 10 hours', false, null, 1440, null, 0),
  -- No category, no date.
  ('d0000000-0000-4000-8000-000000000009', 'Renovar el DNI', 'a0000000-0000-4000-8000-000000000004', null, null, false, null, null, null, 0),
  -- No category, done today.
  ('d0000000-0000-4000-8000-000000000010', 'Regar las plantas', 'a0000000-0000-4000-8000-000000000003', null, interval '9 hours', false, null, null, interval '9 hours 15 minutes', 1)
) as t (id, title, assignee, category, due, all_day, repeat_rule, remind, done, position);

insert into tareas.task_steps (task_id, text, done, position) values
  ('d0000000-0000-4000-8000-000000000004', 'Pan de barra', true, 0),
  ('d0000000-0000-4000-8000-000000000004', 'Plátanos', true, 1),
  ('d0000000-0000-4000-8000-000000000004', 'Manzanas', false, 2),
  ('d0000000-0000-4000-8000-000000000004', 'Naranjas', false, 3),
  ('d0000000-0000-4000-8000-000000000004', 'Fresas', false, 4);

insert into tareas.task_comments (task_id, user_id, body, created_at) values
  ('d0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', '¿Llamo yo al técnico?', now() - interval '20 hours'),
  ('d0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002', 'No hace falta, lo miro yo esta semana.', now() - interval '19 hours');
