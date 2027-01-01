import { ArrowUpRight, Menu, X } from "lucide-react";
import { useEffect, useState, type CSSProperties } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { universityAddress } from "../../website/pages/publicInfo";
import "./PublicLayout.css";
import "./PublicPages.css";
import "./PublicFooterTypography.css";
import "./PublicChromePolish.css";

const navItems = [["/", "Home"], ["/about", "About"], ["/services", "Services"], ["/contact", "Contact"]];
const socialItems = [
  ["Facebook", "https://www.facebook.com/UmmaUniversity"],
  ["Instagram", "https://www.instagram.com/ummauniversity/"],
  ["LinkedIn", "https://ke.linkedin.com/company/ummauniversity"],
  ["X", "https://x.com/UmmaUniversity"],
  ["TikTok", "https://www.tiktok.com/@ummauniversity"],
  ["YouTube", "https://www.youtube.com/@UmmaUniversity"],
];

export function PublicLayout() {
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => { window.scrollTo({ top: 0, behavior: "auto" }); }, [location.pathname]);
  useEffect(() => { setMenuOpen(false); }, [location.pathname]);
  useEffect(() => {
    if (!menuOpen) return;
    function closeOnEscape(event: KeyboardEvent) { if (event.key === "Escape") setMenuOpen(false); }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [menuOpen]);

  const sectionLink = (to: string, label: string, className = "") => <NavLink key={to} className={className} to={to} end={to === "/"}>{label}</NavLink>;

  return <div className="public-shell">
    <a className="public-skip-link" href="#public-main">Skip to main content</a>
    <header className="public-header">
      <Link className="public-brand" to="/" aria-label="Umma University home"><img src={`${import.meta.env.BASE_URL}umma-mark.svg`} alt="" /><span><strong>UMMA UNIVERSITY</strong><small>Fostering Knowledge and Innovation</small></span></Link>
      <button className="public-menu-toggle" type="button" aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"} aria-expanded={menuOpen} aria-controls="public-navigation" onClick={() => setMenuOpen((open) => !open)}>{menuOpen ? <X size={22} /> : <Menu size={22} />}</button>
      <nav id="public-navigation" className={`public-nav${menuOpen ? " is-open" : ""}`} aria-label="Main navigation">
        {navItems.map(([to, label]) => sectionLink(to, label))}
        <Link className="public-request-link" to="/request-file">Request a file <ArrowUpRight size={15} /></Link>
      </nav>
    </header>
    <main id="public-main" style={{
      "--public-intake-image": `url("${import.meta.env.BASE_URL}media/umma-september-2026-intake.jpg")`,
      "--public-student-image": `url("${import.meta.env.BASE_URL}media/umma-student-life.webp")`,
      "--public-library-image": `url("${import.meta.env.BASE_URL}media/umma-library-collections.jpg")`,
      "--public-campus-image": `url("${import.meta.env.BASE_URL}media/umma-campus-courtyard.jpg")`,
    } as CSSProperties}><Outlet /></main>
    <footer className="public-footer">
      <div className="footer-main">
        <div className="footer-brand"><Link className="public-brand" to="/"><img src={`${import.meta.env.BASE_URL}umma-mark.svg`} alt="" /><span><strong>UMMA UNIVERSITY</strong><small>Fostering Knowledge and Innovation</small></span></Link><p className="footer-brand-note">Knowledge, character and opportunity for every learner.</p><nav className="footer-quicklinks" aria-label="Website pages"><h2>Explore</h2><div>{navItems.map(([to, label]) => sectionLink(to, label))}<Link to="/request-file">Request a file</Link><Link to="/request-status">Check request status</Link><Link to="/privacy">Privacy and records notice</Link></div></nav></div>
        <div className="footer-column footer-contact"><h2>Contact</h2><a href="mailto:info@umma.ac.ke">info@umma.ac.ke</a><a href="tel:+254746790207">+254 746 790 207</a><a href="https://wa.me/254703969000" target="_blank" rel="noreferrer">WhatsApp: +254 703 969 000</a><a className="footer-address" href={universityAddress.map} target="_blank" rel="noreferrer">{universityAddress.street}<br />{universityAddress.postal} <ArrowUpRight size={14} /></a><a className="footer-official" href="https://umma.ac.ke/" target="_blank" rel="noreferrer">Official University website <ArrowUpRight size={14} /></a></div>
        <div className="footer-column footer-follow"><h2>Follow Umma</h2><p>News and updates from the University</p><div className="footer-socials" aria-label="Umma University social media">{socialItems.map(([label, href]) => <a key={label} href={href} target="_blank" rel="noreferrer">{label}<ArrowUpRight size={12} /></a>)}</div><div className="footer-staff-access"><span>Registry staff</span><Link className="footer-staff-link" to="/app">Open staff portal <ArrowUpRight size={15} /></Link></div></div>
      </div>
      <div className="footer-bottom"><span>© {new Date().getFullYear()} Umma University</span><a href="#public-main">Back to top ↑</a></div>
    </footer>
  </div>;
}
