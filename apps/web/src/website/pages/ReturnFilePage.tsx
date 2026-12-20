import { useState, type FormEvent } from "react";
import { useParams } from "react-router-dom";
import { SignaturePad } from "../../application/shared/SignaturePad";
import { useRegistryDemo } from "../../application/shared/RegistryDemoContext";
import "./WebsitePages.css";

export function ReturnFilePage() {
  const { token = "" } = useParams();
  const { getPublicReturnMovement, signPublicReturn } = useRegistryDemo();
  const movement = getPublicReturnMovement(token);
  const [name, setName] = useState(movement?.returnerName ?? "");
  const [signature, setSignature] = useState(movement?.returnerSignature ?? "");
  const [returnerRole, setReturnerRole] = useState<"BORROWER" | "AUTHORIZED_DELEGATE">("BORROWER");
  const [done, setDone] = useState(Boolean(movement?.returnerSignature));
  const [error, setError] = useState("");

  function submit(event: FormEvent) {
    event.preventDefault(); setError("");
    const result = signPublicReturn(token, name, signature, returnerRole);
    if (result) setError(result); else setDone(true);
  }

  return <section className="public-content-page request-file-page" aria-labelledby="return-title">
    <div className="content-intro"><span className="public-eyebrow">FILE RETURN</span><h1 id="return-title">Sign file return.</h1>{movement && <p>File <strong>{movement.fileNo}</strong> · issued to {movement.borrower}.</p>}</div>
    {!movement ? <p className="request-confirmation" role="status">This signing link is unavailable. Ask Registry staff for a current return link.</p> : done ? <p className="request-confirmation" role="status"><strong>Signature saved.</strong> Registry staff will confirm receipt when the file is handed in.</p> : <form className="public-request-form" onSubmit={submit}>
      <label>Your full name<input required maxLength={120} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} /></label>
      <label>Returning as<select value={returnerRole} onChange={(event) => setReturnerRole(event.target.value as "BORROWER" | "AUTHORIZED_DELEGATE")}><option value="BORROWER">Borrower</option><option value="AUTHORIZED_DELEGATE">Authorised representative</option></select></label>
      <SignaturePad label={returnerRole === "BORROWER" ? "Borrower signature" : "Authorised representative signature"} value={signature} onChange={setSignature} />
      <p className="request-confirmation">This records the {returnerRole === "BORROWER" ? "borrower’s" : "representative’s"} return signature. Registry staff must still confirm they received the file.</p>
      {error && <p className="request-confirmation" role="alert">{error}</p>}
      <button className="service-cta" type="submit">Submit signature</button>
    </form>}
  </section>;
}
