-- Keep the database qualification list aligned with the Registry academic catalogue.
begin;

alter table public.student_registrations
  drop constraint if exists student_registrations_qualification_level_check,
  add constraint student_registrations_qualification_level_check
    check (qualification_level in (
      'Artisan / TVET',
      'Certificate',
      'Diploma',
      'Postgraduate Diploma',
      'Bachelor',
      'Masters',
      'PhD'
    ));

update public.programmes set level = 'Artisan / TVET' where lower(level) in ('artisan', 'tvet', 'artisan/tvet');

commit;
