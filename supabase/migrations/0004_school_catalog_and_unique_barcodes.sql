-- Align reference schools with the University's five schools.
insert into public.schools (school_code, name, folder_colour) values
  ('SBIT', 'School of Business and Technology', 'Blue'),
  ('SESS', 'School of Education and Social Science', 'Yellow'),
  ('SONAM', 'School of Nursing', 'Green'),
  ('SLS', 'School of Law', 'Grey'),
  ('SSIS', 'School of Sharia', 'Orange')
on conflict (school_code) do update
set name = excluded.name,
    folder_colour = excluded.folder_colour;

-- Refuse to continue if legacy data would make two equivalent barcodes.
do $$
begin
  if exists (
    select 1 from public.student_files
    group by upper(trim(file_no))
    having count(*) > 1
  ) then
    raise exception 'Duplicate permanent file IDs exist. Resolve them before installing barcode uniqueness.';
  end if;
end
$$;

-- A barcode is the normalized permanent file ID. Derive it in the database so
-- clients cannot supply a different barcode or assign the same code twice.
alter table public.student_files
  add column if not exists barcode_value text generated always as (upper(trim(file_no))) stored;

create unique index if not exists student_files_barcode_value_uidx
  on public.student_files (barcode_value);

comment on column public.student_files.barcode_value is
  'Canonical CODE128 barcode value derived from file_no; unique index prevents duplicate barcode identities.';
