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
    <div className="public-inline-cta"><span>Need Registry assistance with a student file?</span><Link to="/request-file">Send a file request <ArrowRight size={16} /></Link></div>
  </section>;
}
