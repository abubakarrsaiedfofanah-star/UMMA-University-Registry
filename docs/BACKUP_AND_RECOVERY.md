# Registry backup and recovery

## Browser demo

The staff demo Settings page can download or restore a versioned JSON snapshot. It contains demo student files, movements, requests, cabinet assignments, import summaries, and folder colours. Restore validates the archive, rejects duplicate file and current registration IDs, asks before replacing browser data, and attempts to revert partial local-storage writes if storage fails.

This archive is a convenience for the local demo only. It is not an encrypted or scheduled university backup and must not contain real student records.

## Shared database deployment

Production backup scheduling is not configured by this repository. Before live student data is entered:

1. Configure the university Supabase project backup and point-in-time recovery plan under the university account and retention policy.
2. Restrict database project and backup access to named administrators using MFA.
3. Run a restore into an isolated recovery project at least quarterly and record the result.
4. Keep schema migrations and backup retention aligned; verify restored migrations before opening access.
5. Define the institution’s recovery point objective, recovery time objective, retention, and incident contacts.

Do not restore the browser demo archive into production. Production recovery must use the approved database backup and tested migration set.
