import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../../services/auth/useAuth";
import { useRegistryDemo } from "../shared/RegistryDemoContext";
import "../shared/RegistryPages.css";

type ReportType = "files" | "movements" | "requests";
type SavedReport = { id: string; name: string; type: ReportType; query: string; status?: string; school?: string; from?: string; to?: string };
type ReportSchedule = SavedReport & { frequency: "DAILY" | "WEEKLY" | "MONTHLY"; nextAt: string; active: boolean; lastRun?: string };
const storageKey = "umma-registry-saved-reports-v1";
const scheduleKey = "umma-registry-report-schedules-v1";
function readSaved(): SavedReport[] { try { const value = JSON.parse(localStorage.getItem(storageKey) ?? "[]") as SavedReport[]; return Array.isArray(value) ? value : []; } catch { return []; } }
function readSchedules(): ReportSchedule[] { try { const value = JSON.parse(localStorage.getItem(scheduleKey) ?? "[]") as ReportSchedule[]; return Array.isArray(value) ? value : []; } catch { return []; } }
function nextScheduleDate(date: Date, frequency: ReportSchedule["frequency"]) { const next = new Date(date); if (frequency === "DAILY") next.setDate(next.getDate() + 1); else if (frequency === "WEEKLY") next.setDate(next.getDate() + 7); else next.setMonth(next.getMonth() + 1); return next; }
function downloadCsv(name: string, rows: Record<string, string | number | boolean | undefined>[]) {
  if (!rows.length) return;
  const columns = Object.keys(rows[0]);
  const escape = (value: unknown) => { const text = String(value ?? ""); const safe = /^[\u0000-\u0020]*[=+\-@]/.test(text) ? `'${text}` : text; return `"${safe.replace(/"/g, '""')}"`; };
  const csv = [columns.map(escape).join(","), ...rows.map((row) => columns.map((column) => escape(row[column])).join(","))].join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a"); anchor.href = url; anchor.download = name; document.body.append(anchor); anchor.click(); anchor.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ReportsPage() {
  const { permissions } = useAuth();
  const { files, movements, requests, demoEnabled } = useRegistryDemo();
  const [type, setType] = useState<ReportType>(permissions.includes("FILES_READ") ? "files" : permissions.includes("MOVEMENTS_READ") ? "movements" : "requests");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [school, setSchool] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [name, setName] = useState("");
  const [saved, setSaved] = useState(readSaved);
  const [schedules, setSchedules] = useState(readSchedules);
  const [feedback, setFeedback] = useState("");
  const [frequency, setFrequency] = useState<ReportSchedule["frequency"]>("WEEKLY");
  const allowed: ReportType[] = [permissions.includes("FILES_READ") ? "files" : null, permissions.includes("MOVEMENTS_READ") ? "movements" : null, permissions.includes("FILE_REQUESTS_READ") ? "requests" : null].filter((item): item is ReportType => Boolean(item));
  const visibleFiles = useMemo(() => files.filter((item) => `${item.fileNo} ${item.admissionNo} ${item.studentName} ${item.location} ${item.fileStatus}`.toLowerCase().includes(query.toLowerCase()) && (!status || item.fileStatus === status) && (!school || item.school === school)), [files, query, school, status]);
  const visibleMovements = useMemo(() => movements.filter((item) => `${item.fileNo} ${item.movementId} ${item.borrower} ${item.office} ${item.dateDue}`.toLowerCase().includes(query.toLowerCase()) && (!status || (item.dateIn ? "RETURNED" : new Date(item.dateDue).getTime() < Date.now() ? "OVERDUE" : "OUT") === status) && (!from || item.dateOut.slice(0, 10) >= from) && (!to || item.dateOut.slice(0, 10) <= to)), [movements, query, status, from, to]);
  const visibleRequests = useMemo(() => requests.filter((item) => `${item.fileNo} ${item.requestId} ${item.requesterName} ${item.status}`.toLowerCase().includes(query.toLowerCase()) && (!status || item.status === status) && (!from || item.requestedAt.slice(0, 10) >= from) && (!to || item.requestedAt.slice(0, 10) <= to)), [requests, query, status, from, to]);
  const count = type === "files" ? visibleFiles.length : type === "movements" ? visibleMovements.length : visibleRequests.length;
  function saveReport() {
    if (!name.trim()) return;
    const next = [{ id: crypto.randomUUID(), name: name.trim(), type, query, status, school, from, to }, ...saved].slice(0, 30);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); }
    catch { setFeedback("Could not save this report. Browser storage may be full; existing saved reports were kept."); return; }
    setSaved(next); setName(""); setFeedback("Report setup saved in this browser.");
  }
  function removeReport(id: string) { const next = saved.filter((item) => item.id !== id); try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { setFeedback("Could not remove the saved report because browser storage is unavailable."); return; } setSaved(next); setFeedback("Saved report removed."); }
  function exportReport() {
    if (!demoEnabled) return;
    if (type === "files") downloadCsv(`registry-files-${new Date().toISOString().slice(0, 10)}.csv`, visibleFiles.map((file) => ({ fileNo: file.fileNo, registrationNo: file.admissionNo, studentName: file.studentName, school: file.school, programme: file.programme, status: file.fileStatus, location: file.location, completeness: file.completeness, scanStatus: file.scanStatus })));
    if (type === "movements") downloadCsv(`registry-movements-${new Date().toISOString().slice(0, 10)}.csv`, visibleMovements.map((movement) => ({ movementId: movement.movementId, fileNo: movement.fileNo, borrower: movement.borrower, office: movement.office, dateOut: movement.dateOut, due: movement.dateDue, returned: movement.dateIn ?? "", status: movement.dateIn ? "RETURNED" : "OUT" })));
    if (type === "requests") downloadCsv(`registry-requests-${new Date().toISOString().slice(0, 10)}.csv`, visibleRequests.map((request) => ({ requestId: request.requestId, fileNo: request.fileNo, requester: request.requesterName, received: request.requestedAt, neededBy: request.neededBy, status: request.status, purpose: request.purpose })));
  }
  function rowsFor(report: SavedReport) {
    if (report.type === "files") return files.filter((item) => `${item.fileNo} ${item.admissionNo} ${item.studentName} ${item.location} ${item.fileStatus}`.toLowerCase().includes(report.query.toLowerCase()) && (!report.status || item.fileStatus === report.status) && (!report.school || item.school === report.school)).map((file) => ({ fileNo: file.fileNo, registrationNo: file.admissionNo, studentName: file.studentName, school: file.school, programme: file.programme, status: file.fileStatus, location: file.location, completeness: file.completeness, scanStatus: file.scanStatus }));
    if (report.type === "movements") return movements.filter((item) => `${item.fileNo} ${item.movementId} ${item.borrower} ${item.office} ${item.dateDue}`.toLowerCase().includes(report.query.toLowerCase()) && (!report.status || (item.dateIn ? "RETURNED" : new Date(item.dateDue).getTime() < Date.now() ? "OVERDUE" : "OUT") === report.status) && (!report.from || item.dateOut.slice(0, 10) >= report.from) && (!report.to || item.dateOut.slice(0, 10) <= report.to)).map((movement) => ({ movementId: movement.movementId, fileNo: movement.fileNo, borrower: movement.borrower, office: movement.office, dateOut: movement.dateOut, due: movement.dateDue, returned: movement.dateIn ?? "", status: movement.dateIn ? "RETURNED" : "OUT" }));
    return requests.filter((item) => `${item.fileNo} ${item.requestId} ${item.requesterName} ${item.status}`.toLowerCase().includes(report.query.toLowerCase()) && (!report.status || item.status === report.status) && (!report.from || item.requestedAt.slice(0, 10) >= report.from) && (!report.to || item.requestedAt.slice(0, 10) <= report.to)).map((request) => ({ requestId: request.requestId, fileNo: request.fileNo, requester: request.requesterName, received: request.requestedAt, neededBy: request.neededBy, status: request.status, purpose: request.purpose }));
  }
  function addSchedule() {
    if (!name.trim() || !demoEnabled) return;
    const nextAt = nextScheduleDate(new Date(), frequency).toISOString();
    const next: ReportSchedule[] = [{ id: crypto.randomUUID(), name: name.trim(), type, query, status, school, from, to, frequency, nextAt, active: true }, ...schedules].slice(0, 30);
    try { localStorage.setItem(scheduleKey, JSON.stringify(next)); }
    catch { setFeedback("Could not save this schedule. Browser storage may be full; existing schedules were kept."); return; }
    setSchedules(next); setName(""); setFeedback("Schedule saved in this browser. It runs only while this demo is open.");
  }
  function runScheduleNow(schedule: ReportSchedule) {
    if (!demoEnabled) return;
    const rows = rowsFor(schedule);
    if (!rows.length) { setFeedback("This report has no matching rows to export."); return; }
    downloadCsv(`registry-${schedule.type}-${new Date().toISOString().slice(0, 10)}.csv`, rows);
    const now = new Date(); const nextAt = nextScheduleDate(now, schedule.frequency).toISOString();
    const next = schedules.map((item) => item.id === schedule.id ? { ...item, lastRun: now.toISOString(), nextAt } : item);
    try { localStorage.setItem(scheduleKey, JSON.stringify(next)); setSchedules(next); setFeedback(`Exported ${rows.length} row(s) from ${schedule.name}.`); }
    catch { setFeedback(`Exported ${rows.length} row(s), but could not update the schedule history.`); }
  }
  useEffect(() => {
    if (!demoEnabled) return;
    const check = () => {
      const stored = readSchedules(); const now = Date.now(); let changed = false;
      const next = stored.map((schedule) => {
        if (!schedule.active || new Date(schedule.nextAt).getTime() > now || !allowed.includes(schedule.type)) return schedule;
        const reportRows = rowsFor(schedule);
        if (reportRows.length) downloadCsv(`registry-${schedule.type}-${new Date().toISOString().slice(0, 10)}.csv`, reportRows);
        changed = true; return { ...schedule, lastRun: new Date(now).toISOString(), nextAt: nextScheduleDate(new Date(now), schedule.frequency).toISOString() };
      });
      if (changed) { localStorage.setItem(scheduleKey, JSON.stringify(next)); setSchedules(next); }
    };
    check(); const timer = window.setInterval(check, 60_000); return () => window.clearInterval(timer);
  }, [demoEnabled, files, movements, requests, permissions]);
  function toggleSchedule(id: string) { const next = schedules.map((item) => item.id === id ? { ...item, active: !item.active } : item); try { localStorage.setItem(scheduleKey, JSON.stringify(next)); } catch { setFeedback("Could not update the schedule. No change was made."); return; } setSchedules(next); setFeedback("Schedule updated."); }
  function deleteSchedule(id: string) { const next = schedules.filter((item) => item.id !== id); try { localStorage.setItem(scheduleKey, JSON.stringify(next)); } catch { setFeedback("Could not delete the schedule. No change was made."); return; } setSchedules(next); setFeedback("Schedule deleted."); }
  return <section className="registry-page" aria-labelledby="page-title">
    <div className="registry-heading"><div><h1 id="page-title">Reports</h1><p className="registry-subtitle">Filter a register, save the report setup, then export the matching rows.</p></div></div>
    {!allowed.length && <p className="empty-state" role="status">Your role has no student file, movement, or file request report access.</p>}
    {feedback && <p className={feedback.startsWith("Could not") ? "inline-error" : "inline-success"} role="status" aria-live="polite">{feedback}</p>}
    <section className="role-panel saved-report-builder" aria-label="Build a report">
      <div className="form-grid"><label>Register<select value={type} onChange={(event) => setType(event.target.value as ReportType)}>{allowed.map((value) => <option key={value} value={value}>{value === "files" ? "Student files" : value === "movements" ? "File movements" : "File requests"}</option>)}</select></label><label>Search filter<input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name, file number, status, office…" /></label></div>
      <div className="form-grid"><label>Status<select value={status} onChange={(event) => setStatus(event.target.value)}><option value="">All statuses</option>{(type === "files" ? ["ACTIVE", "OUT", "INCOMPLETE", "MISSING", "CLOSED", "RECONSTRUCTED", "TRANSFERRED"] : type === "movements" ? ["OUT", "OVERDUE", "RETURNED"] : ["NEW", "IN_REVIEW", "APPROVED", "AUTHORIZED", "FULFILLED", "DECLINED"]).map((value) => <option key={value} value={value}>{value.replace("_", " ")}</option>)}</select></label>{type === "files" ? <label>School<select value={school} onChange={(event) => setSchool(event.target.value)}><option value="">All schools</option>{[...new Set(files.map((file) => file.school))].sort().map((value) => <option key={value} value={value}>{value}</option>)}</select></label> : <><label>From<input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></label><label>To<input type="date" value={to} onChange={(event) => setTo(event.target.value)} /></label></>}</div>
      <div className="registry-actions"><span>{count} matching rows</span><button className="secondary-action" type="button" onClick={exportReport} disabled={!demoEnabled || count === 0}>Export CSV</button></div>
      <form className="saved-report-save" onSubmit={(event) => { event.preventDefault(); saveReport(); }}><label>Report name<input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} placeholder="e.g. Overdue loans" /></label><button className="primary-action" type="submit" disabled={!name.trim()}>Save report</button><label>Schedule<select value={frequency} onChange={(event) => setFrequency(event.target.value as ReportSchedule["frequency"])}><option value="DAILY">Daily</option><option value="WEEKLY">Weekly</option><option value="MONTHLY">Monthly</option></select></label><button className="secondary-action" type="button" disabled={!demoEnabled || !name.trim()} onClick={addSchedule}>Add schedule</button></form>
      {!demoEnabled && <p className="request-demo-note">Reports can be prepared here. Export requires the connected Registry record service; browser demo exports are disabled.</p>}
    </section>
    <section className="saved-report-list" aria-labelledby="saved-reports-title"><h2 id="saved-reports-title">Saved reports</h2>{saved.length ? saved.map((report) => <article key={report.id}><button type="button" onClick={() => { setType(report.type); setQuery(report.query); setStatus(report.status ?? ""); setSchool(report.school ?? ""); setFrom(report.from ?? ""); setTo(report.to ?? ""); }}>{report.name}<small>{report.type} · {report.query || "all records"}{report.status ? ` · ${report.status}` : ""}</small></button><button className="table-button" type="button" onClick={() => removeReport(report.id)} aria-label={`Delete saved report ${report.name}`}>Remove</button></article>) : <p className="empty-state">No saved reports yet. Save a register and search filter above.</p>}</section>
    <section className="saved-report-list" aria-labelledby="scheduled-reports-title"><h2 id="scheduled-reports-title">Scheduled reports</h2>{schedules.length ? schedules.map((schedule) => <article key={schedule.id}><div><strong>{schedule.name}</strong><small>{schedule.frequency.toLowerCase()} · next run {new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(schedule.nextAt))}{schedule.lastRun ? ` · last run ${new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(schedule.lastRun))}` : ""}</small><small>{schedule.type} · {schedule.query || "all records"}{schedule.status ? ` · ${schedule.status}` : ""}</small></div><div className="scheduled-report-actions"><button className="table-button" type="button" onClick={() => runScheduleNow(schedule)}>Run now</button><button className="table-button" type="button" onClick={() => toggleSchedule(schedule.id)}>{schedule.active ? "Pause" : "Resume"}</button><button className="table-button" type="button" onClick={() => deleteSchedule(schedule.id)}>Delete</button></div></article>) : <p className="empty-state">No scheduled reports. Choose a frequency above to create one.</p>}</section>
  </section>;
}
