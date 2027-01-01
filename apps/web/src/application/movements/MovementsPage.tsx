import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { useAuth } from "../../services/auth/useAuth";
import { useRegistryDemo, type FileCondition } from "../shared/RegistryDemoContext";
import { SignaturePad } from "../shared/SignaturePad";
import "../shared/RegistryPages.css";
import "./MovementsPage.css";

function toLocalInput(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}
function defaultDueDateTime() { const date = new Date(); date.setDate(date.getDate() + 5); return toLocalInput(date); }
function formatDateTime(value?: string) {
  if (!value) return "—";
  const date = new Date(value.length === 10 ? `${value}T12:00:00` : value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: value.length === 10 ? undefined : "short" }).format(date);
}

export function MovementsPage() {
  const { user, permissions } = useAuth();
  const { files, movements, requests, demoEnabled, issueFile, returnFile, recordMovementReminder } = useRegistryDemo();
  const canIssue = demoEnabled && permissions.includes("MOVEMENTS_WRITE");
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const requestId = params.get("requestId") ?? "";
  const focusFileNo = params.get("focusFile") ?? "";
  const scopedFileNo = focusFileNo || params.get("file") || "";
  const focusedFile = files.find((file) => file.fileNo.trim().toUpperCase() === (focusFileNo || scopedFileNo).trim().toUpperCase());
  const approvedRequest = requests.find((request) => request.requestId === requestId && request.status === "AUTHORIZED");
  const [fileNo, setFileNo] = useState(params.get("file") ?? "");
  const [borrower, setBorrower] = useState("");
  const [borrowerEmail, setBorrowerEmail] = useState("");
  const [office, setOffice] = useState("");
  const [formNo, setFormNo] = useState("F4");
  const [dueDate, setDueDate] = useState(defaultDueDateTime);
  const [borrowerSignature, setBorrowerSignature] = useState("");
  const [issuerName, setIssuerName] = useState(() => user?.email?.split("@")[0]?.replace(/[._-]/g, " ") ?? "");
  const [issuerSignature, setIssuerSignature] = useState("");
  const [delegateCollecting, setDelegateCollecting] = useState(false);
  const [delegateName, setDelegateName] = useState("");
  const [delegateSignature, setDelegateSignature] = useState("");
  const [conditionAcknowledged, setConditionAcknowledged] = useState(false);
  const [message, setMessage] = useState("");
  const [returnSignLink, setReturnSignLink] = useState("");
  const [linkCopied, setLinkCopied] = useState(false);
  const [error, setError] = useState("");
  const [returnMovementId, setReturnMovementId] = useState("");
  const [returnerName, setReturnerName] = useState("");
  const [returnerSignature, setReturnerSignature] = useState("");
  const [returnerRole, setReturnerRole] = useState<"BORROWER" | "AUTHORIZED_DELEGATE">("BORROWER");
  const [receiverName, setReceiverName] = useState("");
  const [receiverSignature, setReceiverSignature] = useState("");
  const [returnCondition, setReturnCondition] = useState<FileCondition>("GOOD");
  const [returnConditionNote, setReturnConditionNote] = useState("");
  const [returnError, setReturnError] = useState("");
  const [reminderStatus, setReminderStatus] = useState("");
  const [movementSearch, setMovementSearch] = useState(() => params.get("search") ?? "");
  const [movementFilter, setMovementFilter] = useState(() => params.get("status") === "OVERDUE" ? "OVERDUE" : params.get("status") === "RETURNED" || params.get("status") === "ALL" ? params.get("status")! : params.get("focusFile") ? "ALL" : "OPEN");
  const queryState = params.toString();
  useEffect(() => {
    const next = new URLSearchParams(queryState);
    const requestedFile = next.get("file");
    if (requestedFile && files.some((file) => file.fileNo === requestedFile)) setFileNo(requestedFile);
    else if (!requestedFile) setFileNo("");
    setMovementSearch(next.get("search") ?? "");
    const requestedStatus = next.get("status");
    setMovementFilter(requestedStatus === "OVERDUE" || requestedStatus === "RETURNED" || requestedStatus === "ALL" ? requestedStatus : next.get("focusFile") ? "ALL" : "OPEN");
  }, [queryState]);
  function updateMovementSearch(value: string) {
    setMovementSearch(value);
    const next = new URLSearchParams(params);
    if (value) next.set("search", value); else next.delete("search");
    setParams(next, { replace: true });
  }
  function updateMovementFilter(value: string) {
    setMovementFilter(value);
    const next = new URLSearchParams(params);
    if (value === "OPEN" && !next.has("focusFile")) next.delete("status"); else next.set("status", value);
    setParams(next, { replace: true });
  }
  function updateIssueFile(value: string) {
    if (value !== fileNo) {
      setBorrowerSignature("");
      setIssuerSignature("");
      setConditionAcknowledged(false);
      setReturnSignLink("");
      setMessage("");
      setError("");
    }
    setFileNo(value);
    const next = new URLSearchParams(params);
    if (value) next.set("file", value); else next.delete("file");
    setParams(next, { replace: true });
  }
  function closeReturnDialog() {
    if (!returnMovementId) return;
    const movement = movements.find((item) => item.movementId === returnMovementId);
    const issueCondition = movement?.issueCondition ?? "GOOD";
    const originalReturnerName = movement?.returnerName ?? movement?.borrower ?? "";
    const originalReturnerRole = movement?.returnerRole ?? "BORROWER";
    const hasDraft = Boolean(receiverName.trim() || receiverSignature || returnConditionNote.trim() || returnCondition !== issueCondition || returnerName.trim() !== originalReturnerName.trim() || returnerRole !== originalReturnerRole);
    if (hasDraft && !window.confirm("Close this return form and discard the unsaved receiving details?")) return;
    setReturnMovementId("");
  }
  useEffect(() => {
    if (!returnMovementId) return;
    function onKeyDown(event: KeyboardEvent) { if (event.key === "Escape") { event.preventDefault(); closeReturnDialog(); } }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [returnMovementId, receiverName, receiverSignature, returnConditionNote, returnCondition, movements]);
  useEffect(() => {
    if (!approvedRequest) return;
    updateIssueFile(approvedRequest.fileNo);
    setBorrower(approvedRequest.borrowerSignerName ?? approvedRequest.requesterName);
    setBorrowerEmail(approvedRequest.requesterEmail);
    setOffice("Registry handover");
    setBorrowerSignature(approvedRequest.borrowerSignature ?? "");
    setDelegateCollecting(Boolean(approvedRequest.authorizedCollectorName));
    setDelegateName(approvedRequest.authorizedCollectorName ?? "");
  }, [approvedRequest?.requestId, approvedRequest?.borrowerSignature, approvedRequest?.authorizedCollectorName]);
  const available = useMemo(() => files.filter((file) => (file.fileStatus === "ACTIVE" || file.fileStatus === "INCOMPLETE") && !requests.some((request) => request.fileNo === file.fileNo && request.requestId !== requestId && ["APPROVED", "AUTHORIZED"].includes(request.status))), [files, requests, requestId]);
  const selectedIssueFile = available.find((file) => file.fileNo === fileNo);
  const needsConditionAcknowledgement = selectedIssueFile?.conditionStatus === "INCOMPLETE" || selectedIssueFile?.conditionStatus === "DAMAGED";
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 60_000); return () => window.clearInterval(timer); }, []);
  useEffect(() => { const anchor = location.hash.slice(1); if (anchor) requestAnimationFrame(() => document.getElementById(anchor)?.scrollIntoView({ behavior: "smooth", block: "start" })); }, [location.pathname, location.hash]);
  useEffect(() => {
    const signed = movements.find((movement) => movement.movementId === returnMovementId && movement.returnerSignature);
    if (signed) { setReturnerName(signed.returnerName ?? signed.borrower); setReturnerSignature(signed.returnerSignature ?? ""); }
  }, [movements, returnMovementId]);
  const fileMovements = useMemo(() => scopedFileNo ? movements.filter((movement) => movement.fileNo.trim().toUpperCase() === scopedFileNo.trim().toUpperCase()) : movements, [movements, scopedFileNo]);
  const outstanding = fileMovements.filter((movement) => !movement.dateIn);
  const overdue = outstanding.filter((movement) => new Date(movement.dateDue).getTime() < now);
  const dueSoon = outstanding.filter((movement) => { const dueAt = new Date(movement.dateDue).getTime(); return dueAt >= now && dueAt <= now + 48 * 60 * 60 * 1000; });
  const visibleMovements = useMemo(() => [...fileMovements].filter((movement) => {
    const haystack = `${movement.movementId} ${movement.fileNo} ${movement.borrower} ${movement.office} ${movement.issuerName ?? ""} ${movement.returnerName ?? ""} ${movement.receiverName ?? ""}`.toLowerCase();
    const matchesSearch = haystack.includes(movementSearch.toLowerCase());
    const isOverdue = !movement.dateIn && new Date(movement.dateDue).getTime() < now;
    const matchesFilter = movementFilter === "ALL" || (movementFilter === "OPEN" && !movement.dateIn) || (movementFilter === "OVERDUE" && isOverdue) || (movementFilter === "RETURNED" && Boolean(movement.dateIn));
    return matchesSearch && matchesFilter;
  }).reverse(), [fileMovements, movementSearch, movementFilter, now]);
  function reminderHref(movement: (typeof movements)[number]) {
    const subject = `UMMA Registry: file ${movement.fileNo} return reminder`;
    const body = `Dear ${movement.borrower},\n\nThis is a reminder that file ${movement.fileNo} is due back to the Registry on ${formatDateTime(movement.dateDue)}. Please arrange its return or contact the Registry if you need assistance.\n\nUMMA University Registry`;
    return `mailto:${encodeURIComponent(movement.borrowerEmail ?? "")}?${new URLSearchParams({ subject, body }).toString()}`;
  }

  function markReminderSent(movementId: string) {
    const error = recordMovementReminder(movementId, user?.email ?? "Registry");
    setReminderStatus(error ?? "Email reminder marked as sent.");
  }

  function submitIssue(event: FormEvent) {
    event.preventDefault(); setMessage(""); setError("");
    const returnToken = crypto.randomUUID();
    const result = issueFile(fileNo, borrower.trim(), office.trim(), formNo, dueDate, borrowerSignature, issuerName.trim() || user?.email || "", issuerSignature, returnToken, requestId || undefined, delegateCollecting ? { delegateName, delegateSignature } : undefined, borrowerEmail.trim() || undefined, conditionAcknowledged);
    if (result) { setError(result); return; }
    updateIssueFile("");
    setReturnSignLink(`${window.location.origin}/return/${returnToken}`); setLinkCopied(false);
    setMessage(`Issued ${fileNo}. Both signatures and the due date are saved in the movement register.`);
    setBorrower(""); setBorrowerEmail(""); setOffice(""); setFormNo("F4"); setDueDate(defaultDueDateTime()); setBorrowerSignature(""); setIssuerName(user?.email?.split("@")[0]?.replace(/[._-]/g, " ") ?? ""); setIssuerSignature(""); setDelegateCollecting(false); setDelegateName(""); setDelegateSignature(""); setConditionAcknowledged(false);
  }

  function submitReturn(event: FormEvent) {
    event.preventDefault(); setReturnError("");
    const result = returnFile(returnMovementId, returnerName, returnerSignature, receiverName, receiverSignature, returnerRole, { status: returnCondition, note: returnConditionNote });
    if (result) { setReturnError(result); return; }
    setMessage("Return recorded with both return signatures and timestamp.");
    setReturnMovementId(""); setReturnerName(""); setReturnerSignature(""); setReceiverName(""); setReceiverSignature(""); setReturnCondition("GOOD"); setReturnConditionNote("");
  }

  return <section className="registry-page" aria-labelledby="page-title">
    <div className="registry-heading"><div><h1 id="page-title">{focusedFile ? `${focusedFile.studentName} · file movements` : focusFileNo ? `Movements · ${focusFileNo}` : "File movements"}</h1>{focusedFile && <p className="registry-subtitle">Movement history for {focusedFile.fileNo} · {focusedFile.admissionNo} · {focusedFile.location || "Shelf position unassigned"}</p>}</div>{permissions.includes("FILE_REQUESTS_READ") && <Link className="secondary-action" to="/app/requests">File requests</Link>}</div>
    {focusFileNo && <nav className="movement-focus-links" aria-label="Related records for this file">{permissions.includes("FILES_READ") && <Link to={`/app/files?file=${encodeURIComponent(focusFileNo)}`}>Student file</Link>}{permissions.includes("LOCATIONS_READ") && <Link to={`/app/locations?file=${encodeURIComponent(focusFileNo)}`}>Physical location</Link>}{permissions.includes("ARCHIVE_READ") && <Link to={`/app/archive?file=${encodeURIComponent(focusFileNo)}`}>Softcopy records</Link>}{canIssue && focusedFile && (focusedFile.fileStatus === "ACTIVE" || focusedFile.fileStatus === "INCOMPLETE") && <Link className="movement-focus-issue" to={`/app/movements?file=${encodeURIComponent(focusFileNo)}#issue-file`}>Issue this file</Link>}<Link className="movement-focus-all" to="/app/movements">All movements</Link></nav>}
    {overdue.length > 0 && <section className="overdue-alert" aria-live="polite"><div><strong>{overdue.length} overdue {overdue.length === 1 ? "file" : "files"}</strong><span>{overdue.map((movement) => `${movement.fileNo} · due ${formatDateTime(movement.dateDue)}`).join("  |  ")}</span></div><a href="#movement-register" onClick={() => updateMovementFilter("OVERDUE")}>Review overdue</a></section>}
    {dueSoon.length > 0 && <section className="due-soon-alert" aria-live="polite"><div><strong>{dueSoon.length} {dueSoon.length === 1 ? "file is" : "files are"} due within 48 hours</strong><span>{dueSoon.map((movement) => `${movement.borrower} · ${movement.fileNo} · due ${formatDateTime(movement.dateDue)}`).join(" | ")}</span></div><a href="#movement-register" onClick={() => updateMovementFilter("OPEN")}>Review due files</a></section>}
    {reminderStatus && <p className="inline-success" role="status">{reminderStatus}</p>}
    {!focusFileNo && permissions.includes("MOVEMENTS_WRITE") && <form className="registry-form movement-issue-form" id="issue-file" onSubmit={submitIssue}>
      <h2>{approvedRequest ? "Complete approved request" : "Issue a file"}</h2>
      {approvedRequest && <p className="inline-success">Borrower authorization received {approvedRequest.borrowerSignedAt ? formatDateTime(approvedRequest.borrowerSignedAt) : ""}. Registry officer signs now, after the borrower.</p>}
      <div className="form-grid">
        <label>File<select required value={fileNo} disabled={Boolean(approvedRequest)} onChange={(event) => updateIssueFile(event.target.value)}><option value="">Select available file</option>{available.map((file) => <option key={file.fileNo} value={file.fileNo}>{file.fileNo} · {file.studentName} · {file.location || "unassigned"}</option>)}</select>{approvedRequest && <small className="movement-file-context">Locked to the file the borrower approved.</small>}{selectedIssueFile && <small className="movement-file-context">Current shelf: <strong>{selectedIssueFile.location || "Unassigned"}</strong>{permissions.includes("LOCATIONS_READ") && <> · <Link to={`/app/locations?file=${encodeURIComponent(selectedIssueFile.fileNo)}`}>Check location</Link></>}{permissions.includes("ARCHIVE_READ") && <> · <Link to={`/app/archive?file=${encodeURIComponent(selectedIssueFile.fileNo)}`}>Open softcopy</Link></>}</small>}</label>
        <label>Borrower / recipient<input required value={borrower} onChange={(event) => setBorrower(event.target.value)} /></label>
        <label>Borrower email (for reminders)<input type="email" maxLength={254} autoComplete="email" value={borrowerEmail} onChange={(event) => setBorrowerEmail(event.target.value)} placeholder="Optional" /></label>
        <label>Office / department<input required value={office} onChange={(event) => setOffice(event.target.value)} /></label>
        <label>Issue form<select value={formNo} onChange={(event) => setFormNo(event.target.value)}>{[1, 2, 3, 4, 5, 6, 7, 8, 9].map((number) => <option key={number} value={`F${number}`}>F{number}</option>)}</select></label>
        <label>Return date and time<input required type="datetime-local" min={toLocalInput(new Date())} max={toLocalInput(new Date(Date.now() + 5 * 24 * 60 * 60 * 1000))} value={dueDate} onChange={(event) => setDueDate(event.target.value)} /><small className="field-hint">Files become overdue when the due date and time passes. Maximum borrowing period: five days.</small></label>
        <label>Issuing officer<input required value={issuerName} onChange={(event) => setIssuerName(event.target.value)} placeholder={user?.email ?? "Full name"} /></label>
        <label className="delegate-checkbox"><input type="checkbox" checked={delegateCollecting} disabled={Boolean(approvedRequest)} onChange={(event) => setDelegateCollecting(event.target.checked)} /> Another person is collecting for the borrower</label>
        {delegateCollecting && <label>Authorized collector’s full name<input required maxLength={120} value={delegateName} readOnly={Boolean(approvedRequest)} onChange={(event) => setDelegateName(event.target.value)} autoComplete="name" /></label>}
      </div>
      <div className="condition-panel"><h3>Issue condition check</h3><p>{selectedIssueFile ? `Recorded condition: ${selectedIssueFile.conditionStatus ?? "GOOD"}${selectedIssueFile.conditionNote ? ` ? ${selectedIssueFile.conditionNote}` : ""}` : "Select a file to review its recorded condition."}</p>{needsConditionAcknowledgement && <label className="delegate-checkbox"><input type="checkbox" checked={conditionAcknowledged} onChange={(event) => setConditionAcknowledged(event.target.checked)} /> I reviewed and acknowledge this file is {selectedIssueFile?.conditionStatus?.toLowerCase()}.</label>}{selectedIssueFile?.conditionStatus === "MISSING" && <p className="inline-error">Missing files cannot be issued.</p>}</div>
      {!approvedRequest && <p className="generated-code">Remote borrower? Approve their request under File requests. Their signature appears here after they sign.</p>}
      <div className="signature-pair">{approvedRequest ? <div className="request-signing-box"><strong>Borrower signed remotely</strong><p>{approvedRequest.borrowerSignerName ?? approvedRequest.requesterName}</p><img className="movement-signature-preview" src={approvedRequest.borrowerSignature} alt="Borrower authorization signature" /><small>Signature received from the approved request.</small></div> : <SignaturePad label="Borrower signature at handover" value={borrowerSignature} onChange={setBorrowerSignature} disabled={!canIssue} />}{delegateCollecting && <SignaturePad label={`Named collector${delegateName ? `: ${delegateName}` : ""}`} value={delegateSignature} onChange={setDelegateSignature} disabled={!canIssue} />}<SignaturePad label="Registry officer signature" value={issuerSignature} onChange={setIssuerSignature} disabled={!canIssue} /></div>
      <p className="generated-code">Borrower signs first. A named collector signs at handover. The Registry officer signs last. Each signature is saved with its time.</p>
      {error && <p className="inline-error" role="alert">{error}</p>}{message && <p className="inline-success" role="status">{message}</p>}
      {returnSignLink && <div className="return-sign-link"><strong>Borrower return signature</strong><a href={returnSignLink} target="_blank" rel="noreferrer">Open signing page</a><button type="button" className="table-button" onClick={() => { void navigator.clipboard.writeText(returnSignLink).then(() => setLinkCopied(true)); }}>{linkCopied ? "Copied" : "Copy link"}</button><small>Demo signing links use this browser's saved data.</small></div>}
      <button className="primary-action" type="submit" disabled={!canIssue || available.length === 0 || (needsConditionAcknowledgement && !conditionAcknowledged)}>Record issue with signatures</button>
    </form>}

    <div className="registry-heading registry-subheading" id="movement-register"><h2>Movement register</h2><span className="movement-count">{outstanding.length} currently out · {overdue.length} overdue</span></div>
    <div className="registry-toolbar movement-toolbar"><label className="registry-search">Find a movement<input value={movementSearch} onChange={(event) => updateMovementSearch(event.target.value)} placeholder="File number, borrower, office or movement ID" /></label><label className="filter-label">Show<select value={movementFilter} onChange={(event) => updateMovementFilter(event.target.value)}><option value="OPEN">Currently out</option><option value="OVERDUE">Overdue</option><option value="RETURNED">Returned</option><option value="ALL">All movements</option></select></label><span className="movement-count">{visibleMovements.length} shown</span></div>
    <div className="registry-table-wrap"><table className="registry-table movement-table"><thead><tr><th>Movement</th><th>File</th><th>Borrower / office</th><th>Issued</th><th>Return due</th><th>Returned</th><th>Issue sign-off</th><th>Return sign-off</th><th>Action</th></tr></thead><tbody>
      {visibleMovements.map((movement) => {
        const isOverdue = !movement.dateIn && new Date(movement.dateDue).getTime() < now;
        const issueSigned = Boolean(movement.borrowerSignature && movement.issuerSignature);
        const returnSigned = Boolean(movement.returnerSignature && movement.receiverSignature);
        return <tr key={movement.movementId} className={isOverdue ? "movement-overdue-row" : ""}>
          <td><strong>{movement.movementId}</strong><small>{movement.formNo}</small></td><td><strong>{movement.fileNo}</strong><small>{files.find((file) => file.fileNo === movement.fileNo)?.location || "Shelf position unassigned"}</small><span className="movement-file-links">{permissions.includes("LOCATIONS_READ") && <Link to={`/app/locations?file=${encodeURIComponent(movement.fileNo)}`}>Physical record</Link>}{permissions.includes("ARCHIVE_READ") && <Link to={`/app/archive?file=${encodeURIComponent(movement.fileNo)}`}>Softcopy</Link>}</span></td><td>{movement.borrower}<small>{movement.office}</small>{movement.collectedByName && <small>Collected by: {movement.collectedByName}</small>}</td>
          <td>{formatDateTime(movement.dateOut)}</td><td><span className={isOverdue ? "overdue-date" : ""}>{formatDateTime(movement.dateDue)}</span>{isOverdue && <small className="overdue-badge">OVERDUE</small>}</td><td>{formatDateTime(movement.dateIn)}</td>
          <td>{issueSigned ? <details className="signature-review"><summary>Signed{movement.collectedByName ? " · Delegate" : ""}</summary><div><span>{movement.borrower}</span><img src={movement.borrowerSignature} alt={`${movement.borrower} signature`} /><small>Signed {formatDateTime(movement.borrowerSignedAt ?? movement.dateOut)}</small>{movement.collectedByName && <><span>Collected by: {movement.collectedByName}</span>{movement.collectionSignature && <img src={movement.collectionSignature} alt={`${movement.collectedByName} collector signature`} />}<small>Collector signed {formatDateTime(movement.collectionSignedAt)}</small></>}<span>Issued by: {movement.issuerName}</span><img src={movement.issuerSignature} alt={`${movement.issuerName} signature`} /><small>Signed {formatDateTime(movement.issuerSignedAt ?? movement.dateOut)}</small></div></details> : <span className="status-pill status-incomplete">Legacy entry</span>}</td>
          <td>{returnSigned ? <details className="signature-review"><summary>Signed{movement.returnerRole === "AUTHORIZED_DELEGATE" ? " · Delegate" : ""}</summary><div><span>{movement.returnerName}{movement.returnerRole === "AUTHORIZED_DELEGATE" ? " · authorised representative" : " · borrower"}</span><img src={movement.returnerSignature} alt={`${movement.returnerName} return signature`} /><small>Signed {formatDateTime(movement.returnerSignedAt ?? movement.dateIn)}</small><span>Received by: {movement.receiverName}</span><img src={movement.receiverSignature} alt={`${movement.receiverName} receipt signature`} /><small>Signed {formatDateTime(movement.receiverSignedAt ?? movement.dateIn)}</small></div></details> : movement.dateIn ? <span>Recorded</span> : <span>Pending</span>}</td>
          <td className="table-actions">{!movement.dateIn && <>{canIssue && <button className="table-button" type="button" onClick={() => { setReturnMovementId(movement.movementId); setReturnerName(movement.returnerName ?? movement.borrower); setReturnerSignature(movement.returnerSignature ?? ""); setReturnerRole(movement.returnerRole ?? "BORROWER"); setReceiverName(""); setReceiverSignature(""); setReturnCondition(movement.issueCondition ?? "GOOD"); setReturnConditionNote(""); setReturnError(""); }}>Record return</button>}{movement.borrowerEmail && <><a className="table-button movement-reminder" href={reminderHref(movement)}>Prepare email reminder</a>{canIssue && <button className="table-button" type="button" onClick={() => markReminderSent(movement.movementId)}>Mark reminder sent</button>}{movement.reminderHistory?.length ? <small>Last email reminder: {formatDateTime(movement.reminderHistory.at(-1)?.sentAt)}</small> : null}</>}{permissions.includes("BARCODES_USE") && <Link to={`/app/barcodes?file=${encodeURIComponent(movement.fileNo)}&type=outcard`}>Out-card</Link>}</>}</td>
        </tr>;
      })}
    </tbody></table>{visibleMovements.length === 0 && <p className="empty-state">{scopedFileNo ? `No movement history is recorded for ${focusedFile?.fileNo ?? scopedFileNo}.` : movements.length ? "No movements match these filters." : "No movement entries."}</p>}</div>

    {returnMovementId && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeReturnDialog(); }}><form className="registry-modal return-modal" role="dialog" aria-modal="true" aria-labelledby="return-modal-title" onSubmit={submitReturn}><button className="modal-close" type="button" aria-label="Close return form" onClick={closeReturnDialog}>×</button><h2 id="return-modal-title">Confirm file return</h2><p className="generated-code">{movements.find((movement) => movement.movementId === returnMovementId)?.fileNo}</p>{(() => { const movement = movements.find((item) => item.movementId === returnMovementId); const file = files.find((item) => item.fileNo === movement?.fileNo); const issued = movement?.issueCondition ?? "GOOD"; const changed = issued !== returnCondition; return <><p className="movement-file-context">Registered shelf: <strong>{file?.location || "Unassigned"}</strong>{file && permissions.includes("LOCATIONS_READ") && <> · <Link to={`/app/locations?file=${encodeURIComponent(file.fileNo)}`}>Review location</Link></>}{file && permissions.includes("ARCHIVE_READ") && <> · <Link to={`/app/archive?file=${encodeURIComponent(file.fileNo)}`}>Open softcopy</Link></>}</p><div className={`return-condition-compare${changed ? " return-condition-changed" : ""}`}><span>Issued condition<strong>{issued}</strong></span><span>Return check<strong>{returnCondition}</strong></span>{changed && <strong className="return-condition-alert">Condition differs from issue</strong>}</div></>; })()}<div className="form-grid"><label>Returned by<input required value={returnerName} onChange={(event) => setReturnerName(event.target.value)} readOnly={Boolean(movements.find((movement) => movement.movementId === returnMovementId)?.returnerSignature)} /></label><label>Received by<input required value={receiverName} onChange={(event) => setReceiverName(event.target.value)} /></label><label>Returning as<select value={returnerRole} disabled={Boolean(movements.find((movement) => movement.movementId === returnMovementId)?.returnerSignature)} onChange={(event) => setReturnerRole(event.target.value as "BORROWER" | "AUTHORIZED_DELEGATE")}><option value="BORROWER">Borrower</option><option value="AUTHORIZED_DELEGATE">Authorised representative</option></select></label></div>{returnerSignature ? <p className="inline-success">Returner signature received. Sign below to confirm the file is back in Registry.</p> : <SignaturePad label="Borrower or delegate signature" value={returnerSignature} onChange={setReturnerSignature} disabled={!canIssue} />}<SignaturePad label="Receiving officer signature" value={receiverSignature} onChange={setReceiverSignature} disabled={!canIssue} /><label>Condition on return<select value={returnCondition} onChange={(event) => setReturnCondition(event.target.value as FileCondition)}><option value="GOOD">Good</option><option value="INCOMPLETE">Incomplete</option><option value="DAMAGED">Damaged</option><option value="MISSING">Missing</option></select></label><label>Condition note<textarea value={returnConditionNote} maxLength={500} onChange={(event) => setReturnConditionNote(event.target.value)} placeholder={returnCondition === "DAMAGED" ? "Describe the damage (required)" : "Optional note"} /></label>{returnError && <p className="inline-error" role="alert">{returnError}</p>}<button className="primary-action" type="submit" disabled={!canIssue}>Confirm receipt</button></form></div>}
  </section>;
}
