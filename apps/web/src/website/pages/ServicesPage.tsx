import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { universityServices } from "./publicInfo";
import "./WebsitePages.css";

export function ServicesPage() {
  return <section className="public-content-page system-services-page media-page" aria-labelledby="services-title">
    <div className="content-intro"><span className="public-eyebrow">SERVICES</span><h1 id="services-title">Support for your Umma journey.</h1>
      <p>Explore academic, library and student support services from Umma University.</p>
    </div>
    <div className="public-service-grid">{universityServices.map(({ title, text, href, action, icon: Icon, photo, photoAlt }, index) => <article className="public-service-card" key={title}>
      <img className="service-card-photo" src={photo} alt={photoAlt} loading="lazy" decoding="async" />
      <span className="system-feature-icon"><Icon size={22} /></span><span className="service-index">0{index + 1}</span><h2>{title}</h2><p>{text}</p>
      <a href={href} target="_blank" rel="noreferrer">{action} <ArrowRight size={16} /></a>
    </article>)}</div>
    <section className="registry-service-directory" aria-labelledby="registry-services-title"><span className="public-eyebrow">REGISTRY SERVICE DIRECTORY</span><h2 id="registry-services-title">Student records support</h2><div><article><h3>Request a student file</h3><p>Submit a purpose and date for Registry review. The current form is a browser demo and does not send requests to a shared University service.</p><Link to="/request-file">Open request form <ArrowRight size={15} /></Link></article><article><h3>Check a request</h3><p>Use your request reference and submitting email to check a demo request’s progress.</p><Link to="/request-status">Check request status <ArrowRight size={15} /></Link></article><article><h3>Ask Registry a question</h3><p>Contact the University and ask for the Registry Department for official assistance.</p><Link to="/contact">Contact details <ArrowRight size={15} /></Link></article></div></section>
    <section className="registry-faq" aria-labelledby="registry-faq-title"><span className="public-eyebrow">HELP</span><h2 id="registry-faq-title">Registry request FAQ</h2><details><summary>Who can request a student file?</summary><p>Use the request form for an official University purpose. Registry reviews each request before approving access.</p></details><details><summary>What information should I provide?</summary><p>Enter the file or student number, explain why the file is needed, and choose the date it is needed. A named collector can be provided when someone else will collect it.</p></details><details><summary>How does collection work?</summary><p>After approval, the borrower signs the request. At handover, Registry verifies the borrower or named collector and records the officer’s sign-off.</p></details><details><summary>Can I use the demo form for a real request?</summary><p>No. Demo requests stay in the current browser and are not delivered to the University’s shared Registry service. Contact the University for official assistance.</p></details></section>
    <div className="public-inline-cta"><span>Need Registry assistance with a student file?</span><Link to="/request-file">Send a file request <ArrowRight size={16} /></Link></div>
  </section>;
}
