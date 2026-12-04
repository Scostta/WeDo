-- The overdue rule in one place (see CLAUDE.md), for the cron (phase 6) and
-- insights (phase 7): not done and its due time has passed; an all-day task
-- stays on time until its day (in Europe/Madrid) is over.
create function tareas.is_overdue(
  p_due_at timestamptz,
  p_all_day boolean,
  p_done_at timestamptz,
  p_at timestamptz default now()
) returns boolean
language sql stable set search_path = '' as $$
  select p_done_at is null and p_due_at is not null and case
    when p_all_day then (p_due_at at time zone 'Europe/Madrid')::date < (p_at at time zone 'Europe/Madrid')::date
    else p_due_at < p_at
  end;
$$;
revoke execute on function tareas.is_overdue(timestamptz, boolean, timestamptz, timestamptz) from public, anon;
grant execute on function tareas.is_overdue(timestamptz, boolean, timestamptz, timestamptz) to authenticated, service_role;

-- The category editor saves the whole list in one transaction: categories
-- missing from the list are deleted (their tasks go to «Sin categoría»), the
-- rest are updated and the new ones created, in list order. All or nothing.
-- SECURITY INVOKER: the caller's RLS and the table checks apply.
create function tareas.save_categories(p_group_id uuid, p_categories jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  item jsonb;
  pos integer := 0;
  keep uuid[] := '{}';
begin
  if not tareas.is_member(p_group_id) then
    raise exception 'not a member of the group' using errcode = '42501';
  end if;

  for item in select value from jsonb_array_elements(p_categories) loop
    if item->>'id' is not null then
      keep := keep || (item->>'id')::uuid;
    end if;
  end loop;

  delete from tareas.categories where group_id = p_group_id and not (id = any (keep));

  for item in select value from jsonb_array_elements(p_categories) loop
    if item->>'id' is not null then
      update tareas.categories
      set name = item->>'name', color = item->>'color', position = pos
      where id = (item->>'id')::uuid and group_id = p_group_id;
    else
      insert into tareas.categories (group_id, name, color, position)
      values (p_group_id, item->>'name', item->>'color', pos);
    end if;
    pos := pos + 1;
  end loop;
end;
$$;
revoke execute on function tareas.save_categories(uuid, jsonb) from public, anon;
grant execute on function tareas.save_categories(uuid, jsonb) to authenticated;
