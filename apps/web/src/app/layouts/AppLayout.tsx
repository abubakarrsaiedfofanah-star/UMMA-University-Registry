import { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../../services/auth/useAuth";
import { useRegistryDemo } from "../../application/shared/RegistryDemoContext";
import { InstallAppButton } from "../components/InstallAppButton";
import { QuickSearch } from "../components/QuickSearch";
import { RegistryNotifications } from "../components/RegistryNotifications";
import "./AppLayout.css";

const linkGroups = [
  { label: "Workspace", items: [["", "Dashboard", "DASHBOARD_VIEW"]] },
  { label: "Records", items: [["students", "Students", "STUDENTS_READ"], ["files", "Student files", "FILES_READ"], ["locations", "Physical locations", "LOCATIONS_READ"], ["archive", "Softcopy archive", "ARCHIVE_READ"]] },
  { label: "Circulation", items: [["movements", "File movements", "MOVEMENTS_READ"], ["requests", "File requests", "FILE_REQUESTS_READ"]] },
  { label: "Tools", items: [["barcodes", "Barcode centre", "BARCODES_USE"], ["reports", "Reports", "REPORTS_VIEW"]] },
  { label: "Administration", items: [["settings", "Settings", "SETTINGS_MANAGE"]] },
];
const roleLabels: Record<string, string> = { HEAD_OF_REGISTRY: "Head of Registry", RECORDS_OFFICER: "Records Officer", CLERK: "Registry Clerk", BORROWER: "Borrower" };

export function AppLayout() {
  const { user, isDemo, signOut, roles, permissions, accessLoading } = useAuth();
  const { requests } = useRegistryDemo();
  const newRequestCount = requests.filter((request) => request.status === "NEW").length;
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [idleWarning, setIdleWarning] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!menuOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.requestAnimationFrame(() => document.querySelector<HTMLElement>("#registry-navigation a")?.focus());
    const desktopQuery = window.matchMedia("(min-width: 901px)");
    function handleKeydown(event: KeyboardEvent) {
      if (event.key === "Escape") { setMenuOpen(false); return; }
      if (event.key !== "Tab") return;
      const focusable = Array.from(document.querySelectorAll<HTMLElement>(".sidebar.menu-open button:not([disabled]), .sidebar.menu-open a[href]"));
      if (!focusable.length) return;
      const first = focusable[0]; const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
    function closeOnDesktop(event: MediaQueryListEvent) { if (event.matches) setMenuOpen(false); }
    window.addEventListener("keydown", handleKeydown);
    desktopQuery.addEventListener("change", closeOnDesktop);
    return () => { window.removeEventListener("keydown", handleKeydown); desktopQuery.removeEventListener("change", closeOnDesktop); document.body.style.overflow = previousOverflow; menuButton.current?.focus(); };
  }, [menuOpen]);
  async function handleSignOut() { await signOut(); navigate("/admin"); }
  useEffect(() => {
    let warningTimer = 0;
    let expiryTimer = 0;
    const warnAfterMs = 18 * 60 * 1000;
    const signOutAfterMs = 20 * 60 * 1000;
    const clear = () => { window.clearTimeout(warningTimer); window.clearTimeout(expiryTimer); };
    const arm = () => {
      clear(); setIdleWarning(false);
      warningTimer = window.setTimeout(() => { setIdleWarning(true); }, warnAfterMs);
      expiryTimer = window.setTimeout(() => { void handleSignOut(); }, signOutAfterMs);
    };
    const activityEvents: (keyof WindowEventMap)[] = ["pointerdown", "keydown", "touchstart", "wheel"];
    activityEvents.forEach((event) => window.addEventListener(event, arm, { passive: true }));
    arm();
    return () => { clear(); activityEvents.forEach((event) => window.removeEventListener(event, arm)); };
  }, [signOut, navigate]);
  function closeMenu() { setMenuOpen(false); }
  return <div className="app-shell">
    <a className="skip-link" href="#main-content">Skip to main content</a>
    {menuOpen && <button className="menu-backdrop" type="button" tabIndex={-1} aria-label="Close navigation menu" onClick={closeMenu} />}
    <aside className={`sidebar${menuOpen ? " menu-open" : ""}`} role={menuOpen ? "dialog" : undefined} aria-label={menuOpen ? "Registry navigation" : undefined} aria-modal={menuOpen ? true : undefined}>
      <div className="sidebar-header"><div className="sidebar-brand"><img src={`${import.meta.env.BASE_URL}umma-mark.svg`} alt="" /><span>UMMA Registry<small>Admin portal</small></span></div><button ref={menuButton} className="menu-toggle" type="button" aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"} aria-haspopup="dialog" aria-expanded={menuOpen} aria-controls="registry-navigation" onClick={() => setMenuOpen((open) => !open)}><span /><span /><span /></button></div>
      <nav id="registry-navigation" aria-label="Registry sections">{accessLoading ? <p className="sidebar-loading">Loading your access…</p> : linkGroups.map((group) => {
        const allowed = group.items.filter(([, , permission]) => permissions.includes(permission));
        return allowed.length ? <section className="sidebar-nav-group" key={group.label} aria-label={group.label}><h2>{group.label}</h2>{allowed.map(([path, label]) => <NavLink key={path || "dashboard"} end={!path} to={`/app${path ? `/${path}` : ""}`} onClick={closeMenu}>{label}{path === "requests" && newRequestCount > 0 && <span className="sidebar-count">{newRequestCount}</span>}</NavLink>)}</section> : null;
      })}</nav>
      {!accessLoading && permissions.length === 0 && <p className="sidebar-no-access">No registry access assigned</p>}
      <button className="signout" type="button" onClick={() => { closeMenu(); void handleSignOut(); }}>Sign out</button>
    </aside>
    <section className="app-content">
      <header className="app-topbar"><span>UMMA Registry Admin{roles.length > 0 && <small className="session-role">{roles.map((role) => roleLabels[role] ?? role.replace(/_/g, " ")).join(" · ")}</small>}</span><QuickSearch /><RegistryNotifications /><span className="app-session"><span>{user?.email ?? "Administrator session"}</span>{isDemo && <strong className="demo-badge">DEMO · SAMPLE DATA</strong>}<InstallAppButton /></span></header>
      <main className="app-page" id="main-content" tabIndex={-1}><Outlet /></main>
    </section>
    {idleWarning && <div className="idle-session-notice" role="alertdialog" aria-labelledby="idle-session-title" aria-describedby="idle-session-description"><strong id="idle-session-title">Session ending soon</strong><span id="idle-session-description">You’ll be signed out after 20 minutes without activity. Move or press a key to continue working.</span><button type="button" className="secondary-action" onClick={() => window.dispatchEvent(new Event("pointerdown"))}>Continue session</button></div>}
  </div>;
}
