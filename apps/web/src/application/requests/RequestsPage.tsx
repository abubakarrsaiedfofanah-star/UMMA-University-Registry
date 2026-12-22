import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../services/auth/useAuth";
import { useRegistryDemo, type DemoFileRequest } from "../shared/RegistryDemoContext";
import "../shared/RegistryPages.css";

function stamp(value: string) { const date = new Date(value); return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date); }

function RequestCard({ request, onSave, onApprove, onRenewLink, onRevokeLink, onMarkSent, disabled }: { request: DemoFileRequest; onSave: (status: DemoFileRequest["status"], note: string) => void; onApprove: (note: string) => string | null; onRenewLink: () => string | null; onRevokeLink: () => string | null; onMarkSent: (channel: "EMAIL" | "WHATSAPP") => string | null; disabled: boolean }) {
  const [status, setStatus] = useState(request.status);
  const [note, setNote] = useState(request.staffNote ?? "");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [deliveryChannel, setDeliveryChannel] = useState<"EMAIL" | "WHATSAPP">(request.linkDelivery?.channel ?? "EMAIL");
  const whatsappNumber = request.requesterPhone?.replace(/\D/g, "") ?? "";
  const now = Date.now();
  const linkActive = Boolean(request.signingToken && request.linkExpiresAt && new Date(request.linkExpiresAt).getTime() > now && (!request.signingStartedAt || Boolean(request.signingExpiresAt && new Date(request.signingExpiresAt).getTime() > now)));
  const signingUrl = linkActive && request.signingToken ? `${new URL("/request-status", window.location.origin).toString()}#token=${encodeURIComponent(request.signingToken)}` : "";
  const expiryLine = linkActive && request.linkExpiresAt ? `Link valid until ${stamp(request.linkExpiresAt)}. After Start signing, the borrower has 10 minutes.` : "This link has expired or its signing session ended. Reissue it before sending.";
  const deliveryMessage = `UMMA University Registry: your file request has been approved. Open this private, one-time link: ${signingUrl}. ${expiryLine} Registry will verify the signer and any named collector at handover.`;
  const whatsappHref = request.requesterWhatsAppOptIn && whatsappNumber && signingUrl ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(deliveryMessage)}` : "";
  const emailHref = signingUrl ? `mailto:${encodeURIComponent(request.requesterEmail)}?subject=${encodeURIComponent("UMMA University Registry file request approved")}&body=${encodeURIComponent(deliveryMessage)}` : "";
  function approve() { if (!onApprove(note)) setError("Could not approve this request. Refresh and check its status."); else setError(""); }
  async function copySigningLink() {
    try { await navigator.clipboard.writeText(signingUrl); setCopied(true); setError(""); window.setTimeout(() => setCopied(false), 2500); }
    catch { setError("Could not copy the link. Check browser clipboard permission."); }
  }
  return <article className="file-request-card">
    <div className="file-request-head"><div><span className={`status-pill request-status-${request.status.toLowerCase()}`}>{request.status.replace("_", " ")}</span><h2>{request.fileNo}</h2></div><span className="file-request-time">Received {stamp(request.requestedAt)}</span></div>
    <div className="file-request-details"><div><span>Requested by</span><strong>{request.requesterName}</strong><a href={`mailto:${encodeURIComponent(request.requesterEmail)}?subject=${encodeURIComponent(`File request ${request.requestId}`)}`}>{request.requesterEmail}</a>{request.requesterPhone && <span>WhatsApp: {request.requesterPhone}</span>}</div><div><span>Needed by</span><strong>{stamp(request.neededBy)}</strong></div>{request.authorizedCollectorName && <div><span>Authorised collector</span><strong>{request.authorizedCollectorName}</strong>{request.authorizedCollectorEmail && <a href={`mailto:${encodeURIComponent(request.authorizedCollectorEmail)}`}>{request.authorizedCollectorEmail}</a>}</div>}</div>
    <p className="file-request-purpose">{request.purpose}</p>
    <label className="request-note-label">Staff note<textarea disabled={disabled} rows={2} maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Add an internal note or status update" /></label>
    {request.status === "APPROVED" && <div className="request-signing-box"><strong>Waiting for borrower signature</strong><p>Send the private link using the contact method they chose. Opening the link does not start the timer; it begins when they press <b>Start signing</b>.</p><small>{expiryLine}</small>{request.linkRevokedAt && <small>Link revoked {stamp(request.linkRevokedAt)} by {request.linkRevokedBy ?? "Registry"}.</small>}{request.linkDelivery && <p className="inline-success" role="status">Marked sent by {request.linkDelivery.channel === "EMAIL" ? "email" : "WhatsApp"} on {stamp(request.linkDelivery.sentAt)} by {request.linkDelivery.sentBy}.</p>}{signingUrl && <div className="request-delivery-actions"><button className="secondary-action" type="button" disabled={disabled} onClick={() => void copySigningLink()}>{copied ? "Link copied" : "Copy private link"}</button>{whatsappHref && <a className="secondary-action request-whatsapp-send" href={whatsappHref} target="_blank" rel="noreferrer">Prepare WhatsApp message</a>}<a className="secondary-action" href={emailHref}>Prepare email</a></div>}{signingUrl && <><small>Message buttons only prepare a draft. Mark sent after you send it.</small><div className="request-delivery-actions"><label>Sent using<select disabled={disabled} value={deliveryChannel} onChange={(event) => setDeliveryChannel(event.target.value as "EMAIL" | "WHATSAPP")}><option value="EMAIL">Email</option><option value="WHATSAPP" disabled={!request.requesterWhatsAppOptIn || !whatsappNumber}>WhatsApp (opt-in required)</option></select></label><button className="secondary-action" type="button" disabled={disabled || (deliveryChannel === "WHATSAPP" && (!request.requesterWhatsAppOptIn || !whatsappNumber))} onClick={() => { const result = onMarkSent(deliveryChannel); setError(result ?? ""); }}>{request.linkDelivery ? "Update sent record" : "Mark link sent"}</button></div></>}{request.authorizedCollectorName && <small>{request.authorizedCollectorName} signs separately at handover.</small>}{(!linkActive || signingUrl) && <button className="secondary-action" type="button" disabled={disabled} onClick={() => { if (signingUrl && !window.confirm("Create a new link and invalidate the current link?")) return; if (onRenewLink()) { setError(""); setCopied(false); } else setError("Could not issue a new link. Check that the request is still approved."); }}>{linkActive ? "Reissue signing link" : "Create replacement link"}</button>}{signingUrl && <button className="secondary-action" type="button" disabled={disabled} onClick={() => { if (!window.confirm("Revoke the current signing link? The borrower will no longer be able to use it.")) return; const result = onRevokeLink(); setError(result ?? "Signing link revoked. Create a replacement if Registry approves another attempt."); setCopied(false); }}>Revoke link</button>}<small>Demo links use browser-local data and only work in this demo browser. Production needs secure shared storage.</small></div>}
    {request.status === "AUTHORIZED" && <div className="request-signing-box"><strong>Borrower signed {request.borrowerSignedAt ? stamp(request.borrowerSignedAt) : ""}</strong><p>Registry officer signs after the borrower. Issue the file to complete this request.</p><Link className="primary-action" to={`/app/movements?requestId=${encodeURIComponent(request.requestId)}`}>Issue file</Link></div>}
    {request.status === "FULFILLED" && <p className="inline-success">File issued. Borrower authorization and Registry sign-off are recorded in movements.</p>}
    {request.status === "NEW" || request.status === "IN_REVIEW" ? <div className="file-request-actions"><label>Status<select disabled={disabled} value={status} onChange={(event) => setStatus(event.target.value as DemoFileRequest["status"])}><option value="NEW">New</option><option value="IN_REVIEW">In review</option><option value="DECLINED">Declined</option></select></label><button className="secondary-action" type="button" disabled={disabled} onClick={() => onSave(status, note)}>Save update</button><button className="primary-action" type="button" disabled={disabled} onClick={approve}>Approve request</button></div> : null}

    {error && <p className="inline-error" role="alert">{error}</p>}
  </article>;
}

export function RequestsPage() {
  const { requests, updateFileRequest, approveFileRequest, renewRequestSigningLink, revokeRequestSigningLink, markRequestSigningLinkSent, demoEnabled } = useRegistryDemo();
  const { permissions, user } = useAuth();
  const canUpdate = demoEnabled && permissions.includes("FILE_REQUESTS_WRITE");
  const [filter, setFilter] = useState("OPEN");
  const visible = requests.filter((request) => filter === "ALL" || (filter === "OPEN" ? ["NEW", "IN_REVIEW", "APPROVED", "AUTHORIZED"].includes(request.status) : request.status === filter));
  return <section className="registry-page" aria-labelledby="page-title">
    <div className="registry-heading"><div><h1 id="page-title">File requests</h1><p className="registry-subtitle">Approve requests, send the private link, and sign at handover.</p></div><label className="filter-label">Show<select value={filter} onChange={(event) => setFilter(event.target.value)}><option value="OPEN">Open requests</option><option value="ALL">All requests</option><option value="FULFILLED">Fulfilled</option><option value="DECLINED">Declined</option></select></label></div>
    {!demoEnabled && requests.length === 0 && <p className="empty-state">File request inbox is available with the local demo. Production request storage is not configured.</p>}
    {demoEnabled && visible.length === 0 && <p className="empty-state">No requests in this view.</p>}
    <div className="file-request-list">{visible.map((request) => <RequestCard key={request.requestId} request={request} disabled={!canUpdate} onSave={(status, note) => updateFileRequest(request.requestId, status, note)} onApprove={(note) => approveFileRequest(request.requestId, note)} onRenewLink={() => renewRequestSigningLink(request.requestId)} onRevokeLink={() => revokeRequestSigningLink(request.requestId, user?.email ?? "Registry")} onMarkSent={(channel) => markRequestSigningLinkSent(request.requestId, channel, user?.email ?? "Registry")} />)}</div>
    {demoEnabled && requests.length > 0 && !permissions.includes("FILE_REQUESTS_WRITE") && <p className="request-demo-note">Your role can review requests but cannot change their status or staff notes.</p>}
    {demoEnabled && <p className="request-demo-note">Demo inbox is stored in this browser. Requests can be sent from the public Request a file page.</p>}
  </section>;
}
