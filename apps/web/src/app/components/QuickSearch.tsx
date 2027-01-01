import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../services/auth/useAuth";
import { useRegistryDemo } from "../../application/shared/RegistryDemoContext";
import { listDigitalArchiveDocuments, type DigitalArchiveDocument } from "../../application/archive/digitalArchiveStore";
import "./QuickSearch.css";

export function QuickSearch() {
  const { files, movements, requests } = useRegistryDemo();
  const { permissions } = useAuth();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [softcopies, setSoftcopies] = useState<DigitalArchiveDocument[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const resultsPanel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleKeydown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen(true);
        input.current?.focus();
      } else if (event.key === "Escape" && open) {
        event.preventDefault();
        const focusWasInResults = resultsPanel.current?.contains(document.activeElement) ?? false;
        setOpen(false);
        if (focusWasInResults) { input.current?.focus(); setOpen(false); }
        else input.current?.blur();
      }
    }
    window.addEventListener("keydown", handleKeydown);
    return () => window.removeEventListener("keydown", handleKeydown);
  }, [open]);

  useEffect(() => {
    if (!permissions.includes("ARCHIVE_READ")) { setSoftcopies([]); return; }
    let active = true;
    void listDigitalArchiveDocuments().then((items) => { if (active) setSoftcopies(items); }).catch(() => { if (active) setSoftcopies([]); });
    return () => { active = false; };
  }, [permissions]);

  useEffect(() => {
    if (!open) return;
    function dismissOutside(event: PointerEvent) {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", dismissOutside);
    return () => document.removeEventListener("pointerdown", dismissOutside);
  }, [open]);

  const results = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (term.length < 2) return [];
    const found: { title: string; detail: string; to: string; kind: string }[] = [];
    if (permissions.includes("FILES_READ")) for (const file of files) {
      if (`${file.fileNo} ${file.admissionNo} ${file.studentName} ${file.location} ${file.school} ${file.programme}`.toLowerCase().includes(term)) found.push({ title: file.fileNo, detail: `${file.studentName} · ${file.location || "Unassigned"}`, to: `/app/files?file=${encodeURIComponent(file.fileNo)}`, kind: "File" });
    }
    if (permissions.includes("ARCHIVE_READ")) for (const document of softcopies) {
      const file = files.find((item) => item.fileNo === document.fileNo);
      const searchable = `${document.fileName} ${document.fileNo} ${document.partCode} ${file?.studentName ?? ""} ${file?.admissionNo ?? ""}`.toLowerCase();
      if (searchable.includes(term)) found.push({ title: document.fileName, detail: `${document.fileNo} · Vol. ${document.volumeNumber ?? file?.volume ?? 1} · Part ${document.partCode} · ${file?.studentName ?? "Registered file"}`, to: `/app/archive?file=${encodeURIComponent(document.fileNo)}`, kind: "PDF" });
    }
    if (permissions.includes("MOVEMENTS_READ")) for (const movement of movements) {
      if (`${movement.movementId} ${movement.fileNo} ${movement.borrower} ${movement.office}`.toLowerCase().includes(term)) found.push({ title: movement.movementId, detail: `${movement.fileNo} · ${movement.borrower}${movement.dateIn ? " · Returned" : " · Out"}`, to: `/app/movements?search=${encodeURIComponent(movement.movementId)}#movement-register`, kind: "Movement" });
    }
    if (permissions.includes("FILE_REQUESTS_READ")) for (const request of requests) {
      if (`${request.requestId} ${request.fileNo} ${request.requesterName} ${request.requesterEmail}`.toLowerCase().includes(term)) found.push({ title: request.requestId, detail: `${request.fileNo} · ${request.requesterName} · ${request.status.replace("_", " ")}`, to: `/app/requests?search=${encodeURIComponent(request.requestId)}`, kind: "Request" });
    }
    return found.slice(0, 8);
  }, [files, movements, permissions, query, requests, softcopies]);

  function clearSearch() {
    setQuery("");
    setOpen(true);
    input.current?.focus();
  }

  return <div className={`quick-search${query ? " has-query" : ""}`} ref={container}>
    <label className="quick-search-label"><span aria-hidden="true">⌕</span><input ref={input} value={query} onFocus={() => { if (!open) setOpen(true); }} onChange={(event) => { setQuery(event.target.value); setOpen(true); }} onKeyDown={(event) => { if (event.key === "ArrowDown") { event.preventDefault(); resultsPanel.current?.querySelector<HTMLAnchorElement>("a")?.focus(); } }} placeholder="Search registry" aria-label="Search files, movements, and requests" aria-expanded={open && query.trim().length >= 2} aria-controls="quick-search-results" /><kbd>Ctrl K</kbd></label>
    {query && <button className="quick-search-clear" type="button" aria-label="Clear registry search" onClick={clearSearch}>×</button>}
    {open && query.trim().length >= 2 && <div className="quick-search-results" id="quick-search-results" ref={resultsPanel} role="region" aria-label="Registry search results">{results.length ? results.map((result) => <Link key={`${result.kind}-${result.title}`} to={result.to} onKeyDown={(event) => { const links = Array.from(resultsPanel.current?.querySelectorAll<HTMLAnchorElement>("a") ?? []); const index = links.indexOf(event.currentTarget); if (event.key === "ArrowDown") { event.preventDefault(); links[(index + 1) % links.length]?.focus(); } else if (event.key === "ArrowUp") { event.preventDefault(); if (index === 0) input.current?.focus(); else links[index - 1]?.focus(); } }} onClick={() => { setOpen(false); setQuery(""); }}><span className="quick-search-kind">{result.kind}</span><strong>{result.title}</strong><small>{result.detail}</small></Link>) : <p>No matching registry records.</p>}</div>}
  </div>;
}
