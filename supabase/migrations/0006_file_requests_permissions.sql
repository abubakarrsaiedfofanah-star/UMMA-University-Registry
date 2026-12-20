-- File request inbox is for internal Registry roles. Borrowers may submit requests
-- through an approved intake endpoint but do not receive inbox access.
insert into public.permissions(permission_code, description)
values ('FILE_REQUESTS_READ', 'Review and manage Registry file requests')
on conflict (permission_code) do update set description = excluded.description;

insert into public.role_permissions(role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.permission_code = 'FILE_REQUESTS_READ'
where r.role_name in ('HEAD_OF_REGISTRY','RECORDS_OFFICER','CLERK')
on conflict do nothing;
