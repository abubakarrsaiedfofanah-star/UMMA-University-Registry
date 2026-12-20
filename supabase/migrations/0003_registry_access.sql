-- Role lookup and controlled settings access for authenticated registry staff.
-- Student and file tables remain fail-closed under 0002_security_baseline.sql.
insert into public.permissions(permission_code, description) values
  ('DASHBOARD_VIEW', 'Open the registry dashboard'),
  ('STUDENTS_READ', 'View student records'),
  ('FILES_READ', 'View student file records'),
  ('FILES_WRITE', 'Create and update student file records'),
  ('FILES_CLOSE', 'Close student files'),
  ('FILES_RECONSTRUCT', 'Reconstruct missing student files'),
  ('FILES_TRANSFER', 'Transfer student files'),
  ('LOCATIONS_READ', 'View physical file locations'),
  ('LOCATIONS_WRITE', 'Manage physical locations'),
  ('MOVEMENTS_READ', 'View file movements'),
  ('MOVEMENTS_WRITE', 'Issue and return files'),
  ('BARCODES_USE', 'Generate registry barcodes'),
  ('ARCHIVE_READ', 'View digital archive records'),
  ('ARCHIVE_WRITE', 'Manage digital archive records'),
  ('REPORTS_VIEW', 'View registry reports'),
  ('STAFF_READ', 'View staff access information'),
  ('STAFF_MANAGE_ROLES', 'Manage registry role assignments'),
  ('SETTINGS_MANAGE', 'Update approved registry settings')
on conflict (permission_code) do update set description = excluded.description;

with grants(role_name, permission_code) as (
  values
    ('HEAD_OF_REGISTRY','DASHBOARD_VIEW'),('HEAD_OF_REGISTRY','STUDENTS_READ'),('HEAD_OF_REGISTRY','FILES_READ'),('HEAD_OF_REGISTRY','FILES_WRITE'),('HEAD_OF_REGISTRY','FILES_CLOSE'),('HEAD_OF_REGISTRY','FILES_RECONSTRUCT'),('HEAD_OF_REGISTRY','FILES_TRANSFER'),('HEAD_OF_REGISTRY','LOCATIONS_READ'),('HEAD_OF_REGISTRY','LOCATIONS_WRITE'),('HEAD_OF_REGISTRY','MOVEMENTS_READ'),('HEAD_OF_REGISTRY','MOVEMENTS_WRITE'),('HEAD_OF_REGISTRY','BARCODES_USE'),('HEAD_OF_REGISTRY','ARCHIVE_READ'),('HEAD_OF_REGISTRY','ARCHIVE_WRITE'),('HEAD_OF_REGISTRY','REPORTS_VIEW'),('HEAD_OF_REGISTRY','STAFF_READ'),('HEAD_OF_REGISTRY','STAFF_MANAGE_ROLES'),('HEAD_OF_REGISTRY','SETTINGS_MANAGE'),
    ('RECORDS_OFFICER','DASHBOARD_VIEW'),('RECORDS_OFFICER','STUDENTS_READ'),('RECORDS_OFFICER','FILES_READ'),('RECORDS_OFFICER','FILES_WRITE'),('RECORDS_OFFICER','FILES_CLOSE'),('RECORDS_OFFICER','FILES_RECONSTRUCT'),('RECORDS_OFFICER','FILES_TRANSFER'),('RECORDS_OFFICER','LOCATIONS_READ'),('RECORDS_OFFICER','LOCATIONS_WRITE'),('RECORDS_OFFICER','MOVEMENTS_READ'),('RECORDS_OFFICER','MOVEMENTS_WRITE'),('RECORDS_OFFICER','BARCODES_USE'),('RECORDS_OFFICER','ARCHIVE_READ'),('RECORDS_OFFICER','ARCHIVE_WRITE'),('RECORDS_OFFICER','REPORTS_VIEW'),
    ('CLERK','DASHBOARD_VIEW'),('CLERK','STUDENTS_READ'),('CLERK','FILES_READ'),('CLERK','FILES_WRITE'),('CLERK','LOCATIONS_READ'),('CLERK','LOCATIONS_WRITE'),('CLERK','MOVEMENTS_READ'),('CLERK','MOVEMENTS_WRITE'),('CLERK','BARCODES_USE'),('CLERK','ARCHIVE_READ'),('CLERK','ARCHIVE_WRITE'),('CLERK','REPORTS_VIEW'),
    ('BORROWER','DASHBOARD_VIEW'),('BORROWER','MOVEMENTS_READ')
)
insert into public.role_permissions(role_id, permission_id)
select r.id, p.id from grants g
join public.roles r on r.role_name = g.role_name
join public.permissions p on p.permission_code = g.permission_code
on conflict do nothing;

