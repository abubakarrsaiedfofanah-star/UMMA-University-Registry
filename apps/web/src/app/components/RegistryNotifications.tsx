import { useMemo, useState } from "react";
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
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const items = useMemo(() => {
    const result: { id: string; title: string; detail: string; to: string; priority: boolean }[] = [];
    if (permissions.includes("FILE_REQUESTS_READ")) requests.filter((request) => request.status === "NEW").forEach((request) => result.push({ id: `request-${request.requestId}`, title: "New file request", detail: `${request.requesterName} · ${request.fileNo}`, to: "/app/requests", priority: true }));
    if (permissions.includes("MOVEMENTS_READ")) movements.filter((movement) => !movement.dateIn).forEach((movement) => {
      const due = new Date(`${movement.dateDue.slice(0, 10)}T00:00:00`); const days = Math.round((due.getTime() - today.getTime()) / 86400000);
      if (days <= 2) result.push({ id: `due-${movement.movementId}`, title: days < 0 ? "File return overdue" : "File return due soon", detail: `${movement.fileNo} · ${movement.borrower}${days < 0 ? ` · ${Math.abs(days)} day(s) late` : ""}`, to: `/app/movements?status=${days < 0 ? "OVERDUE" : "OPEN"}#movement-register`, priority: days < 0 });
    });
    if (permissions.includes("FILES_READ")) files.filter((file) => ["MISSING", "DAMAGED"].includes(file.conditionStatus ?? "") || file.fileStatus === "MISSING").forEach((file) => result.push({ id: `condition-${file.fileNo}`, title: "File needs attention", detail: `${file.fileNo} · ${file.conditionStatus ?? file.fileStatus}`, to: `/app/files?search=${encodeURIComponent(file.fileNo)}`, priority: true }));
    return result;
  }, [files, movements, permissions, requests]);
  const unread = items.filter((item) => !readIds.includes(item.id)).length;
  function markRead() { const ids = items.map((item) => item.id); setReadIds(ids); try { localStorage.setItem(key, JSON.stringify(ids)); } catch { /* Notifications still work for this session. */ } }
  return <div className="registry-notifications"><button className="notification-trigger" type="button" aria-expanded={open} aria-controls="registry-notification-panel" aria-label={unread ? `${unread} unread registry notifications` : "Registry notifications"} onClick={() => setOpen((value) => !value)}><span aria-hidden="true">♧</span>{unread > 0 && <b>{unread > 99 ? "99+" : unread}</b>}</button>{open && <section className="notification-panel" id="registry-notification-panel" aria-label="Registry notifications"><header><strong>Notifications</strong><button type="button" onClick={markRead} disabled={!unread}>Mark all read</button></header>{items.length ? <ul>{items.map((item) => <li key={item.id} className={`${item.priority ? "notification-priority" : ""}${readIds.includes(item.id) ? " notification-read" : ""}`}><Link to={item.to} onClick={() => setOpen(false)}><strong>{item.title}</strong><span>{item.detail}</span></Link></li>)}</ul> : <p>No items need attention right now.</p>}</section>}</div>;
}
