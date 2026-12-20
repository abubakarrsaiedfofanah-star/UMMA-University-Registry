import { Link } from "react-router-dom";
import { useAuth } from "../../services/auth/useAuth";
import "../shared/RegistryPages.css";

const registers = [
  ["MOV", "Movements", "/app/movements#movement-register", "MOVEMENTS_READ"],
  ["MIS", "Missing files", "/app/files?status=MISSING#files-register", "FILES_READ"],
  ["TRF", "Transfers", "/app/files?status=TRANSFERRED#files-register", "FILES_READ"],
  ["SCN", "Scans", "/app/archive", "ARCHIVE_READ"],
  ["INC", "Incomplete files", "/app/files?completeness=INCOMPLETE#files-register", "FILES_READ"],
];

export function ReportsPage() {
  const { permissions } = useAuth();
  const visibleRegisters = registers.filter(([, , , permission]) => permissions.includes(permission));
  return <section className="registry-page" aria-labelledby="page-title">
    <div className="registry-heading"><h1 id="page-title">Reports</h1></div>
    <div className="registry-register-grid">{visibleRegisters.map(([code, name, to]) => <Link className="register-link" to={to} key={code}><span>{code}</span><strong>{name}</strong><b aria-hidden="true">›</b></Link>)}</div>
    {visibleRegisters.length === 0 && <p className="empty-state">No report registers are assigned to your role.</p>}
  </section>;
}
