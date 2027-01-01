begin;

-- Keep one indexed document for each physical file part and explicit version.
-- If old rows conflict, stop for a Registry review instead of deleting scans.
do $$
begin
  if exists (
    select 1
    from public.scanned_documents
    group by volume_id, part_code, version_number
    having count(*) > 1
  ) then
    raise exception 'Duplicate scanned document versions exist. Review the conflicting file part records before applying this migration.';
  end if;
end;
$$;

create unique index if not exists scanned_documents_part_version_uidx
  on public.scanned_documents (volume_id, part_code, version_number);

comment on index public.scanned_documents_part_version_uidx is
  'Prevents duplicate scans for the same physical volume part and version; later rescans must increment version_number.';

commit;
