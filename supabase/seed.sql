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

-- Group and members. Its content (categories, tasks…) is in seed-casa.sql.
insert into tareas.groups (id, name, invite_code, created_by) values
  ('b0000000-0000-4000-8000-000000000001', 'Casa', 'CASA-4KQ7', 'a0000000-0000-4000-8000-000000000001');

insert into tareas.group_members (group_id, user_id, role, display_name) values
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'admin', 'Patricia'),
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002', 'member', 'Marcos'),
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003', 'member', 'Lucía'),
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000004', 'member', 'Andrés');
