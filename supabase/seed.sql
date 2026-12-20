-- Umma University Registry school reference data.
insert into public.schools (school_code,name,folder_colour) values
 ('SBIT','School of Business and Technology','Blue'),
 ('SESS','School of Education and Social Science','Yellow'),
 ('SONAM','School of Nursing','Green'),
 ('SLS','School of Law','Grey'),
 ('SSIS','School of Sharia','Orange')
on conflict (school_code) do update
set name = excluded.name, folder_colour = excluded.folder_colour;

insert into public.roles(role_name) values
 ('HEAD_OF_REGISTRY'),('RECORDS_OFFICER'),('CLERK'),('BORROWER')
on conflict (role_name) do nothing;
