import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../services/auth/useAuth";
import { useRegistryDemo } from "../shared/RegistryDemoContext";
import { QUALIFICATION_LABELS, QUALIFICATION_LEVELS, SCHOOL_CATALOG, normalizeQualification, programmeLabel, programmeMatches, programmesFor } from "../shared/academicCatalog";
import "../shared/RegistryPages.css";
import "./LocationsPage.css";

const schoolNames: Record<string, string> = Object.fromEntries(SCHOOL_CATALOG.map(({ code, shortName }) => [code, shortName]));
const qualificationLevels = QUALIFICATION_LEVELS;
const sections = [1, 2, 3, 4, 5, 6];
function parsePosition(location: string) {
  const match = location.match(/(?:^|-)C(\d+)-S(\d+)-P(\d+)$/);
  return match ? { cabinet: `C${match[1].padStart(2, "0")}`, section: Number(match[2]), position: Number(match[3]) } : null;
}

export function LocationsPage() {
  const { permissions } = useAuth();
  const { files, movements, cabinets, demoEnabled, addCabinet, assignFileLocation, assignUnlocatedFiles } = useRegistryDemo();
  const canManage = demoEnabled && permissions.includes("LOCATIONS_WRITE");
  const orderedCabinets = useMemo(() => [...cabinets].sort((a, b) => Number(a.code.slice(1)) - Number(b.code.slice(1))), [cabinets]);
  const [cabinetCode, setCabinetCode] = useState("");
  const [sectionNumber, setSectionNumber] = useState<number | "ALL">("ALL");
  const [search, setSearch] = useState("");
  const [schoolFilter, setSchoolFilter] = useState("");
  const [programmeFilter, setProgrammeFilter] = useState("");
  const [levelFilter, setLevelFilter] = useState("");
  const [targets, setTargets] = useState<Record<string, string>>({});
  const [selectedFileNo, setSelectedFileNo] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!cabinets.some((cabinet) => cabinet.code === cabinetCode)) {
      setCabinetCode(cabinets[0]?.code ?? "");
      setSectionNumber("ALL");
    }
  }, [cabinets, cabinetCode]);

  const cabinetFiles = useMemo(() => files.filter((file) => parsePosition(file.location)?.cabinet === cabinetCode), [files, cabinetCode]);
  const programmeOptions = useMemo(() => programmesFor(schoolFilter || undefined, levelFilter || undefined), [schoolFilter, levelFilter]);
  const selectedFile = files.find((file) => file.fileNo === selectedFileNo);
  const fileTimeline = selectedFile ? [
    ...(selectedFile.locationHistory ?? []).map((entry) => ({ at: entry.changedAt, title: "Location changed", detail: `${entry.oldLocation || "Unassigned"} → ${entry.newLocation} · ${entry.reason}` })),
    ...movements.filter((movement) => movement.fileNo === selectedFile.fileNo).flatMap((movement) => [
      { at: movement.dateOut, title: "File borrowed", detail: `${movement.borrower} · ${movement.office} · Borrower and issuer signatures ${movement.borrowerSignature && movement.issuerSignature ? "recorded" : "not recorded"}` },
      ...(movement.dateIn ? [{ at: movement.dateIn, title: "File returned", detail: `${movement.returnerName ?? movement.borrower} · Receiver ${movement.receiverName ?? "not recorded"} · Return signatures ${movement.returnerSignature && movement.receiverSignature ? "recorded" : "not recorded"}` }] : []),
    ]),
  ].sort((a, b) => b.at.localeCompare(a.at)) : [];
  const visibleFiles = useMemo(() => cabinetFiles.filter((file) => {
    const position = parsePosition(file.location);
    const matchesSection = sectionNumber === "ALL" || position?.section === sectionNumber;
    const matchesSearch = `${file.location} ${file.fileNo} ${file.admissionNo} ${file.studentName} ${file.school} ${file.programme} ${file.level}`.toLowerCase().includes(search.toLowerCase());
    return matchesSection && matchesSearch && (!schoolFilter || file.school === schoolFilter) && (!programmeFilter || programmeMatches(file.programme, programmeFilter)) && (!levelFilter || normalizeQualification(file.level ?? "Bachelor") === levelFilter);
  }).sort((a, b) => {
    const pa = parsePosition(a.location); const pb = parsePosition(b.location);
    return (pa?.section ?? 0) - (pb?.section ?? 0) || (pa?.position ?? 0) - (pb?.position ?? 0);
  }), [cabinetFiles, search, sectionNumber, schoolFilter, programmeFilter, levelFilter]);
  const cabinetSectionsAtRisk = sections.map((section) => sectionFiles(section).length).filter((count) => count >= 54).length;
  const totalCapacity = cabinets.length * 6 * 60;
  const locatedCount = files.filter((file) => Boolean(parsePosition(file.location))).length;

  function sectionFiles(section: number) {
    return cabinetFiles.filter((file) => parsePosition(file.location)?.section === section);
  }
  function programmeBreakdown(occupants: typeof files) {
    const grouped = new Map<string, number>();
    for (const file of occupants) {
      const label = `${schoolNames[file.school] ?? file.school} · ${programmeLabel(file.programme)} · ${QUALIFICATION_LABELS[normalizeQualification(file.level ?? "Bachelor") ?? "Bachelor"]}`;
      grouped.set(label, (grouped.get(label) ?? 0) + 1);
    }
    return [...grouped.entries()].map(([label, count]) => `${label}: ${count}`).join(" · ");
  }
  function sectionOccupants(code: string, section: number) {
    return files.filter((file) => { const pos = parsePosition(file.location); return pos?.cabinet === code && pos.section === section; });
  }
  function matchingGroupCount(code: string, file: typeof files[number]) {
    return files.filter((item) => parsePosition(item.location)?.cabinet === code && item.school === file.school && item.programme === file.programme && (item.level ?? "Bachelor") === (file.level ?? "Bachelor")).length;
  }
  function chooseCabinet(code: string) {
    setCabinetCode(code); setSectionNumber("ALL"); setSchoolFilter(""); setProgrammeFilter(""); setLevelFilter("");
  }
  function addNewCabinet() {
    const result = addCabinet();
    if (result && /^C\d+$/.test(result)) {
      setCabinetCode(result);
      setSectionNumber("ALL");
      setError("");
      setMessage(`Cabinet ${result.slice(1)} added with six sections and 360 positions.`);
      return;
    }
    setError(result ?? "Could not add cabinet.");
    setMessage("");
  }
  function placeUnassigned() {
    setError(""); setMessage("");
    const result = assignUnlocatedFiles();
    if (result.error) setError(`${result.assigned} files placed. ${result.error}`);
    else setMessage(`${result.assigned} files placed by school, programme and qualification.`);
  }
  function moveFile(fileNo: string) {
    setError(""); setMessage("");
    const [cabinet, section] = (targets[fileNo] ?? "").split("|");
    if (!cabinet || !section) { setError("Choose a destination cabinet and section first."); return; }
    const result = assignFileLocation(fileNo, cabinet, Number(section));
    if (result?.includes("-S")) {
      if (result === files.find((file) => file.fileNo === fileNo)?.location) setMessage(`File ${fileNo} is already in ${result}.`);
      else { chooseCabinet(cabinet); setSectionNumber(Number(section)); setMessage(`File ${fileNo} moved to ${result}. It remains grouped as ${schoolNames[files.find((file) => file.fileNo === fileNo)?.school ?? ""] ?? "School"} · ${files.find((file) => file.fileNo === fileNo)?.programme ?? "programme"} · ${files.find((file) => file.fileNo === fileNo)?.level ?? "Bachelor"}.`); }
    }
    else setError(result ?? "Could not move the file.");
  }

  return <section className="registry-page locations-page" aria-labelledby="page-title">
    <div className="registry-heading"><h1 id="page-title">Physical locations</h1>{permissions.includes("LOCATIONS_WRITE") && <div className="registry-actions"><button className="secondary-action" type="button" disabled={!canManage || files.length === locatedCount} onClick={placeUnassigned}>Assign unlocated</button><button className="primary-action" type="button" disabled={!canManage} onClick={addNewCabinet}>Add cabinet</button></div>}</div>
    <section className="cabinet-select-panel" aria-label="Choose cabinet">
      <div><strong>Choose a cabinet</strong><span>Select one to view its six sections and every file stored there.</span></div>
      <select aria-label="Choose a cabinet to view" value={cabinetCode} onChange={(event) => chooseCabinet(event.target.value)} disabled={!cabinets.length}>
        <option value="">Select cabinet</option>
        {orderedCabinets.map((cabinet) => { const count = files.filter((file) => parsePosition(file.location)?.cabinet === cabinet.code).length; return <option key={cabinet.code} value={cabinet.code}>Cabinet {cabinet.code.slice(1)} · {count} files · {360 - count} spaces</option>; })}
      </select>
    </section>    <div className="location-summary"><strong>{locatedCount}<span> / {totalCapacity || 0}</span></strong><span>positions used · {files.length - locatedCount} files unassigned</span></div>
    {!cabinets.length ? <p className="empty-state">Add a cabinet to start assigning file positions.</p> : <>
      <section className="cabinet-card" aria-label={`Cabinet ${cabinetCode}`}>
        <div className="cabinet-title"><h2>Cabinet {cabinetCode.slice(1)}</h2><span>{cabinetFiles.length} files · {360 - cabinetFiles.length} spaces</span></div>
        <div className="cabinet-sections">{sections.map((section) => {
          const occupants = sectionFiles(section);
          const preview = programmeBreakdown(occupants);
          return <button className="cabinet-section" type="button" key={section} aria-label={`Section ${section}, ${occupants.length} of 60 files. Click to view these files.`} aria-pressed={sectionNumber === section} onClick={() => setSectionNumber(sectionNumber === section ? "ALL" : section)}>
            <span><strong>Section {String(section).padStart(2, "0")}</strong><b>{occupants.length}/60</b></span><progress max={60} value={occupants.length} aria-label={`Section ${section}, ${occupants.length} of 60 positions`} />
            <small>{occupants.length ? `${preview} · Click to view files` : "Empty · Click to view section"}</small>
          </button>;
        })}</div>
      </section>
      {cabinetSectionsAtRisk > 0 && <div className="location-capacity-notice" role="status">{cabinetSectionsAtRisk} section(s) are nearly full or full in Cabinet {cabinetCode.slice(1)}. Section targets at 54 of 60 positions.</div>}
      <div className="registry-toolbar location-toolbar"><label className="registry-search">Find a file<input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Registration, student, programme or position" /></label><label className="filter-label">Section<select value={sectionNumber} onChange={(event) => setSectionNumber(event.target.value === "ALL" ? "ALL" : Number(event.target.value))}><option value="ALL">All sections ({cabinetFiles.length})</option>{sections.map((section) => <option key={section} value={section}>Section {String(section).padStart(2, "0")} ({sectionFiles(section).length}/60)</option>)}</select></label><label className="filter-label">School<select value={schoolFilter} onChange={(event) => { setSchoolFilter(event.target.value); setProgrammeFilter(""); }}><option value="">All schools</option>{SCHOOL_CATALOG.map(({ code, shortName }) => <option key={code} value={code}>{shortName}</option>)}</select></label><label className="filter-label">Programme<select value={programmeFilter} onChange={(event) => setProgrammeFilter(event.target.value)}><option value="">All programmes</option>{programmeOptions.map((programme) => <option key={programme.code} value={programme.code}>{programme.name} · {schoolNames[programme.school]} · {QUALIFICATION_LABELS[programme.qualification]}</option>)}</select></label><label className="filter-label">Qualification<select value={levelFilter} onChange={(event) => { setLevelFilter(event.target.value); setProgrammeFilter(""); }}><option value="">All qualifications</option>{qualificationLevels.map((level) => <option key={level} value={level}>{QUALIFICATION_LABELS[level]}</option>)}</select></label></div>
      <p className="location-placement-key">Files are grouped by school, programme, and qualification. Matching files use free positions first; groups can share open space. When a section reaches 60 files, choose an available section in this or another cabinet.</p>
      <div className="location-current-filter"><span>{cabinetCode ? `Cabinet ${cabinetCode.slice(1)}` : "No cabinet"} · {sectionNumber === "ALL" ? "All sections" : `Section ${String(sectionNumber).padStart(2, "0")}`} · {visibleFiles.length} files</span>{sectionNumber !== "ALL" && <button type="button" onClick={() => setSectionNumber("ALL")}>Show all files</button>}</div>      {error && <p className="inline-error" role="alert">{error}</p>}{message && <p className="inline-success" role="status">{message}</p>}
      <div className="registry-table-wrap"><table className="registry-table location-table"><thead><tr><th>Current position</th><th>Registration</th><th>Student</th><th>School / programme</th><th>Qualification</th><th>Destination cabinet</th><th>Destination section</th><th>Action</th></tr></thead><tbody>
        {visibleFiles.map((file) => { const position = parsePosition(file.location); const targetCabinet = targets[file.fileNo]?.split("|")[0] ?? cabinetCode; const targetSection = Number(targets[file.fileNo]?.split("|")[1] ?? position?.section ?? 0); const targetOccupants = sectionOccupants(targetCabinet, targetSection); const sameProgrammeCount = targetOccupants.filter((item) => item.school === file.school && item.programme === file.programme && (item.level ?? "Bachelor") === (file.level ?? "Bachelor")).length; const isCurrentTarget = position?.cabinet === targetCabinet && position.section === targetSection; return <tr key={file.fileNo}><td><strong>{position ? `S${String(position.section).padStart(2, "0")} · P${String(position.position).padStart(3, "0")}` : "Unassigned"}</strong><small>{file.location || "No position"}</small><small>{schoolNames[file.school] ?? file.school} · {file.programme} · {file.level ?? "Bachelor"}</small></td><td><button className="location-file-link" type="button" onClick={() => setSelectedFileNo(file.fileNo)}>{file.admissionNo}<small>File {file.fileNo}</small></button></td><td><button className="location-student-link" type="button" onClick={() => setSelectedFileNo(file.fileNo)}>{file.studentName}</button></td><td>{schoolNames[file.school] ?? file.school} · {file.programme}</td><td>{file.level ?? "—"}</td><td><select aria-label={`Destination cabinet for ${file.studentName}`} value={targets[file.fileNo]?.split("|")[0] ?? cabinetCode} disabled={!canManage} onChange={(event) => setTargets((current) => ({ ...current, [file.fileNo]: `${event.target.value}|${targets[file.fileNo]?.split("|")[1] ?? position?.section ?? 1}` }))}><option value="">Choose cabinet</option>{orderedCabinets.map((cabinet) => { const count = files.filter((item) => parsePosition(item.location)?.cabinet === cabinet.code).length; return <option key={cabinet.code} value={cabinet.code}>Cabinet {cabinet.code.slice(1)} · {count}/360 used · {360-count} free | {matchingGroupCount(cabinet.code, file)} matching group</option>; })}</select></td><td><select aria-label={`Destination section for ${file.studentName}`} value={targets[file.fileNo]?.split("|")[1] ?? String(position?.section ?? "")} disabled={!canManage} onChange={(event) => setTargets((current) => ({ ...current, [file.fileNo]: `${targets[file.fileNo]?.split("|")[0] ?? cabinetCode}|${event.target.value}` }))}><option value="">Choose section</option>{sections.map((section) => { const targetCabinet = targets[file.fileNo]?.split("|")[0] ?? cabinetCode; const occupants = sectionOccupants(targetCabinet, section); const sameProgramme = occupants.filter((item) => item.school === file.school && item.programme === file.programme && (item.level ?? "Bachelor") === (file.level ?? "Bachelor")).length; const isCurrent = position?.cabinet === targetCabinet && position.section === section; return <option key={section} value={section} disabled={occupants.length >= 60 && !isCurrent}>Section {String(section).padStart(2, "0")} | {occupants.length}/60 | {60-occupants.length} free | {sameProgramme} matching group{sameProgramme === 1 ? "" : "s"}</option>; })}</select></td><td className="table-actions">{canManage && <button className="table-button" type="button" disabled={!targetCabinet || !targetSection || isCurrentTarget || targetOccupants.length >= 60} aria-label={`${position ? "Move" : "Assign"} ${file.studentName} to ${targetCabinet}-S${String(targetSection).padStart(2, "0")}`} title={`${targetOccupants.length}/60 positions used · ${60-targetOccupants.length} free · ${sameProgrammeCount} matching school, programme, and qualification files`} onClick={() => moveFile(file.fileNo)}>{position ? isCurrentTarget ? "Already here" : `Move to ${targetCabinet}-S${String(targetSection).padStart(2, "0")}` : `Assign to ${targetCabinet}-S${String(targetSection).padStart(2, "0")}`}</button>}{permissions.includes("BARCODES_USE") && file.location && <><Link to={`/app/barcodes?file=${encodeURIComponent(file.fileNo)}&type=file`}>File sticker</Link><Link to={`/app/barcodes?file=${encodeURIComponent(file.fileNo)}&type=location`}>Position sticker</Link></>}</td></tr>; })}
      </tbody></table>{visibleFiles.length === 0 && <p className="empty-state">No files in this cabinet section.</p>}</div>
      {selectedFile && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedFileNo(""); }}><section className="registry-modal location-student-modal" role="dialog" aria-modal="true" aria-labelledby="location-student-title"><button className="modal-close" type="button" aria-label="Close student record" onClick={() => setSelectedFileNo("")}>×</button><span className="public-eyebrow">PHYSICAL FILE · {selectedFile.location || "POSITION UNASSIGNED"}</span><h2 id="location-student-title">{selectedFile.studentName}</h2><div className="location-student-facts"><span>Student ID<strong>{selectedFile.studentId}</strong></span><span>Registration<strong>{selectedFile.admissionNo}</strong></span><span>School and programme<strong>{schoolNames[selectedFile.school] ?? selectedFile.school} · {selectedFile.programme}</strong></span><span>Qualification<strong>{selectedFile.level ?? "Bachelor"}</strong></span></div><h3>Registration history and cross-references</h3>{selectedFile.registrationHistory?.length ? <ol className="student-status-history">{[...selectedFile.registrationHistory].reverse().map((registration) => <li key={registration.registrationNo}><strong>{registration.registrationNo}</strong><span>{registration.school} · {registration.programme} · {registration.level}</span><small>{registration.intake} · {registration.academicStatus}{registration.endMonth ? ` · closed ${registration.endMonth}` : " · current"}{registration.crossReferenceRegistrationNo ? ` · cross-reference ${registration.crossReferenceRegistrationNo}` : ""}</small></li>)}</ol> : <p className="empty-state">No registration history is recorded.</p>}<h3>File activity</h3>{fileTimeline.length ? <ol className="location-activity">{fileTimeline.map((entry, index) => <li key={`${entry.at}-${index}`}><strong>{entry.title}</strong><span>{entry.detail}</span><small>{new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(entry.at))}</small></li>)}</ol> : <p className="location-history-note">No movement or location changes yet.</p>}<p className="location-history-note">Course registrations stay linked to this student and physical folder.</p></section></div>}
    </>}
  </section>;
}
