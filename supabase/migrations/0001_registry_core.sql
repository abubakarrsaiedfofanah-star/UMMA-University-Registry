-- UMMA Registry core schema. Review with the university before production use.
create extension if not exists pgcrypto;

create type public.file_status as enum ('ACTIVE','OUT','INCOMPLETE','MISSING','CLOSED','RECONSTRUCTED','TRANSFERRED');
create type public.student_status as enum ('CURRENT','DEFERRED','WITHDRAWN','DISCONTINUED','GRADUATED');
create type public.scan_status as enum ('NOT-SCANNED','SCANNED','VERIFIED');
create type public.file_part_code as enum ('A','B','C','D','E','F');
create type public.movement_status as enum ('ISSUED','RETURNED','CANCELLED');

create table public.schools (
 id uuid primary key default gen_random_uuid(),
 school_code text not null unique check (school_code ~ '^S[A-Z]+$'),
 name text not null,
 folder_colour text,
 created_at timestamptz not null default now()
);

create table public.programmes (
 id uuid primary key default gen_random_uuid(),
 programme_code text not null unique,
 school_id uuid not null references public.schools(id),
 level text not null,
 mode text not null check (mode in ('FULL-TIME','ODEL')),
 is_running boolean not null default true,
 created_at timestamptz not null default now()
);

create table public.intakes (
 id uuid primary key default gen_random_uuid(),
 intake_code text not null unique,
 start_date date,
 end_date date,
 sticker_colour text,
 created_at timestamptz not null default now()
);

