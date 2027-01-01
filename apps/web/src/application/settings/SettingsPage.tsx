import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../services/auth/useAuth";
import { supabase } from "../../services/supabase/client";
import { useRegistryDemo } from "../shared/RegistryDemoContext";
import "../shared/RegistryPages.css";
import "./SettingsPage.css";

const codeRows = [
  ["School", "S + letters", "SBIT"], ["Programme", "Short programme code", "BSIT"], ["Level", "1–3 letters", "B / D / C / PGD / M / P"],
  ["Intake", "MMM-MMM + YY", "SEP-DEC26"], ["Registration number", "University assigned · globally unique", "00065166"],
  ["Student ID", "Permanent person identifier", "STU-[unique ID]"], ["Physical file / barcode", "UMF + serial", "UMF-000001"],
  ["Volume", "V + number", "V2"], ["Part", "A–F", "A / B / C / D / E / F"], ["Form", "F + number", "F4"],
  ["Cabinet", "C + 2 digits · shared schools", "C01"], ["Section", "01-06 · 60 files each", "S02"], ["Position", "001-060", "P041"],
  ["Location", "Cnn-Snn-Pnnn", "C03-S02-P041"], ["Out-card", "OUT-[File ID]", "OUT-UMF-000001"],
  ["Movement ID", "MV-YYYY-nnnnn", "MV-2027-00041"], ["Register entry", "[Register]-YYYY-nnn", "MFL-2027-003"],
];
const schools = [
  ["SBIT", "School of Business and Technology"],
  ["SESS", "School of Education and Social Sciences"],
  ["SONAM", "School of Nursing"],
  ["SLS", "School of Law"],
  ["SSIS", "School of Sharia"],
] as const;
const initialColours: Record<string, string> = { SBIT: "Blue", SESS: "Yellow", SONAM: "Green", SLS: "Grey", SSIS: "Orange" };
const palette = ["Blue", "Green", "Yellow", "Orange", "Grey", "Red", "Purple", "White"];
const statuses = ["FILE: ACTIVE", "FILE: OUT", "FILE: INCOMPLETE", "FILE: MISSING", "FILE: CLOSED", "FILE: RECONSTRUCTED", "FILE: TRANSFERRED", "ACADEMIC: CURRENT", "ACADEMIC: GRADUATED", "ACADEMIC: DEFERRED", "ACADEMIC: WITHDRAWN", "ACADEMIC: DISCONTINUED", "DISCIPLINARY: SUSPENDED", "DISCIPLINARY: EXPELLED", "SCAN: NOT-SCANNED", "SCAN: SCANNED", "SCAN: VERIFIED"];
const settingsSections = [["system", "System"], ["files", "File workflow"], ["security", "Security"], ["recovery", "Backups"], ["reference", "Reference"], ["activity", "Activity"]] as const;
type SettingsSection = (typeof settingsSections)[number][0];

function base64Bytes(bytes: Uint8Array) { let binary = ""; for (let index = 0; index < bytes.length; index += 0x8000) binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000)); return btoa(binary); }
function bytesFromBase64(value: string) { return Uint8Array.from(atob(value), (character) => character.charCodeAt(0)); }
async function deriveBackupKey(password: string, salt: Uint8Array) {
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt: salt.buffer as ArrayBuffer, iterations: 310000, hash: "SHA-256" }, material, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
async function encryptBackup(value: unknown, password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16)); const iv = crypto.getRandomValues(new Uint8Array(12)); const key = await deriveBackupKey(password, salt);
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify(value)));
  return JSON.stringify({ product: "UMMA Registry encrypted backup", formatVersion: 1, kdf: "PBKDF2-SHA-256", iterations: 310000, cipher: "AES-256-GCM", salt: base64Bytes(salt), iv: base64Bytes(iv), ciphertext: base64Bytes(new Uint8Array(ciphertext)) }, null, 2);
}
async function decryptBackup(value: unknown, password: string) {
  if (!value || typeof value !== "object") throw new Error("Invalid encrypted backup.");
  const envelope = value as Record<string, unknown>;
  if (envelope.product !== "UMMA Registry encrypted backup" || envelope.formatVersion !== 1 || envelope.kdf !== "PBKDF2-SHA-256" || envelope.cipher !== "AES-256-GCM" || typeof envelope.salt !== "string" || typeof envelope.iv !== "string" || typeof envelope.ciphertext !== "string") throw new Error("This is not a supported encrypted Registry backup.");
  const key = await deriveBackupKey(password, bytesFromBase64(envelope.salt));
  const plaintext = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytesFromBase64(envelope.iv) }, key, bytesFromBase64(envelope.ciphertext));
  return JSON.parse(new TextDecoder().decode(plaintext)) as unknown;
}

