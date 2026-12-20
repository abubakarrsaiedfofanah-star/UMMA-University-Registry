-- Separate student export privilege from ordinary file editing and make audit
-- entries append-only. Apply only after reviewing the staff role matrix.
begin;

insert into public.permissions(permission_code, description)
values ('STUDENTS_EXPORT', 'Export student registry data to CSV or spreadsheet')
on conflict (permission_code) do update set description = excluded.description;

insert into public.role_permissions(role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.permission_code = 'STUDENTS_EXPORT'
where r.role_name in ('HEAD_OF_REGISTRY', 'RECORDS_OFFICER')
on conflict do nothing;

create or replace function public.prevent_audit_log_mutation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  raise exception 'Registry audit records are append-only' using errcode = '42501';
end;
$$;

revoke all on function public.prevent_audit_log_mutation() from public, anon, authenticated;
drop trigger if exists registry_audit_append_only on public.audit_logs;
create trigger registry_audit_append_only
before update or delete on public.audit_logs
for each row execute function public.prevent_audit_log_mutation();

commit;
