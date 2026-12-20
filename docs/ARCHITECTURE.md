# Architecture decisions

## Interfaces
- Public Registry information website: public pages only; no student record access.
- Internal Registry web application: authenticated staff-only application.
- Mobile app: future React Native client for approved staff workflows.

## Technology
- HTML5, CSS3, JavaScript/TypeScript, React, React Native/Expo.
- Supabase PostgreSQL, Auth, private Storage, RLS and Edge Functions.
- Vercel hosting for the web app.

## Security boundaries
- Public website pages must not query private student tables.
- Enable RLS on every exposed table.
- Use invitation-only staff onboarding.
- Never expose service-role secrets to browser/mobile clients.
- Use private Storage buckets and short-lived signed URLs.
- Execute issuing, returning, transfer and location allocation atomically in database functions.
- Record sensitive changes in append-only audit records.
- Apply least-privilege permissions and test them with separate user roles.

## Current registry access state
- Migration `0003_registry_access.sql` defines the role-to-permission matrix, returns the signed-in active staff member's access from a `SECURITY DEFINER` function, and saves the approved folder-colour setting through an audited function.
- The web app uses that response to filter navigation and reject direct routes without the matching permission. These checks improve the interface but are not a database security boundary.
- Migration `0002_security_baseline.sql` still denies direct access to every application table. Keep student files, movements, archive documents and other registry data unavailable until table-specific RLS policies and write functions are reviewed and approved. Borrowers in particular need row-level limits to their own movements before movement data is enabled.
- The local movement signature pads and file request inbox are demo-only browser storage. Migrations `0004_student_lifecycle_statuses.sql` and `0005_movement_signatures_and_file_requests.sql` define fail-closed production schema for status history, signature metadata and request intake; no client policies or storage access are granted. Do not use the local demo to collect real student signatures or personal requests.
- Production issue/return signing requires private object storage, signed-by identity checks, append-only movement event RPCs, and reviewed RLS. Public file requests require a rate-limited server endpoint and an approved staff inbox/notification channel; never grant anonymous insert/select on `file_requests`.
- Provision staff profiles and role assignments through a trusted administrator process. Never accept a role name or permission from browser input as proof of authorization.
- The local demo role and its sample data are development-only and do not grant access to a live database.
- Student status history has separate read/write permissions restricted to the Head of Registry and Records Officers. Clerks do not receive disciplinary/suspension status details. File-request viewing is granted to Head, Records Officer and Clerk; changing status/notes is limited to Head and Records Officer.
- Migration `0009_borrower_access_lockdown.sql` removes the old broad dashboard and movement-register reads from the Borrower role until an own-movements query and row-level policies exist. Do not restore those grants without implementing and reviewing that scope.
- Migration `0011_api_privilege_lockdown.sql` revokes direct table, view, foreign-table and sequence privileges from `anon` and `authenticated`, and makes new tables, sequences and functions private by default for the standard migration owner. Existing permission-checked RPCs remain callable through their explicit grants. Any future direct table access must deliberately restore only the required SQL grants alongside reviewed RLS policies; any new RPC must receive a deliberate execute grant after its authorization checks are reviewed.
- The demo provider now supplies registry records only when the active demo session has the matching read permission. This is defense-in-depth for the local demo; production authorization remains the database/RPC boundary.

## Data modelling notes
- Umma University's Registry catalogue contains five schools: Business and Technology, Education and Social Science, Nursing, Law, and Sharia. Registry qualifications include Certificate, Diploma, Postgraduate Diploma, Bachelor, Masters and PhD.
- A person has one stable student identity and one physical student folder. Course changes and progression append registration history to that folder; each new registration number is globally unique and belongs to that same person.
- Progression closes the prior registration when the new intake starts, records reciprocal registration cross-references, and keeps the same physical folder and location. Migration `0012_qualification_history_and_discipline.sql` adds production cross-reference integrity for registrations belonging to the same physical file.
- The physical file ID and barcode stay permanent across registration changes. The registration number describes the current course record, not the physical folder ID.
- Academic status and disciplinary events are separate. Suspension records its starting semester and duration; expulsion remains in the disciplinary history. Legacy `PAST` entries must be reviewed and classified before the production migration; the migration stops rather than guessing that they mean `GRADUATED`.
- A cabinet is shared across schools. Each cabinet has six sections and each section holds at most 60 physical student folders. The location code is `Cnn-Snn-Pnnn`; position stickers encode the fixed location while file stickers encode the permanent file ID and show the current registration/location.
- Sections can contain multiple schools and programmes. A student's folder occupies one position even when its registration history contains multiple programmes.
- Migration `0010_student_registration_and_shared_storage.sql` adds globally unique registrations, one-current-registration history, disciplinary events, shared cabinets and file-level location history. It stops when existing duplicate student folders, registration numbers or positions above 60 need staff reconciliation.
- Migration `0012_qualification_history_and_discipline.sql` migrates legacy `Degree` qualification labels to `Bachelor`, adds the supported qualification levels, records course progression cross-references, and enforces a suspension term of one to three semesters. It stops for staff review if existing suspensions exceed three semesters.
- The demo CSV import checks duplicates before saving a batch and sorts student and file views by school, programme, qualification and registration number. CSV export retains student/file IDs and registration/disciplinary history. Demo data remains browser-local.
- The barcode is derived from the permanent normalized `file_no`; duplicate file IDs are rejected and duplicate legacy barcodes block printing.
- A file may still have multiple archival volumes, but those volumes do not multiply the personal-folder position count.
- Movement codes are unique in the database and the local demo allocator checks existing codes before assigning the next sequence.
- File location and file identity are separate.
- Overdue is derived from an outstanding movement and due date, not manually toggled.

## Production gates
Do not load real student records until the institution approves retention, privacy, access,
backup, disaster recovery, and operating procedures.
