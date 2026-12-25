import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { SignaturePad } from "../../application/shared/SignaturePad";
import { useRegistryDemo, type PublicRequestStatus, type PublicSigningDetails } from "../../application/shared/RegistryDemoContext";
import { LOCAL_DEMO_ENABLED } from "../../services/auth/demo";
import "./WebsitePages.css";

function displayDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function readToken() {
  const match = window.location.hash.match(/^#token=([a-f0-9]{64})$/i);
  return match?.[1] ?? "";
}

export function TrackRequestPage() {
  const token = readToken();
  const { beginPublicRequestSigning, signPublicRequestByToken, lookupPublicRequestStatus } = useRegistryDemo();
  const [lookup, setLookup] = useState<PublicSigningDetails | null>(null);
  const [started, setStarted] = useState(false);
  const [remaining, setRemaining] = useState(0);
  const [signerName, setSignerName] = useState("");
  const [signature, setSignature] = useState("");
  const [error, setError] = useState("");
  const [signed, setSigned] = useState(false);
  const [starting, setStarting] = useState(false);
  const [requestReference, setRequestReference] = useState("");
  const [requestEmail, setRequestEmail] = useState("");
  const [publicStatus, setPublicStatus] = useState<PublicRequestStatus | null>(null);
  const [statusError, setStatusError] = useState("");

  useEffect(() => {
    if (!lookup?.signingExpiresAt || !started) return;
    const update = () => setRemaining(Math.max(0, Math.ceil((new Date(lookup.signingExpiresAt!).getTime() - Date.now()) / 1000)));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [lookup, started]);

  function startSigning() {
    if (starting) return;
    setStarting(true);
    const result = beginPublicRequestSigning(token);
    setStarting(false);
    if ("error" in result) { setError(result.error); return; }
    setLookup(result.request);
    setStarted(true);
    setError("");
  }

  function sign(event: FormEvent) {
    event.preventDefault();
    const result = signPublicRequestByToken(token, signerName, signature);
    if (result) { setError(result); return; }
    setLookup((current) => current ? { ...current, status: "AUTHORIZED" } : current);
    setSigned(true);
    setError("");
  }
  function checkStatus(event: FormEvent) {
    event.preventDefault();
    const result = lookupPublicRequestStatus(requestReference, requestEmail);
    setPublicStatus(result);
    setStatusError(result ? "" : LOCAL_DEMO_ENABLED ? "No request matched those details. Check the reference and email address." : "Online request status is not connected yet.");
  }

  const minutes = Math.floor(remaining / 60);
  const seconds = String(remaining % 60).padStart(2, "0");
  return <section className="public-content-page request-file-page track-request-page" aria-labelledby="track-request-title">
    <div className="content-intro"><span className="public-eyebrow">PRIVATE REGISTRY LINK</span><h1 id="track-request-title">Sign your file request.</h1><p>This one-time link is for the person Registry approved. Opening this page does not start the timer. Press Start signing when you are ready; then you have 10 minutes to review and sign.</p></div>
    {!token && <form className="public-request-form status-lookup-form track-result" onSubmit={checkStatus}><h2>Check request progress</h2><p>Enter your request reference and the email address used when submitting it.</p><div className="form-grid"><label>Request reference<input required value={requestReference} onChange={(event) => setRequestReference(event.target.value)} autoComplete="off" /></label><label>Requester email<input required type="email" value={requestEmail} onChange={(event) => setRequestEmail(event.target.value)} autoComplete="email" /></label></div><button className="service-cta" type="submit" disabled={!LOCAL_DEMO_ENABLED}>Check status<ArrowRight size={17} /></button>{statusError && <p className="request-confirmation" role="alert">{statusError}</p>}{publicStatus && <div className="public-status-result" role="status"><strong>{publicStatus.fileNo}</strong><span className={`status-pill request-status-${publicStatus.status.toLowerCase()}`}>{publicStatus.status.replace("_", " ")}</span><span>Submitted {displayDate(publicStatus.requestedAt)} · needed by {displayDate(publicStatus.neededBy)}</span>{publicStatus.reservationExpiresAt && <span>Pickup deadline {displayDate(publicStatus.reservationExpiresAt)}</span>}</div>}{LOCAL_DEMO_ENABLED && <small>Demo only: this lookup checks browser-local sample data. Don’t enter real student information here.</small>}</form>}
    {token && !started && <div className="request-signing-box track-result"><strong>Ready to start?</strong><p>Your request details stay hidden until you press the button. Link previews do not start your signing time.</p><button className="service-cta" type="button" onClick={startSigning} disabled={starting || !LOCAL_DEMO_ENABLED}>{starting ? "Opening…" : "Start signing"}<ArrowRight size={17} /></button></div>}
    {token && !started && error && <p className="request-confirmation track-result" role="alert">{error}</p>}
    {started && lookup && <article className="track-result" aria-live="polite">
      <div className="track-result-head"><div><span className="public-eyebrow">APPROVED REQUEST</span><h2>{lookup.fileNo}</h2></div><span className={`status-pill request-status-${lookup.status.toLowerCase()}`}>{lookup.status.replace("_", " ")}</span></div>
      <p className={`track-signing-expiry${remaining === 0 && !signed ? " track-expired" : ""}`} aria-live="off">{signed ? "Signing complete." : remaining > 0 ? `Signing time remaining: ${minutes}:${seconds}` : "The signing time has ended. Contact Registry for a new link."}</p>
      <dl className="detail-grid"><dt>Requested by</dt><dd>{lookup.requesterName}</dd><dt>Needed by</dt><dd>{displayDate(lookup.neededBy)}</dd><dt>Reason</dt><dd>{lookup.purpose}</dd>{lookup.authorizedCollectorName && <><dt>Named collector</dt><dd>{lookup.authorizedCollectorName}</dd></>}</dl>
      {lookup.status === "AUTHORIZED" && <p className="track-next-step">Your signature is recorded. Registry will verify the borrower or named collector at handover and sign after them.</p>}
      {!signed && remaining > 0 && lookup.status === "APPROVED" && <form className="public-request-form track-sign-form" onSubmit={sign}><h2>Confirm and sign</h2><p>Enter the same full name used on the request. If another person is collecting, they sign separately at handover.</p><label>Your full name<input required maxLength={120} autoComplete="name" value={signerName} onChange={(event) => setSignerName(event.target.value)} /></label><SignaturePad label="Borrower signature" value={signature} onChange={setSignature} /><button className="service-cta" type="submit">Sign request</button></form>}
      {signed && <p className="request-confirmation" role="status"><strong>Signature recorded.</strong> This signing link is now used. Registry can complete the handover.</p>}
      {error && <p className="request-confirmation" role="alert">{error}</p>}
    </article>}
    {!LOCAL_DEMO_ENABLED && <p className="request-confirmation track-result" role="status">Secure signing is not connected to the shared Registry service yet.</p>}
    {LOCAL_DEMO_ENABLED && <p className="track-demo-note">Demo only: requests are stored in this browser, so a link prepared here will not load on another device. Production signing requires the shared Registry backend.</p>}
    <Link className="request-back-link" to="/request-file">Request a file</Link>
  </section>;
}
