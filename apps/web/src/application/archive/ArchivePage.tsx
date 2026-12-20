import { Link } from "react-router-dom";
import { useAuth } from "../../services/auth/useAuth";
import { useRegistryDemo } from "../shared/RegistryDemoContext";
import "../shared/RegistryPages.css";

export function ArchivePage() {
  const { permissions } = useAuth();
  const { files, demoEnabled, updateScanStatus } = useRegistryDemo();
  const canManage = demoEnabled && permissions.includes("ARCHIVE_WRITE");
  return <section className="registry-page" aria-labelledby="page-title">
    <div className="registry-heading"><h1 id="page-title">Digital archive</h1></div>
    <div className="registry-table-wrap"><table className="registry-table"><thead><tr><th>File number</th><th>Student</th><th>Scan status</th>{permissions.includes("ARCHIVE_WRITE") && <th>Action</th>}</tr></thead><tbody>
      {files.map((file) => <tr key={file.fileNo}><td>{permissions.includes("FILES_READ") ? <Link to={`/app/files?search=${encodeURIComponent(file.fileNo)}`}>{file.fileNo}</Link> : file.fileNo}</td><td>{file.studentName}</td><td><span className="status-pill">{file.scanStatus}</span></td>{permissions.includes("ARCHIVE_WRITE") && <td>
        {permissions.includes("ARCHIVE_WRITE") && file.scanStatus === "NOT-SCANNED" && <button className="table-button" type="button" disabled={!canManage} onClick={() => updateScanStatus(file.fileNo, "SCANNED")}>Mark scanned</button>}
        {permissions.includes("ARCHIVE_WRITE") && file.scanStatus === "SCANNED" && <button className="table-button" type="button" disabled={!canManage} onClick={() => updateScanStatus(file.fileNo, "VERIFIED")}>Verify PDF/A</button>}
        {file.scanStatus === "VERIFIED" && <span>Verified</span>}
      </td>}</tr>)}
    </tbody></table>{files.length === 0 && <p className="empty-state">No files available.</p>}</div>
  </section>;
}
