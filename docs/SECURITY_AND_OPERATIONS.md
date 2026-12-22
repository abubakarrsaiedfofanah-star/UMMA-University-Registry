# Registry security and operations

## Data boundary

The browser demo stores sample files, cabinet assignments, movements, and requests in local storage. It is for demonstration only. Do not enter real student data in the demo. The web client has no service-role key; Supabase table access remains revoked from `anon` and `authenticated` by migration `0012_api_privilege_lockdown.sql` until reviewed role-specific database operations are implemented.

The demo approval flow now creates a random, single-use signing token. Its public landing page does not reveal request details or start the timer until the borrower presses **Start signing**; the demo then allows ten minutes to finish and invalidates the token after signing. New links expire after seven days if not started, and Registry can reissue a link. Demo token and signature data remain in that browser's local storage, so this is not a production or cross-device security boundary. Production must store only a token hash, atomically start and consume the session on the server, rate-limit public operations, and store signatures in private storage. WhatsApp and email actions in the demo only prepare a message for Registry staff to send.

Authenticated access is resolved through `get_my_registry_access()`. The database remains fail-closed when a staff profile is inactive, missing, or has no role. UI permission checks are for navigation and usability; PostgreSQL policies and privileged functions are the security boundary.

## Audit trail

Migration `0014_registry_audit_triggers.sql` records insert, update, and delete activity for student, discipline, location, movement, request, cabinet, staff-role, and settings tables. It stores the actor, table, row identifier, action, and changed field names. It deliberately omits student values from the audit record. Audit logs have no browser grants.

Audit records are append-only under migration `0017_audit_immutability_and_student_exports.sql`, and student exports have a separate permission. The university has not supplied an approved retention schedule. Do not add automatic deletion for student records, signatures, or audit events until the records owner and university policy approve the retention periods and legal holds.

## Before real records are used

## Supabase connection check

The web client reads only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from
`apps/web/.env.local`. The publishable/anon key is expected in a browser client;
never put a service-role key in any `VITE_` variable. The Settings page's **Test
secure connection** action checks the signed-in session and the existing
`get_my_registry_access()` RPC. A successful check confirms authentication and
the staff access lookup only; it does not mean Registry records are connected.

The application still uses browser-local demo storage for student files,
locations, borrowing and public requests. Keep demo mode separate from real
records until permission-checked read/write RPCs have been implemented for each
workflow and reviewed against the role matrix. Do not add broad table grants to
make the UI appear connected.

To configure the connection, copy `.env.example` to `apps/web/.env.local`, enter
the Supabase project URL and publishable/anon key, and restart the Vite server.
Apply migrations in order in a non-production project first. Create and invite
staff through a trusted administrator process, then use Settings to verify the
protected staff access RPC. No production project credentials are checked into
this repository.

1. Apply and review all migrations in a non-production Supabase project, including `0014`.
2. Implement and threat-review permission-checked RPCs for every read and write flow; connect the application repository to those RPCs. Do not add direct browser table grants or a service-role key to a `VITE_` variable.
3. Verify RLS, role changes, CSV imports, registration uniqueness, barcode uniqueness, and location capacity under each staff role.
4. Configure backups, restore checks, retention, monitoring, and incident response before importing student records.

## Daily registry checks

- Review overdue and due-soon borrowing alerts.
- Assign unlocated files and monitor sections at 90% capacity.
- Review duplicate/conflicting rows before accepting CSV imports.
- Keep issue, return, and physical-location changes in the movement and activity history.

The browser Settings backup and restore tools apply only to sample demo data in that browser. They are not the university database backup plan. Migration `0016_delegated_file_handover.sql` adds server-side storage metadata for collector signatures; privileges remain revoked until a reviewed, permission-checked RPC is implemented. The current app still has no registry repository for student, cabinet, movement, or request data, so do not connect real records by adding broad SQL grants.
