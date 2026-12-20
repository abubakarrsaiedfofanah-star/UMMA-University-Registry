-- Borrower self-service is not yet backed by movement-level row security.
-- Remove broad registry dashboard/movement reads until a safe own-movements view exists.
delete from public.role_permissions rp
using public.roles r, public.permissions p
where rp.role_id = r.id
  and rp.permission_id = p.id
  and r.role_name = 'BORROWER'
  and p.permission_code in ('DASHBOARD_VIEW','MOVEMENTS_READ');
