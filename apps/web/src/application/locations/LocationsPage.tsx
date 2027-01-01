import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../../services/auth/useAuth";
import { useRegistryDemo } from "../shared/RegistryDemoContext";
import { meaningfulLocationHistory, parsePhysicalLocation } from "../shared/physicalLocation";
import { QUALIFICATION_LABELS, QUALIFICATION_LEVELS, SCHOOL_CATALOG, normalizeQualification, programmeLabel, programmeMatches, programmesFor } from "../shared/academicCatalog";
import "../shared/RegistryPages.css";
import "./LocationsPage.css";

const schoolNames: Record<string, string> = Object.fromEntries(SCHOOL_CATALOG.map(({ code, shortName }) => [code, shortName]));
const qualificationLevels = QUALIFICATION_LEVELS;
const sections = [1, 2, 3, 4, 5, 6];
type StocktakeScan = { raw: string; at: string; fileNo?: string; result: "MATCH" | "OTHER_CABINET" | "UNKNOWN" | "DUPLICATE" };
type BarcodeDetectorLike = { detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
type BarcodeDetectorConstructor = new (options?: { formats?: string[] }) => BarcodeDetectorLike;
function parsePosition(location: string) {
  const parsed = parsePhysicalLocation(location);
  return parsed ? { cabinet: parsed.cabinetCode, section: parsed.sectionNumber, position: parsed.positionNumber } : null;
}

export function LocationsPage() {
  const { permissions } = useAuth();
  const { files, movements, cabinets, demoEnabled, addCabinet, assignFileLocation, restoreFileLocations, assignUnlocatedFiles } = useRegistryDemo();
  const [searchParams, setSearchParams] = useSearchParams();
  const canManage = demoEnabled && permissions.includes("LOCATIONS_WRITE");
  const orderedCabinets = useMemo(() => [...cabinets].sort((a, b) => Number(a.code.slice(1)) - Number(b.code.slice(1))), [cabinets]);
  const [cabinetCode, setCabinetCode] = useState("");
  const [sectionNumber, setSectionNumber] = useState<number | "ALL">("ALL");
  const [search, setSearch] = useState("");
  const [schoolFilter, setSchoolFilter] = useState("");
  const [programmeFilter, setProgrammeFilter] = useState("");
  const [levelFilter, setLevelFilter] = useState("");
  const [targets, setTargets] = useState<Record<string, string>>({});
  const [singleMoveReason, setSingleMoveReason] = useState("");
  const [planTarget, setPlanTarget] = useState("");
  const [planReason, setPlanReason] = useState("");
  const [planPreview, setPlanPreview] = useState(false);
  const [lastMoveUndo, setLastMoveUndo] = useState<{ fileNo: string; location: string }[]>([]);
  const [selectedFileNo, setSelectedFileNo] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [stocktakeScans, setStocktakeScans] = useState<StocktakeScan[]>([]);
  const [stocktakeSaveNotice, setStocktakeSaveNotice] = useState("");
  const [stocktakeInput, setStocktakeInput] = useState("");
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const videoRef = useRef<HTMLVideoElement>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const cameraFrameRef = useRef<number | null>(null);
  const lastCameraHitRef = useRef<{ value: string; at: number }>({ value: "", at: 0 });
  const stocktakeScansRef = useRef<StocktakeScan[]>([]);

  function closeSelectedFile() {
    setSelectedFileNo("");
    if (searchParams.has("file")) {
      const next = new URLSearchParams(searchParams);
      next.delete("file");
      setSearchParams(next, { replace: true });
    }
  }

  useEffect(() => {
    const requestedFileNo = searchParams.get("file");
    if (!requestedFileNo) return;
    const requestedFile = files.find((file) => file.fileNo === requestedFileNo);
    if (!requestedFile) return;
    setSearch(requestedFileNo);
    setSelectedFileNo(requestedFileNo);
    const position = parsePosition(requestedFile.location);
    if (position) { setCabinetCode(position.cabinet); setSectionNumber(position.section); }
  }, [files, searchParams]);

  useEffect(() => {
    if (!cabinetCode) return;
    try {
      const saved = sessionStorage.getItem(`umma-registry-stocktake-${cabinetCode}`);
      const parsed: unknown = saved ? JSON.parse(saved) : [];
      const valid = Array.isArray(parsed) && parsed.every((item) => item && typeof item.raw === "string" && typeof item.at === "string" && ["MATCH", "OTHER_CABINET", "UNKNOWN", "DUPLICATE"].includes(item.result));
      const scans = valid ? parsed as StocktakeScan[] : [];
      stocktakeScansRef.current = scans;
      setStocktakeScans(scans);
      setStocktakeSaveNotice("");
    } catch {
      stocktakeScansRef.current = [];
      setStocktakeScans([]);
      setStocktakeSaveNotice("This tab could not restore the saved stocktake. New scans remain available until you leave the page.");
    }
  }, [cabinetCode]);

  useEffect(() => {
    if (!selectedFileNo) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") { event.preventDefault(); closeSelectedFile(); }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedFileNo, searchParams, setSearchParams]);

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
    ...meaningfulLocationHistory(selectedFile.locationHistory ?? []).map((entry) => ({ at: entry.changedAt, title: "Location changed", detail: `${entry.oldLocation || "Unassigned"} → ${entry.newLocation} · ${entry.reason}` })),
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
  const matchedStocktake = new Set(stocktakeScans.filter((scan) => scan.result === "MATCH").map((scan) => scan.fileNo));
  const missingStocktake = cabinetFiles.filter((file) => !matchedStocktake.has(file.fileNo));
  const unexpectedStocktake = stocktakeScans.filter((scan) => scan.result === "OTHER_CABINET" || scan.result === "UNKNOWN");

  useEffect(() => () => stopStocktakeCamera(), []);

  function recordStocktakeScan(rawValue: string) {
    const raw = rawValue.trim().toUpperCase().replace(/^OUT\s*[·-]\s*/i, "");
    if (!raw) return;
    const match = files.find((file) => [file.fileNo, file.admissionNo, file.studentId, file.location].some((value) => value?.trim().toUpperCase() === raw));
    const existing = match && stocktakeScansRef.current.some((scan) => scan.fileNo === match.fileNo && scan.result === "MATCH");
    const result: StocktakeScan["result"] = existing ? "DUPLICATE" : !match ? "UNKNOWN" : parsePosition(match.location)?.cabinet === cabinetCode ? "MATCH" : "OTHER_CABINET";
    const entry = { raw, at: new Date().toISOString(), fileNo: match?.fileNo, result };
    stocktakeScansRef.current = [...stocktakeScansRef.current, entry];
    setStocktakeScans(stocktakeScansRef.current);
    try {
      sessionStorage.setItem(`umma-registry-stocktake-${cabinetCode}`, JSON.stringify(stocktakeScansRef.current));
      setStocktakeSaveNotice("");
    } catch {
      setStocktakeSaveNotice("This tab could not save the stocktake for reload recovery. Download a report before leaving.");
    }
    setMessage(result === "MATCH" ? `Confirmed ${match?.studentName} in Cabinet ${cabinetCode.slice(1)}.` : result === "DUPLICATE" ? `${match?.fileNo} was already scanned in this stocktake.` : result === "OTHER_CABINET" ? `${match?.fileNo} belongs in ${parsePosition(match?.location ?? "")?.cabinet ?? "another location"}.` : `Barcode ${raw} does not match a registered file or position.`);
    setError(result === "UNKNOWN" || result === "OTHER_CABINET" ? "Review this stocktake exception before closing the count." : "");
  }

  function submitStocktakeScan(event: FormEvent) {
    event.preventDefault(); recordStocktakeScan(stocktakeInput); setStocktakeInput("");
  }

  function stopStocktakeCamera() {
    if (cameraFrameRef.current !== null) window.cancelAnimationFrame(cameraFrameRef.current);
    cameraFrameRef.current = null; cameraStreamRef.current?.getTracks().forEach((track) => track.stop()); cameraStreamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraOpen(false);
  }

  async function startStocktakeCamera() {
    setCameraError("");
    const Detector = (window as Window & { BarcodeDetector?: BarcodeDetectorConstructor }).BarcodeDetector;
    if (!Detector || !navigator.mediaDevices?.getUserMedia) { setCameraError("Camera scanning is not supported here. Use the barcode input with a Bluetooth scanner or type the label."); setCameraOpen(true); return; }
    try {
      const detector = new Detector({ formats: ["code_128", "qr_code", "ean_13", "ean_8"] });
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      cameraStreamRef.current = stream; setCameraOpen(true);
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const video = videoRef.current;
      if (!video) { stream.getTracks().forEach((track) => track.stop()); return; }
      video.srcObject = stream; await video.play();
      let busy = false;
      const frame = async () => {
        if (!cameraStreamRef.current || !videoRef.current) return;
        if (!busy && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
          busy = true;
          try {
            const scanned = (await detector.detect(video)).find((hit) => hit.rawValue.trim())?.rawValue.trim().toUpperCase();
            if (scanned && (lastCameraHitRef.current.value !== scanned || Date.now() - lastCameraHitRef.current.at > 1800)) { lastCameraHitRef.current = { value: scanned, at: Date.now() }; recordStocktakeScan(scanned); }
          } catch { /* Ignore frames where the camera has not focused yet. */ }
          finally { busy = false; }
        }
        if (cameraStreamRef.current) cameraFrameRef.current = window.requestAnimationFrame(() => void frame());
      };
      cameraFrameRef.current = window.requestAnimationFrame(() => void frame());
    } catch (caught) { setCameraError(caught instanceof Error && caught.name === "NotAllowedError" ? "Camera access was blocked. Allow access or use the barcode input." : "Could not open the camera. Use the barcode input instead."); setCameraOpen(true); }
  }

  function downloadStocktakeReport() {
    const safeCell = (value: string) => { const safe = /^[\s]*[=+\-@]/.test(value) ? `'${value}` : value; return `"${safe.replace(/"/g, '""')}"`; };
    const rows = [["Cabinet", "Expected file", "Registration", "Student", "Stocktake result", "Scanned barcode", "Scan time"], ...[
      ...missingStocktake.map((file) => [cabinetCode, file.fileNo, file.admissionNo, file.studentName, "NOT SCANNED", "", ""]),
      ...stocktakeScans.filter((scan) => scan.result !== "MATCH").map((scan) => { const file = files.find((item) => item.fileNo === scan.fileNo); return [cabinetCode, scan.fileNo ?? "", file?.admissionNo ?? "", file?.studentName ?? "Unknown barcode", scan.result, scan.raw, scan.at]; }),
    ]].map((row) => row.map((value) => safeCell(String(value))).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([`\uFEFF${rows}`], { type: "text/csv;charset=utf-8" })); const link = document.createElement("a"); link.href = url; link.download = `${cabinetCode.toLowerCase()}-stocktake-${new Date().toISOString().slice(0, 10)}.csv`; link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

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
    setStocktakeInput(""); setMessage(""); setError("");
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
    const result = assignFileLocation(fileNo, cabinet, Number(section), singleMoveReason);
    if (result?.includes("-S")) {
      if (result === files.find((file) => file.fileNo === fileNo)?.location) setMessage(`File ${fileNo} is already in ${result}.`);
      else { chooseCabinet(cabinet); setSectionNumber(Number(section)); setMessage(`File ${fileNo} moved to ${result}. It remains grouped as ${schoolNames[files.find((file) => file.fileNo === fileNo)?.school ?? ""] ?? "School"} · ${files.find((file) => file.fileNo === fileNo)?.programme ?? "programme"} · ${files.find((file) => file.fileNo === fileNo)?.level ?? "Bachelor"}.`); setSingleMoveReason(""); }
    }
    else setError(result ?? "Could not move the file.");
  }
  const [planCabinet, planSectionText] = planTarget.split("|");
  const planSection = Number(planSectionText);
  const planDestinationCount = files.filter((file) => { const position = parsePosition(file.location); return position?.cabinet === planCabinet && position.section === planSection; }).length;
  const planMoves = visibleFiles.filter((file) => file.fileStatus !== "OUT" && file.fileStatus !== "MISSING" && file.conditionStatus !== "MISSING").filter((file) => { const position = parsePosition(file.location); return position?.cabinet !== planCabinet || position.section !== planSection; });
  const blockedVisibleCount = visibleFiles.filter((file) => file.fileStatus === "OUT" || file.fileStatus === "MISSING" || file.conditionStatus === "MISSING").length;
  function previewMovePlan() {
    if (!canManage || !planCabinet || !planSection) { setError("Choose a destination cabinet and section first."); return; }
    if (planDestinationCount + planMoves.length > 60) { setError(`The destination has ${planDestinationCount}/60 positions and cannot fit these ${planMoves.length} files.`); return; }
    setError(""); setPlanPreview(true);
  }
  function applyMovePlan() {
    if (!canManage || !planPreview || !planMoves.length) return;
    if (!window.confirm(`Move ${planMoves.length} visible file(s) to ${planCabinet}-S${String(planSection).padStart(2, "0")}?`)) return;
    let moved = 0; const failures: string[] = []; const previous = planMoves.map((file) => ({ fileNo: file.fileNo, location: file.location }));
    for (const file of planMoves) { const result = assignFileLocation(file.fileNo, planCabinet, planSection, planReason); if (result?.includes("-S")) moved += 1; else failures.push(`${file.fileNo}: ${result ?? "could not move"}`); }
    setPlanPreview(false); setLastMoveUndo(failures.length ? [] : previous); setMessage(`${moved} file(s) moved${failures.length ? `; ${failures.length} failed` : ""}.`); setError(failures.slice(0, 3).join(" · ")); if (!failures.length) setPlanReason("");
  }
  function undoMovePlan() {
    if (!lastMoveUndo.length || !window.confirm(`Restore the previous locations for ${lastMoveUndo.length} file(s)?`)) return;
    const result = restoreFileLocations(lastMoveUndo);
    if (result) { setError(result); return; }
    setLastMoveUndo([]); setMessage("Previous shelf locations restored."); setError("");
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
      <section className="stocktake-panel" aria-labelledby="stocktake-title">
        <header><div><h2 id="stocktake-title">Cabinet stocktake</h2><p>Scan file or position labels to confirm what is physically in Cabinet {cabinetCode.slice(1)}.</p></div><div className="stocktake-counts"><span><strong>{matchedStocktake.size}</strong> verified</span><span><strong>{missingStocktake.length}</strong> not scanned</span><span><strong>{unexpectedStocktake.length}</strong> exceptions</span></div></header>
        <form className="stocktake-scan-form" onSubmit={submitStocktakeScan}><label>Scan a barcode<input value={stocktakeInput} onChange={(event) => setStocktakeInput(event.target.value)} placeholder="File ID or C01-S02-P001" autoComplete="off" autoCapitalize="characters" /></label><button className="primary-action" type="submit" disabled={!stocktakeInput.trim()}>Add scan</button><button className="secondary-action" type="button" onClick={() => void startStocktakeCamera()}>Use camera</button></form>
        <p className="stocktake-help">Camera scanning needs browser permission and HTTPS or localhost. A Bluetooth barcode scanner also works in the field above. Scans restore after a page refresh in this tab. They are a working count, not a submitted or shared inventory audit.</p>
        {stocktakeSaveNotice && <p className="inline-error" role="status">{stocktakeSaveNotice}</p>}
        {stocktakeScans.length > 0 && <><div className="stocktake-toolbar"><strong>{stocktakeScans.length} scans recorded for this cabinet</strong><div className="registry-actions"><button className="secondary-action" type="button" onClick={downloadStocktakeReport}>Download discrepancy CSV</button><button className="secondary-action" type="button" onClick={() => { stocktakeScansRef.current = []; setStocktakeScans([]); try { sessionStorage.removeItem(`umma-registry-stocktake-${cabinetCode}`); setStocktakeSaveNotice(""); } catch { setStocktakeSaveNotice("Could not clear the saved stocktake from this tab."); } setMessage("Stocktake scan list cleared."); setError(""); }}>Clear scans</button></div></div><div className="stocktake-scan-list">{stocktakeScans.slice(-8).reverse().map((scan, index) => <div key={`${scan.at}-${index}`}><strong>{scan.raw}</strong><span>{scan.fileNo ? files.find((file) => file.fileNo === scan.fileNo)?.studentName ?? scan.fileNo : "No matching file"}</span><b className={`stocktake-result stocktake-${scan.result.toLowerCase()}`}>{scan.result.replace(/_/g, " ")}</b></div>)}</div></>}
        {missingStocktake.length > 0 && <details className="stocktake-missing"><summary>{missingStocktake.length} expected file(s) not scanned yet</summary><ul>{missingStocktake.slice(0, 20).map((file) => <li key={file.fileNo}><button type="button" onClick={() => setSelectedFileNo(file.fileNo)}>{file.fileNo} · {file.studentName} · {file.location}</button></li>)}</ul></details>}
      </section>
      {cabinetSectionsAtRisk > 0 && <div className="location-capacity-notice" role="status">{cabinetSectionsAtRisk} section(s) are nearly full or full in Cabinet {cabinetCode.slice(1)}. Section targets at 54 of 60 positions.</div>}
      <div className="registry-toolbar location-toolbar"><label className="registry-search">Find a file<input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Registration, student, programme or position" /></label><label className="filter-label">Section<select value={sectionNumber} onChange={(event) => setSectionNumber(event.target.value === "ALL" ? "ALL" : Number(event.target.value))}><option value="ALL">All sections ({cabinetFiles.length})</option>{sections.map((section) => <option key={section} value={section}>Section {String(section).padStart(2, "0")} ({sectionFiles(section).length}/60)</option>)}</select></label><label className="filter-label">School<select value={schoolFilter} onChange={(event) => { setSchoolFilter(event.target.value); setProgrammeFilter(""); }}><option value="">All schools</option>{SCHOOL_CATALOG.map(({ code, shortName }) => <option key={code} value={code}>{shortName}</option>)}</select></label><label className="filter-label">Programme<select value={programmeFilter} onChange={(event) => setProgrammeFilter(event.target.value)}><option value="">All programmes</option>{programmeOptions.map((programme) => <option key={programme.code} value={programme.code}>{programme.name} · {schoolNames[programme.school]} · {QUALIFICATION_LABELS[programme.qualification]}</option>)}</select></label><label className="filter-label">Qualification<select value={levelFilter} onChange={(event) => { setLevelFilter(event.target.value); setProgrammeFilter(""); }}><option value="">All qualifications</option>{qualificationLevels.map((level) => <option key={level} value={level}>{QUALIFICATION_LABELS[level]}</option>)}</select></label></div>
      <p className="location-placement-key">Files are grouped by school, programme, and qualification. Matching files use free positions first; groups can share open space. When a section reaches 60 files, choose an available section in this or another cabinet.</p>
      <div className="location-current-filter"><span>{cabinetCode ? `Cabinet ${cabinetCode.slice(1)}` : "No cabinet"} · {sectionNumber === "ALL" ? "All sections" : `Section ${String(sectionNumber).padStart(2, "0")}`} · {visibleFiles.length} files</span>{sectionNumber !== "ALL" && <button type="button" onClick={() => setSectionNumber("ALL")}>Show all files</button>}</div>      {error && <p className="inline-error" role="alert">{error}</p>}{message && <p className="inline-success" role="status">{message}</p>}
      {canManage && <section className="shelf-move-planner" aria-label="Shelf movement planner"><label>Move visible files to<select value={planTarget} onChange={(event) => { setPlanTarget(event.target.value); setPlanPreview(false); }}><option value="">Choose destination</option>{orderedCabinets.flatMap((cabinet) => sections.map((section) => { const used = files.filter((file) => { const position = parsePosition(file.location); return position?.cabinet === cabinet.code && position.section === section; }).length; return <option key={`${cabinet.code}-${section}`} value={`${cabinet.code}|${section}`}>Cabinet {cabinet.code.slice(1)} · Section {String(section).padStart(2, "0")} · {used}/60</option>; }))}</select></label><label>Move reason <span className="field-hint">Optional · saved in each file’s location history</span><input maxLength={200} value={planReason} onChange={(event) => { setPlanReason(event.target.value); setPlanPreview(false); }} placeholder="For example: section reorganisation" /></label><button className="secondary-action" type="button" disabled={!planTarget || !planMoves.length} onClick={previewMovePlan}>Preview {planMoves.length} movable files</button>{blockedVisibleCount > 0 && <span className="shelf-move-excluded">{blockedVisibleCount} file(s) on loan or marked missing are excluded.</span>}{lastMoveUndo.length > 0 && <button className="secondary-action" type="button" onClick={undoMovePlan}>Undo last shelf move</button>}{planPreview && <div className="shelf-move-preview"><strong>Review move: {planMoves.length} file(s) to {planCabinet}-S{String(planSection).padStart(2, "0")}</strong><span>{Math.max(0, 60 - planDestinationCount - planMoves.length)} destination positions remain.</span>{planReason.trim() && <span>Reason: {planReason.trim()}</span>}<ul>{planMoves.slice(0, 8).map((file) => <li key={file.fileNo}>{file.fileNo} · {file.location || "Unassigned"}</li>)}</ul>{planMoves.length > 8 && <small>Plus {planMoves.length - 8} more.</small>}<button className="primary-action" type="button" disabled={!planMoves.length} onClick={applyMovePlan}>Confirm moves</button></div>}</section>}
      {canManage && <label className="single-move-reason">Reason for individual move <span>Optional · saved in the file’s location history</span><input maxLength={200} value={singleMoveReason} onChange={(event) => setSingleMoveReason(event.target.value)} placeholder="For example: file retrieval or section reorganisation" /></label>}
      <div className="registry-table-wrap"><table className="registry-table location-table"><thead><tr><th>Current position</th><th>Registration</th><th>Student</th><th>School / programme</th><th>Qualification</th><th>Destination cabinet</th><th>Destination section</th><th>Action</th></tr></thead><tbody>
        {visibleFiles.map((file) => { const position = parsePosition(file.location); const targetCabinet = targets[file.fileNo]?.split("|")[0] ?? cabinetCode; const targetSection = Number(targets[file.fileNo]?.split("|")[1] ?? position?.section ?? 0); const targetOccupants = sectionOccupants(targetCabinet, targetSection); const sameProgrammeCount = targetOccupants.filter((item) => item.school === file.school && item.programme === file.programme && (item.level ?? "Bachelor") === (file.level ?? "Bachelor")).length; const isCurrentTarget = position?.cabinet === targetCabinet && position.section === targetSection; const blockedLocationReason = file.fileStatus === "OUT" ? "Return this file before changing its shelf position." : file.fileStatus === "MISSING" || file.conditionStatus === "MISSING" ? "Mark the file found before assigning a shelf position." : ""; return <tr key={file.fileNo}><td><strong>{position ? `S${String(position.section).padStart(2, "0")} · P${String(position.position).padStart(3, "0")}` : "Unassigned"}</strong><small>{file.location || "No position"}</small><small>{schoolNames[file.school] ?? file.school} · {file.programme} · {file.level ?? "Bachelor"}</small></td><td><button className="location-file-link" type="button" onClick={() => setSelectedFileNo(file.fileNo)}>{file.admissionNo}<small>File {file.fileNo}</small></button></td><td><button className="location-student-link" type="button" onClick={() => setSelectedFileNo(file.fileNo)}>{file.studentName}</button></td><td>{schoolNames[file.school] ?? file.school} · {file.programme}</td><td>{file.level ?? "—"}</td><td><select aria-label={`Destination cabinet for ${file.studentName}`} value={targets[file.fileNo]?.split("|")[0] ?? cabinetCode} disabled={!canManage || Boolean(blockedLocationReason)} onChange={(event) => setTargets((current) => ({ ...current, [file.fileNo]: `${event.target.value}|${targets[file.fileNo]?.split("|")[1] ?? position?.section ?? 1}` }))}><option value="">Choose cabinet</option>{orderedCabinets.map((cabinet) => { const count = files.filter((item) => parsePosition(item.location)?.cabinet === cabinet.code).length; return <option key={cabinet.code} value={cabinet.code}>Cabinet {cabinet.code.slice(1)} · {count}/360 used · {360-count} free | {matchingGroupCount(cabinet.code, file)} matching group</option>; })}</select></td><td><select aria-label={`Destination section for ${file.studentName}`} value={targets[file.fileNo]?.split("|")[1] ?? String(position?.section ?? "")} disabled={!canManage || Boolean(blockedLocationReason)} onChange={(event) => setTargets((current) => ({ ...current, [file.fileNo]: `${targets[file.fileNo]?.split("|")[0] ?? cabinetCode}|${event.target.value}` }))}><option value="">Choose section</option>{sections.map((section) => { const targetCabinet = targets[file.fileNo]?.split("|")[0] ?? cabinetCode; const occupants = sectionOccupants(targetCabinet, section); const sameProgramme = occupants.filter((item) => item.school === file.school && item.programme === file.programme && (item.level ?? "Bachelor") === (file.level ?? "Bachelor")).length; const isCurrent = position?.cabinet === targetCabinet && position.section === section; return <option key={section} value={section} disabled={occupants.length >= 60 && !isCurrent}>Section {String(section).padStart(2, "0")} | {occupants.length}/60 | {60-occupants.length} free | {sameProgramme} matching group{sameProgramme === 1 ? "" : "s"}</option>; })}</select></td><td className="table-actions">{canManage && <button className="table-button" type="button" disabled={!targetCabinet || !targetSection || isCurrentTarget || targetOccupants.length >= 60 || Boolean(blockedLocationReason)} aria-label={`${position ? "Move" : "Assign"} ${file.studentName} to ${targetCabinet}-S${String(targetSection).padStart(2, "0")}`} title={blockedLocationReason || `${targetOccupants.length}/60 positions used ? ${60-targetOccupants.length} free ? ${sameProgrammeCount} matching group files`} onClick={() => moveFile(file.fileNo)}>{blockedLocationReason ? file.fileStatus === "OUT" ? "On loan" : "Marked missing" : position ? isCurrentTarget ? "Already here" : `Move to ${targetCabinet}-S${String(targetSection).padStart(2, "0")}` : `Assign to ${targetCabinet}-S${String(targetSection).padStart(2, "0")}`}</button>}{permissions.includes("BARCODES_USE") && file.location && <><Link to={`/app/barcodes?file=${encodeURIComponent(file.fileNo)}&type=file`}>File sticker</Link><Link to={`/app/barcodes?file=${encodeURIComponent(file.fileNo)}&type=location`}>Position sticker</Link></>}</td></tr>; })}
      </tbody></table>{visibleFiles.length === 0 && <p className="empty-state">No files in this cabinet section.</p>}</div>
      {selectedFile && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeSelectedFile(); }}><section className="registry-modal location-student-modal" role="dialog" aria-modal="true" aria-labelledby="location-student-title"><button className="modal-close" type="button" aria-label="Close student record" onClick={closeSelectedFile}>×</button><span className="public-eyebrow">PHYSICAL FILE · {selectedFile.location || "POSITION UNASSIGNED"}</span><h2 id="location-student-title">{selectedFile.studentName}</h2><div className="location-student-facts"><span>Student ID<strong>{selectedFile.studentId}</strong></span><span>Registration<strong>{selectedFile.admissionNo}</strong></span><span>School and programme<strong>{schoolNames[selectedFile.school] ?? selectedFile.school} · {selectedFile.programme}</strong></span><span>Qualification<strong>{selectedFile.level ?? "Bachelor"}</strong></span></div><h3>Registration history and cross-references</h3>{selectedFile.registrationHistory?.length ? <ol className="student-status-history">{[...selectedFile.registrationHistory].reverse().map((registration) => <li key={registration.registrationNo}><strong>{registration.registrationNo}</strong><span>{registration.school} · {registration.programme} · {registration.level}</span><small>{registration.intake} · {registration.academicStatus}{registration.endMonth ? ` · closed ${registration.endMonth}` : " · current"}{registration.crossReferenceRegistrationNo ? ` · cross-reference ${registration.crossReferenceRegistrationNo}` : ""}</small></li>)}</ol> : <p className="empty-state">No registration history is recorded.</p>}<h3>File activity</h3>{fileTimeline.length ? <ol className="location-activity">{fileTimeline.map((entry, index) => <li key={`${entry.at}-${index}`}><strong>{entry.title}</strong><span>{entry.detail}</span><small>{new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(entry.at))}</small></li>)}</ol> : <p className="location-history-note">No movement or location changes yet.</p>}<p className="location-history-note">Course registrations stay linked to this student and physical folder.</p><nav className="registry-actions" aria-label="Related file records">{permissions.includes("FILES_READ") && <Link className="secondary-action" to={`/app/files?file=${encodeURIComponent(selectedFile.fileNo)}`}>Open student file</Link>}{permissions.includes("ARCHIVE_READ") && <Link className="secondary-action" to={`/app/archive?file=${encodeURIComponent(selectedFile.fileNo)}`}>Open softcopy archive</Link>}{permissions.includes("MOVEMENTS_READ") && <Link className="secondary-action" to={`/app/movements?focusFile=${encodeURIComponent(selectedFile.fileNo)}`}>View movements</Link>}</nav></section></div>}
    </>}
    {cameraOpen && <div className="modal-backdrop stocktake-camera-backdrop" role="presentation"><section className="registry-modal stocktake-camera-modal" role="dialog" aria-modal="true" aria-labelledby="stocktake-camera-title"><button className="modal-close" type="button" aria-label="Close camera scanner" onClick={stopStocktakeCamera}>×</button><h2 id="stocktake-camera-title">Scan cabinet labels</h2>{cameraError ? <p className="inline-error" role="alert">{cameraError}</p> : <><video ref={videoRef} playsInline muted aria-label="Camera barcode view" /><p>Point the camera at a file ID barcode or shelf position label. Each recognized label is added to this cabinet count.</p></>}<button className="primary-action" type="button" onClick={stopStocktakeCamera}>Done scanning</button></section></div>}
  </section>;
}