export function SettingsPage() {
  const { isDemo, permissions } = useAuth();
  const { createDemoBackup, restoreDemoBackup } = useRegistryDemo();
  const backupInput = useRef<HTMLInputElement>(null);
  const verifyInput = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState("");
  const [colours, setColours] = useState(initialColours);
  const [savedColours, setSavedColours] = useState(initialColours);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [backendCheck, setBackendCheck] = useState<{ state: "idle" | "checking" | "connected" | "signed-out" | "unavailable" | "error"; detail: string }>(() => isDemo
    ? { state: "unavailable", detail: "Connection checks are disabled in local demo mode." }
    : { state: "idle", detail: supabase ? "Connection has not been checked in this session." : "Database connection is not configured." });
  const [mfaStatus, setMfaStatus] = useState("Checking sign-in protection…");
  const [mfaFactors, setMfaFactors] = useState<{ id: string; friendly_name?: string; status: string; factor_type: string }[]>([]);
  const [mfaSetup, setMfaSetup] = useState<{ id: string; qrCode: string; secret: string } | null>(null);
  const [mfaCode, setMfaCode] = useState("");
  const [mfaBusy, setMfaBusy] = useState(false);
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [auditRows, setAuditRows] = useState<{ id: string; action: string; entity_type: string; entity_id: string | null; changed_fields: string[]; created_at: string; actor: string | null }[]>([]);
  const [auditFrom, setAuditFrom] = useState("");
  const [auditTo, setAuditTo] = useState("");
  const [backupRequestedAt, setBackupRequestedAt] = useState(() => { try { return localStorage.getItem("umma-registry-demo-backup-requested-at") ?? ""; } catch { return ""; } });
  const [backupVerifiedAt, setBackupVerifiedAt] = useState(() => { try { return localStorage.getItem("umma-registry-demo-backup-verified-at") ?? ""; } catch { return ""; } });
  const [backupOperation, setBackupOperation] = useState<"EXPORT" | "RESTORE" | "VERIFY" | null>(null);
  const [backupPassword, setBackupPassword] = useState("");
  const [backupPasswordConfirm, setBackupPasswordConfirm] = useState("");
  const [restoreFile, setRestoreFile] = useState<File | null>(null);
  const [activeSection, setActiveSection] = useState<SettingsSection>("system");
  const hasUnsavedColours = schools.some(([code]) => colours[code] !== savedColours[code]);
  const filteredAudit = useMemo(() => auditRows.filter((row) => {
    const date = row.created_at.slice(0, 10);
    return (!auditFrom || date >= auditFrom) && (!auditTo || date <= auditTo);
  }), [auditRows, auditFrom, auditTo]);

  function selectSection(section: SettingsSection) {
    setActiveSection(section);
    setMessage("");
    setCopied("");
    closeBackupDialog();
  }

  function closeBackupDialog() {
    setBackupOperation(null);
    setBackupPassword("");
    setBackupPasswordConfirm("");
    setRestoreFile(null);
  }

  function handleSectionKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>, current: SettingsSection) {
    const currentIndex = settingsSections.findIndex(([key]) => key === current);
    const nextIndex = event.key === "ArrowRight" ? (currentIndex + 1) % settingsSections.length
      : event.key === "ArrowLeft" ? (currentIndex - 1 + settingsSections.length) % settingsSections.length
        : event.key === "Home" ? 0 : event.key === "End" ? settingsSections.length - 1 : -1;
    if (nextIndex < 0) return;
    event.preventDefault();
    const next = settingsSections[nextIndex][0];
    selectSection(next);
    document.getElementById(`settings-tab-${next}`)?.focus();
  }

  useEffect(() => {
    let live = true;
    async function load() {
      if (isDemo) {
        try {
          const saved = localStorage.getItem("umma-registry-demo-folder-colours");
          if (saved && live) {
            const loadedColours = { ...initialColours, ...JSON.parse(saved) as Record<string, string> };
            setColours(loadedColours);
            setSavedColours(loadedColours);
          }
        } catch { /* Ignore invalid local demo preferences. */ }
      } else if (supabase) {
        const [{ data, error }, { data: auditData }] = await Promise.all([supabase.rpc("get_registry_settings"), supabase.rpc("get_registry_audit", { p_limit: 100 })]);
        if (!live) return;
        if (error) setMessage("Settings could not be loaded. Confirm the access migration has been applied.");
        else if (data && typeof data === "object" && "folder_colours" in data) {
          const loadedColours = { ...initialColours, ...(data as { folder_colours: Record<string, string> }).folder_colours };
          setColours(loadedColours);
          setSavedColours(loadedColours);
        }
        if (Array.isArray(auditData)) setAuditRows(auditData as typeof auditRows);
      }
    }
    void load();
    return () => { live = false; };
  }, [isDemo]);

  useEffect(() => {
    let live = true;
    if (isDemo) { setMfaStatus("Demo account · multi-factor authentication is not enabled for this sample login."); return () => { live = false; }; }
    if (!supabase) { setMfaStatus("Unavailable · connect the university Supabase project to inspect admin MFA."); return () => { live = false; }; }
    void (async () => {
      try {
        const [{ data: factors, error: factorError }, { data: assurance, error: assuranceError }] = await Promise.all([supabase.auth.mfa.listFactors(), supabase.auth.mfa.getAuthenticatorAssuranceLevel()]);
        if (!live) return;
        if (factorError || assuranceError) { setMfaStatus("Could not verify multi-factor status for this administrator session."); return; }
        setMfaFactors(factors.all.map((factor) => ({ id: factor.id, friendly_name: factor.friendly_name, status: factor.status, factor_type: factor.factor_type })));
        const verified = factors.all.filter((factor) => factor.status === "verified");
        if (assurance.nextLevel === "aal2" && assurance.currentLevel !== "aal2") setMfaStatus(`${verified.length} verified factor(s) enrolled, but this session is currently ${assurance.currentLevel ?? "unverified"}. Complete MFA in the identity provider before using production records.`);
        else if (verified.length) setMfaStatus(`${verified.length} verified factor(s) enrolled · current assurance ${assurance.currentLevel ?? "unknown"}. Mandatory MFA still needs to be required in the university identity policy.`);
        else setMfaStatus("No verified MFA factor is enrolled for this account. Require MFA through the university identity policy before production use.");
      } catch { if (live) setMfaStatus("Could not read MFA assurance for this administrator session."); }
    })();
    return () => { live = false; };
  }, [isDemo]);

  async function enrollAuthenticator() {
    if (!supabase || isDemo || mfaBusy) return;
    setMfaBusy(true); setMessage("");
    try {
      const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "UMMA Registry Admin" });
      if (error) throw error;
      setMfaSetup({ id: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret });
      setMfaCode("");
      setMessage("Scan the authenticator code, then enter its current six-digit code to finish enrolment.");
    } catch { setMessage("Authenticator setup could not start. Check your sign-in session and try again."); }
    finally { setMfaBusy(false); }
  }

  async function verifyAuthenticator() {
    if (!supabase || !mfaSetup || mfaBusy || !/^\d{6}$/.test(mfaCode)) return;
    setMfaBusy(true); setMessage("");
    try {
      const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({ factorId: mfaSetup.id });
      if (challengeError) throw challengeError;
      const { error } = await supabase.auth.mfa.verify({ factorId: mfaSetup.id, challengeId: challenge.id, code: mfaCode });
      if (error) throw error;
      const { data: factors } = await supabase.auth.mfa.listFactors();
      if (factors) setMfaFactors(factors.all.map((factor) => ({ id: factor.id, friendly_name: factor.friendly_name, status: factor.status, factor_type: factor.factor_type })));
      setMfaSetup(null); setMfaCode("");
      setMfaStatus("Authenticator verified for this account. Require MFA in the university identity policy to make it mandatory for every administrator.");
      setMessage("Authenticator verified and added to this account.");
    } catch { setMessage("That authenticator code could not be verified. Enter the current six-digit code and try again."); }
    finally { setMfaBusy(false); }
  }

  async function removeAuthenticator(factorId: string) {
    if (!supabase || mfaBusy || !window.confirm("Remove this authenticator from the current administrator account?")) return;
    setMfaBusy(true); setMessage("");
    try {
      const { error } = await supabase.auth.mfa.unenroll({ factorId });
      if (error) throw error;
      const { data: factors } = await supabase.auth.mfa.listFactors();
      if (factors) setMfaFactors(factors.all.map((factor) => ({ id: factor.id, friendly_name: factor.friendly_name, status: factor.status, factor_type: factor.factor_type })));
      setMfaStatus("Authenticator removed. Enrol another factor or require MFA through the university identity policy.");
      setMessage("Authenticator removed from this account.");
    } catch { setMessage("Authenticator could not be removed. Refresh the session and try again."); }
    finally { setMfaBusy(false); }
  }

  async function updatePassword(event: FormEvent) {
    event.preventDefault();
    if (!supabase || isDemo || passwordBusy) return;
    if (password.length < 12) { setMessage("Use a password with at least 12 characters."); return; }
    if (password !== passwordConfirm) { setMessage("The new passwords do not match."); return; }
    setPasswordBusy(true); setMessage("");
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setPassword(""); setPasswordConfirm("");
      setMessage("Administrator password updated. Use the new password at your next sign-in.");
    } catch { setMessage("Password update failed. Confirm the session is current and try again."); }
    finally { setPasswordBusy(false); }
  }

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(value);
      window.setTimeout(() => setCopied(""), 1600);
    } catch { setMessage("Clipboard access is unavailable in this browser."); }
  }

  async function checkBackendConnection() {
    if (!supabase) {
      setBackendCheck({ state: "unavailable", detail: "Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to apps/web/.env.local, then restart the web app." });
      return;
    }
    setBackendCheck({ state: "checking", detail: "Checking Supabase authentication and the staff access RPC…" });
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      if (!sessionData.session) {
        setBackendCheck({ state: "signed-out", detail: "Supabase is configured, but no staff session is signed in. Sign in with an invited administrator account to test the protected access RPC." });
        return;
      }
      const { data, error } = await supabase.rpc("get_my_registry_access");
      if (error) throw error;
      const access = data && typeof data === "object" ? data as { roles?: unknown } : {};
      const roleCount = Array.isArray(access.roles) ? access.roles.length : 0;
      setBackendCheck({ state: "connected", detail: roleCount ? `Supabase and the protected staff access RPC responded successfully (${roleCount} role${roleCount === 1 ? "" : "s"} assigned). Registry record workflows are still not connected.` : "Supabase and the protected access RPC responded, but this account has no active Registry role. No record access is available." });
    } catch {
      setBackendCheck({ state: "error", detail: "The protected access check failed. Confirm the project URL/key, applied access migrations, staff invitation, and network connection. No Registry record data was requested." });
    }
  }

  async function saveColours() {
    setSaving(true); setMessage("");
    try {
      if (isDemo) {
        localStorage.setItem("umma-registry-demo-folder-colours", JSON.stringify(colours));
        setSavedColours(colours);
        setMessage("Saved for this demo browser.");
      } else if (!supabase) {
        setMessage("Connect the registry database to save settings.");
      } else {
        const { error } = await supabase.rpc("save_registry_setting", { p_key: "folder_colours", p_value: colours });
        if (error) setMessage("Save failed. Your changes were not applied.");
        else { setSavedColours(colours); setMessage("Folder colours saved."); }
      }
    } catch {
      setMessage("Settings could not be saved. Check browser storage or the database connection and try again.");
    } finally {
      setSaving(false);
    }
  }


  function downloadBackup(encrypted: string) {
    const backup = createDemoBackup();
    if (!backup) { setMessage("Your account cannot export a Registry backup."); return; }
    const blob = new Blob([encrypted], { type: "application/json" });
    const url = URL.createObjectURL(blob); const link = document.createElement("a");
    link.href = url; link.download = `umma-registry-backup-${new Date().toISOString().slice(0, 10)}.json`; link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    const requestedAt = new Date().toISOString(); setBackupRequestedAt(requestedAt);
    try { localStorage.setItem("umma-registry-demo-backup-requested-at", requestedAt); } catch { /* The download still succeeded even if this browser cannot save its indicator. */ }
    setMessage("Encrypted demo backup downloaded. Keep the passphrase separate; it cannot be recovered.");
  }

  function exportAudit() {
    if (!filteredAudit.length) { setMessage("No loaded audit rows match those dates."); return; }
    const safeCell = (value: string) => {
      const safe = /^[\s]*[=+\-@]/.test(value) ? `'${value}` : value;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const csv = [["Date and time", "Staff member", "Action", "Record type", "Record reference", "Changed fields"], ...filteredAudit.map((row) => [row.created_at, row.actor ?? "System", row.action, row.entity_type, row.entity_id ?? "", row.changed_fields.join("; ")])].map((line) => line.map(safeCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = `umma-registry-audit-${auditFrom || "start"}-to-${auditTo || "latest"}.csv`; link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMessage(`Exported ${filteredAudit.length} authorised audit rows. Only the latest 100 rows are currently loaded.`);
  }
  function uploadBackup(event: ChangeEvent<HTMLInputElement>, operation: "RESTORE" | "VERIFY" = "RESTORE") {
    const file = event.target.files?.[0]; event.target.value = ""; if (!file) return;
    if (file.size > 25_000_000) { setMessage("Backup exceeds the 25 MB limit."); return; }
    setRestoreFile(file); setBackupPassword(""); setBackupPasswordConfirm(""); setBackupOperation(operation);
  }
  async function completeBackupOperation(event: FormEvent) {
    event.preventDefault();
    if (backupPassword.length < 14) { setMessage("Use a backup passphrase with at least 14 characters."); return; }
    if (backupOperation === "EXPORT") {
      if (backupPassword !== backupPasswordConfirm) { setMessage("The passphrases do not match."); return; }
      try { const backup = createDemoBackup(); if (!backup) { setMessage("Your account cannot export a Registry backup."); return; } downloadBackup(await encryptBackup(backup, backupPassword)); setBackupOperation(null); setBackupPassword(""); setBackupPasswordConfirm(""); }
      catch { setMessage("Could not encrypt this backup. No file was downloaded."); }
      return;
    }
    if (!restoreFile) return;
    try {
      const encrypted: unknown = JSON.parse(await restoreFile.text());
      const parsed = await decryptBackup(encrypted, backupPassword);
      if (backupOperation === "VERIFY") {
        if (!parsed || typeof parsed !== "object") throw new Error("Invalid backup payload.");
        const archive = parsed as Record<string, unknown>;
        const collections = ["files", "movements", "requests", "cabinets", "importBatches"];
        if (archive.product !== "UMMA Registry" || archive.formatVersion !== 1 || collections.some((key) => !Array.isArray(archive[key]))) throw new Error("Invalid Registry archive format.");
        const files = archive.files as Record<string, unknown>[];
        const fileIds = new Set<string>(); const registrationNos = new Set<string>();
        for (const file of files) {
          if (!file || typeof file.fileNo !== "string" || typeof file.admissionNo !== "string" || typeof file.studentName !== "string") throw new Error("Invalid file record.");
          const fileId = file.fileNo.toUpperCase(); const registration = file.admissionNo.toUpperCase();
          if (fileIds.has(fileId) || registrationNos.has(registration)) throw new Error("Duplicate file ID or current registration number.");
          fileIds.add(fileId); registrationNos.add(registration);
        }
        const verifiedAt = new Date().toISOString(); setBackupVerifiedAt(verifiedAt);
        try { localStorage.setItem("umma-registry-demo-backup-verified-at", verifiedAt); } catch { /* Verification still succeeded in memory. */ }
        setMessage(`Backup verified: ${files.length} file records, ${archive.movements instanceof Array ? archive.movements.length : 0} movements, ${archive.requests instanceof Array ? archive.requests.length : 0} requests. No data was changed.`);
        setBackupOperation(null); setBackupPassword(""); setRestoreFile(null); return;
      }
      if (!window.confirm("Restore this encrypted backup over the current demo data in this browser?")) return;
      const error = restoreDemoBackup(parsed); setMessage(error ?? "Encrypted backup restored."); setBackupOperation(null); setBackupPassword(""); setBackupPasswordConfirm(""); setRestoreFile(null);
    } catch { setMessage("Could not decrypt this backup. Check the file and passphrase; existing records were not changed."); }
  }
  return <section className="registry-page" aria-labelledby="page-title">
    <div className="settings-intro"><div><p className="settings-eyebrow">ADMINISTRATION · CONTROL CENTRE</p><h1 id="page-title">Registry settings</h1><p>Manage file workflows, account protection, service health, backups and system activity from one place.</p></div><span className={`settings-environment ${isDemo ? "is-demo" : supabase ? "is-connected" : "is-unconfigured"}`}>{isDemo ? "Local demo" : supabase ? "Database configured" : "Database not configured"}</span></div>
    <nav className="settings-nav" role="tablist" aria-label="Settings sections">{settingsSections.map(([key, label]) => <button key={key} id={`settings-tab-${key}`} role="tab" type="button" aria-selected={activeSection === key} aria-controls={`settings-${key}`} tabIndex={activeSection === key ? 0 : -1} onClick={() => selectSection(key)} onKeyDown={(event) => handleSectionKeyDown(event, key)}>{label}</button>)}</nav>
    <section className="settings-group" id="settings-system" role="tabpanel" tabIndex={0} aria-labelledby="settings-tab-system" hidden={activeSection !== "system"}><header><span>01</span><div><h2 id="settings-system-title">System and service</h2><p>Check the shared service state and adjust registry-wide folder references.</p></div></header>
    <section className="role-panel connection-readiness" aria-labelledby="connection-title"><h2 id="connection-title">Backend connection</h2>{isDemo ? <p className="inline-error">Demo data is stored in this browser. It is not shared, scheduled, or approved for real student records.</p> : supabase ? <p className="inline-error">Supabase client configuration is present. This does not mean Registry records are connected: student, file, location, borrowing, and request workflows still require reviewed server-side operations.</p> : <p className="inline-error">No Supabase project is configured. The secure shared Registry database is unavailable.</p>}<div className="backend-check-row"><button className="secondary-action" type="button" onClick={() => void checkBackendConnection()} disabled={backendCheck.state === "checking" || isDemo}>{backendCheck.state === "checking" ? "Checking…" : "Test secure connection"}</button><p className={`backend-check-result backend-check-${backendCheck.state}`} role="status" aria-live="polite">{backendCheck.detail}</p></div><ul className="readiness-list"><li>Student exports have a separate role permission; audit records are append-only in the database migration.</li><li>Core Registry tables remain locked from direct browser access until reviewed server-side operations are installed.</li><li>Public borrower signing and WhatsApp delivery need a server-side, expiring-token flow and a configured delivery provider.</li><li>Production backup scheduling and restore testing must be configured in the university database project.</li><li>Do not set a deletion period for student records, signatures or audit events until the University approves a retention schedule. Automatic deletion is not configured.</li></ul></section>
    <section className="registry-form settings-panel" aria-labelledby="colour-title">
      <div className="settings-colour-heading"><div><h2 id="colour-title">Folder colours</h2><p className="generated-code">Choose the reference colour for each school folder. Admin-account changes are logged.</p></div><span className={`settings-save-state ${hasUnsavedColours ? "is-dirty" : "is-saved"}`} role="status">{hasUnsavedColours ? "Unsaved changes" : "All changes saved"}</span></div>
      <div className="settings-colours">{schools.map(([code, name]) => <label key={code}>{name}<span className="settings-colour-select"><span className={`settings-colour-dot colour-${colours[code].toLowerCase()}`} aria-hidden="true" /><select value={colours[code]} onChange={(event) => setColours((current) => ({ ...current, [code]: event.target.value }))} aria-label={`${name} folder colour`}>{palette.map((colour) => <option key={colour}>{colour}</option>)}</select></span></label>)}</div>
      <div className="registry-actions"><button className="primary-action" type="button" onClick={() => void saveColours()} disabled={!hasUnsavedColours || saving || (!isDemo && !supabase)}>{saving ? "Saving…" : "Save folder colours"}</button><button className="secondary-action" type="button" onClick={() => { setColours(savedColours); setMessage(""); }} disabled={!hasUnsavedColours || saving}>Discard changes</button></div>
    </section>
    </section>
    <section className="settings-group" id="settings-files" role="tabpanel" tabIndex={0} aria-labelledby="settings-tab-files" hidden={activeSection !== "files"}><header><span>02</span><div><h2 id="settings-files-title">File workflow</h2><p>Keep shelf locations, circulation and linked PDFs connected to the same file record.</p></div></header><section className="role-panel record-workflow-settings" aria-labelledby="record-workflow-title"><div><h3 id="record-workflow-title">Physical and digital files</h3><p>Moving a folder updates its current shelf position without creating a second digital record. Files on loan or marked missing must be reconciled before moving.</p></div><nav aria-label="Registry file workflow">{permissions.includes("LOCATIONS_READ") && <Link className="secondary-action" to="/app/locations">Manage locations</Link>}{permissions.includes("MOVEMENTS_READ") && <Link className="secondary-action" to="/app/movements">Review movements</Link>}{permissions.includes("ARCHIVE_READ") && <Link className="secondary-action" to="/app/archive">Open softcopies</Link>}</nav></section></section>
    <section className="settings-group" id="settings-security" role="tabpanel" tabIndex={0} aria-labelledby="settings-tab-security" hidden={activeSection !== "security"}><header><span>03</span><div><h2 id="settings-security-title">Account security</h2><p>Protect this administrator account with a strong password and authenticator factor.</p></div></header>
    <section className="role-panel connection-readiness settings-security-panel" aria-labelledby="mfa-title"><h3 id="mfa-title">Authenticator sign-in</h3><p role="status" aria-live="polite">{mfaStatus}</p><p className="generated-code">Sessions end after 20 minutes without activity. MFA enrolment adds an authenticator to this account; university identity policy controls whether it is required.</p>{mfaFactors.filter((factor) => factor.status === "verified").map((factor) => <div className="settings-factor" key={factor.id}><span><strong>{factor.friendly_name || "Authenticator app"}</strong><small>{factor.factor_type.toUpperCase()} ? verified</small></span><button className="secondary-action" type="button" disabled={mfaBusy} onClick={() => void removeAuthenticator(factor.id)}>Remove</button></div>)}{!isDemo && supabase && !mfaSetup && <button className="secondary-action" type="button" disabled={mfaBusy} onClick={() => void enrollAuthenticator()}>{mfaBusy ? "Working?" : mfaFactors.some((factor) => factor.status === "verified") ? "Add authenticator" : "Set up authenticator"}</button>}{mfaSetup && <form className="mfa-enrol-form" onSubmit={(event) => { event.preventDefault(); void verifyAuthenticator(); }}><h4>Finish authenticator setup</h4><p>Scan this code with an authenticator app. If scanning is unavailable, enter the setup key manually.</p><img className="mfa-qr-code" src={mfaSetup.qrCode} alt="Authenticator setup QR code" /><code className="mfa-secret">{mfaSetup.secret}</code><label>Six-digit authenticator code<input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={mfaCode} onChange={(event) => setMfaCode(event.target.value.replace(/\D/g, "").slice(0, 6))} /></label><div className="registry-actions"><button className="primary-action" type="submit" disabled={mfaBusy || mfaCode.length !== 6}>Verify and enable</button><button className="secondary-action" type="button" disabled={mfaBusy} onClick={() => { if (supabase) void supabase.auth.mfa.unenroll({ factorId: mfaSetup.id }); setMfaSetup(null); setMfaCode(""); }}>Cancel setup</button></div></form>}</section>
    <form className="registry-form settings-panel" aria-labelledby="password-title" onSubmit={(event) => void updatePassword(event)}><div><h3 id="password-title">Change administrator password</h3><p className="generated-code">Use at least 12 characters. This updates the signed-in account through the university identity provider.</p></div><div className="form-grid"><label>New password<input type="password" autoComplete="new-password" minLength={12} value={password} onChange={(event) => setPassword(event.target.value)} disabled={isDemo || !supabase} required /></label><label>Confirm new password<input type="password" autoComplete="new-password" minLength={12} value={passwordConfirm} onChange={(event) => setPasswordConfirm(event.target.value)} disabled={isDemo || !supabase} required /></label></div><button className="primary-action" type="submit" disabled={isDemo || !supabase || passwordBusy}>{passwordBusy ? "Updating..." : "Update password"}</button>{(isDemo || !supabase) && <p className="field-hint">Connect the university identity provider and sign in to enable password changes.</p>}</form>
    </section>
    <section className="settings-group" id="settings-recovery" role="tabpanel" tabIndex={0} aria-labelledby="settings-tab-recovery" hidden={activeSection !== "recovery"}><header><span>04</span><div><h2 id="settings-recovery-title">Backup and recovery</h2><p>Review backup status and recover demo records when needed.</p></div></header>
    <section className="role-panel backup-health" aria-labelledby="backup-health-title"><h2 id="backup-health-title">Backup health</h2>{isDemo ? <p>Demo only · no scheduled backup. {backupRequestedAt ? `Last download requested in this browser: ${new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(backupRequestedAt))}.` : "No backup download recorded in this browser."} {backupVerifiedAt ? `Last encrypted archive check: ${new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(backupVerifiedAt))}.` : "No archive verification recorded in this browser."} {(!backupRequestedAt || Date.now() - new Date(backupRequestedAt).getTime() > 30 * 24 * 60 * 60 * 1000) ? "Reminder: download an encrypted backup after major changes and at least monthly." : "Keep the encrypted file secure and store its passphrase separately."}</p> : supabase ? <p>Not verified · the database is connected, but this portal has no backup health endpoint. Confirm scheduled backups and restore drills in the university database project.</p> : <p>Unavailable · no shared database is configured.</p>}</section>
    {isDemo && <section className="registry-form settings-panel backup-panel" aria-labelledby="backup-title"><div><h2 id="backup-title">Demo backup and recovery</h2><p className="generated-code">Download, verify or restore a passphrase-encrypted archive of demo registry records. Indexed softcopy PDFs are stored separately in this browser and are not included in this backup. Verification checks the password and record structure without changing data.</p></div><div className="registry-actions"><button className="secondary-action" type="button" onClick={() => { setBackupPassword(""); setBackupPasswordConfirm(""); setBackupOperation("EXPORT"); }}>Download encrypted backup</button><button className="secondary-action" type="button" onClick={() => verifyInput.current?.click()}>Verify backup</button><button className="secondary-action" type="button" onClick={() => backupInput.current?.click()}>Restore encrypted backup</button><input ref={backupInput} className="backup-file-input" type="file" accept="application/json,.json" onChange={(event) => uploadBackup(event, "RESTORE")} /><input ref={verifyInput} className="backup-file-input" type="file" accept="application/json,.json" onChange={(event) => uploadBackup(event, "VERIFY")} /></div></section>}{backupOperation && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeBackupDialog(); }}><form className="registry-modal backup-password-modal" role="dialog" aria-modal="true" aria-labelledby="backup-password-title" onSubmit={(event) => void completeBackupOperation(event)}><button className="modal-close" type="button" aria-label="Close" onClick={closeBackupDialog}>×</button><h2 id="backup-password-title">{backupOperation === "EXPORT" ? "Encrypt backup" : backupOperation === "VERIFY" ? "Verify backup" : "Restore backup"}</h2>{restoreFile && <p className="backup-selected-file"><strong>Selected file:</strong> {restoreFile.name} · {(restoreFile.size / 1024).toFixed(0)} KB</p>}{backupOperation === "RESTORE" && <p className="backup-restore-warning">Restoring replaces the current demo registry records stored in this browser. Verify the archive first if you are unsure.</p>}<p>Enter the backup passphrase (at least 14 characters). Keep it separate from the backup file.</p><label>Backup passphrase<input required minLength={14} type="password" autoComplete="new-password" value={backupPassword} onChange={(event) => setBackupPassword(event.target.value)} /></label>{backupOperation === "EXPORT" && <label>Confirm passphrase<input required minLength={14} type="password" autoComplete="new-password" value={backupPasswordConfirm} onChange={(event) => setBackupPasswordConfirm(event.target.value)} /></label>}<div className="registry-actions"><button className="primary-action" type="submit" disabled={backupPassword.length < 14 || (backupOperation === "EXPORT" && backupPassword !== backupPasswordConfirm)}>{backupOperation === "EXPORT" ? "Encrypt and download" : backupOperation === "VERIFY" ? "Verify archive" : "Decrypt and restore"}</button><button className="secondary-action" type="button" onClick={closeBackupDialog}>Cancel</button></div></form></div>}
    </section>
    <section className="settings-group" id="settings-reference" role="tabpanel" tabIndex={0} aria-labelledby="settings-tab-reference" hidden={activeSection !== "reference"}><header><span>05</span><div><h2 id="settings-reference-title">Registry reference</h2><p>Look up record identifier formats and folder colours.</p></div></header><details className="settings-reference"><summary>Show code formats and examples</summary>
    <div className="registry-table-wrap"><table className="registry-table"><thead><tr><th>Code</th><th>Format</th><th>Example</th><th>Action</th></tr></thead><tbody>
      {codeRows.map(([name, format, example]) => <tr key={name}><td>{name}</td><td>{format}</td><td><code>{example}</code></td><td><button className="table-button" type="button" onClick={() => void copy(example)}>Copy</button></td></tr>)}
    </tbody></table></div>
    <p className="history-note">Current school folder colours: {schools.map(([code]) => `${code}: ${colours[code]}`).join(" / ")}</p></details></section>
    <section className="settings-group" id="settings-activity" role="tabpanel" tabIndex={0} aria-labelledby="settings-tab-activity" hidden={activeSection !== "activity"}><header><span>06</span><div><h2 id="settings-activity-title">System activity</h2><p>Review recent authorised changes and export the currently loaded audit rows.</p></div></header>
    {isDemo ? <section className="role-panel settings-demo-note"><h3>Audit history</h3><p>System activity is available after connecting the university database. Local demo changes stay in this browser and are not a shared audit record.</p></section> : <section className="settings-audit"><header><h3>Recent system activity</h3><span>Latest {auditRows.length} changes · field names only</span></header><div className="registry-toolbar"><label>From<input type="date" value={auditFrom} onChange={(event) => setAuditFrom(event.target.value)} /></label><label>To<input type="date" value={auditTo} onChange={(event) => setAuditTo(event.target.value)} /></label><button className="secondary-action" type="button" onClick={exportAudit} disabled={!filteredAudit.length}>Export filtered CSV</button><span>{filteredAudit.length} rows · latest 100 loaded</span></div><div className="registry-table-wrap"><table className="registry-table"><thead><tr><th>Date and time</th><th>Administrator</th><th>Action</th><th>Record</th><th>Changed fields</th></tr></thead><tbody>{filteredAudit.map((row) => <tr key={row.id}><td>{new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(row.created_at))}</td><td>{row.actor ?? "System"}</td><td>{row.action}</td><td>{row.entity_type}{row.entity_id ? ` · ${row.entity_id.slice(0, 8)}` : ""}</td><td>{row.changed_fields.join(", ") || "—"}</td></tr>)}</tbody></table>{filteredAudit.length === 0 && <p className="empty-state">No activity recorded for this date range, or audit access is not configured.</p>}</div></section>}
    </section>
    <details className="settings-status-reference" hidden={activeSection !== "reference"}><summary>Copy status values</summary><p className="status-copy-help">Select a status to copy its exact value for use in Registry records.</p><div className="status-list settings-status-list" aria-label="Registry status codes">{statuses.map((status) => <button key={status} className={`status-pill status-select ${copied === status ? "is-copied" : ""}`} type="button" title={`Copy ${status}`} aria-label={copied === status ? `${status} copied` : `Copy ${status}`} onClick={() => void copy(status)}><span>{status}</span><span className="status-copy-action" aria-hidden="true">{copied === status ? "COPIED" : "COPY"}</span></button>)}</div>{copied && statuses.includes(copied) && <p className="inline-success status-copy-feedback" role="status" aria-live="polite">Copied <strong>{copied}</strong> to clipboard.</p>}</details>
    {copied && !(activeSection === "reference" && statuses.includes(copied)) && <p className="inline-success" role="status">Copied {copied}</p>}
    {message && <p className={message.toLowerCase().includes("failed") || message.toLowerCase().includes("could not") ? "inline-error" : "inline-success"} role="status">{message}</p>}
  </section>;
}
