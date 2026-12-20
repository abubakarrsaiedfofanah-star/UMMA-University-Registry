-- Extend qualification history and align suspension length with Registry policy.
begin;

do $$
begin
  if exists (select 1 from public.student_disciplinary_events where action = 'SUSPENDED' and suspension_semesters > 3)
     or exists (select 1 from public.student_status_history where student_status = 'SUSPENDED' and suspension_semesters > 3) then
    raise exception 'Review suspension records longer than three semesters before applying migration 0013.';
  end if;
end
$$;

update public.student_registrations set qualification_level = 'Bachelor' where qualification_level = 'Degree';
update public.programmes set level = 'Bachelor' where level = 'Degree';
alter table public.student_registrations
  drop constraint if exists student_registrations_qualification_level_check,
  add constraint student_registrations_qualification_level_check
    check (qualification_level in ('Certificate','Diploma','Postgraduate Diploma','Bachelor','Masters','PhD'));

do $$
declare constraint_row record;
begin
  for constraint_row in
    select conname from pg_constraint
    where conrelid = 'public.student_disciplinary_events'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%suspension_semesters%'
  loop
    execute format('alter table public.student_disciplinary_events drop constraint %I', constraint_row.conname);
  end loop;
  for constraint_row in
    select conname from pg_constraint
    where conrelid = 'public.student_status_history'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%suspension_semesters%'
  loop
    execute format('alter table public.student_status_history drop constraint %I', constraint_row.conname);
  end loop;
end
$$;

alter table public.student_disciplinary_events
  add constraint student_disciplinary_suspension_term_check
  check ((action = 'SUSPENDED' and starting_semester is not null and suspension_semesters is not null and suspension_semesters between 1 and 3)
      or (action = 'EXPELLED' and suspension_semesters is null));
alter table public.student_status_history
  add constraint student_status_history_suspension_term_check
  check ((student_status = 'SUSPENDED' and suspension_semesters is not null and suspension_semesters between 1 and 3)
      or (student_status <> 'SUSPENDED' and suspension_semesters is null));

create unique index student_registrations_id_file_unique
  on public.student_registrations(id, student_file_id);
create table public.student_registration_cross_references (
  student_file_id uuid not null references public.student_files(id) on delete restrict,
  prior_registration_id uuid not null,
  next_registration_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (prior_registration_id),
  unique (next_registration_id),
  check (prior_registration_id <> next_registration_id),
  foreign key (prior_registration_id, student_file_id)
    references public.student_registrations(id, student_file_id) on delete restrict,
  foreign key (next_registration_id, student_file_id)
    references public.student_registrations(id, student_file_id) on delete restrict
);
create index student_registration_cross_references_next_idx
  on public.student_registration_cross_references(next_registration_id);
create index student_registration_cross_references_file_idx
  on public.student_registration_cross_references(student_file_id);
alter table public.student_registration_cross_references enable row level security;

comment on table public.student_registration_cross_references is
  'Links successive course registrations kept in the same physical student folder and location.';

commit;