create or replace function public.get_my_registry_access()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'roles', coalesce((
      select jsonb_agg(distinct r.role_name order by r.role_name)
      from public.staff_profiles sp
      join public.user_roles ur on ur.staff_id = sp.id
      join public.roles r on r.id = ur.role_id
      where sp.auth_user_id = auth.uid() and sp.is_active
    ), '[]'::jsonb),
    'permissions', coalesce((
      select jsonb_agg(distinct p.permission_code order by p.permission_code)
      from public.staff_profiles sp
      join public.user_roles ur on ur.staff_id = sp.id
      join public.role_permissions rp on rp.role_id = ur.role_id
      join public.permissions p on p.id = rp.permission_id
      where sp.auth_user_id = auth.uid() and sp.is_active
    ), '[]'::jsonb)
  );
$$;

create or replace function public.get_registry_settings()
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
    join public.roles r on r.id = ur.role_id
    join public.role_permissions rp on rp.role_id = r.id
    join public.permissions p on p.id = rp.permission_id
    where sp.auth_user_id = auth.uid() and sp.is_active
      and p.permission_code = 'SETTINGS_MANAGE'
  ) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  select coalesce(jsonb_object_agg(setting_key, setting_value), '{}'::jsonb)
    into result from public.system_settings
    where setting_key in ('folder_colours');
  return result;
end;
$$;

create or replace function public.get_registry_staff()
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
    join public.roles r on r.id = ur.role_id
    join public.role_permissions rp on rp.role_id = r.id
    join public.permissions p on p.id = rp.permission_id
    where sp.auth_user_id = auth.uid() and sp.is_active
      and p.permission_code = 'STAFF_READ'
  ) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', sp.id, 'staff_number', sp.staff_number, 'full_name', sp.full_name,
    'email', sp.email, 'is_active', sp.is_active,
    'roles', coalesce((select jsonb_agg(r.role_name order by r.role_name)
      from public.user_roles ur join public.roles r on r.id = ur.role_id
      where ur.staff_id = sp.id), '[]'::jsonb)
  ) order by sp.full_name), '[]'::jsonb)
  into result from public.staff_profiles sp;
  return result;
end;
$$;

