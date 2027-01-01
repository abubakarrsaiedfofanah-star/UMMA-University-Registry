import { useEffect, useRef, useState } from "react";
import JsBarcode from "jsbarcode";
import { Link, useSearchParams } from "react-router-dom";
import { useRegistryDemo } from "../shared/RegistryDemoContext";
import { parsePhysicalLocation } from "../shared/physicalLocation";
import { QUALIFICATION_LABELS, SCHOOL_CATALOG, programmeLabel } from "../shared/academicCatalog";
import "../shared/RegistryPages.css";
import "./BarcodePage.css";

function isPastDueDate(value?: string) {
  if (!value) return false;
  const dueDate = new Date(`${value}T23:59:59`);
  return Number.isFinite(dueDate.getTime()) && dueDate.getTime() < Date.now();
}

type LabelType = "file" | "location" | "outcard";
type BarcodeHit = { rawValue: string };
type BrowserBarcodeDetector = { detect: (source: HTMLVideoElement) => Promise<BarcodeHit[]> };
type BrowserBarcodeDetectorConstructor = new (options?: { formats?: string[] }) => BrowserBarcodeDetector;

export function BarcodePage() {
  const { files, demoEnabled } = useRegistryDemo();
  const [params, setParams] = useSearchParams();
  const requestedType = params.get("type");
  const [fileNo, setFileNo] = useState(params.get("file") ?? files[0]?.fileNo ?? "");
  const [fileSearch, setFileSearch] = useState("");
  const [printType, setPrintType] = useState<LabelType>(requestedType === "location" || requestedType === "outcard" ? requestedType : "file");
  const [copyMessage, setCopyMessage] = useState("");
  const [printRequested, setPrintRequested] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerError, setScannerError] = useState("");
  const [scanMessage, setScanMessage] = useState("");
  const barcodeRef = useRef<SVGSVGElement>(null);
  const printBarcodeRef = useRef<SVGSVGElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanFrameRef = useRef<number | null>(null);
  const file = files.find((item) => item.fileNo === fileNo);
  const position = parsePhysicalLocation(file?.location);
  const readablePosition = position ? `Cabinet ${position.cabinetCode} · Section ${position.sectionNumber} · Position ${String(position.positionNumber).padStart(3, "0")} of 060` : "Position unassigned";
  const groupLabel = file ? `${SCHOOL_CATALOG.find((item) => item.code === file.school)?.shortName ?? file.school} · ${programmeLabel(file.programme)} · ${QUALIFICATION_LABELS[file.level ?? "Bachelor"]}` : "";
  const barcodeValue = file?.fileNo.trim().toUpperCase() ?? "";
  const labelBarcodeValue = printType === "location" ? file?.location.trim().toUpperCase() ?? "" : barcodeValue;
  const duplicateBarcode = Boolean(labelBarcodeValue) && files.filter((item) => (printType === "location" ? item.location : item.fileNo).trim().toUpperCase() === labelBarcodeValue).length > 1;

  useEffect(() => {
    if (!file || duplicateBarcode || !labelBarcodeValue) {
      barcodeRef.current?.replaceChildren();
      printBarcodeRef.current?.replaceChildren();
      return;
    }
    const moduleCount = labelBarcodeValue.length * 11 + 35;
    const options = { format: "CODE128", displayValue: false, height: 38, margin: 0, width: Math.min(1.5, 500 / moduleCount) } as const;
    if (barcodeRef.current) JsBarcode(barcodeRef.current, labelBarcodeValue, options);
    if (printBarcodeRef.current) JsBarcode(printBarcodeRef.current, labelBarcodeValue, { ...options, height: 25, width: Math.min(1.2, 239 / moduleCount) });
  }, [file, labelBarcodeValue, duplicateBarcode, printType]);

  useEffect(() => {
    const queryFile = params.get("file");
    if (queryFile && files.some((item) => item.fileNo === queryFile)) setFileNo(queryFile);
    const queryType = params.get("type");
    if (queryType === "file" || queryType === "location" || queryType === "outcard") setPrintType(queryType);
  }, [files, params]);

  function selectFile(nextFileNo: string, nextType: LabelType = printType) {
    setFileNo(nextFileNo);
    setPrintType(nextType);
    setCopyMessage("");
    const nextParams = new URLSearchParams(params);
    if (nextFileNo) nextParams.set("file", nextFileNo);
    else nextParams.delete("file");
    nextParams.set("type", nextType);
    setParams(nextParams, { replace: true });
  }

  function selectType(nextType: LabelType) {
    setPrintType(nextType);
    const nextParams = new URLSearchParams(params);
    nextParams.set("type", nextType);
    if (fileNo) nextParams.set("file", fileNo);
    setParams(nextParams, { replace: true });
  }

  useEffect(() => {
    if (!printRequested) return;
    const timer = window.setTimeout(() => { window.print(); setPrintRequested(false); }, 120);
    return () => window.clearTimeout(timer);
  }, [printRequested, printType]);

  useEffect(() => () => {
    if (scanFrameRef.current !== null) window.cancelAnimationFrame(scanFrameRef.current);
    streamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  function stopScanner() {
    if (scanFrameRef.current !== null) window.cancelAnimationFrame(scanFrameRef.current);
    scanFrameRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setScannerOpen(false);
  }

  async function startScanner() {
    setScannerError(""); setScanMessage("");
    const Detector = (window as Window & { BarcodeDetector?: BrowserBarcodeDetectorConstructor }).BarcodeDetector;
    if (!Detector) { setScannerError("Camera scanning is unavailable in this browser. Search for a file or use a connected barcode scanner in the file field below."); setScannerOpen(false); return; }
    if (!navigator.mediaDevices?.getUserMedia) { setScannerError("Camera access is unavailable here. Search for a file or use a connected barcode scanner in the file field below."); setScannerOpen(false); return; }
    try {
      const detector = new Detector({ formats: ["code_128", "qr_code", "ean_13", "ean_8"] });
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      streamRef.current = stream; setScannerOpen(true);
      const video = videoRef.current;
      if (!video) { stream.getTracks().forEach((track) => track.stop()); streamRef.current = null; setScannerOpen(false); setScannerError("The camera preview could not start. Search for a file or try the camera again."); return; }
      video.srcObject = stream; await video.play();
      let busy = false;
      const frame = async () => {
        if (!streamRef.current || !videoRef.current) return;
        if (!busy && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
          busy = true;
          try {
            const hits = await detector.detect(video);
            const scanned = hits.find((hit) => hit.rawValue.trim())?.rawValue.trim().toUpperCase();
            if (scanned) {
              const canonical = scanned.replace(/^OUT\s*[·-]\s*/i, "");
              const match = files.find((item) => item.fileNo.toUpperCase() === canonical || item.location.toUpperCase() === canonical);
              if (match) { const matchType = match.location.toUpperCase() === canonical ? "location" : "file"; selectFile(match.fileNo, matchType); setScanMessage(`Found ${match.studentName} · ${match.fileNo}`); stopScanner(); return; }
              setScannerError(`No file matches barcode “${scanned}”. Try another label or search below.`);
            }
          } catch { /* The camera can return empty frames while it focuses. */ }
          finally { busy = false; }
        }
        if (streamRef.current) scanFrameRef.current = window.requestAnimationFrame(() => void frame());
      };
      scanFrameRef.current = window.requestAnimationFrame(() => void frame());
    } catch (error) {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setScannerError(error instanceof Error && error.name === "NotAllowedError" ? "Camera permission was blocked. Allow camera access or search for the file below." : "Could not open the camera. Search or select a file below.");
      setScannerOpen(false);
    }
  }

  function print(type: LabelType) {
    if (!file || duplicateBarcode || (type === "location" && !file.location)) return;
    selectType(type);
    setPrintRequested(true);
  }

  async function copyStickerCode() {
    if (!labelBarcodeValue || duplicateBarcode) return;
    try {
      await navigator.clipboard.writeText(labelBarcodeValue);
      setCopyMessage("Sticker code copied");
      window.setTimeout(() => setCopyMessage(""), 1800);
    } catch { setCopyMessage("Clipboard access is unavailable in this browser"); }
  }

  const labelTitle = printType === "file" ? "Student file" : printType === "location" ? "Shelf position" : "File out-card";
  const outCardOverdue = printType === "outcard" && isPastDueDate(file?.dueDate);

  return <section className="registry-page barcode-page" aria-labelledby="page-title">
    <div className="registry-heading"><div><p className="barcode-kicker">UMMA REGISTRY · LABEL STUDIO</p><h1 id="page-title">Barcode centre</h1></div></div>
    <div className="barcode-workspace">
      <div className="registry-form barcode-controls">
        <section className="barcode-scanner" aria-label="Scan a file barcode"><div><strong>Find by barcode</strong><span>Scan a file ID or shelf position label.</span></div>{scannerOpen ? <button className="secondary-action" type="button" onClick={stopScanner}>Close scanner</button> : <button className="secondary-action" type="button" onClick={() => void startScanner()}>{scannerError ? "Try camera again" : "Open camera"}</button>}<video ref={videoRef} className="barcode-camera-preview" hidden={!scannerOpen || !streamRef.current} muted playsInline aria-label="Camera barcode scanner" />{scannerError && <p className={scannerOpen ? "inline-error" : "scanner-help"} role="status">{scannerError}</p>}{scanMessage && <p className="inline-success" role="status">{scanMessage}</p>}</section>
        <label>Find a file<input value={fileSearch} onChange={(event) => setFileSearch(event.target.value)} placeholder="Scan or search file ID, registration, or name" /></label><label>Choose student file<select value={fileNo} onChange={(event) => selectFile(event.target.value)}><option value="">Select a file</option>{files.filter((item) => !fileSearch || `${item.fileNo} ${item.admissionNo} ${item.studentName}`.toLowerCase().includes(fileSearch.toLowerCase())).map((item, index) => <option key={`${item.fileNo}-${index}`} value={item.fileNo}>{item.fileNo} · {item.admissionNo} · {item.studentName}</option>)}</select></label>
        {file && <div className={`barcode-lookup-summary ${file.fileStatus === "MISSING" ? "is-alert" : ""}`}><strong>{file.studentName}</strong><span>{file.fileNo} · Reg. {file.admissionNo}</span><span>{file.location || "Shelf position unassigned"} · {file.fileStatus}</span>{file.fileStatus === "OUT" && <b>Already issued to {file.borrower || "a borrower"} · due {file.dueDate || "date unavailable"}</b>}{file.fileStatus === "MISSING" && <b>Marked missing — do not issue or move.</b>}</div>}
        {duplicateBarcode && <p className="inline-error" role="alert">Duplicate {printType === "location" ? "position" : "file ID"} detected for {labelBarcodeValue}. Correct the duplicate before printing.</p>}
        {file && <>
          <div className="sticker-type-tabs" role="group" aria-label="Sticker type">
            <button type="button" aria-pressed={printType === "file"} onClick={() => selectType("file")}>File ID</button>
            <button type="button" aria-pressed={printType === "location"} disabled={!file.location} onClick={() => selectType("location")}>Position</button>
            <button type="button" aria-pressed={printType === "outcard"} disabled={file.fileStatus !== "OUT"} onClick={() => selectType("outcard")}>Out-card</button>
          </div>
          {!duplicateBarcode && <article className={`sticker-preview sticker-preview-${printType}`} aria-label={`${labelTitle} preview`}>
            <header className="sticker-brand"><img src={`${import.meta.env.BASE_URL}umma-mark.svg`} alt="" /><span><strong>UMMA UNIVERSITY</strong><small>REGISTRY DEPARTMENT</small></span><b className={outCardOverdue ? "is-overdue" : undefined}>{printType === "file" ? "FILE ID" : printType === "location" ? "SHELF POSITION" : outCardOverdue ? "OVERDUE" : "ON LOAN"}</b></header>
            <div className="sticker-preview-barcode"><svg ref={barcodeRef} role="img" aria-label={`Barcode ${labelBarcodeValue}`} /></div>
            <strong className="sticker-primary-code">{printType === "outcard" ? `OUT · ${barcodeValue}` : labelBarcodeValue}</strong>
            {printType === "file" ? <><span className="sticker-subtitle">Registration {file.admissionNo}</span><span className="sticker-meta">{groupLabel}</span><span className="sticker-caption">{file.studentName} · {file.location || "Unassigned"}</span></> : printType === "location" ? <><span className="sticker-meta">{readablePosition}</span><span className="sticker-caption">{groupLabel} · File {file.fileNo}</span></> : <><span className="sticker-subtitle">{file.studentName}</span><span className="sticker-meta">Registration {file.admissionNo} · Due {file.dueDate ?? "—"}</span></>}
          </article>}
          <div className="sticker-actions"><button className="primary-action" type="button" disabled={!demoEnabled || duplicateBarcode || (printType === "location" && !file.location)} onClick={() => print(printType)}>Print {labelTitle.toLowerCase()}</button><button className="secondary-action" type="button" disabled={!demoEnabled || duplicateBarcode} onClick={() => copyStickerCode()}>Copy code</button></div>
          <div className="barcode-quick-actions"><Link className="secondary-action" to={`/app/files?file=${encodeURIComponent(file.fileNo)}`}>Open file record</Link><Link className="secondary-action" to={file.fileStatus === "OUT" ? "/app/movements?status=OPEN#movement-register" : `/app/movements?file=${encodeURIComponent(file.fileNo)}#issue-file`}>{file.fileStatus === "OUT" ? "Record return" : "Issue file"}</Link></div>
          <p className="sticker-print-note">Compact label · 70 × 36 mm · Print at actual size / 100%</p>
          <p className="sticker-print-note">File ID stays permanent. The position sticker uses the file’s current cabinet, section, and position, so print a fresh one after moving the file.</p>
          {copyMessage && <p className="inline-success" role="status">{copyMessage}</p>}
        </>}
        {!file && <p className="empty-state">{demoEnabled ? "Select a file to prepare its sticker." : "No files available."}</p>}
      </div>
      {file && !duplicateBarcode && <div className={`print-sheet print-${printType}`} aria-hidden="true">
        <header className="print-brand"><img src={`${import.meta.env.BASE_URL}umma-mark.svg`} alt="" /><span><strong>UMMA UNIVERSITY</strong><small>REGISTRY DEPARTMENT</small></span><b className={outCardOverdue ? "is-overdue" : undefined}>{printType === "file" ? "FILE ID" : printType === "location" ? "SHELF POSITION" : outCardOverdue ? "OVERDUE" : "ON LOAN"}</b></header>
        <svg ref={printBarcodeRef} />
        <strong className="print-primary-code">{printType === "outcard" ? `OUT · ${barcodeValue}` : labelBarcodeValue}</strong>
        {printType === "file" ? <><span>REG {file.admissionNo} · {groupLabel}</span><small>{file.studentName} · {file.location || "POSITION UNASSIGNED"}</small></> : printType === "location" ? <><span>{readablePosition.toUpperCase()}</span><small>{groupLabel} · FILE {file.fileNo}</small></> : <><span>{file.studentName} · REG {file.admissionNo}</span><small>RETURN BY {file.dueDate ?? "—"}</small></>}
      </div>}
    </div>
  </section>;
}
