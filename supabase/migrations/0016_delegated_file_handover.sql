-- Record a separately signed representative at physical collection.
-- The signer image must live in private Supabase Storage; the browser must not
-- write these columns directly. Existing table privileges remain revoked.
alter table public.movements
  add column if not exists collected_by_name text,
  add column if not exists collection_signature_storage_path text,
  add column if not exists collection_signature_sha256 text,
  add column if not exists collection_signed_at timestamptz,
  add column if not exists returner_role text not null default 'BORROWER';

alter table public.movements
  drop constraint if exists movements_collection_signature_complete;
alter table public.movements
  add constraint movements_collection_signature_complete check (
    (collected_by_name is null and collection_signature_storage_path is null and collection_signature_sha256 is null and collection_signed_at is null)
    or
    (collected_by_name is not null
      and length(trim(collected_by_name)) between 1 and 120
      and collection_signature_storage_path is not null
      and collection_signature_sha256 is not null
      and collection_signature_sha256 ~ '^[a-f0-9]{64}$'
      and collection_signed_at is not null)
  );

create unique index if not exists movements_collection_signature_path_uidx
  on public.movements(collection_signature_storage_path)
  where collection_signature_storage_path is not null;

alter table public.movements
  drop constraint if exists movements_returner_role_check;
alter table public.movements
  add constraint movements_returner_role_check
  check (returner_role in ('BORROWER','AUTHORIZED_DELEGATE'));

comment on column public.movements.collected_by_name is
  'Named delegate who physically collected a file for the authorised borrower.';
comment on column public.movements.collection_signature_storage_path is
  'Private storage object path for the collector handover signature; accessible only through reviewed Registry RPCs.';
comment on column public.movements.returner_role is
  'Identifies whether the return signer is the borrower or their authorised representative.';
