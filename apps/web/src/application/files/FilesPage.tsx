import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { useAuth } from "../../services/auth/useAuth";
import { listDigitalArchiveDocuments } from "../archive/digitalArchiveStore";
import { useRegistryDemo, type FileCondition, type QualificationLevel } from "../shared/RegistryDemoContext";
import { meaningfulLocationHistory } from "../shared/physicalLocation";
import { QUALIFICATION_LABELS, QUALIFICATION_LEVELS, SCHOOL_CATALOG, normalizeQualification, programmeLabel, programmeMatches, programmesFor, resolveProgramme } from "../shared/academicCatalog";
import "../shared/RegistryPages.css";

const fileStatuses = ["ACTIVE", "OUT", "INCOMPLETE", "MISSING", "CLOSED", "RECONSTRUCTED", "TRANSFERRED"] as const;
const fileParts = [["A", "Admission"], ["B", "Academic"], ["C", "Finance"], ["D", "Student Affairs"], ["E", "Correspondence"], ["F", "Exit"]] as const;
const levels: QualificationLevel[] = QUALIFICATION_LEVELS;
const levelOrder = (level?: string) => levels.indexOf(normalizeQualification(level ?? "") as QualificationLevel) < 0 ? 9 : levels.indexOf(normalizeQualification(level ?? "") as QualificationLevel);

