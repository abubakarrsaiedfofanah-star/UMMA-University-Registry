import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../services/auth/useAuth";
import { useRegistryDemo } from "../../application/shared/RegistryDemoContext";
import "./QuickSearch.css";

export function QuickSearch() {
  const { files, movements, requests } = useRegistryDemo();
  const { permissions } = useAuth();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") { event.preventDefault(); input.current?.focus(); }
      if (event.key === "Escape") { setOpen(false); input.current?.blur(); }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  const results = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (term.length < 2) return [];
    const found: { title: string; detail: string; to: string; kind: string }[] = [];
    if (permissions.includes("FILES_READ")) for (const file of files) {
      if (`${file.fileNo} ${file.admissionNo} ${file.studentName} ${file.location} ${file.school} ${file.programme}`.toLowerCase().includes(term)) found.push({ title: file.fileNo, detail: `${file.studentName} · ${file.location || "Unassigned"}`, to: `/app/files?search=${encodeURIComponent(file.fileNo)}`, kind: "File" });
    }
    if (permissions.includes("MOVEMENTS_READ")) for (const movement of movements) {
      if (`${movement.movementId} ${movement.fileNo} ${movement.borrower} ${movement.office}`.toLowerCase().includes(term)) found.push({ title: movement.movementId, detail: `${movement.fileNo} · ${movement.borrower}${movement.dateIn ? " · Returned" : " · Out"}`, to: `/app/movements?search=${encodeURIComponent(movement.movementId)}#movement-register`, kind: "Movement" });
    }
    if (permissions.includes("FILE_REQUESTS_READ")) for (const request of requests) {
      if (`${request.requestId} ${request.fileNo} ${request.requesterName} ${request.requesterEmail}`.toLowerCase().includes(term)) found.push({ title: request.requestId, detail: `${request.fileNo} · ${request.requesterName} · ${request.status.replace("_", " ")}`, to: `/app/requests?search=${encodeURIComponent(request.requestId)}`, kind: "Request" });
    }
    return found.slice(0, 8);
  }, [files, movements, permissions, query, requests]);
  return <div className="quick-search">
    <label className="quick-search-label"><span aria-hidden="true">⌕</span><input ref={input} value={query} onFocus={() => setOpen(true)} onChange={(event) => { setQuery(event.target.value); setOpen(true); }} placeholder="Search registry" aria-label="Search files, movements, and requests" aria-expanded={open && query.trim().length >= 2} aria-controls="quick-search-results" /><kbd>Ctrl K</kbd></label>
    {open && query.trim().length >= 2 && <div className="quick-search-results" id="quick-search-results" role="listbox" aria-label="Registry search results">{results.length ? results.map((result) => <Link role="option" aria-selected="false" key={`${result.kind}-${result.title}`} to={result.to} onClick={() => { setOpen(false); setQuery(""); }}><span className="quick-search-kind">{result.kind}</span><strong>{result.title}</strong><small>{result.detail}</small></Link>) : <p>No matching registry records.</p>}</div>}
  </div>;
}
