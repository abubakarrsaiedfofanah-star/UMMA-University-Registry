import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../services/auth/useAuth";
import { useRegistryDemo } from "../shared/RegistryDemoContext";
import "../shared/RegistryPages.css";
import "./DashboardPage.css";

function formatDateTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

export function DashboardPage() {
  const { permissions } = useAuth();
  const { files, movements, requests, cabinets, demoEnabled } = useRegistryDemo();
  const [now, setNow] = useState(Date.now());
  const [disciplinaryChoice, setDisciplinaryChoice] = useState<"" | "SUSPENDED" | "EXPELLED">("");
  const [suspensionPeriod, setSuspensionPeriod] = useState("1");
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 60_000); return () => window.clearInterval(timer); }, []);
  const outstanding = movements.filter((movement) => !movement.dateIn);
  const overdue = outstanding.filter((movement) => new Date(movement.dateDue).getTime() < now);
  const upcomingReturns = outstanding.filter((movement) => { const due = new Date(movement.dateDue).getTime(); return due >= now && due <= now + 48 * 60 * 60 * 1000; }).sort((a, b) => a.dateDue.localeCompare(b.dateDue));
  const activeLoans = [...outstanding].sort((a, b) => a.dateDue.localeCompare(b.dateDue)).slice(0, 6);
  const pendingRequests = requests.filter((request) => ["NEW", "IN_REVIEW", "APPROVED", "AUTHORIZED"].includes(request.status)).sort((a, b) => a.neededBy.localeCompare(b.neededBy)).slice(0, 5);
  const approvedLinksNeedingDelivery = requests.filter((request) => request.status === "APPROVED" && !request.linkDelivery);
  const unassignedCount = files.filter((file) => !file.location).length;
  const lowCabinetCount = cabinets.filter((cabinet) => files.filter((file) => file.location.includes(`${cabinet.code}-S`)).length >= 324).length;
  const conditionAlerts = files.filter((file) => ["INCOMPLETE", "DAMAGED", "MISSING"].includes(file.conditionStatus ?? "") || file.fileStatus === "MISSING");
  const staffWorkload = [...overdue.reduce((groups, movement) => { const owner = movement.issuerName?.trim() || "Unassigned"; groups.set(owner, (groups.get(owner) ?? 0) + 1); return groups; }, new Map<string, number>())].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const workQueue = [
    ...(permissions.includes("MOVEMENTS_READ") && overdue.length ? [{ tone: "urgent", title: `${overdue.length} overdue return${overdue.length === 1 ? "" : "s"}`, detail: `${overdue.slice(0, 2).map((movement) => `${movement.borrower} · ${movement.fileNo}`).join("; ")}${overdue.length > 2 ? ` · +${overdue.length - 2} more` : ""}`, href: "/app/movements?status=OVERDUE#movement-register" }] : []),
    ...(permissions.includes("FILE_REQUESTS_READ") && requests.some((request) => request.status === "NEW") ? [{ tone: "priority", title: `${requests.filter((request) => request.status === "NEW").length} new file request${requests.filter((request) => request.status === "NEW").length === 1 ? "" : "s"}`, detail: "Review and approve or decline", href: "/app/requests" }] : []),
    ...(permissions.includes("FILE_REQUESTS_READ") && approvedLinksNeedingDelivery.length ? [{ tone: "priority", title: `${approvedLinksNeedingDelivery.length} approved signing link${approvedLinksNeedingDelivery.length === 1 ? " needs" : "s need"} follow-up`, detail: "Check the delivery channel and mark sent after sharing", href: "/app/requests" }] : []),
    ...(permissions.includes("MOVEMENTS_READ") && upcomingReturns.length ? [{ tone: "priority", title: `${upcomingReturns.length} return${upcomingReturns.length === 1 ? "" : "s"} due within 48 hours`, detail: upcomingReturns[0]?.borrower ? `${upcomingReturns[0].borrower} · ${formatDateTime(upcomingReturns[0].dateDue)}` : "Open the borrowing register", href: "/app/movements?status=OPEN#movement-register" }] : []),
    ...(permissions.includes("LOCATIONS_READ") && unassignedCount ? [{ tone: "normal", title: `${unassignedCount} file${unassignedCount === 1 ? "" : "s"} need a shelf position`, detail: "Assign cabinet, section, and position", href: "/app/locations" }] : []),
    ...(permissions.includes("LOCATIONS_READ") && lowCabinetCount ? [{ tone: "normal", title: `${lowCabinetCount} cabinet${lowCabinetCount === 1 ? "" : "s"} nearing capacity`, detail: "At least 90% of positions are in use", href: "/app/locations" }] : []),
    ...(permissions.includes("FILES_READ") && conditionAlerts.length ? [{ tone: "priority", title: `${conditionAlerts.length} file condition check${conditionAlerts.length === 1 ? "" : "s"}`, detail: `${conditionAlerts.slice(0, 2).map((file) => `${file.studentName} · ${file.conditionStatus ?? file.fileStatus}`).join("; ")}${conditionAlerts.length > 2 ? ` · +${conditionAlerts.length - 2} more` : ""}`, href: "/app/files?completeness=INCOMPLETE#files-register" }] : []),
  ];
  const stats = [
    { label: "Student files", value: demoEnabled ? files.length : "â€”", to: "/app/files", permission: "FILES_READ" },
    { label: "Borrow", value: demoEnabled ? outstanding.length : "â€”", to: "/app/movements?status=OPEN#movement-register", permission: "MOVEMENTS_READ" },
    { label: "Overdue", value: demoEnabled ? overdue.length : "â€”", to: "/app/movements?status=OVERDUE#movement-register", permission: "MOVEMENTS_READ" },
    { label: "New requests", value: demoEnabled ? requests.filter((request) => request.status === "NEW").length : "â€”", to: "/app/requests", permission: "FILE_REQUESTS_READ" },
  ];

  return <section className="registry-page" aria-labelledby="page-title">
    <div className="registry-heading"><h1 id="page-title">Dashboard</h1></div>
    <div className="registry-actions">
      {permissions.includes("FILES_WRITE") && <Link className="primary-action" to="/app/files#new-file">Add student</Link>}
      {permissions.includes("MOVEMENTS_WRITE") && <Link className="secondary-action" to="/app/movements#issue-file">Issue file</Link>}
    </div>
    <div className="registry-stats dashboard-summary">
      {stats.filter((stat) => permissions.includes(stat.permission)).map((stat) => <Link className="registry-stat" to={stat.to} key={stat.label}><strong>{stat.value}</strong><span>{stat.label}</span></Link>)}
    </div>
    {permissions.includes("MOVEMENTS_READ") && overdue.length > 0 && <section className="dashboard-alert overdue-alert" role="alert"><div><strong>{overdue.length} overdue {overdue.length === 1 ? "file" : "files"}</strong><span>Return date passed. Follow up with the borrower.</span></div><Link to="/app/movements?status=OVERDUE#movement-register">Review</Link></section>}
    {workQueue.length > 0 && <section className="dashboard-work-queue" aria-label="Today’s work queue"><header><h2>Today’s work queue</h2><span>{workQueue.length} item{workQueue.length === 1 ? "" : "s"}</span></header><div>{workQueue.map((task) => <Link key={task.title} className={`work-queue-item work-queue-${task.tone}`} to={task.href}><span><strong>{task.title}</strong><small>{task.detail}</small></span><b aria-hidden="true">›</b></Link>)}</div></section>}
    {permissions.includes("MOVEMENTS_READ") && staffWorkload.length > 0 && <section className="dashboard-staff-workload" aria-labelledby="staff-workload-title"><header><h2 id="staff-workload-title">Overdue follow-up workload</h2><span>Grouped by issuing officer</span></header><ul>{staffWorkload.map(([staff, count]) => <li key={staff}><span>{staff}</span><strong>{count} overdue file{count === 1 ? "" : "s"}</strong></li>)}</ul></section>}
    {permissions.includes("MOVEMENTS_READ") && <section className="dashboard-panel dashboard-loans"><header className="dashboard-panel-heading"><div><h2>File borrowing</h2><p>{outstanding.length} {outstanding.length === 1 ? "file being borrowed" : "files being borrowed"}</p></div><Link to="/app/movements?status=OPEN#movement-register">Borrowing register</Link></header>
      {activeLoans.length ? <div className="dashboard-loan-list">{activeLoans.map((movement) => {
        const file = files.find((item) => item.fileNo === movement.fileNo);
        const isOverdue = new Date(movement.dateDue).getTime() < now;
        return <article className="dashboard-loan-row" key={movement.movementId}><div className="loan-borrower"><small>Borrower</small><strong>{movement.borrower}</strong><small>{movement.office}</small></div><div className="loan-file"><small>File</small><strong>{movement.fileNo}</strong><small>{file?.admissionNo ? `Reg. ${file.admissionNo}` : movement.formNo} Â· {file?.location || "Location unavailable"}</small></div><div className="loan-due"><small>Return due</small><strong className={isOverdue ? "loan-overdue" : ""}>{formatDateTime(movement.dateDue)}</strong></div><span className={`status-pill ${isOverdue ? "status-missing" : "status-out"}`}>{isOverdue ? "OVERDUE" : "OUT"}</span></article>;
      })}</div> : <div className="dashboard-empty"><span>No files are currently out.</span>{permissions.includes("MOVEMENTS_WRITE") && <Link to="/app/movements#issue-file">Issue a file</Link>}</div>}
    </section>}
    {permissions.includes("FILE_REQUESTS_READ") && <section className="dashboard-panel dashboard-requests"><header className="dashboard-panel-heading"><div><h2>File requests</h2><p>{pendingRequests.length} awaiting action</p></div><Link to="/app/requests">Open requests</Link></header>
      {pendingRequests.length ? <div className="dashboard-request-list">{pendingRequests.map((request) => <Link className="dashboard-request-row" to="/app/requests" key={request.requestId}><span><strong>{request.requesterName}</strong><small>{request.fileNo} Â· needed {formatDateTime(request.neededBy)}</small></span><b>{request.status.replace("_", " ")}</b></Link>)}</div> : <p className="dashboard-empty">No requests are waiting for action.</p>}
    </section>}
    {permissions.includes("STUDENTS_STATUS_READ") && <section className="dashboard-status-summary" aria-label="Student status summary"><h2>Student status</h2><div className="dashboard-status-cards">
      <Link to="/app/students?status=CURRENT"><span>Current</span><b>{demoEnabled ? files.filter((file) => file.studentStatus === "CURRENT").length : "â€”"}</b></Link>
      <Link to="/app/students?status=GRADUATED"><span>Graduated</span><b>{demoEnabled ? files.filter((file) => file.studentStatus === "GRADUATED").length : "â€”"}</b></Link>
    </div><div className="dashboard-discipline"><label>Disciplinary<select value={disciplinaryChoice} onChange={(event) => setDisciplinaryChoice(event.target.value as "" | "SUSPENDED" | "EXPELLED")}><option value="">Choose action</option><option value="SUSPENDED">Suspension</option><option value="EXPELLED">Expulsion</option></select></label>{disciplinaryChoice === "SUSPENDED" && <label>Suspension period<select value={suspensionPeriod} onChange={(event) => setSuspensionPeriod(event.target.value)}><option value="1">1 semester</option><option value="2">2 semesters</option><option value="3">3 semesters</option></select></label>}{disciplinaryChoice && <Link className="dashboard-discipline-count" to={`/app/students?status=${disciplinaryChoice}${disciplinaryChoice === "SUSPENDED" ? `&suspensionSemesters=${suspensionPeriod}` : ""}`}>{demoEnabled ? files.filter((file) => { const action = file.disciplinaryHistory?.at(-1); return action?.action === disciplinaryChoice && (disciplinaryChoice !== "SUSPENDED" || action.suspensionSemesters === Number(suspensionPeriod)); }).length : "â€”"} students · View records</Link>}</div></section>}
  </section>;
}
