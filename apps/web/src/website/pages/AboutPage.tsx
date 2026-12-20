import { ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";
import { universityPrinciples } from "./publicInfo";
import "./WebsitePages.css";

export function AboutPage() {
  return <section className="public-content-page about-page media-page" aria-labelledby="about-title">
    <div className="content-intro"><span className="public-eyebrow">ABOUT UMMA UNIVERSITY</span><h1 id="about-title">Fostering knowledge and innovation.</h1>
      <p>Umma University is an Islamic faith-based institution of higher learning. Its education brings Islamic moral principles together with scientific, technological and innovative learning.</p>
    </div>
    <div className="about-principles">{universityPrinciples.map(({ title, text }, index) => <article key={title}><span>0{index + 1}</span><h2>{title}</h2><p>{text}</p></article>)}</div>
    <div className="public-inline-cta"><span>Learn more about Umma University and its programmes.</span><a href="https://umma.ac.ke/about-umma-university/" target="_blank" rel="noreferrer">Official University profile <ArrowUpRight size={16} /></a></div>
    <div className="public-page-nav"><Link to="/">Home</Link><Link to="/services">Explore services <span aria-hidden="true">→</span></Link></div>
  </section>;
}
