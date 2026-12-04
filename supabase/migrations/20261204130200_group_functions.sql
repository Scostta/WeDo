-- Group lifecycle goes through functions: an outsider can't see the group they
-- want to join, and roles must never be left without an admin.

create function tareas.new_invite_code() returns text
language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; -- 31 chars, no 0/O/1/I/L
  bytes bytea := extensions.gen_random_bytes(8);
  code text := '';
begin
  for i in 0..7 loop
    if i = 4 then code := code || '-'; end if;
    code := code || substr(alphabet, 1 + get_byte(bytes, i) % 31, 1);
  end loop;
  return code;
end;
$$;
revoke execute on function tareas.new_invite_code() from public, anon, authenticated;

create function tareas.create_group(p_name text, p_display_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  gid uuid;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  loop
    begin
      insert into tareas.groups (name, invite_code, created_by)
      values (trim(p_name), tareas.new_invite_code(), uid)
      returning id into gid;
      exit;
    exception when unique_violation then
      -- Invite code collision: try another one.
    end;
  end loop;
  insert into tareas.group_members (group_id, user_id, role, display_name)
  values (gid, uid, 'admin', trim(p_display_name));
  return gid;
end;
$$;

-- Accepts the code with any case, spaces or dashes ("casa 4kq7" works).
create function tareas.join_group(p_code text, p_display_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  raw text := regexp_replace(upper(coalesce(p_code, '')), '[^A-Z0-9]', '', 'g');
  gid uuid;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if length(raw) = 8 then
    select id into gid from tareas.groups
    where invite_code = left(raw, 4) || '-' || right(raw, 4);
  end if;
  if gid is null then
    raise exception 'invalid invite code' using errcode = 'P0002';
  end if;
  insert into tareas.group_members (group_id, user_id, role, display_name)
  values (gid, uid, 'member', trim(p_display_name))
  on conflict (group_id, user_id) do nothing;
  return gid;
end;
$$;

create function tareas.set_member_role(p_group_id uuid, p_user_id uuid, p_role text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not tareas.is_admin(p_group_id) then
    raise exception 'only admins change roles' using errcode = '42501';
  end if;
  if p_role not in ('admin', 'member') then
    raise exception 'invalid role' using errcode = '22023';
  end if;
  if p_role = 'member' and (
    select count(*) from tareas.group_members
    where group_id = p_group_id and role = 'admin' and user_id <> p_user_id
  ) = 0 then
    raise exception 'a group needs at least one admin' using errcode = 'P0001';
  end if;
  update tareas.group_members set role = p_role
  where group_id = p_group_id and user_id = p_user_id;
  if not found then
    raise exception 'not a member' using errcode = 'P0002';
  end if;
end;
$$;

revoke execute on function
  tareas.create_group(text, text),
  tareas.join_group(text, text),
  tareas.set_member_role(uuid, uuid, text)
  from public, anon;
grant execute on function
  tareas.create_group(text, text),
  tareas.join_group(text, text),
  tareas.set_member_role(uuid, uuid, text)
  to authenticated;

-- My groups with what the group switcher shows ("4 miembros · 7 pendientes").
-- security_invoker: RLS of the caller applies.
create view tareas.my_groups with (security_invoker = true) as
select
  g.id,
  g.name,
  g.invite_code,
  m.role,
  m.display_name,
  m.joined_at,
  (select count(*) from tareas.group_members x where x.group_id = g.id) as member_count,
  (select count(*) from tareas.tasks t where t.group_id = g.id and t.done_at is null) as pending_count
from tareas.groups g
join tareas.group_members m on m.group_id = g.id and m.user_id = (select auth.uid());

revoke all on tareas.my_groups from anon;
grant select on tareas.my_groups to authenticated;
