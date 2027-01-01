import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../services/auth/useAuth";
import { useRegistryDemo } from "../../application/shared/RegistryDemoContext";
import "./RegistryNotifications.css";

export function RegistryNotifications() {
  const { files, movements, requests } = useRegistryDemo();
  const { permissions, user } = useAuth();
  const key = `umma-registry-notifications-read-${user?.email ?? "session"}`;
  const [readIds, setReadIds] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem(key) ?? "[]") as string[]; } catch { return []; } });
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const today = new Date(); today.setHours(0, 0, 0, 0);

  useEffect(() => {
    try { setReadIds(JSON.parse(localStorage.getItem(key) ?? "[]") as string[]); }
    catch { setReadIds([]); }
  }, [key]);

  useEffect(() => {
    function syncReadState(event: StorageEvent) {
      if (event.key !== key && event.key !== null) return;
      try { setReadIds(JSON.parse(localStorage.getItem(key) ?? "[]") as string[]); }
      catch { setReadIds([]); }
    }
    window.addEventListener("storage", syncReadState);
    return () => window.removeEventListener("storage", syncReadState);
  }, [key]);

  useEffect(() => {
    if (!open) return;
    function dismissOutside(event: PointerEvent) {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    }
    function dismissEscape(event: KeyboardEvent) {
      if (event.key === "Escape") { setOpen(false); trigger.current?.focus(); }
    }
    document.addEventListener("pointerdown", dismissOutside);
    window.addEventListener("keydown", dismissEscape);
    return () => { document.removeEventListener("pointerdown", dismissOutside); window.removeEventListener("keydown", dismissEscape); };
  }, [open]);

  const items = useMemo(() => {
    const result: { id: string; title: string; detail: string; to: string; priority: boolean }[] = [];
    if (permissions.includes("FILE_REQUESTS_READ")) requests.filter((request) => request.status === "NEW").forEach((request) => result.push({ id: `request-${request.requestId}`, title: "New file request", detail: `${request.requesterName} · ${request.fileNo}`, to: "/app/requests", priority: true }));
    if (permissions.includes("MOVEMENTS_READ")) movements.filter((movement) => !movement.dateIn).forEach((movement) => {
      const due = new Date(`${movement.dateDue.slice(0, 10)}T00:00:00`); const days = Math.round((due.getTime() - today.getTime()) / 86400000);
      if (days <= 2) result.push({ id: `due-${movement.movementId}`, title: days < 0 ? "File return overdue" : "File return due soon", detail: `${movement.fileNo} · ${movement.borrower}${days < 0 ? ` · ${Math.abs(days)} day(s) late` : ""}`, to: `/app/movements?status=${days < 0 ? "OVERDUE" : "OPEN"}#movement-register`, priority: days < 0 });
    });
    if (permissions.includes("FILES_READ")) files.filter((file) => ["MISSING", "DAMAGED"].includes(file.conditionStatus ?? "") || file.fileStatus === "MISSING").forEach((file) => result.push({ id: `condition-${file.fileNo}`, title: "File needs attention", detail: `${file.fileNo} · ${file.conditionStatus ?? file.fileStatus}`, to: `/app/files?file=${encodeURIComponent(file.fileNo)}`, priority: true }));
    return result;
  }, [files, movements, permissions, requests]);
  const unread = items.filter((item) => !readIds.includes(item.id)).length;

  function saveReadIds(ids: string[]) {
    setReadIds(ids);
    try { localStorage.setItem(key, JSON.stringify(ids)); } catch { /* Read state remains available for this session. */ }
  }
  function markRead() { saveReadIds(items.map((item) => item.id)); }
  function markItemRead(id: string) { if (!readIds.includes(id)) saveReadIds([...readIds, id]); }

  return <div className="registry-notifications" ref={container}><button ref={trigger} className="notification-trigger" type="button" aria-expanded={open} aria-controls="registry-notification-panel" aria-label={unread ? `${unread} unread registry notifications` : "Registry notifications"} onClick={() => setOpen((value) => !value)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" /><path d="M10 21h4" /></svg>{unread > 0 && <b>{unread > 99 ? "99+" : unread}</b>}</button>{open && <section className="notification-panel" id="registry-notification-panel" aria-label="Registry notifications"><header><strong>Notifications</strong><button type="button" onClick={markRead} disabled={!unread}>Mark all read</button></header>{items.length ? <ul>{items.map((item) => <li key={item.id} className={`${item.priority ? "notification-priority" : ""}${readIds.includes(item.id) ? " notification-read" : ""}`}><Link to={item.to} onClick={() => { markItemRead(item.id); setOpen(false); }}><strong>{item.title}</strong><span>{item.detail}</span></Link></li>)}</ul> : <p>No items need attention right now.</p>}</section>}</div>;
}
