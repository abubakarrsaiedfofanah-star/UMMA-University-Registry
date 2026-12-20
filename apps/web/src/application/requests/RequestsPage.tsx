import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../services/auth/useAuth";
import { useRegistryDemo, type DemoFileRequest } from "../shared/RegistryDemoContext";
import "../shared/RegistryPages.css";

function stamp(value: string) { const date = new Date(value); return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date); }

function RequestCard({ request, onSave, onApprove, onRotateCode, disabled }: { request: DemoFileRequest; onSave: (status: DemoFileRequest["status"], note: string) => void; onApprove: (note: string) => string | null; onRotateCode: () => string | null; disabled: boolean }) {
  const [status, setStatus] = useState(request.status);
  const [note, setNote] = useState(request.staffNote ?? "");
  const [error, setError] = useState("");
  const [replacementCode, setReplacementCode] = useState("");
  const whatsappNumber = request.requesterPhone?.replace(/\D/g, "") ?? "";
  const statusUrl = new URL(`/request-status?ref=${encodeURIComponent(request.requestId)}`, window.location.origin).toString();
  const whatsappMessage = `UMMA University Registry: your file request ${request.requestId} has been approved. To review and sign, open ${statusUrl}, enter the email you used for the request, and use this private access code: ${replacementCode || request.accessCode || ""}. Keep this code private. Your approval signing window closes ${request.signingExpiresAt ? stamp(request.signingExpiresAt) : "48 hours after approval"}. Registry will verify the person collecting at handover.`;
  const whatsappHref = request.requesterWhatsAppOptIn && whatsappNumber && (replacementCode || request.accessCode) ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(whatsappMessage)}` : "";
  function approve() { if (!onApprove(note)) setError("Could not approve this request. Refresh and check its status."); else setError(""); }
  return <article className="file-request-card">
    <div className="file-request-head"><div><span className={`status-pill request-status-${request.status.toLowerCase()}`}>{request.status.replace("_", " ")}</span><h2>{request.fileNo}</h2></div><span className="file-request-time">Received {stamp(request.requestedAt)}</span></div>
    <div className="file-request-details"><div><span>Requested by</span><strong>{request.requesterName}</strong><a href={`mailto:${encodeURIComponent(request.requesterEmail)}?subject=${encodeURIComponent(`File request ${request.requestId}`)}`}>{request.requesterEmail}</a>{request.requesterPhone && <span>WhatsApp: {request.requesterPhone}</span>}</div><div><span>Needed by</span><strong>{stamp(request.neededBy)}</strong></div>{request.authorizedCollectorName && <div><span>Authorised collector</span><strong>{request.authorizedCollectorName}</strong>{request.authorizedCollectorEmail && <a href={`mailto:${encodeURIComponent(request.authorizedCollectorEmail)}`}>{request.authorizedCollectorEmail}</a>}</div>}</div>
    <p className="file-request-purpose">{request.purpose}</p>
    <label className="request-note-label">Staff note<textarea disabled={disabled} rows={2} maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Add an internal note or status update" /></label>
    {request.status === "APPROVED" && <div className="request-signing-box"><strong>Waiting for borrower signature</strong><p>Ask the borrower to visit the public website and choose <b>Check request</b>. They need the reference, registered email, and the private access code they saved when submitting:</p><code className="signing-link-sample">{request.requestId}</code><a href={statusUrl} target="_blank" rel="noreferrer">Open public request status</a>{request.requesterWhatsAppOptIn && whatsappHref && <a className="secondary-action request-whatsapp-send" href={whatsappHref} target="_blank" rel="noreferrer">Prepare WhatsApp approval message</a>}{request.requesterWhatsAppOptIn && whatsappHref && <small>WhatsApp opens with the code and public status page ready. Confirm the recipient, then press Send. This does not send automatically.</small>}{request.authorizedCollectorName && <small>The borrower authorized {request.authorizedCollectorName}; that person must also sign at handover.</small>}<small>Never send or display the access code publicly. Verify the requester through the official contact on file before issuing a replacement.</small><button className="secondary-action" type="button" disabled={disabled} onClick={() => { const next = onRotateCode(); if (next) { setReplacementCode(next); setError(""); } else setError("Could not create a replacement code. Check that the request is still awaiting signature."); }}>Replace private access code</button>{replacementCode && <p className="request-replacement-code" role="status"><strong>New code · share privately after verifying the requester</strong><code>{replacementCode}</code>The old code no longer works.</p>}<small>Demo records are stored only in this browser. Cross-device checks require shared server storage and verified email or phone codes.</small></div>}
    {request.status === "AUTHORIZED" && <div className="request-signing-box"><strong>Borrower signed {request.borrowerSignedAt ? stamp(request.borrowerSignedAt) : ""}</strong><p>Registry officer signs after the borrower. Issue the file to complete this request.</p><Link className="primary-action" to={`/app/movements?requestId=${encodeURIComponent(request.requestId)}`}>Issue file</Link></div>}
    {request.status === "FULFILLED" && <p className="inline-success">File issued. Borrower authorization and Registry sign-off are recorded in movements.</p>}
    {request.status === "NEW" || request.status === "IN_REVIEW" ? <div className="file-request-actions"><label>Status<select disabled={disabled} value={status} onChange={(event) => setStatus(event.target.value as DemoFileRequest["status"])}><option value="NEW">New</option><option value="IN_REVIEW">In review</option><option value="DECLINED">Declined</option></select></label><button className="secondary-action" type="button" disabled={disabled} onClick={() => onSave(status, note)}>Save update</button><button className="primary-action" type="button" disabled={disabled} onClick={approve}>Approve request</button></div> : null}
    {request.status === "APPROVED" && request.signingExpiresAt && new Date(request.signingExpiresAt).getTime() <= Date.now() && <button className="primary-action" type="button" disabled={disabled} onClick={approve}>Renew approval period</button>}
    {error && <p className="inline-error" role="alert">{error}</p>}
  </article>;
}

export function RequestsPage() {
  const { requests, updateFileRequest, approveFileRequest, rotateRequestAccessCode, demoEnabled } = useRegistryDemo();
  const { permissions } = useAuth();
  const canUpdate = demoEnabled && permissions.includes("FILE_REQUESTS_WRITE");
  const [filter, setFilter] = useState("OPEN");
  const visible = requests.filter((request) => filter === "ALL" || (filter === "OPEN" ? ["NEW", "IN_REVIEW", "APPROVED", "AUTHORIZED"].includes(request.status) : request.status === filter));
  return <section className="registry-page" aria-labelledby="page-title">
    <div className="registry-heading"><div><h1 id="page-title">File requests</h1><p className="registry-subtitle">Approve requests. Borrowers check status and sign on the public website; Registry signs at handover.</p></div><label className="filter-label">Show<select value={filter} onChange={(event) => setFilter(event.target.value)}><option value="OPEN">Open requests</option><option value="ALL">All requests</option><option value="FULFILLED">Fulfilled</option><option value="DECLINED">Declined</option></select></label></div>
    {!demoEnabled && requests.length === 0 && <p className="empty-state">File request inbox is available with the local demo. Production request storage is not configured.</p>}
    {demoEnabled && visible.length === 0 && <p className="empty-state">No requests in this view.</p>}
    <div className="file-request-list">{visible.map((request) => <RequestCard key={request.requestId} request={request} disabled={!canUpdate} onSave={(status, note) => updateFileRequest(request.requestId, status, note)} onApprove={(note) => approveFileRequest(request.requestId, note)} onRotateCode={() => rotateRequestAccessCode(request.requestId)} />)}</div>
    {demoEnabled && requests.length > 0 && !permissions.includes("FILE_REQUESTS_WRITE") && <p className="request-demo-note">Your role can review requests but cannot change their status or staff notes.</p>}
    {demoEnabled && <p className="request-demo-note">Demo inbox is stored in this browser. Requests can be sent from the public Request a file page.</p>}
  </section>;
}
