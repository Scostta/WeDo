-- Row Level Security: members read and write their group's data; admins
-- rename/delete the group; personal tables are owner-only.

-- Helpers are SECURITY DEFINER so policies on group_members don't recurse.
create function tareas.is_member(gid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from tareas.group_members
    where group_id = gid and user_id = (select auth.uid())
  );
$$;

create function tareas.is_admin(gid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from tareas.group_members
    where group_id = gid and user_id = (select auth.uid()) and role = 'admin'
  );
$$;

create function tareas.task_group(tid uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select group_id from tareas.tasks where id = tid;
$$;

revoke execute on function tareas.is_member(uuid), tareas.is_admin(uuid), tareas.task_group(uuid)
  from public, anon;
grant execute on function tareas.is_member(uuid), tareas.is_admin(uuid), tareas.task_group(uuid)
  to authenticated;

alter table tareas.groups enable row level security;
alter table tareas.group_members enable row level security;
alter table tareas.categories enable row level security;
alter table tareas.tasks enable row level security;
alter table tareas.task_steps enable row level security;
alter table tareas.task_comments enable row level security;
alter table tareas.notifications enable row level security;
alter table tareas.push_subscriptions enable row level security;
alter table tareas.notification_prefs enable row level security;

-- groups: created through create_group(); only the name is editable, by admins.
create policy "members read their groups" on tareas.groups
  for select to authenticated using (tareas.is_member(id));
create policy "admins rename the group" on tareas.groups
  for update to authenticated using (tareas.is_admin(id)) with check (tareas.is_admin(id));
create policy "admins delete the group" on tareas.groups
  for delete to authenticated using (tareas.is_admin(id));
revoke insert, update on tareas.groups from authenticated;
grant update (name) on tareas.groups to authenticated;

-- group_members: joined through create_group()/join_group(); roles change through
-- set_member_role(). A member can only edit their own display_name.
create policy "members read the member list" on tareas.group_members
  for select to authenticated using (tareas.is_member(group_id));
create policy "members edit their own name" on tareas.group_members
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke insert, update, delete on tareas.group_members from authenticated;
grant update (display_name) on tareas.group_members to authenticated;

-- categories and tasks: any member reads and writes.
create policy "members manage categories" on tareas.categories
  for all to authenticated
  using (tareas.is_member(group_id)) with check (tareas.is_member(group_id));

create policy "members read tasks" on tareas.tasks
  for select to authenticated using (tareas.is_member(group_id));
create policy "members create tasks" on tareas.tasks
  for insert to authenticated
  with check (tareas.is_member(group_id) and created_by = (select auth.uid()));
create policy "members update tasks" on tareas.tasks
  for update to authenticated
  using (tareas.is_member(group_id)) with check (tareas.is_member(group_id));
create policy "members delete tasks" on tareas.tasks
  for delete to authenticated using (tareas.is_member(group_id));
-- A task doesn't move between groups, and its author/creation date are fixed.
revoke update on tareas.tasks from authenticated;
grant update (title, assignee_id, category_id, due_at, all_day, repeat_rule, remind_minutes,
  done_at, position) on tareas.tasks to authenticated;

-- task_steps: same access as their task.
create policy "members manage steps" on tareas.task_steps
  for all to authenticated
  using (tareas.is_member(tareas.task_group(task_id)))
  with check (tareas.is_member(tareas.task_group(task_id)));

-- task_comments: members read all; each person writes and edits only their own.
create policy "members read comments" on tareas.task_comments
  for select to authenticated using (tareas.is_member(tareas.task_group(task_id)));
create policy "members comment as themselves" on tareas.task_comments
  for insert to authenticated
  with check (user_id = (select auth.uid()) and tareas.is_member(tareas.task_group(task_id)));
create policy "authors edit their comments" on tareas.task_comments
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "authors delete their comments" on tareas.task_comments
  for delete to authenticated using (user_id = (select auth.uid()));
revoke update on tareas.task_comments from authenticated;
grant update (body) on tareas.task_comments to authenticated;

-- notifications: created by the server (service role); users read, mark read, delete.
create policy "owners read notifications" on tareas.notifications
  for select to authenticated using (user_id = (select auth.uid()));
create policy "owners mark notifications read" on tareas.notifications
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "owners delete notifications" on tareas.notifications
  for delete to authenticated using (user_id = (select auth.uid()));
revoke insert, update on tareas.notifications from authenticated;
grant update (read_at) on tareas.notifications to authenticated;

-- push_subscriptions and notification_prefs: owner only.
create policy "owners manage push subscriptions" on tareas.push_subscriptions
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "owners manage notification prefs" on tareas.notification_prefs
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
