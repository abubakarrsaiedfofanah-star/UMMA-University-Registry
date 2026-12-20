import { useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { useRegistryDemo } from "../../application/shared/RegistryDemoContext";
import { LOCAL_DEMO_ENABLED } from "../../services/auth/demo";
import "./WebsitePages.css";

function localDateTime(value: Date) { return new Date(value.getTime() - value.getTimezoneOffset() * 60_000).toISOString().slice(0, 16); }
function defaultNeedBy() { const value = new Date(); value.setDate(value.getDate() + 1); value.setHours(12, 0, 0, 0); return localDateTime(value); }

export function RequestFilePage() {
  const { addFileRequest } = useRegistryDemo();
  const [requesterName, setRequesterName] = useState("");
  const [requesterEmail, setRequesterEmail] = useState("");
  const [requesterPhone, setRequesterPhone] = useState("");
  const [whatsappOptIn, setWhatsappOptIn] = useState(false);
  const [fileNo, setFileNo] = useState("");
  const [purpose, setPurpose] = useState("");
  const [delegateCollecting, setDelegateCollecting] = useState(false);
  const [delegateName, setDelegateName] = useState("");
  const [delegateEmail, setDelegateEmail] = useState("");
  const [neededBy, setNeededBy] = useState(defaultNeedBy);
  const [requestId, setRequestId] = useState("");
  const [accessCode, setAccessCode] = useState("");
  const [requestError, setRequestError] = useState("");

  function submit(event: FormEvent) {
    event.preventDefault();
    if (whatsappOptIn && !requesterPhone.trim()) { setRequestError("Enter your WhatsApp number before opting in to request updates."); return; }
    const result = addFileRequest({ requesterName: requesterName.trim(), requesterEmail: requesterEmail.trim(), requesterPhone: requesterPhone.trim() || undefined, requesterWhatsAppOptIn: whatsappOptIn, fileNo: fileNo.trim(), purpose: purpose.trim(), neededBy: new Date(neededBy).toISOString(), ...(delegateCollecting ? { authorizedCollectorName: delegateName.trim(), authorizedCollectorEmail: delegateEmail.trim() || undefined } : {}) });
    if (typeof result === "string") { setRequestError(result.startsWith("ERROR:") ? result.slice(6) : result); return; }
    setRequestId(result.requestId); setAccessCode(result.accessCode); setRequestError("");
    setRequesterName(""); setRequesterEmail(""); setRequesterPhone(""); setWhatsappOptIn(false); setFileNo(""); setPurpose(""); setNeededBy(defaultNeedBy()); setDelegateCollecting(false); setDelegateName(""); setDelegateEmail("");
  }

  return <section className="public-content-page request-file-page" aria-labelledby="request-file-title">
    <div className="content-intro"><span className="public-eyebrow">REGISTRY REQUEST</span><h1 id="request-file-title">Request a file.</h1><p>Send the Registry a file request with the details and date you need it. No staff account is needed to sign remotely.</p></div>
    <ol className="request-steps"><li><strong>Request</strong><span>Enter your details and name a collector if you are sending someone else. Save the private access code shown after submission.</span></li><li><strong>Approve and sign</strong><span>Use your reference, email, and private code on Check request. Once approved, sign there; no portal account or message link is needed.</span></li><li><strong>Collect</strong><span>The borrower or named collector signs at handover. Registry checks the file and signs last.</span></li></ol>
    {LOCAL_DEMO_ENABLED && <aside className="request-demo-sample"><strong>Demo signing example</strong><span>Reference: REQ-DEMO-SAMPLE-001</span><span>Email: demo.borrower@umma.local</span><span>Private access code: DEMO-4F8A-72C9-A1B6</span><small>Fictional data for preview only. The approval may need renewal by Registry after its 48-hour window.</small><Link to="/request-status?ref=REQ-DEMO-SAMPLE-001">Open sample request</Link></aside>}
    <form className="public-request-form" onSubmit={submit}>
      <div className="form-grid"><label>Your name<input required maxLength={120} autoComplete="name" value={requesterName} onChange={(event) => setRequesterName(event.target.value)} /></label><label>Your email<input required type="email" maxLength={254} autoComplete="email" value={requesterEmail} onChange={(event) => setRequesterEmail(event.target.value)} /></label><label>WhatsApp number (optional)<input type="tel" maxLength={20} autoComplete="tel" placeholder="+254 7XX XXX XXX" value={requesterPhone} onChange={(event) => setRequesterPhone(event.target.value)} /></label><label>Student / file number<input required maxLength={80} value={fileNo} onChange={(event) => setFileNo(event.target.value)} /></label><label>Needed by<input required type="datetime-local" min={localDateTime(new Date())} value={neededBy} onChange={(event) => setNeededBy(event.target.value)} /></label></div>
      <label className="delegate-checkbox whatsapp-opt-in"><input type="checkbox" checked={whatsappOptIn} onChange={(event) => setWhatsappOptIn(event.target.checked)} /> I agree to receive Registry request status and access-code messages at this WhatsApp number</label>
      <label className="request-purpose-label">Reason for request<textarea required maxLength={1200} rows={4} value={purpose} onChange={(event) => setPurpose(event.target.value)} /></label>
      <label className="delegate-checkbox"><input type="checkbox" checked={delegateCollecting} onChange={(event) => { setDelegateCollecting(event.target.checked); if (!event.target.checked) { setDelegateName(""); setDelegateEmail(""); } }} /> I authorise someone else to collect this file</label>
      {delegateCollecting && <div className="form-grid"><label>Collector’s full name<input required maxLength={120} autoComplete="name" value={delegateName} onChange={(event) => setDelegateName(event.target.value)} /></label><label>Collector email (optional)<input type="email" maxLength={254} autoComplete="email" value={delegateEmail} onChange={(event) => setDelegateEmail(event.target.value)} /></label></div>}
      {requestId && <div className="request-confirmation request-private-credentials" role="status"><strong>Request received. Save both credentials privately.</strong><span>Request reference</span><code>{requestId}</code><span>Private access code</span><code>{accessCode}</code><p>Use both, plus the same email address, to check status and sign after approval. Anyone with these credentials may act on this demo request. <Link to={`/request-status?ref=${encodeURIComponent(requestId)}`}>Check request status</Link>.</p></div>}
      {requestError && <p className="request-confirmation" role="alert">{requestError}</p>}
      {!LOCAL_DEMO_ENABLED && <p className="request-confirmation" role="status">Online request delivery is not configured yet.</p>}
      <button className="service-cta" type="submit" disabled={!LOCAL_DEMO_ENABLED}>Send file request <ArrowRight size={17} /></button>
    </form>
    <Link className="request-back-link" to="/contact"><ArrowLeft size={15} /> Back to Contact</Link>
  </section>;
}
