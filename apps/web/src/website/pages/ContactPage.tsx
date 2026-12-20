import { Link } from "react-router-dom";
import { universityAddress, universityContacts } from "./publicInfo";
import "./WebsitePages.css";

export function ContactPage() {
  return <section className="public-content-page contact-page media-page" aria-labelledby="contact-title">
    <div className="content-intro"><span className="public-eyebrow">GET IN TOUCH</span><h1 id="contact-title">Contact Umma University</h1><p>For Registry inquiries, contact the University and ask for the Registry Department.</p></div>
    <div className="contact-grid">{universityContacts.map((item) => <article className="contact-card" key={item.label}><span className="contact-label">{item.label}</span><strong>{item.value}</strong><a href={item.href} target={item.href.startsWith("https:") ? "_blank" : undefined} rel={item.href.startsWith("https:") ? "noreferrer" : undefined}>{item.action} <b aria-hidden="true">→</b></a></article>)}</div>
    <div className="address-card"><div><span className="contact-label">{universityAddress.label}</span><strong>{universityAddress.street}</strong><span>{universityAddress.postal}</span></div><a href={universityAddress.map} target="_blank" rel="noreferrer">Open map <b aria-hidden="true">↗</b></a></div>
    <div className="public-inline-cta"><span>Need a student file for an official purpose?</span><Link to="/request-file">Send a Registry request <b aria-hidden="true">→</b></Link></div>
  </section>;
}