create table public.students (
 id uuid primary key default gen_random_uuid(),
 student_number text unique,
 full_name text not null,
 email text,
 phone text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table public.student_files (
 id uuid primary key default gen_random_uuid(),
 file_no text not null unique,
 student_id uuid not null references public.students(id),
 admission_no text not null,
 admission_year integer not null check (admission_year between 1900 and 2200),
 programme_id uuid not null references public.programmes(id),
 intake_id uuid not null references public.intakes(id),
 file_status public.file_status not null default 'ACTIVE',
 student_status public.student_status not null default 'CURRENT',
 scan_status public.scan_status not null default 'NOT-SCANNED',
 opened_at date not null default current_date,
 closed_at date,
 created_at timestamptz not null default now(),
 created_by uuid,
 constraint file_no_format check (file_no ~ '^[A-Z0-9]+/[0-9]{4}/[A-Z0-9-]+$')
);
create index student_files_student_idx on public.student_files(student_id);
create index student_files_programme_idx on public.student_files(programme_id);
create index student_files_intake_idx on public.student_files(intake_id);

create table public.file_volumes (
 id uuid primary key default gen_random_uuid(),
 student_file_id uuid not null references public.student_files(id),
 volume_number integer not null check (volume_number > 0),
 volume_status text not null default 'ACTIVE',
 created_at timestamptz not null default now(),
 unique(student_file_id, volume_number)
);

create table public.file_parts (
 id uuid primary key default gen_random_uuid(),
 volume_id uuid not null references public.file_volumes(id),
 part_code public.file_part_code not null,
 folio_from integer,
 folio_to integer,
 is_complete boolean not null default false,
 check (folio_from is null or folio_from > 0),
 check (folio_to is null or folio_to >= folio_from),
 unique(volume_id, part_code)
);

create table public.file_missing_parts (
 id uuid primary key default gen_random_uuid(),
 file_part_id uuid not null references public.file_parts(id),
 description text not null,
 reported_by uuid,
 reported_at timestamptz not null default now(),
 resolved_at timestamptz,
 resolved_by uuid
);

create table public.registry_rooms (
 id uuid primary key default gen_random_uuid(),
 room_code text not null unique,
 room_name text not null
);
create table public.cabinets (
 id uuid primary key default gen_random_uuid(),
 room_id uuid not null references public.registry_rooms(id),
 school_id uuid not null references public.schools(id),
 cabinet_code text not null,
 unique(room_id, school_id, cabinet_code)
);
create table public.sections (
 id uuid primary key default gen_random_uuid(),
 cabinet_id uuid not null references public.cabinets(id),
 section_number integer not null check(section_number between 1 and 6),
 capacity integer not null check(capacity > 0),
 unique(cabinet_id, section_number)
);
create table public.file_locations (
 id uuid primary key default gen_random_uuid(),
 section_id uuid not null references public.sections(id),
 position_number integer not null check(position_number > 0),
 unique(section_id, position_number)
);
create table public.programme_dividers (
 id uuid primary key default gen_random_uuid(),
 section_id uuid not null references public.sections(id),
 programme_id uuid not null references public.programmes(id),
 divider_code text not null unique,
 created_at timestamptz not null default now(),
 unique(section_id, programme_id)
);
create table public.file_location_assignments (
 id uuid primary key default gen_random_uuid(),
 volume_id uuid not null references public.file_volumes(id),
 location_id uuid not null references public.file_locations(id),
 assigned_at timestamptz not null default now(),
 released_at timestamptz,
 assigned_by uuid,
 check(released_at is null or released_at >= assigned_at)
);
create unique index one_current_volume_location on public.file_location_assignments(volume_id) where released_at is null;
create unique index one_volume_per_current_position on public.file_location_assignments(location_id) where released_at is null;

create table public.file_location_history (
 id uuid primary key default gen_random_uuid(),
 volume_id uuid not null references public.file_volumes(id),
 old_location_id uuid references public.file_locations(id),
 new_location_id uuid references public.file_locations(id),
 changed_by uuid,
 reason text not null,
 changed_at timestamptz not null default now()
);

create table public.staff_profiles (
 id uuid primary key default gen_random_uuid(),
 auth_user_id uuid not null unique references auth.users(id) on delete restrict,
 staff_number text unique,
 full_name text not null,
 department text not null default 'Registry',
 email text not null,
 is_active boolean not null default true,
 created_at timestamptz not null default now()
);
create table public.roles (
 id uuid primary key default gen_random_uuid(),
 role_name text not null unique check(role_name in ('HEAD_OF_REGISTRY','RECORDS_OFFICER','CLERK','BORROWER'))
);
create table public.user_roles (
 staff_id uuid not null references public.staff_profiles(id),
 role_id uuid not null references public.roles(id),
 primary key(staff_id, role_id)
);
create table public.permissions (
 id uuid primary key default gen_random_uuid(),
 permission_code text not null unique,
 description text not null
);
create table public.role_permissions (
 role_id uuid not null references public.roles(id),
 permission_id uuid not null references public.permissions(id),
 primary key(role_id, permission_id)
);

create table public.movements (
 id uuid primary key default gen_random_uuid(),
 movement_code text not null unique,
 volume_id uuid not null references public.file_volumes(id),
 borrower_id uuid not null references public.staff_profiles(id),
 issued_by uuid not null references public.staff_profiles(id),
 date_out timestamptz not null default now(),
 date_due timestamptz not null,
 date_in timestamptz,
 status public.movement_status not null default 'ISSUED',
 check(date_due >= date_out),
 check(date_in is null or date_in >= date_out)
);
create unique index one_open_movement_per_volume on public.movements(volume_id) where status='ISSUED';

create table public.movement_events (
 id uuid primary key default gen_random_uuid(),
 movement_id uuid not null references public.movements(id),
 event_type text not null check(event_type in ('ISSUED','RETURNED','CANCELLED','DUE_DATE_CHANGED')),
 officer_id uuid references public.staff_profiles(id),
 event_date timestamptz not null default now(),
 remarks text
);

create table public.scanned_documents (
 id uuid primary key default gen_random_uuid(),
 volume_id uuid not null references public.file_volumes(id),
 part_code public.file_part_code not null,
 document_name text not null,
 storage_path text not null unique,
 mime_type text not null check(mime_type='application/pdf'),
 file_size_bytes bigint not null check(file_size_bytes > 0),
 checksum_sha256 text,
 uploaded_by uuid references public.staff_profiles(id),
 uploaded_at timestamptz not null default now(),
 version_number integer not null default 1 check(version_number > 0)
);
create table public.scan_verifications (
 id uuid primary key default gen_random_uuid(),
 document_id uuid not null references public.scanned_documents(id),
 verified_by uuid not null references public.staff_profiles(id),
 verification_status text not null check(verification_status in ('VERIFIED','REJECTED')),
 verified_at timestamptz not null default now(),
 remarks text
);

create table public.register_entries (
 id uuid primary key default gen_random_uuid(),
 register_code text not null check(register_code in ('MOV','ACC','MFL','TRF','SCN','CON','COR','KEY')),
 entry_number integer not null,
 entry_year integer not null,
 student_file_id uuid references public.student_files(id),
 movement_id uuid references public.movements(id),
 officer_id uuid references public.staff_profiles(id),
 entry_date timestamptz not null default now(),
 remarks text,
 unique(register_code, entry_year, entry_number)
);

create table public.file_cross_references (
 id uuid primary key default gen_random_uuid(),
 old_file_no text not null,
 new_file_no text not null references public.student_files(file_no),
 reason text not null,
 approved_by uuid references public.staff_profiles(id),
 created_at timestamptz not null default now(),
 check(old_file_no <> new_file_no)
);

create table public.audit_logs (
 id uuid primary key default gen_random_uuid(),
 auth_user_id uuid,
 action text not null,
 entity_type text not null,
 entity_id uuid,
 old_values jsonb,
 new_values jsonb,
 created_at timestamptz not null default now()
);
create index audit_logs_entity_idx on public.audit_logs(entity_type, entity_id);
create index audit_logs_created_idx on public.audit_logs(created_at desc);

create table public.system_settings (
 setting_key text primary key,
 setting_value jsonb not null,
 updated_at timestamptz not null default now(),
 updated_by uuid references public.staff_profiles(id)
);
