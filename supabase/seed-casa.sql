-- «Casa» content: categories, tasks, steps and comments.
-- Idempotent: it first empties the group (and puts its name, code and members
-- back), so the e2e tests run it before each run without touching other
-- groups, users or sessions. Dates are relative to when it runs.

delete from tareas.tasks where group_id = 'b0000000-0000-4000-8000-000000000001';
delete from tareas.categories where group_id = 'b0000000-0000-4000-8000-000000000001';
update tareas.groups set name = 'Casa', invite_code = 'CASA-4KQ7'
where id = 'b0000000-0000-4000-8000-000000000001';
update tareas.group_members m set role = s.role, display_name = s.display_name
from (values
  ('a0000000-0000-4000-8000-000000000001'::uuid, 'admin', 'Patricia'),
  ('a0000000-0000-4000-8000-000000000002'::uuid, 'member', 'Marcos'),
  ('a0000000-0000-4000-8000-000000000003'::uuid, 'member', 'Lucía'),
  ('a0000000-0000-4000-8000-000000000004'::uuid, 'member', 'Andrés')
) as s (user_id, role, display_name)
where m.group_id = 'b0000000-0000-4000-8000-000000000001' and m.user_id = s.user_id;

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
