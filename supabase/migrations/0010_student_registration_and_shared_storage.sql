-- One physical student folder can carry successive, globally unique registrations.
-- Cabinets are shared; programmes and schools are recorded on each file/registration.
begin;

do $$
begin
  if exists (select 1 from public.student_files group by student_id having count(*) > 1) then
    raise exception 'Merge duplicate student files into one physical folder per student before applying migration 0010.';
  end if;
  if exists (select 1 from public.student_files group by upper(admission_no) having count(*) > 1) then
    raise exception 'Resolve duplicate registration numbers before applying migration 0010.';
  end if;
  if exists (select 1 from public.student_files where student_status = 'PAST')
     or exists (select 1 from public.student_status_history where student_status = 'PAST') then
    raise exception 'Review legacy PAST records and classify them as GRADUATED, WITHDRAWN or DISCONTINUED before migration 0010.';
  end if;
  if exists (select 1 from public.student_files sf where sf.student_status in ('SUSPENDED','EXPELLED') and not exists (select 1 from public.student_status_history h where h.student_file_id = sf.id and h.student_status = sf.student_status)) then
    raise exception 'Add dated history for current suspensions/expulsions before migration 0010.';
  end if;
  if exists (select 1 from public.file_locations where position_number > 60) then
    raise exception 'Reassign positions above 60 before applying migration 0010.';
  end if;
  if exists (select 1 from public.cabinets group by cabinet_code having count(*) > 1) then
    raise exception 'Cabinet codes must be globally unique because they appear in location stickers.';
  end if;
end $$;

alter table public.cabinets
  drop constraint if exists cabinets_room_id_school_id_cabinet_code_key;
alter table public.cabinets
  drop constraint if exists cabinets_school_id_fkey;
alter table public.cabinets drop column if exists school_id;
alter table public.cabinets
  add constraint cabinets_code_unique unique (cabinet_code),
  add constraint cabinets_code_format check (cabinet_code ~ '^C[0-9]{2}$');

alter table public.sections drop constraint if exists sections_capacity_check;
update public.sections set capacity = 60 where capacity <> 60;
alter table public.sections add constraint sections_capacity_check check (capacity = 60);
insert into public.sections(cabinet_id, section_number, capacity)
select c.id, section_no, 60 from public.cabinets c cross join generate_series(1, 6) section_no
on conflict (cabinet_id, section_number) do nothing;

alter table public.file_locations drop constraint if exists file_locations_position_number_check;
alter table public.file_locations add constraint file_locations_position_number_check check (position_number between 1 and 60);
insert into public.file_locations(section_id, position_number)
select s.id, position_no from public.sections s cross join generate_series(1, 60) position_no
on conflict (section_id, position_number) do nothing;

alter table public.student_files drop constraint if exists file_no_format;
alter table public.student_files add constraint file_no_format
  check (file_no ~ '^(UMF-[0-9]{6,}|[A-Z0-9]+/[0-9]{4}/[A-Z0-9-]+)$');

create unique index if not exists one_physical_folder_per_student
  on public.student_files(student_id);
create unique index student_files_current_registration_unique
  on public.student_files(upper(admission_no));

create table public.student_registrations (
  id uuid primary key default gen_random_uuid(),
  student_file_id uuid not null references public.student_files(id) on delete restrict,
  registration_no text not null unique check (registration_no = upper(btrim(registration_no)) and registration_no ~ '^[A-Z0-9/-]+$'),
  programme_id uuid not null references public.programmes(id),
  intake_id uuid not null references public.intakes(id),
  qualification_level text not null check (qualification_level in ('Certificate','Diploma','Degree')),
  academic_status public.student_status not null default 'CURRENT',
  started_on date not null,
  ended_on date,
  is_current boolean not null default true,
  created_at timestamptz not null default now(),
  check (ended_on is null or ended_on >= started_on),
  check ((is_current and ended_on is null) or not is_current),
  check (academic_status not in ('PAST','SUSPENDED','EXPELLED'))
);
create unique index one_current_registration_per_physical_file
  on public.student_registrations(student_file_id) where is_current;
create index student_registrations_file_history_idx
  on public.student_registrations(student_file_id, started_on desc);

insert into public.student_registrations
  (student_file_id, registration_no, programme_id, intake_id, qualification_level, academic_status, started_on, is_current)
