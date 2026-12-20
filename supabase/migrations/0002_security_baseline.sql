-- Security baseline. All application tables are private by default.
-- Extend policies only after the approved role/permission matrix is signed off.
do $$
declare t text;
begin
  foreach t in array array[
    'schools','programmes','intakes','students','student_files','file_volumes','file_parts',
    'file_missing_parts','registry_rooms','cabinets','sections','file_locations',
    'programme_dividers','file_location_assignments','file_location_history',
    'staff_profiles','roles','user_roles','permissions','role_permissions','movements',
    'movement_events','scanned_documents','scan_verifications','register_entries',
    'file_cross_references','audit_logs','system_settings'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Authenticated users receive no automatic access from this migration.
-- Add explicit policies after implementing verified staff membership and permission helpers.
-- This intentionally fail-closed baseline prevents accidental exposure.
