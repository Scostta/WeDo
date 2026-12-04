-- All WeDo tables. RLS and policies live in the next migration.

create table tareas.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 60),
  -- Format XXXX-XXXX, unambiguous alphabet (no 0/O, 1/I/L).
  invite_code text not null unique
    check (invite_code ~ '^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$'),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table tareas.group_members (
  group_id uuid not null references tareas.groups (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('admin', 'member')),
  -- Per-group name: it's what the quick-add parser matches against.
  display_name text not null check (char_length(trim(display_name)) between 1 and 40),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index on tareas.group_members (user_id);

create table tareas.categories (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references tareas.groups (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 40),
  color text not null check (color in ('teal', 'amber', 'slate', 'pink', 'indigo', 'lime')),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  -- Target of the composite FK from tasks (category must be in the task's group).
  unique (group_id, id)
);

create table tareas.tasks (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references tareas.groups (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 200),
  assignee_id uuid not null,
  category_id uuid,
  due_at timestamptz,
  all_day boolean not null default false,
  repeat_rule text check (repeat_rule in ('daily', 'weekly', 'monthly')),
  remind_minutes integer check (remind_minutes >= 0),
  done_at timestamptz,
  position integer not null default 0,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  -- The assignee must be a member of the task's group.
  foreign key (group_id, assignee_id) references tareas.group_members (group_id, user_id),
  -- The category must belong to the task's group; deleting it leaves "Sin categoría".
  foreign key (group_id, category_id) references tareas.categories (group_id, id)
    on delete set null (category_id)
);
create index on tareas.tasks (group_id, assignee_id);
create index on tareas.tasks (group_id, category_id);
create index on tareas.tasks (due_at) where done_at is null;

create table tareas.task_steps (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references tareas.tasks (id) on delete cascade,
  text text not null check (char_length(trim(text)) between 1 and 200),
  done boolean not null default false,
  position integer not null default 0
);
create index on tareas.task_steps (task_id);

create table tareas.task_comments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references tareas.tasks (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index on tareas.task_comments (task_id);

create table tareas.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  group_id uuid references tareas.groups (id) on delete cascade,
  type text not null check (type in ('assigned', 'reminder', 'done', 'comment', 'daily_digest')),
  task_id uuid references tareas.tasks (id) on delete cascade,
  payload jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on tareas.notifications (user_id, created_at desc);

create table tareas.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create index on tareas.push_subscriptions (user_id);

create table tareas.notification_prefs (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  on_assign boolean not null default true,
  on_remind boolean not null default true,
  on_done boolean not null default true,
  on_comment boolean not null default true,
  daily_digest boolean not null default true,
  default_remind_minutes integer default 30 check (default_remind_minutes >= 0),
  quiet_from time,
  quiet_to time
);
