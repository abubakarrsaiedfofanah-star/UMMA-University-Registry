import { Link } from "react-router-dom";
import { universityContacts } from "./publicInfo";
import "./WebsitePages.css";

export function PrivacyPage() {
  return <section className="public-content-page privacy-page" aria-labelledby="privacy-title">
    <div className="content-intro"><span className="public-eyebrow">REGISTRY INFORMATION</span><h1 id="privacy-title">Privacy and records notice.</h1><p>This page explains the information requested by the Registry website and the limits of the current demo service.</p></div>
    <section className="privacy-section"><h2>Information entered on this website</h2><p>The file request form asks for your name, email, file or student number, requested date, and reason. Phone and named collector details are optional. A request status lookup asks for the reference and email address used on the request.</p><p>Do not submit real student or personal information through this demo. Demo requests and signing data are stored in this browser and are not delivered to a shared University Registry service.</p></section>
    <section className="privacy-section"><h2>Production service status</h2><p>Shared request processing, secure public status lookup, retention periods, and production privacy controls have not been configured in this starter project. This notice does not set a University retention policy.</p></section>
    <section className="privacy-section"><h2>Questions or corrections</h2><p>For questions about Registry information, contact the University and ask for the Registry Department.</p><div className="privacy-contact">{universityContacts.map((contact) => <a key={contact.label} href={contact.href}>{contact.label}: {contact.value}</a>)}</div></section>
    <div className="public-inline-cta"><span>Need to submit a demo request?</span><Link to="/request-file">Open file request form</Link></div>
  </section>;
}
