# Registry security and operations

## Data boundary

The browser demo stores sample files, cabinet assignments, movements, and requests in local storage. It is for demonstration only. Do not enter real student data in the demo. The web client has no service-role key; Supabase table access remains revoked from `anon` and `authenticated` by migration `0011_api_privilege_lockdown.sql` until reviewed role-specific database operations are implemented.

Authenticated access is resolved through `get_my_registry_access()`. The database remains fail-closed when a staff profile is inactive, missing, or has no role. UI permission checks are for navigation and usability; PostgreSQL policies and privileged functions are the security boundary.

## Audit trail

Migration `0013_registry_audit_triggers.sql` records insert, update, and delete activity for student, discipline, location, movement, request, cabinet, staff-role, and settings tables. It stores the actor, table, row identifier, action, and changed field names. It deliberately omits student values from the audit record. Audit logs have no browser grants.

## Before real records are used

1. Apply and review all migrations in a non-production Supabase project, including `0013`.
2. Implement and threat-review permission-checked RPCs for every read and write flow; connect the application repository to those RPCs. Do not add direct browser table grants or a service-role key to a `VITE_` variable.
3. Verify RLS, role changes, CSV imports, registration uniqueness, barcode uniqueness, and location capacity under each staff role.
4. Configure backups, restore checks, retention, monitoring, and incident response before importing student records.

## Daily registry checks

- Review overdue and due-soon borrowing alerts.
- Assign unlocated files and monitor sections at 90% capacity.
- Review duplicate/conflicting rows before accepting CSV imports.
- Keep issue, return, and physical-location changes in the movement and activity history.

The browser Settings backup and restore tools apply only to sample demo data in that browser. They are not the university database backup plan. Migration `0015_delegated_file_handover.sql` adds server-side storage metadata for collector signatures; privileges remain revoked until a reviewed, permission-checked RPC is implemented. The current app still has no registry repository for student, cabinet, movement, or request data, so do not connect real records by adding broad SQL grants.
