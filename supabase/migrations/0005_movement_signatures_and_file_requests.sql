-- Schema foundations for signed file movements, requests and student status history.
-- RLS is enabled with no client policies so data stays fail-closed until policies/RPCs are reviewed.

create table public.student_status_history (
 id uuid primary key default gen_random_uuid(),
 student_file_id uuid not null references public.student_files(id) on delete restrict,
 student_status public.student_status not null,
 effective_month date not null check (extract(day from effective_month) = 1),
 suspension_semesters integer,
 recorded_by uuid references public.staff_profiles(id),
 recorded_at timestamptz not null default now(),
 check (
   (student_status = 'SUSPENDED' and suspension_semesters is not null and suspension_semesters between 1 and 20)
   or (student_status <> 'SUSPENDED' and suspension_semesters is null)
 )
);
create index student_status_history_file_month_idx on public.student_status_history(student_file_id, effective_month desc);
alter table public.student_status_history enable row level security;

create table public.movement_signatures (
 id uuid primary key default gen_random_uuid(),
 movement_id uuid not null references public.movements(id) on delete restrict,
 signer_role text not null check (signer_role in ('BORROWER','ISSUING_OFFICER','RETURNING_BORROWER','RECEIVING_OFFICER')),
 signer_staff_id uuid references public.staff_profiles(id),
 signer_name text not null,
 signed_at timestamptz not null default now(),
 signature_storage_path text not null unique,
 signature_sha256 text not null check (signature_sha256 ~ '^[a-f0-9]{64}$'),
 unique (movement_id, signer_role)
);
create index movement_signatures_movement_idx on public.movement_signatures(movement_id, signed_at);
alter table public.movement_signatures enable row level security;

create type public.file_request_status as enum ('NEW','IN_REVIEW','FULFILLED','DECLINED');
create table public.file_requests (
 id uuid primary key default gen_random_uuid(),
 request_code text not null unique,
 requester_name text not null check (length(trim(requester_name)) between 1 and 120),
 requester_email text not null check (length(trim(requester_email)) <= 254),
 requested_file_no text not null check (length(trim(requested_file_no)) between 1 and 80),
 purpose text not null check (length(trim(purpose)) between 1 and 1200),
 needed_by timestamptz not null,
 status public.file_request_status not null default 'NEW',
 assigned_to uuid references public.staff_profiles(id),
 staff_note text check (length(staff_note) <= 1000),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index file_requests_status_created_idx on public.file_requests(status, created_at desc);
alter table public.file_requests enable row level security;

comment on table public.student_status_history is 'Append-only lifecycle history. Access requires reviewed staff policies and audited RPCs.';
comment on table public.movement_signatures is 'Private object paths and hashes for movement sign-offs. Signature files belong in a private storage bucket.';
comment on table public.file_requests is 'Request intake and staff workflow. Public submissions require a rate-limited server endpoint; do not grant anonymous table inserts.';
