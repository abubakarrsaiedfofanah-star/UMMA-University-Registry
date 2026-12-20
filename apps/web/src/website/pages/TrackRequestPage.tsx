import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { SignaturePad } from "../../application/shared/SignaturePad";
import { useRegistryDemo } from "../../application/shared/RegistryDemoContext";
import { LOCAL_DEMO_ENABLED } from "../../services/auth/demo";
import "./WebsitePages.css";

function displayDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

export function TrackRequestPage() {
  const [params] = useSearchParams();
  const { getPublicRequestStatus, signPublicRequestByReference } = useRegistryDemo();
  const [requestId, setRequestId] = useState(params.get("ref") ?? "");
  const [email, setEmail] = useState("");
  const [accessCode, setAccessCode] = useState("");
  const [lookup, setLookup] = useState<ReturnType<typeof getPublicRequestStatus>>(null);
  const [checked, setChecked] = useState(false);
  const [signerName, setSignerName] = useState("");
  const [signature, setSignature] = useState("");
  const [error, setError] = useState("");
  const [signed, setSigned] = useState(false);

  function check(event: FormEvent) {
    event.preventDefault();
    setLookup(getPublicRequestStatus(requestId, email, accessCode));
    setChecked(true);
    setError("");
    setSigned(false);
  }

  function sign(event: FormEvent) {
    event.preventDefault();
    const result = signPublicRequestByReference(requestId, email, accessCode, signerName, signature);
    if (result) { setError(result); return; }
    setLookup(getPublicRequestStatus(requestId, email, accessCode));
    setSigned(true);
    setError("");
  }

  const approvalExpired = lookup?.status === "APPROVED" && (!lookup.signingExpiresAt || new Date(lookup.signingExpiresAt).getTime() <= Date.now());
  const canSign = lookup?.status === "APPROVED" && !approvalExpired && !signed;
  return <section className="public-content-page request-file-page track-request-page" aria-labelledby="track-request-title">
    <div className="content-intro"><span className="public-eyebrow">REGISTRY REQUEST</span><h1 id="track-request-title">Check your request.</h1><p>Enter the reference shown after you requested a file and the email address you used. If Registry has approved it, you can sign here without an account or a separate link.</p></div>
    <form className="public-request-form track-lookup-form" onSubmit={check}>
      <div className="form-grid"><label>Request reference<input required maxLength={80} autoComplete="off" placeholder="REQ-…" value={requestId} onChange={(event) => setRequestId(event.target.value)} /></label><label>Your registered email<input required type="email" maxLength={254} autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} /></label><label>Private access code<input required maxLength={32} autoComplete="off" value={accessCode} onChange={(event) => setAccessCode(event.target.value.toUpperCase())} /></label></div>
      <button className="service-cta" type="submit">Check request <ArrowRight size={17} /></button>
    </form>
    {checked && !lookup && <p className="request-confirmation track-result" role="status">No matching request was found. Check the reference, email, and private access code.</p>}
    {lookup && <article className="track-result" aria-live="polite">
      <div className="track-result-head"><div><span className="public-eyebrow">{lookup.requestId}</span><h2>{lookup.fileNo}</h2></div><span className={`status-pill request-status-${lookup.status.toLowerCase()}`}>{lookup.status.replace("_", " ")}</span></div>
      <dl className="detail-grid"><dt>Requested by</dt><dd>{lookup.requesterName}</dd><dt>Needed by</dt><dd>{displayDate(lookup.neededBy)}</dd><dt>Reason</dt><dd>{lookup.purpose}</dd>{lookup.authorizedCollectorName && <><dt>Collector</dt><dd>{lookup.authorizedCollectorName}</dd></>}</dl>
      {lookup.status === "NEW" && <p className="track-next-step">Your request is with Registry for review. Check here again for an update.</p>}
      {lookup.status === "IN_REVIEW" && <p className="track-next-step">Registry is reviewing your request.</p>}
      {lookup.status === "DECLINED" && <p className="track-next-step">Registry declined this request. Contact Registry if you need help.</p>}
      {approvalExpired && <p className="track-next-step track-expired">The signing period has expired. Contact Registry staff to renew approval before signing.</p>}
      {canSign && lookup.signingExpiresAt && <p className="track-signing-expiry">Sign before {displayDate(lookup.signingExpiresAt)}.</p>}
      {lookup.status === "AUTHORIZED" && <p className="track-next-step">Your signature is recorded{lookup.borrowerSignedAt ? ` at ${displayDate(lookup.borrowerSignedAt)}` : ""}. Registry will sign at handover after checking the borrower or named collector.</p>}
      {lookup.status === "FULFILLED" && <p className="track-next-step">The file has been issued. Registry recorded the handover.</p>}
      {canSign && <form className="public-request-form track-sign-form" onSubmit={sign}><h2>Request approved — sign here</h2><p>Enter the same name used when you requested the file. Signing authorises the request; Registry still verifies the borrower or named collector at handover.</p><label>Your full name<input required maxLength={120} autoComplete="name" value={signerName} onChange={(event) => setSignerName(event.target.value)} /></label><SignaturePad label="Borrower signature" value={signature} onChange={setSignature} /><button className="service-cta" type="submit">Sign request</button></form>}
      {signed && <p className="request-confirmation" role="status"><strong>Signature recorded.</strong> Registry can now complete the handover workflow.</p>}
      {error && <p className="request-confirmation" role="alert">{error}</p>}
    </article>}
    {!LOCAL_DEMO_ENABLED && <p className="request-confirmation track-result" role="status">Live request lookup is not connected yet. A shared Registry service and verified email or phone check are required before this can be used securely across devices.</p>}
    {LOCAL_DEMO_ENABLED && <p className="track-demo-note">Demo mode checks records saved in this browser. Keep the private access code confidential. Production must store a secure hash server-side, rate-limit checks, and verify email or phone ownership through an OTP before exposing request details.</p>}
    <Link className="request-back-link" to="/request-file">Request a file</Link>
  </section>;
}
