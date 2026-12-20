-- Append a minimal activity trail for sensitive registry changes.
-- The audit record stores identifiers and changed field names only, not student values.
begin;

alter table public.audit_logs enable row level security;
revoke all privileges on public.audit_logs from anon, authenticated;

create or replace function public.capture_registry_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  old_row jsonb;
  new_row jsonb;
  row_id uuid;
  changed_fields text[];
begin
  if tg_op = 'INSERT' then
    new_row := to_jsonb(new);
    select coalesce(array_agg(key order by key), '{}'::text[]) into changed_fields from jsonb_object_keys(new_row) as fields(key);
    row_id := nullif(new_row ->> 'id', '')::uuid;
  elsif tg_op = 'DELETE' then
    old_row := to_jsonb(old);
    select coalesce(array_agg(key order by key), '{}'::text[]) into changed_fields from jsonb_object_keys(old_row) as fields(key);
    row_id := nullif(old_row ->> 'id', '')::uuid;
  else
    old_row := to_jsonb(old);
    new_row := to_jsonb(new);
    select coalesce(array_agg(coalesce(n.key, o.key) order by coalesce(n.key, o.key)), '{}'::text[])
      into changed_fields
      from jsonb_each(new_row) n
      full join jsonb_each(old_row) o using (key)
      where n.value is distinct from o.value;
    row_id := nullif(new_row ->> 'id', '')::uuid;
  end if;

  insert into public.audit_logs(auth_user_id, action, entity_type, entity_id, old_values, new_values)
  values (
    auth.uid(),
    tg_op,
    tg_table_schema || '.' || tg_table_name,
    row_id,
    case when tg_op = 'INSERT' then null else jsonb_build_object('changed_fields', changed_fields) end,
    case when tg_op = 'DELETE' then null else jsonb_build_object('changed_fields', changed_fields) end
  );
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

revoke all on function public.capture_registry_audit() from public, anon, authenticated;

create or replace function public.get_registry_audit(p_limit integer default 100)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare result jsonb;
begin
  if not exists (
    select 1 from public.staff_profiles sp
    join public.user_roles ur on ur.staff_id = sp.id
    join public.role_permissions rp on rp.role_id = ur.role_id
    join public.permissions p on p.id = rp.permission_id
    where sp.auth_user_id = auth.uid() and sp.is_active
      and p.permission_code = 'SETTINGS_MANAGE'
  ) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', q.id,
    'action', q.action,
    'entity_type', q.entity_type,
    'entity_id', q.entity_id,
    'changed_fields', coalesce(q.new_values -> 'changed_fields', q.old_values -> 'changed_fields', '[]'::jsonb),
    'created_at', q.created_at,
    'actor', q.actor
  ) order by q.created_at desc), '[]'::jsonb)
  into result
  from (
    select al.id, al.action, al.entity_type, al.entity_id, al.old_values, al.new_values, al.created_at, sp.full_name as actor
    from public.audit_logs al
    left join public.staff_profiles sp on sp.auth_user_id = al.auth_user_id
    order by al.created_at desc
    limit greatest(1, least(coalesce(p_limit, 100), 200))
  ) q;
  return result;
end;
$$;

revoke all on function public.get_registry_audit(integer) from public, anon, authenticated;
grant execute on function public.get_registry_audit(integer) to authenticated;

do $$
declare table_name text;
begin
  foreach table_name in array array[
    'student_files', 'student_registrations', 'student_registration_cross_references',
    'student_disciplinary_events', 'student_status_history',
    'student_file_location_assignments', 'student_file_location_events',
    'file_volumes', 'file_parts', 'file_missing_parts', 'scanned_documents', 'scan_verifications', 'programme_dividers',
    'movements', 'movement_events', 'file_requests', 'file_cross_references',
    'file_locations', 'file_location_assignments', 'file_location_history',
    'cabinets', 'sections', 'staff_profiles', 'user_roles', 'system_settings'
  ] loop
    if to_regclass(format('public.%I', table_name)) is not null then
      execute format('drop trigger if exists registry_audit_row on public.%I', table_name);
      execute format('create trigger registry_audit_row after insert or update or delete on public.%I for each row execute function public.capture_registry_audit()', table_name);
    end if;
  end loop;
end
$$;

commit;
