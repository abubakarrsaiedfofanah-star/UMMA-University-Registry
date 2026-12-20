# Edge Functions

Create authenticated Edge Functions for privileged operations such as:
- inviting staff,
- registering a file and generating its permanent identity,
- issuing and returning a volume,
- relocating a volume,
- verifying uploaded scans.

Every function must validate the caller's identity and database permission. Use transactions
or PostgreSQL RPC functions for multi-row state changes. Never trust a role supplied by the
browser. Keep service-role credentials in server-side function secrets only.
