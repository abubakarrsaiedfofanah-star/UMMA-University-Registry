import { useEffect, useState } from "react";
import { useAuth } from "../../services/auth/useAuth";
import { supabase } from "../../services/supabase/client";
import "../shared/RegistryPages.css";

const permissionLabels: Record<string, string> = {
  DASHBOARD_VIEW: "Dashboard", STUDENTS_READ: "View students", STUDENTS_STATUS_READ: "View confidential student status history", STUDENTS_STATUS_WRITE: "Record student status history", FILES_READ: "View student files",
  FILES_WRITE: "Create and update files", FILES_CLOSE: "Close files", FILES_RECONSTRUCT: "Reconstruct files",
  FILES_TRANSFER: "Transfer files", LOCATIONS_READ: "View physical locations", LOCATIONS_WRITE: "Manage locations",
  MOVEMENTS_READ: "View file movements", MOVEMENTS_WRITE: "Issue and return files", FILE_REQUESTS_READ: "View Registry file requests", FILE_REQUESTS_WRITE: "Update Registry file requests", BARCODES_USE: "Use barcode centre",
  ARCHIVE_READ: "View digital archive", ARCHIVE_WRITE: "Manage digital archive", REPORTS_VIEW: "View reports",
  STAFF_READ: "View staff access", STAFF_MANAGE_ROLES: "Manage role assignments", SETTINGS_MANAGE: "Manage system settings",
};
const roleOptions = ["HEAD_OF_REGISTRY", "RECORDS_OFFICER", "CLERK", "BORROWER"];
const roleCapabilities: Record<string, string[]> = {
  HEAD_OF_REGISTRY: ["All dashboard, student, file, location, borrowing, request, barcode, archive, and report features", "Confidential status and disciplinary history", "Staff role administration and system settings"],
  RECORDS_OFFICER: ["Student, file, location, borrowing, request, barcode, archive, and report features", "Confidential status and disciplinary history", "No staff role administration or system settings"],
  CLERK: ["Student, file, location, borrowing, request, barcode, archive, and report features", "No confidential status history", "No staff role administration or system settings"],
  BORROWER: ["Dashboard and movement register only", "No student, file, location, or confidential record access", "No staff administration or system settings"],
};
type StaffRow = { id: string; staff_number: string | null; full_name: string; email: string; is_active: boolean; roles: string[] };

function parseStaff(data: unknown): StaffRow[] {
  if (!Array.isArray(data)) return [];
  return data.filter((row): row is StaffRow => !!row && typeof row === "object"
    && typeof (row as StaffRow).id === "string"
    && typeof (row as StaffRow).full_name === "string")
    .map((row) => ({ ...row, roles: Array.isArray(row.roles) ? row.roles.filter((role): role is string => typeof role === "string") : [] }));
}

export function StaffPage() {
  const { roles, permissions, isDemo } = useAuth();
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [updating, setUpdating] = useState("");
  const [message, setMessage] = useState("");

  async function loadStaff() {
    if (!supabase || isDemo) return;
    setLoading(true);
    const { data, error } = await supabase.rpc("get_registry_staff");
    if (error) setMessage("Staff access could not be loaded. Apply the registry access migration and confirm your role.");
    else { setStaff(parseStaff(data)); setMessage(""); }
    setLoading(false);
  }

  useEffect(() => { void loadStaff(); }, [isDemo]);

  async function changeRole(person: StaffRow, role: string, enabled: boolean) {
    if (!supabase) return;
    setUpdating(person.id + role); setMessage("");
    const { error } = await supabase.rpc("set_registry_staff_role", { p_staff_id: person.id, p_role_name: role, p_enabled: enabled });
    if (error) setMessage(error.message.includes("last active Head") ? error.message : "Role change failed. Confirm the staff profile is active and try again.");
    else {
      setStaff((current) => current.map((row) => row.id === person.id
        ? { ...row, roles: enabled ? [...new Set([...row.roles, role])] : row.roles.filter((item) => item !== role) }
        : row));
      setMessage(`Updated access for ${person.full_name}.`);
    }
    setUpdating("");
  }

  return <section className="registry-page" aria-labelledby="page-title">
    <div className="registry-heading"><h1 id="page-title">Staff access</h1></div>
    <section className="role-panel">
      <h2>Your assigned roles</h2>
      {roles.length ? <div className="status-list">{roles.map((role) => <span key={role} className="status-pill">{role.replace(/_/g, " ")}</span>)}</div> : <p className="empty-state">No active Registry role is assigned to this account.</p>}
      <p className="generated-code">{isDemo ? "Local demo role. Sample staff records and live role changes are not available in the demo." : "Roles and permissions are loaded from the authenticated Registry account."}</p>
    </section>
    <section className="role-panel">
      <h2>Permissions</h2>
      {permissions.length ? <ul className="permission-list">{permissions.map((permission) => <li key={permission}><span aria-hidden="true">✓</span>{permissionLabels[permission] ?? permission}</li>)}</ul> : <p className="empty-state">No permissions are available for this account.</p>}
    </section>
    <details className="role-panel role-guide"><summary>Role access guide</summary><div className="role-guide-grid">{roleOptions.map((role) => <article key={role}><h3>{role.replace(/_/g, " ")}</h3><ul>{roleCapabilities[role].map((capability) => <li key={capability}>{capability}</li>)}</ul></article>)}</div><p className="generated-code">Your live access above is loaded from the account’s database role grants. Role changes require administrator permission and are audit logged.</p></details>
    {permissions.includes("STAFF_MANAGE_ROLES") && !isDemo && <section className="role-panel">
      <div className="registry-heading"><h2>Staff role assignments</h2><button className="secondary-action" type="button" onClick={() => void loadStaff()} disabled={loading}>{loading ? "Loading…" : "Refresh"}</button></div>
      <p className="generated-code">Only active staff profiles can receive roles. Role changes are recorded in the audit log. You cannot change your own role here.</p>
      <div className="registry-table-wrap"><table className="registry-table"><thead><tr><th>Staff member</th><th>Staff number</th><th>Assigned roles</th></tr></thead><tbody>
        {staff.map((person) => <tr key={person.id}><td>{person.full_name}<br /><small>{person.email}{!person.is_active ? " · Inactive" : ""}</small></td><td>{person.staff_number ?? "—"}</td><td><div className="staff-role-options">{roleOptions.map((role) => <label key={role}><input type="checkbox" checked={person.roles.includes(role)} disabled={!person.is_active || updating !== ""} onChange={(event) => void changeRole(person, role, event.target.checked)} />{role.replace(/_/g, " ")}</label>)}</div></td></tr>)}
        {!loading && staff.length === 0 && <tr><td colSpan={3} className="empty-state">No staff profiles found.</td></tr>}
      </tbody></table></div>
    </section>}
    <p className="generated-code">The database rechecks role authorization for every role change. Student and file tables remain blocked by row-level security until their access policies are approved.</p>
    {message && <p className={message.toLowerCase().includes("failed") || message.toLowerCase().includes("could not") ? "inline-error" : "inline-success"} role="status">{message}</p>}
  </section>;
}