create or replace function public.set_registry_staff_role(p_staff_id uuid, p_role_name text, p_enabled boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid;
  target_role_id uuid;
  target_staff_id uuid;
  was_assigned boolean;
  active_head_count integer;
begin
  select sp.id into actor_id
  from public.staff_profiles sp
  join public.user_roles ur on ur.staff_id = sp.id
  join public.roles r on r.id = ur.role_id
  join public.role_permissions rp on rp.role_id = r.id
  join public.permissions p on p.id = rp.permission_id
  where sp.auth_user_id = auth.uid() and sp.is_active
    and p.permission_code = 'STAFF_MANAGE_ROLES'
  limit 1;
  if actor_id is null then raise exception 'Not authorized' using errcode = '42501'; end if;
  if p_role_name is null or p_enabled is null or p_role_name not in ('HEAD_OF_REGISTRY','RECORDS_OFFICER','CLERK','BORROWER') then
    raise exception 'Invalid role change' using errcode = '22023';
  end if;
  select sp.id into target_staff_id from public.staff_profiles sp
    where sp.id = p_staff_id and sp.is_active for update;
  if target_staff_id is null then raise exception 'Active staff profile not found' using errcode = '22023'; end if;
  if exists(select 1 from public.staff_profiles sp where sp.id = target_staff_id and sp.auth_user_id = auth.uid()) then
    raise exception 'Self role changes are not permitted' using errcode = '42501';
  end if;
  select r.id into target_role_id from public.roles r where r.role_name = p_role_name;
  select exists(select 1 from public.user_roles ur where ur.staff_id = target_staff_id and ur.role_id = target_role_id) into was_assigned;
  if p_enabled and not was_assigned then
    insert into public.user_roles(staff_id, role_id) values(target_staff_id, target_role_id);
  elsif not p_enabled and was_assigned then
    if p_role_name = 'HEAD_OF_REGISTRY' then
      perform pg_advisory_xact_lock(hashtext('umma-registry-head-role'));
      select count(distinct sp.id) into active_head_count
      from public.staff_profiles sp join public.user_roles ur on ur.staff_id = sp.id
      join public.roles r on r.id = ur.role_id
      where sp.is_active and r.role_name = 'HEAD_OF_REGISTRY';
      if active_head_count <= 1 then raise exception 'Cannot remove the last active Head of Registry' using errcode = '23514'; end if;
    end if;
    delete from public.user_roles where staff_id = target_staff_id and role_id = target_role_id;
  else
    return;
  end if;
  insert into public.audit_logs(auth_user_id, action, entity_type, entity_id, old_values, new_values)
  values (auth.uid(), case when p_enabled then 'GRANT_ROLE' else 'REVOKE_ROLE' end,
    'staff_role', target_staff_id,
    case when was_assigned then jsonb_build_object('role', p_role_name) else null end,
    case when p_enabled then jsonb_build_object('role', p_role_name) else null end);
end;
$$;

create or replace function public.save_registry_setting(p_key text, p_value jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare staff_profile_id uuid; old_setting_value jsonb;
begin
  select sp.id into staff_profile_id
  from public.staff_profiles sp
  join public.user_roles ur on ur.staff_id = sp.id
  join public.roles r on r.id = ur.role_id
  join public.role_permissions rp on rp.role_id = r.id
  join public.permissions p on p.id = rp.permission_id
  where sp.auth_user_id = auth.uid() and sp.is_active
    and p.permission_code = 'SETTINGS_MANAGE'
  limit 1;

  if staff_profile_id is null then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_key is distinct from 'folder_colours' or jsonb_typeof(p_value) is distinct from 'object' then
    raise exception 'Unsupported setting' using errcode = '22023';
  end if;
  if jsonb_object_length(p_value) <> 5 then
    raise exception 'Provide one folder colour for each school' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_each_text(p_value) item
    where item.key not in ('SBIT','SESS','SONAM','SLS','SSIS')
      or item.value not in ('Blue','Green','Yellow','Orange','Grey','Red','Purple','White')
  ) then
    raise exception 'Invalid folder colour mapping' using errcode = '22023';
  end if;

  select setting_value into old_setting_value from public.system_settings
    where setting_key = p_key for update;

  insert into public.system_settings(setting_key, setting_value, updated_at, updated_by)
  values (p_key, p_value, now(), staff_profile_id)
  on conflict (setting_key) do update
    set setting_value = excluded.setting_value,
        updated_at = excluded.updated_at,
        updated_by = excluded.updated_by;

  insert into public.audit_logs(auth_user_id, action, entity_type, old_values, new_values)
  values (auth.uid(), 'UPDATE', 'system_setting',
    case when old_setting_value is null then null else jsonb_build_object('key', p_key, 'value', old_setting_value) end,
    jsonb_build_object('key', p_key, 'value', p_value));
end;
$$;

revoke all on function public.get_my_registry_access() from public, anon;
revoke all on function public.get_registry_settings() from public, anon;
revoke all on function public.get_registry_staff() from public, anon;
revoke all on function public.set_registry_staff_role(uuid, text, boolean) from public, anon;
revoke all on function public.save_registry_setting(text, jsonb) from public, anon;
grant execute on function public.get_my_registry_access() to authenticated;
grant execute on function public.get_registry_settings() to authenticated;
grant execute on function public.get_registry_staff() to authenticated;
grant execute on function public.set_registry_staff_role(uuid, text, boolean) to authenticated;
grant execute on function public.save_registry_setting(text, jsonb) to authenticated;