export function FilesPage() {
  const { permissions, user } = useAuth();
  const { files, movements, requests, demoEnabled, addFiles, updateParts, updateFileCondition } = useRegistryDemo();
  const canWrite = demoEnabled && permissions.includes("FILES_WRITE");
  const canViewStudentStatus = permissions.includes("STUDENTS_STATUS_READ");
  const [query, setQuery] = useSearchParams();
  const location = useLocation();
  const requestedFileNo = query.get("file") ?? "";
  const [search, setSearch] = useState(query.get("search") ?? "");
  const [status, setStatus] = useState(query.get("status") ?? "");
  const [completeness, setCompleteness] = useState(query.get("completeness") ?? "");
  const [schoolFilter, setSchoolFilter] = useState("");
  const [programmeFilter, setProgrammeFilter] = useState("");
  const [levelFilter, setLevelFilter] = useState("");
  const [selectedFileNo, setSelectedFileNo] = useState("");
  const [bulkSelection, setBulkSelection] = useState<string[]>([]);
  const [bulkCondition, setBulkCondition] = useState<FileCondition>("GOOD");
  const [bulkUndo, setBulkUndo] = useState<{ fileNo: string; condition: FileCondition; note: string }[]>([]);
  const selected = files.find((file) => file.fileNo === selectedFileNo) ?? null;
  const [conditionNote, setConditionNote] = useState("");
  const [conditionMessage, setConditionMessage] = useState("");
  const [partsBusy, setPartsBusy] = useState(false);
  const [partsMessage, setPartsMessage] = useState("");
  const [formError, setFormError] = useState("");
  const [savedMessage, setSavedMessage] = useState("");
  const [admissionNo, setAdmissionNo] = useState("");
  const [studentName, setStudentName] = useState("");
  const [programme, setProgramme] = useState("BSIT");
  const [level, setLevel] = useState<QualificationLevel>("Bachelor");
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [intakeTerm, setIntakeTerm] = useState("SEP-DEC");
  const intake = `${intakeTerm}${String(year).slice(-2)}`;
  const [school, setSchool] = useState("SBIT");

  useEffect(() => {
    setSearch(query.get("search") ?? "");
    setStatus(query.get("status") ?? "");
    setCompleteness(query.get("completeness") ?? "");
  }, [query]);
  useEffect(() => {
    const requestedFile = query.get("file");
    if (requestedFile && files.some((file) => file.fileNo === requestedFile)) setSelectedFileNo(requestedFile);
  }, [query, files]);
  useEffect(() => {
    if (!selectedFileNo) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setSelectedFileNo("");
      if (query.has("file")) {
        const next = new URLSearchParams(query);
        next.delete("file");
        setQuery(next, { replace: true });
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedFileNo, query, setQuery]);
  useEffect(() => {
    setConditionNote(files.find((file) => file.fileNo === selectedFileNo)?.conditionNote ?? "");
    setConditionMessage("");
  }, [selectedFileNo, files]);
  useEffect(() => { const anchor = location.hash.slice(1); if (anchor) requestAnimationFrame(() => document.getElementById(anchor)?.scrollIntoView({ behavior: "smooth", block: "start" })); }, [location.pathname, location.hash]);

  const programmes = useMemo(() => programmesFor(schoolFilter || undefined, levelFilter || undefined), [schoolFilter, levelFilter]);
  const rows = useMemo(() => files.filter((file) => {
    if (requestedFileNo && file.fileNo.trim().toUpperCase() !== requestedFileNo.trim().toUpperCase()) return false;
    const registrations = canViewStudentStatus ? (file.registrationHistory ?? []).map((item) => item.registrationNo).join(" ") : "";
    const movementDetails = movements.filter((movement) => movement.fileNo === file.fileNo).map((movement) => `${movement.borrower} ${movement.office} ${movement.movementId}`).join(" ");
    const matchesSearch = `${file.fileNo} ${file.studentId ?? ""} ${file.studentName} ${file.admissionNo} ${registrations} ${file.programme} ${file.location} ${file.school} ${file.conditionStatus ?? ""} ${movementDetails}`.toLowerCase().includes(search.trim().toLowerCase());
    return matchesSearch && (!status || file.fileStatus === status) && (!completeness || file.completeness === completeness) && (!schoolFilter || file.school === schoolFilter) && (!programmeFilter || programmeMatches(file.programme, programmeFilter)) && (!levelFilter || normalizeQualification(file.level ?? "Bachelor") === levelFilter);
  }).sort((a, b) => a.school.localeCompare(b.school) || a.programme.localeCompare(b.programme) || levelOrder(a.level) - levelOrder(b.level) || a.admissionNo.localeCompare(b.admissionNo, undefined, { numeric: true })), [files, movements, search, status, completeness, schoolFilter, programmeFilter, levelFilter, requestedFileNo]);

  function updateSearch(value: string) {
    setSearch(value);
    const next = new URLSearchParams(query);
    if (value) next.set("search", value); else next.delete("search");
    setQuery(next, { replace: true });
  }

  function closeFileDetails() {
    setSelectedFileNo("");
    if (query.has("file")) {
      const next = new URLSearchParams(query);
      next.delete("file");
      setQuery(next, { replace: true });
    }
  }

  function saveCondition(nextStatus: FileCondition) {
    if (!selected) return;
    const result = updateFileCondition(selected.fileNo, nextStatus, conditionNote, user?.email ?? "Registry");
    setConditionMessage(result ?? `Condition saved as ${nextStatus}.`);
  }

  async function changeFilePart(part: string, checked: boolean) {
    if (!selected || !canWrite || partsBusy) return;
    const fileNo = selected.fileNo;
    const volume = selected.volume;
    const nextParts = checked ? [...selected.parts, part] : selected.parts.filter((item) => item !== part);
    setPartsMessage("");
    if (!checked) {
      setPartsBusy(true);
      try {
        const documents = await listDigitalArchiveDocuments();
        const linkedCopy = documents.find((document) => document.fileNo.trim().toUpperCase() === fileNo.trim().toUpperCase()
          && (document.volumeNumber ?? 1) === volume
          && document.partCode.trim().toUpperCase() === part.toUpperCase());
        if (linkedCopy) {
          setPartsMessage(`Part ${part} cannot be removed because ${linkedCopy.fileName} is indexed to it. Keep the physical part linked or resolve the PDF record first.`);
          return;
        }
      } catch {
        setPartsMessage("The softcopy archive could not be checked. The part was kept; try again when archive storage is available.");
        return;
      } finally {
        setPartsBusy(false);
      }
    }
    if (selectedFileNo === fileNo) {
      const result = updateParts(fileNo, nextParts);
      setPartsMessage(result ?? "Physical file parts and completeness were updated.");
    }
  }

  function applyBulkCondition() {
    if (!canWrite || !bulkSelection.length) return;
    const eligible = bulkSelection.filter((fileNo) => !["OUT", "CLOSED", "TRANSFERRED"].includes(files.find((file) => file.fileNo === fileNo)?.fileStatus ?? ""));
    if (!eligible.length) { setFormError("Selected files are currently out and cannot be updated."); return; }
    if (!window.confirm(`Apply ${bulkCondition} condition to ${eligible.length} selected file(s)?`)) return;
    const before = eligible.map((fileNo) => { const file = files.find((item) => item.fileNo === fileNo)!; return { fileNo, condition: file.conditionStatus ?? (file.fileStatus === "MISSING" ? "MISSING" : file.completeness === "INCOMPLETE" ? "INCOMPLETE" : "GOOD") as FileCondition, note: file.conditionNote ?? "" }; });
    const failures = eligible.map((fileNo) => updateFileCondition(fileNo, bulkCondition, "Bulk condition update", user?.email ?? "Registry")).filter(Boolean);
    setBulkSelection([]);
    if (!failures.length) setBulkUndo(before);
    setSavedMessage(failures.length ? `${eligible.length - failures.length} updated; ${failures.length} could not be saved.` : `${eligible.length} file condition(s) updated to ${bulkCondition}.`);
  }
  function undoBulkCondition() {
    if (!bulkUndo.length || !canWrite) return;
    if (!window.confirm(`Restore the previous condition for ${bulkUndo.length} file(s)?`)) return;
    const failures = bulkUndo.map((item) => updateFileCondition(item.fileNo, item.condition, item.note, user?.email ?? "Registry")).filter(Boolean);
    setSavedMessage(failures.length ? `${bulkUndo.length - failures.length} restored; ${failures.length} could not be restored.` : `Previous conditions restored for ${bulkUndo.length} file(s).`);
    setBulkUndo([]);
  }

  const selectedTimeline = selected ? [
    ...(selected.statusHistory ?? []).map((entry) => ({ at: entry.recordedAt, title: `Student status: ${entry.status}`, detail: `Effective ${entry.effectiveMonth} · recorded by ${entry.recordedBy}` })),
    ...(selected.conditionHistory ?? []).map((entry) => ({ at: entry.changedAt, title: `File condition: ${entry.status}`, detail: `${entry.note || "No note"} · recorded by ${entry.changedBy}` })),
    ...requests.filter((request) => request.fileNo === selected.fileNo).map((request) => ({ at: request.requestedAt, title: `File request: ${request.status.replace("_", " ")}`, detail: `${request.requesterName} · needed by ${request.neededBy}${request.staffNote ? ` · ${request.staffNote}` : ""}` })),
    ...meaningfulLocationHistory(selected.locationHistory ?? []).map((entry) => ({ at: entry.changedAt, title: "Location", detail: `${entry.oldLocation || "Unassigned"} → ${entry.newLocation} · ${entry.reason}` })),
    ...movements.filter((movement) => movement.fileNo === selected.fileNo).flatMap((movement) => [
      { at: movement.dateOut, title: "Issued", detail: `${movement.borrower} · ${movement.office} · due ${movement.dateDue}` },
      ...(movement.dateIn ? [{ at: movement.dateIn, title: "Returned", detail: `${movement.returnerName ?? movement.borrower} · received by ${movement.receiverName ?? "Registry"}` }] : []),
      ...(movement.reminderHistory ?? []).map((reminder) => ({ at: reminder.sentAt, title: "Return reminder sent", detail: `Email reminder recorded by ${reminder.sentBy}.` })),
    ]),
  ].filter((entry) => Number.isFinite(new Date(entry.at).getTime())).sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()) : [];

  function createFile(event: FormEvent) {
    event.preventDefault();
    setFormError("");
    setSavedMessage("");
    const selectedProgramme = resolveProgramme(programme, school, level);
    if (!selectedProgramme) { setFormError("Choose a programme offered by the selected school and qualification."); return; }
    if (!/^[A-Z0-9/-]+$/.test(admissionNo.trim().toUpperCase())) { setFormError("Registration number must use capital letters, digits, slash or hyphen only."); return; }
    if (!/^(JAN-APR|MAY-AUG|SEP-DEC)\d{2}$/.test(intake)) { setFormError("Use an intake such as JAN-APR26, MAY-AUG26 or SEP-DEC26."); return; }
    const cleanAdmissionNo = admissionNo.trim().toUpperCase();
    const result = addFiles([{ admissionNo: cleanAdmissionNo, studentName: studentName.trim(), programme: selectedProgramme.code, level, year, school, intake, location: "" }]);
    if (result.error) { setFormError(result.error); return; }
    setSavedMessage(`Created file for registration ${cleanAdmissionNo}.`);
    setAdmissionNo("");
    setStudentName("");
  }

  return <section className="registry-page" aria-labelledby="page-title">
    <div className="registry-heading"><h1 id="page-title">Physical files</h1>{permissions.includes("FILES_WRITE") && <Link className="secondary-action" to="/app/students#csv-import">Import student files by CSV</Link>}</div>
    {permissions.includes("FILES_WRITE") && <form className="registry-form" id="new-file" onSubmit={createFile}>
      <h2>Register file</h2>
      <div className="form-grid">
        <label>Student name<input required value={studentName} onChange={(event) => setStudentName(event.target.value)} /></label>
        <label>Registration number<input required value={admissionNo} onChange={(event) => setAdmissionNo(event.target.value)} /></label>
        <label>Programme<select required value={programme} onChange={(event) => setProgramme(event.target.value)}>{programmesFor(school, level).map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}</select></label>
        <label>Qualification level<select value={level} onChange={(event) => { const nextLevel = event.target.value as QualificationLevel; setLevel(nextLevel); const nextProgrammes = programmesFor(school, nextLevel); if (!nextProgrammes.some((item) => item.code === programme)) setProgramme(nextProgrammes[0]?.code ?? ""); }}>{levels.map((value) => <option key={value} value={value}>{QUALIFICATION_LABELS[value]}</option>)}</select></label>
        <label>Admission year<input required inputMode="numeric" pattern="[0-9]{4}" value={year} onChange={(event) => setYear(event.target.value)} /></label>
        <label>School<select value={school} onChange={(event) => { const nextSchool = event.target.value; setSchool(nextSchool); const nextProgrammes = programmesFor(nextSchool, level); if (!nextProgrammes.some((item) => item.code === programme)) setProgramme(nextProgrammes[0]?.code ?? ""); }}>{SCHOOL_CATALOG.map(({ code, name }) => <option key={code} value={code}>{name}</option>)}</select></label>
        <label>Intake<select value={intakeTerm} onChange={(event) => setIntakeTerm(event.target.value)}><option value="JAN-APR">January – April</option><option value="MAY-AUG">May – August</option><option value="SEP-DEC">September – December</option></select><small className="field-hint">{intake}{" · "}follows the admission year</small></label>
      </div>
      <p className="generated-code">A permanent file ID and barcode are assigned when saved.</p>
      {formError && <p className="inline-error" role="alert">{formError}</p>}
      {savedMessage && <p className="inline-success" role="status">Added {savedMessage}</p>}
      <button className="primary-action" type="submit" disabled={!canWrite}>Create file</button>
    </form>}

    <div className="registry-toolbar" id="files-register">
      <label className="registry-search">Search files<input value={search} onChange={(event) => updateSearch(event.target.value)} placeholder="Name, registration, barcode, position, borrower" /></label>
      <label className="filter-label">File status<select value={status} onChange={(event) => { setStatus(event.target.value); const next = new URLSearchParams(query); if (event.target.value) next.set("status", event.target.value); else next.delete("status"); setQuery(next, { replace: true }); }}><option value="">All statuses</option>{fileStatuses.map((item) => <option key={item}>{item}</option>)}</select></label>
      <label className="filter-label">Completeness<select value={completeness} onChange={(event) => { setCompleteness(event.target.value); const next = new URLSearchParams(query); if (event.target.value) next.set("completeness", event.target.value); else next.delete("completeness"); setQuery(next, { replace: true }); }}><option value="">All</option><option value="COMPLETE">Complete</option><option value="INCOMPLETE">Incomplete</option></select></label>
      <label className="filter-label">School<select value={schoolFilter} onChange={(event) => { setSchoolFilter(event.target.value); setProgrammeFilter(""); }}><option value="">All schools</option>{SCHOOL_CATALOG.map(({ code, name }) => <option key={code} value={code}>{name}</option>)}</select></label>
      <label className="filter-label">Programme<select value={programmeFilter} onChange={(event) => setProgrammeFilter(event.target.value)}><option value="">All programmes</option>{programmes.map((item) => <option key={item.code} value={item.code}>{item.name} · {SCHOOL_CATALOG.find((schoolItem) => schoolItem.code === item.school)?.shortName} · {QUALIFICATION_LABELS[item.qualification]}</option>)}</select></label>
      <label className="filter-label">Qualification<select value={levelFilter} onChange={(event) => { setLevelFilter(event.target.value); setProgrammeFilter(""); }}><option value="">All qualifications</option>{levels.map((value) => <option key={value} value={value}>{QUALIFICATION_LABELS[value]}</option>)}</select></label>
    </div>

    {canWrite && <div className="bulk-action-bar"><label><input type="checkbox" checked={rows.length > 0 && rows.every((file) => bulkSelection.includes(file.fileNo))} onChange={(event) => setBulkSelection(event.target.checked ? [...new Set([...bulkSelection, ...rows.map((file) => file.fileNo)])] : bulkSelection.filter((fileNo) => !rows.some((file) => file.fileNo === fileNo)))} /> Select visible ({bulkSelection.length} selected)</label><label>Set condition<select value={bulkCondition} onChange={(event) => setBulkCondition(event.target.value as FileCondition)}><option value="GOOD">Good</option><option value="INCOMPLETE">Incomplete</option><option value="DAMAGED">Damaged</option><option value="MISSING">Missing</option></select></label><button className="secondary-action" type="button" disabled={!bulkSelection.length} onClick={applyBulkCondition}>Update selected</button>{bulkUndo.length > 0 && <button className="secondary-action" type="button" onClick={undoBulkCondition}>Undo last bulk update</button>}</div>}
    <div className="registry-table-wrap"><table className="registry-table"><thead><tr>{canWrite && <th>Select</th>}<th>Permanent file ID</th><th>Registration number</th><th>Student</th><th>School</th><th>Programme</th><th>Level</th><th>File status</th>{canViewStudentStatus && <th>Academic status</th>}<th>Completeness</th><th>Volume</th><th>Location</th><th>Scan</th><th>Actions</th></tr></thead>
      <tbody>{rows.map((file) => <tr key={file.fileNo}>{canWrite && <td><input aria-label={`Select ${file.fileNo}`} type="checkbox" disabled={["OUT", "CLOSED", "TRANSFERRED"].includes(file.fileStatus)} checked={bulkSelection.includes(file.fileNo)} onChange={(event) => setBulkSelection((current) => event.target.checked ? [...new Set([...current, file.fileNo])] : current.filter((fileNo) => fileNo !== file.fileNo))} /></td>}<td><button className="text-action" type="button" onClick={() => setSelectedFileNo(file.fileNo)}>{file.fileNo}</button></td><td>{file.admissionNo}</td><td>{file.studentName}</td><td>{SCHOOL_CATALOG.find((item) => item.code === file.school)?.name ?? file.school}</td><td>{programmeLabel(file.programme)}</td><td>{QUALIFICATION_LABELS[file.level ?? "Bachelor"]}</td><td><span className={`status-pill status-${file.fileStatus.toLowerCase()}`}>{file.fileStatus}</span></td>{canViewStudentStatus && <td>{file.studentStatus}</td>}<td><span className={file.completeness === "INCOMPLETE" ? "status-pill completeness-incomplete" : "status-pill status-complete"}>{file.completeness}</span></td><td>V{file.volume}</td><td>{file.location || "—"}</td><td>{file.scanStatus}</td><td className="table-actions"><button type="button" onClick={() => setSelectedFileNo(file.fileNo)}>View</button>{permissions.includes("BARCODES_USE") && <Link to={`/app/barcodes?file=${encodeURIComponent(file.fileNo)}`}>Sticker</Link>}</td></tr>)}</tbody>
    </table>{rows.length === 0 && <p className="empty-state">{demoEnabled ? "No matching files." : "No records available."}</p>}</div>

    {selected && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeFileDetails(); }}>
      <section className="registry-modal" role="dialog" aria-modal="true" aria-labelledby="file-detail-title">
        <button className="modal-close" type="button" aria-label="Close" onClick={closeFileDetails}>×</button>
        <h2 id="file-detail-title">{selected.fileNo}</h2>
        <dl className="detail-grid"><dt>Student</dt><dd>{selected.studentName}</dd><dt>Current registration</dt><dd>{selected.admissionNo}</dd><dt>Student ID</dt><dd>{selected.studentId}</dd><dt>School</dt><dd>{SCHOOL_CATALOG.find((item) => item.code === selected.school)?.name ?? selected.school}</dd><dt>Programme / level / intake</dt><dd>{programmeLabel(selected.programme)} / {QUALIFICATION_LABELS[selected.level ?? "Bachelor"]} / {selected.intake}</dd><dt>File status</dt><dd>{selected.fileStatus}</dd>{canViewStudentStatus && <><dt>Academic status</dt><dd>{selected.studentStatus}</dd></>}<dt>Completeness</dt><dd>{selected.completeness}</dd><dt>Location</dt><dd>{selected.location || "Unassigned"}</dd><dt>Scan status</dt><dd>{selected.scanStatus}</dd></dl>
        <section className="condition-panel"><h3>Physical condition</h3><p>Current: <strong>{selected.conditionStatus ?? (selected.fileStatus === "MISSING" ? "MISSING" : selected.completeness === "INCOMPLETE" ? "INCOMPLETE" : "GOOD")}</strong>{selected.conditionCheckedAt ? ` · checked ${new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(selected.conditionCheckedAt))}` : ""}</p>{selected.conditionNote && <p>{selected.conditionNote}</p>}<label>Condition<select defaultValue={selected.conditionStatus ?? (selected.fileStatus === "MISSING" ? "MISSING" : selected.completeness === "INCOMPLETE" ? "INCOMPLETE" : "GOOD")} disabled={!canWrite || selected.fileStatus === "OUT"} onChange={(event) => { setConditionMessage(""); saveCondition(event.target.value as FileCondition); }}><option value="GOOD">Good</option><option value="INCOMPLETE">Incomplete</option><option value="DAMAGED">Damaged</option><option value="MISSING">Missing</option></select></label><label>Condition note<textarea maxLength={500} value={conditionNote} disabled={!canWrite || selected.fileStatus === "OUT"} onChange={(event) => setConditionNote(event.target.value)} placeholder="Required for damage; optional otherwise" /></label>{canWrite && selected.fileStatus !== "OUT" && <button className="secondary-action" type="button" onClick={() => saveCondition(selected.conditionStatus ?? "GOOD")}>Save condition note</button>}{conditionMessage && <p className="inline-success" role="status">{conditionMessage}</p>}</section>
        <fieldset className="parts-fieldset"><legend>File parts</legend>{fileParts.map(([part, name]) => <label key={part}><input type="checkbox" checked={selected.parts.includes(part)} disabled={!canWrite || partsBusy || selected.fileStatus === "OUT" || selected.fileStatus === "MISSING"} onChange={(event) => void changeFilePart(part, event.target.checked)} />{part} · {name}</label>)}</fieldset>{partsMessage && <p className={partsMessage.startsWith("Physical file parts") ? "inline-success" : "inline-error"} role="status">{partsMessage}</p>}
        <section className="file-timeline"><h3>Movement and location history</h3>{selectedTimeline.length ? <ol>{selectedTimeline.map((entry, index) => <li key={`${entry.at}-${entry.title}-${index}`}><strong>{entry.title}</strong><span>{entry.detail}</span><time>{new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(entry.at))}</time></li>)}</ol> : <p className="empty-state">No movement or location history recorded.</p>}</section>
        <div className="registry-actions">
          {permissions.includes("LOCATIONS_READ") && <Link className="secondary-action" to={`/app/locations?file=${encodeURIComponent(selected.fileNo)}`}>Open physical location</Link>}
          {permissions.includes("ARCHIVE_READ") && <Link className="secondary-action" to={`/app/archive?file=${encodeURIComponent(selected.fileNo)}`}>Open softcopy archive</Link>}
          {permissions.includes("MOVEMENTS_READ") && <Link className="secondary-action" to={`/app/movements?focusFile=${encodeURIComponent(selected.fileNo)}`}>View file movements</Link>}
          {permissions.includes("BARCODES_USE") && <><Link className="secondary-action" to={`/app/barcodes?file=${encodeURIComponent(selected.fileNo)}`}>Print file label</Link><Link className="secondary-action" to={`/app/barcodes?file=${encodeURIComponent(selected.fileNo)}&type=location`}>Print location label</Link></>}
          {permissions.includes("MOVEMENTS_WRITE") && (selected.fileStatus === "ACTIVE" || selected.fileStatus === "INCOMPLETE") && <Link className="primary-action" to={`/app/movements?file=${encodeURIComponent(selected.fileNo)}#issue-file`}>Issue file</Link>}
        </div>
      </section>
    </div>}
  </section>;
}