select sf.id, sf.admission_no, sf.programme_id, sf.intake_id,
       case when p.level in ('Certificate','Diploma','Degree') then p.level else 'Degree' end,
       case sf.student_status when 'SUSPENDED' then 'CURRENT'::public.student_status when 'EXPELLED' then 'DISCONTINUED'::public.student_status else sf.student_status end,
       make_date(sf.admission_year, 1, 1), true
from public.student_files sf
join public.programmes p on p.id = sf.programme_id
;

create table public.student_disciplinary_events (
  id uuid primary key default gen_random_uuid(),
  student_file_id uuid not null references public.student_files(id) on delete restrict,
  registration_id uuid references public.student_registrations(id) on delete restrict,
  action text not null check (action in ('SUSPENDED','EXPELLED')),
  effective_on date not null,
  starting_semester text check (starting_semester in ('JAN-APR','MAY-AUG','SEP-DEC')),
  suspension_semesters integer,
  reason text,
  recorded_by uuid references public.staff_profiles(id),
  recorded_at timestamptz not null default now(),
  check ((action = 'SUSPENDED' and starting_semester is not null and suspension_semesters is not null and suspension_semesters between 1 and 20)
      or (action = 'EXPELLED' and suspension_semesters is null))
);
create index student_disciplinary_events_file_idx
  on public.student_disciplinary_events(student_file_id, effective_on desc);

insert into public.student_disciplinary_events
  (student_file_id, registration_id, action, effective_on, starting_semester, suspension_semesters, recorded_by, recorded_at)
select h.student_file_id, r.id, h.student_status::text,
       h.effective_month,
       case when extract(month from h.effective_month) <= 4 then 'JAN-APR'
            when extract(month from h.effective_month) <= 8 then 'MAY-AUG' else 'SEP-DEC' end,
       h.suspension_semesters, h.recorded_by, h.recorded_at
from public.student_status_history h
join public.student_registrations r on r.student_file_id = h.student_file_id and r.is_current
where h.student_status in ('SUSPENDED','EXPELLED');

update public.student_files set student_status = case student_status
  when 'SUSPENDED' then 'CURRENT'::public.student_status
  when 'EXPELLED' then 'DISCONTINUED'::public.student_status
  else student_status end
where student_status in ('SUSPENDED','EXPELLED');
alter table public.student_files add constraint student_files_academic_status_check
  check (student_status not in ('PAST','SUSPENDED','EXPELLED'));

-- A physical folder occupies one numbered position regardless of how many registrations it has.
create table public.student_file_location_assignments (
  id uuid primary key default gen_random_uuid(),
  student_file_id uuid not null references public.student_files(id) on delete restrict,
  location_id uuid not null references public.file_locations(id) on delete restrict,
  assigned_at timestamptz not null default now(),
  released_at timestamptz,
  assigned_by uuid references public.staff_profiles(id),
  check (released_at is null or released_at >= assigned_at)
);
create unique index one_current_position_per_student_file
  on public.student_file_location_assignments(student_file_id) where released_at is null;
create unique index one_current_file_per_storage_position
  on public.student_file_location_assignments(location_id) where released_at is null;

create table public.student_file_location_events (
  id uuid primary key default gen_random_uuid(),
  student_file_id uuid not null references public.student_files(id) on delete restrict,
  old_location_id uuid references public.file_locations(id),
  new_location_id uuid references public.file_locations(id),
  changed_by uuid references public.staff_profiles(id),
  reason text not null,
  changed_at timestamptz not null default now()
);

insert into public.student_file_location_assignments(student_file_id, location_id, assigned_at, released_at, assigned_by)
select distinct on (sf.id) sf.id, la.location_id, la.assigned_at, null, la.assigned_by
from public.student_files sf
join public.file_volumes v on v.student_file_id = sf.id
join public.file_location_assignments la on la.volume_id = v.id and la.released_at is null
order by sf.id, la.assigned_at desc;

-- New tables deliberately have no client policies until reviewed server-side flows exist.
alter table public.student_registrations enable row level security;
alter table public.student_disciplinary_events enable row level security;
alter table public.student_file_location_assignments enable row level security;
alter table public.student_file_location_events enable row level security;

commit;
