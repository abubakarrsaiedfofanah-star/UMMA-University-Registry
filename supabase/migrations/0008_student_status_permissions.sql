-- Student lifecycle and disciplinary status details are restricted to senior Registry staff.
insert into public.permissions(permission_code, description) values
 ('STUDENTS_STATUS_READ', 'View confidential student status history'),
 ('STUDENTS_STATUS_WRITE', 'Record student status history and suspension terms')
on conflict (permission_code) do update set description = excluded.description;

insert into public.role_permissions(role_id, permission_id)
select r.id, p.id
from public.roles r
cross join public.permissions p
where r.role_name in ('HEAD_OF_REGISTRY','RECORDS_OFFICER')
  and p.permission_code in ('STUDENTS_STATUS_READ','STUDENTS_STATUS_WRITE')
on conflict do nothing;
