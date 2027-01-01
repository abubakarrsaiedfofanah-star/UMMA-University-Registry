import { useEffect, useState } from "react";
import { ArrowDown, ArrowRight, ArrowUpRight, Building2, BookOpen, ChevronLeft, ChevronRight, GraduationCap, HeartPulse, Landmark, Pause, Play, Scale } from "lucide-react";
import { Link } from "react-router-dom";
import { universityAddress, universityContacts, universityPrinciples, universityServices } from "./publicInfo";
import "./WebsitePages.css";

const mediaAsset = (name: string) => `${import.meta.env.BASE_URL}media/${name}`;
const schools = [
  { title: "Business and Technology", icon: Building2, photo: mediaAsset("umma-school-business.webp") },
  { title: "Education and Social Sciences", icon: BookOpen, photo: mediaAsset("umma-school-education.webp") },
  { title: "Nursing", icon: HeartPulse, photo: mediaAsset("umma-school-nursing.webp") },
  { title: "Law", icon: Scale, photo: mediaAsset("umma-school-law.jpg") },
  { title: "Sharia", icon: Landmark, photo: mediaAsset("umma-school-sharia.webp") },
];

export function HomePage() {
  const [activeSchool, setActiveSchool] = useState(0);
  const [activeService, setActiveService] = useState(0);
  const [carouselPaused, setCarouselPaused] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || carouselPaused) return;
    const timer = window.setInterval(() => setActiveSchool((current) => (current + 1) % schools.length), 6000);
    return () => window.clearInterval(timer);
  }, [carouselPaused]);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || carouselPaused) return;
    const timer = window.setInterval(() => setActiveService((current) => (current + 1) % universityServices.length), 7000);
    return () => window.clearInterval(timer);
  }, [carouselPaused]);

  useEffect(() => {
    if (!("IntersectionObserver" in window)) return;
    const targets = document.querySelectorAll<HTMLElement>(".public-reveal");
    if (!targets.length) return;
    document.documentElement.classList.add("public-reveal-ready");
    const observer = new IntersectionObserver((entries) => entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("is-visible");
      observer.unobserve(entry.target);
    }), { threshold: 0.08, rootMargin: "0px 0px -35px 0px" });
    targets.forEach((target) => observer.observe(target));
    return () => { observer.disconnect(); document.documentElement.classList.remove("public-reveal-ready"); };
  }, []);

  return <div className="umma-home">
    <section className="home-hero" aria-labelledby="home-title">
      <div className="home-hero-inner">
        <div className="home-hero-copy">
          <span className="home-kicker"><span className="home-kicker-dot" /> UMMA UNIVERSITY · KENYA</span>
          <h1 id="home-title">Knowledge that moves you <em>forward.</em></h1>
          <p>Find your path, build your future and make a difference with Umma University.</p>
          <div className="home-actions"><a className="home-button home-button-light" href="https://application.umma.ac.ke/" target="_blank" rel="noreferrer">Apply to Umma <ArrowUpRight size={18} /></a><a className="home-button home-button-outline" href="#schools">Explore our schools <ArrowDown size={17} /></a></div>
          <div className="home-intake-note"><span className="intake-pulse" /> January 2027 intake · Applications open</div>
        </div>
      </div><div className="home-hero-glow" aria-hidden="true" />
    </section>

    <section className="home-schools home-section public-reveal" id="schools" aria-labelledby="schools-title">
      <div className="section-heading"><span className="home-eyebrow">FIND YOUR PLACE</span><h2 id="schools-title">Five schools. Many ways forward.</h2><p>Choose a field that matches your ambition.</p></div>
      <div className="school-carousel" aria-label="Explore Umma University's schools" aria-roledescription="carousel">
        {schools.map(({ title, icon: Icon, photo }, index) => <div className={`school-slide${index === activeSchool ? " is-active" : ""}`} key={title} aria-hidden={index !== activeSchool}>
          <img className="school-slide-image" src={photo} alt="" />
          <div className="school-slide-content"><span className="school-slide-count">0{index + 1} <span>/ 0{schools.length}</span></span><Icon className="school-slide-icon" size={34} strokeWidth={1.6} /><h3>{title}</h3></div>
        </div>)}
        <div className="school-carousel-controls" aria-label="School slides">
          <button type="button" className="school-carousel-arrow" aria-label="Previous school" onClick={() => setActiveSchool((activeSchool + schools.length - 1) % schools.length)}><ChevronLeft size={19} /></button>
          <div className="school-carousel-dots">{schools.map((school, index) => <button type="button" key={school.title} aria-label={`Show ${school.title}`} aria-current={index === activeSchool} onClick={() => setActiveSchool(index)} />)}</div>
          <button type="button" className="school-carousel-arrow" aria-label="Next school" onClick={() => setActiveSchool((activeSchool + 1) % schools.length)}><ChevronRight size={19} /></button>
          <button type="button" className="school-carousel-arrow" aria-label={carouselPaused ? "Resume carousel rotation" : "Pause carousel rotation"} onClick={() => setCarouselPaused((paused) => !paused)}>{carouselPaused ? <Play size={16} /> : <Pause size={16} />}</button>
        </div>
      </div>
      <p className="qualification-note"><GraduationCap size={19} /> Study options include certificates, diplomas and degrees.</p>
    </section>

    <section className="home-about home-section public-reveal" id="about" aria-labelledby="about-title">
      <div className="about-mark" aria-hidden="true"><img src={`${import.meta.env.BASE_URL}umma-mark.svg`} alt="" /></div>
      <div className="about-copy"><span className="home-eyebrow">ABOUT UMMA</span><h2 id="about-title">Fostering knowledge and innovation.</h2><p>Umma University is an Islamic faith-based institution of higher learning. Its education brings Islamic moral principles together with scientific, technological and innovative learning.</p><a href="https://umma.ac.ke/about-umma-university/" target="_blank" rel="noreferrer" className="text-link">Official University profile <ArrowUpRight size={17} /></a></div>
      <div className="about-values">{universityPrinciples.map(({ title, text }, index) => <div key={title}><span>0{index + 1}</span><strong>{title}</strong><p>{text}</p></div>)}</div>
    </section>

    <section className="home-services home-section public-reveal" id="services" aria-labelledby="services-title">
      <div className="section-heading"><span className="home-eyebrow">UNIVERSITY SERVICES</span><h2 id="services-title">Support for your Umma journey.</h2><p>Explore academic, library and student support services from Umma University.</p></div>
      <div className="school-carousel service-carousel" aria-label="Umma University services" aria-roledescription="carousel">
        {universityServices.map(({ title, text, href, action, icon: Icon, photo, photoAlt }, index) => <div className={`school-slide${index === activeService ? " is-active" : ""}`} key={title} aria-hidden={index !== activeService}>
          <img className="school-slide-image" src={photo} alt={photoAlt} loading={index === activeService ? "eager" : "lazy"} decoding="async" />
          <div className="school-slide-content service-slide-content"><span className="school-slide-count">0{index + 1} <span>/ 0{universityServices.length}</span></span><Icon className="school-slide-icon" size={34} strokeWidth={1.6} /><h3>{title}</h3><p>{text}</p><a className="service-slide-link" href={href} tabIndex={index === activeService ? 0 : -1} target="_blank" rel="noreferrer">{action} <ArrowRight size={17} /></a></div>
        </div>)}
        <div className="school-carousel-controls" aria-label="Service slides">
          <button type="button" className="school-carousel-arrow" aria-label="Previous service" onClick={() => setActiveService((activeService + universityServices.length - 1) % universityServices.length)}><ChevronLeft size={19} /></button>
          <div className="school-carousel-dots">{universityServices.map((service, index) => <button type="button" key={service.title} aria-label={`Show ${service.title}`} aria-current={index === activeService} onClick={() => setActiveService(index)} />)}</div>
          <button type="button" className="school-carousel-arrow" aria-label="Next service" onClick={() => setActiveService((activeService + 1) % universityServices.length)}><ChevronRight size={19} /></button>
          <button type="button" className="school-carousel-arrow" aria-label={carouselPaused ? "Resume carousel rotation" : "Pause carousel rotation"} onClick={() => setCarouselPaused((paused) => !paused)}>{carouselPaused ? <Play size={16} /> : <Pause size={16} />}</button>
        </div>
      </div>
      <Link className="service-cta" to="/services">View services page <ArrowRight size={18} /></Link>
    </section>

    <section className="home-contact public-reveal" id="contact" aria-labelledby="contact-title">
      <div className="home-contact-intro"><span className="home-eyebrow">GET IN TOUCH</span><h2 id="contact-title">Contact Umma University</h2><p>For Registry inquiries, contact the University and ask for the Registry Department.</p></div>
      <div className="home-contact-details">
        <div className="home-contact-methods">{universityContacts.map(({ label, value, href, action }) => <div key={label}><span>{label}</span><strong>{value}</strong><a href={href} target={href.startsWith("https:") ? "_blank" : undefined} rel={href.startsWith("https:") ? "noreferrer" : undefined}>{action} <ArrowUpRight size={15} /></a></div>)}</div>
        <div className="home-address"><div><span>{universityAddress.label}</span><strong>{universityAddress.street}</strong><small>{universityAddress.postal}</small></div><a href={universityAddress.map} target="_blank" rel="noreferrer">Open map <ArrowUpRight size={15} /></a></div>
        <p className="home-registry-request">Need a student file for an official purpose? <Link to="/request-file">Send a Registry request <ArrowRight size={16} /></Link></p>
      </div>
    </section>
    <div className="home-back-top"><a href="#home-title">Back to top <ArrowUpRight size={15} /></a></div>
  </div>;
}
