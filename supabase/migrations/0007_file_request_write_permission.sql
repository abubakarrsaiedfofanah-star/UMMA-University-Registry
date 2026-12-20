-- Only senior Registry roles can change request status or staff notes.
update public.permissions
set description = 'View Registry file requests'
where permission_code = 'FILE_REQUESTS_READ';

insert into public.permissions(permission_code, description)
values ('FILE_REQUESTS_WRITE', 'Update Registry file request status and notes')
on conflict (permission_code) do update set description = excluded.description;

insert into public.role_permissions(role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.permission_code = 'FILE_REQUESTS_WRITE'
where r.role_name in ('HEAD_OF_REGISTRY','RECORDS_OFFICER')
on conflict do nothing;
