import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../../services/auth/useAuth";
import { useRegistryDemo } from "../shared/RegistryDemoContext";
import { listDigitalArchiveDocuments, openDigitalArchiveDocument, saveDigitalArchiveDocument, type DigitalArchiveDocument } from "./digitalArchiveStore";
import { DocumentScanDialog } from "./DocumentScanDialog";
import "../shared/RegistryPages.css";
import "./ArchivePage.css";

const maxPdfSize = 25 * 1024 * 1024;
function fileSize(size: number) {
  return size >= 1024 * 1024 ? `${(size / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(size / 1024))} KB`;
}

function dateLabel(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function makeSamplePdf(fileNo: string, volume: number, partCode: string) {
  const escapePdfText = (value: string) => value.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  const textLines = [
    "UMMA REGISTRY - DEMO SAMPLE",
    "Softcopy index preview",
    `Registered file: ${fileNo}`,
    `Physical folder: volume ${volume}, part ${partCode}`,
    "Fictional sample only. No student document is represented.",
  ];
  const commands = ["BT", "/F1 18 Tf", "72 750 Td", `(${escapePdfText(textLines[0])}) Tj`, "/F1 13 Tf", ...textLines.slice(1).flatMap((line) => ["0 -34 Td", `(${escapePdfText(line)}) Tj`]), "ET"].join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    `<< /Length ${new TextEncoder().encode(commands).byteLength} >>\nstream\n${commands}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (let index = 0; index < objects.length; index += 1) {
    offsets.push(new TextEncoder().encode(pdf).byteLength);
    pdf += `${index + 1} 0 obj\n${objects[index]}\nendobj\n`;
  }
  const xrefOffset = new TextEncoder().encode(pdf).byteLength;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.slice(1).map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return new File([pdf], "sample-softcopy-index-preview.pdf", { type: "application/pdf" });
}

export function ArchivePage() {
  const { permissions, user, isDemo } = useAuth();
  const { files, demoEnabled, updateScanStatus } = useRegistryDemo();
  const [searchParams] = useSearchParams();
  const requestedFileNo = searchParams.get("file") ?? "";
  const [documents, setDocuments] = useState<DigitalArchiveDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState<{ fileNo: string; text: string; error: boolean } | null>(null);
  const [uploadingFileNo, setUploadingFileNo] = useState("");
  const [scanTarget, setScanTarget] = useState<{ fileNo: string; partCode: string } | null>(null);
  const canManage = demoEnabled && permissions.includes("ARCHIVE_WRITE");

  useEffect(() => {
    let active = true;
    void listDigitalArchiveDocuments().then(async (items) => {
      if (!active) return;
      if (!canManage) { setDocuments(items); return; }
      const sampleFile = files.find((file) => file.fileNo === "BSIT/2026/65166" && file.studentName.startsWith("Sample Student") && file.parts.length > 0);
      const sampleExists = items.some((document) => document.fileName === "sample-softcopy-index-preview.pdf" && document.fileNo === sampleFile?.fileNo);
      const samplePart = sampleFile?.parts.find((part) => !items.some((document) => document.fileNo === sampleFile.fileNo && (document.volumeNumber ?? sampleFile.volume) === sampleFile.volume && document.partCode === part));
      if (!sampleFile || !samplePart || sampleExists) { setDocuments(items); return; }
      const sample: DigitalArchiveDocument = {
        id: crypto.randomUUID(),
        fileNo: sampleFile.fileNo,
        partCode: samplePart,
        fileName: "sample-softcopy-index-preview.pdf",
        mimeType: "application/pdf",
        sizeBytes: 0,
        uploadedAt: new Date().toISOString(),
        uploadedBy: "Demo sample",
        locationAtUpload: sampleFile.location || "",
        volumeNumber: sampleFile.volume,
        blob: makeSamplePdf(sampleFile.fileNo, sampleFile.volume, samplePart),
      };
      sample.sizeBytes = sample.blob.size;
      await saveDigitalArchiveDocument(sample);
      if (!active) return;
      setDocuments([sample, ...items]);
      setMessage({ fileNo: sample.fileNo, text: "Fictional sample PDF indexed to this registered file, volume, and physical part.", error: false });
      if (sampleFile.scanStatus === "NOT-SCANNED") updateScanStatus(sampleFile.fileNo, "SCANNED");
    }).catch((error: unknown) => {
      if (active) setLoadError(error instanceof Error ? error.message : "The local archive could not be opened.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [canManage, files, updateScanStatus]);

  const focusedFile = requestedFileNo ? files.find((file) => file.fileNo.trim().toUpperCase() === requestedFileNo.trim().toUpperCase()) : undefined;
  const filteredFiles = useMemo(() => files.filter((file) => requestedFileNo
    ? file.fileNo.trim().toUpperCase() === requestedFileNo.trim().toUpperCase()
    : `${file.fileNo} ${file.admissionNo} ${file.studentName} ${file.location} ${file.school} ${file.programme} ${file.fileStatus}`.toLowerCase().includes(search.trim().toLowerCase())), [files, search, requestedFileNo]);
  const missingPhysicalCount = files.filter((file) => file.fileStatus === "MISSING" || file.conditionStatus === "MISSING").length;
  const filesWithDigitalCopy = new Set(documents.map((document) => document.fileNo));
  const recoveredCount = files.filter((file) => (file.fileStatus === "MISSING" || file.conditionStatus === "MISSING") && filesWithDigitalCopy.has(file.fileNo)).length;

  async function saveCopy(fileNo: string, partCode: string, upload: File) {
    if (!canManage) return false;
    const registeredFile = files.find((file) => file.fileNo === fileNo);
    if (!registeredFile) {
      setMessage({ fileNo, text: "This PDF must be attached to a file already registered in the system.", error: true });
      return false;
    }
    if (!registeredFile.parts.includes(partCode)) {
      setMessage({ fileNo, text: "Choose a folder part that belongs to this registered physical file.", error: true });
      return false;
    }
    if (documents.some((document) => document.fileNo.trim().toUpperCase() === fileNo.trim().toUpperCase() && (document.volumeNumber ?? 1) === registeredFile.volume && document.partCode.trim().toUpperCase() === partCode.trim().toUpperCase())) {
      setMessage({ fileNo, text: `Volume ${registeredFile.volume}, part ${partCode} already has a PDF. Open the indexed copy to avoid adding a duplicate.`, error: true });
      return false;
    }
    if (upload.size < 5 || upload.size > maxPdfSize) {
      setMessage({ fileNo, text: "PDF scans must be smaller than 25 MB.", error: true });
      return false;
    }
    const signature = await upload.slice(0, 5).text().catch(() => "");
    const trailer = await upload.slice(Math.max(0, upload.size - 2048)).text().catch(() => "");
    if (!upload.name.toLowerCase().endsWith(".pdf") || signature !== "%PDF-" || !trailer.includes("%%EOF")) {
      setMessage({ fileNo, text: "Choose a readable PDF. The file must contain a PDF header and end marker.", error: true });
      return false;
    }
    const record: DigitalArchiveDocument = {
      id: crypto.randomUUID(),
      fileNo,
      partCode,
      fileName: upload.name,
      mimeType: "application/pdf",
      sizeBytes: upload.size,
      uploadedAt: new Date().toISOString(),
      uploadedBy: user?.email ?? "Registry demo user",
      locationAtUpload: registeredFile.location || "",
      volumeNumber: registeredFile.volume,
      blob: upload,
    };
    setUploadingFileNo(fileNo);
    setMessage(null);
    try {
      await saveDigitalArchiveDocument(record);
      setDocuments((current) => [record, ...current]);
      const scanStatusSaved = registeredFile.scanStatus !== "NOT-SCANNED" || updateScanStatus(fileNo, "SCANNED");
      setMessage({ fileNo, text: scanStatusSaved ? "PDF linked to the registered file and its current physical record." : "PDF saved, but its scan status could not be updated. Refresh and check browser storage.", error: !scanStatusSaved });
      return true;
    } catch (error) {
      setMessage({ fileNo, text: error instanceof Error ? error.message : "The PDF could not be saved. Check browser storage and try again.", error: true });
      return false;
    } finally {
      setUploadingFileNo("");
    }
  }

  async function uploadCopy(event: FormEvent<HTMLFormElement>, fileNo: string) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const upload = data.get("document");
    if (!(upload instanceof File)) {
      setMessage({ fileNo, text: "Choose a PDF scan first.", error: true });
      return;
    }
    const partCode = String(data.get("partCode") ?? "");
    if (await saveCopy(fileNo, partCode, upload)) form.reset();
  }

  function openCopy(document: DigitalArchiveDocument, download: boolean) {
    openDigitalArchiveDocument(document, download);
  }

  return <section className="registry-page archive-page" aria-labelledby="page-title">
    <div className="registry-heading archive-heading"><div><p className="archive-kicker">REGISTRY · DIGITAL RECORDS</p><h1 id="page-title">{focusedFile ? `${focusedFile.studentName} · softcopy` : "Softcopy archive"}</h1><p className="registry-subtitle">{focusedFile ? `PDF copies linked to file ${focusedFile.fileNo}, volume ${focusedFile.volume}, and its recorded physical folder parts.` : "Find an indexed PDF when a physical folder is missing, out, or hard to retrieve."}</p></div></div>
    <aside className="archive-demo-notice" role="note"><strong>Local demo archive</strong><span>PDFs are stored in this browser only and do not sync to other devices. Use sample documents only. Do not upload real student records here.</span></aside>
    {requestedFileNo ? focusedFile ? <div className="archive-focus-banner"><span>Showing this student file only</span><strong>{focusedFile.fileNo}</strong><span>{focusedFile.admissionNo} · {focusedFile.location || "Shelf position unassigned"}</span><Link to="/app/archive">View all softcopies</Link></div> : <p className="archive-error" role="alert">File {requestedFileNo} is not available in the current Registry records. <Link to="/app/archive">Return to the full archive</Link>.</p> : <><div className="archive-summary" aria-label="Digital archive summary"><article><span>Indexed PDFs</span><strong>{documents.length}</strong></article><article><span>Physical files marked missing</span><strong>{missingPhysicalCount}</strong></article><article><span>Missing files with a PDF copy</span><strong>{recoveredCount}</strong></article></div><label className="registry-search archive-search">Search file records<input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="File number, registration, student, or shelf position" /></label></>}
    {loadError && <p className="archive-error" role="alert">{loadError}</p>}
    {loading ? <p className="empty-state">Opening the local archive…</p> : filteredFiles.length ? <div className="archive-record-list">
      {filteredFiles.map((file) => {
        const fileDocuments = documents.filter((document) => document.fileNo === file.fileNo);
        const physicalMissing = file.fileStatus === "MISSING" || file.conditionStatus === "MISSING";
        const recordMessage = message?.fileNo === file.fileNo ? message : null;
        return <article className={`archive-record${physicalMissing ? " archive-record-missing" : ""}`} key={file.fileNo}>
          <header className="archive-record-header"><div><span className={`archive-physical-status${physicalMissing ? " is-missing" : ""}`}>{physicalMissing ? "Physical file missing" : file.fileStatus === "OUT" ? "Physical file on loan" : "Physical file recorded"}</span><h2>{file.fileNo}</h2><p>{file.studentName} <span aria-hidden="true">·</span> {file.admissionNo}</p></div>{permissions.includes("FILES_READ") && <Link className="archive-physical-link" to={`/app/files?file=${encodeURIComponent(file.fileNo)}`}>Open file record <span aria-hidden="true">→</span></Link>}</header>
          <div className="archive-location-line"><span>Current shelf position</span><strong>{file.location || "Position unassigned"}</strong><Link to={`/app/locations?file=${encodeURIComponent(file.fileNo)}`}>Check physical locations</Link></div>
          <div className="archive-verification-row"><span>File scan review</span><strong className={`archive-scan-status archive-scan-${file.scanStatus.toLowerCase().replace(/[^a-z]+/g, "-")}`}>{file.scanStatus}</strong>{canManage && file.scanStatus === "SCANNED" && <button className="table-button" type="button" disabled={!fileDocuments.length} title={!fileDocuments.length ? "Attach a PDF before marking this file reviewed." : undefined} onClick={() => { const saved = updateScanStatus(file.fileNo, "VERIFIED"); setMessage({ fileNo: file.fileNo, text: saved ? "PDF review status saved." : "Could not save the review status. Check browser storage and try again.", error: !saved }); }}>Mark reviewed</button>}{file.scanStatus === "VERIFIED" && <span className="archive-verified-note">PDF reviewed</span>}</div>
          <details className="archive-document-details" open={requestedFileNo === file.fileNo || message?.fileNo === file.fileNo}>
            <summary><span>{fileDocuments.length ? `${fileDocuments.length} digital PDF${fileDocuments.length === 1 ? "" : "s"} indexed` : "No digital copy indexed"}</span><b>{fileDocuments.length ? "Open archive records" : "Add a PDF copy"}</b></summary>
            {fileDocuments.length ? <ul className="archive-document-list">{fileDocuments.map((document) => <li key={document.id}><div className="archive-document-info"><span className="archive-part-tag">Vol. {document.volumeNumber ?? file.volume} · Part {document.partCode}</span><strong title={document.fileName}>{document.fileName}</strong><small>{fileSize(document.sizeBytes)} · Added {dateLabel(document.uploadedAt)} · shelf at upload: {document.locationAtUpload || "not assigned"} · current shelf: {file.location || "not assigned"}</small></div><div className="archive-document-actions"><button className="secondary-action" type="button" onClick={() => openCopy(document, false)}>Open PDF</button><button className="secondary-action" type="button" onClick={() => openCopy(document, true)}>Download</button></div></li>)}</ul> : <p className="archive-no-copy">{physicalMissing ? "No scan is available yet. Ask an authorised Registry officer to add a verified copy." : "No softcopy is linked to this registered file yet."}</p>}
            {canManage && <form className="archive-upload-form" onSubmit={(event) => void uploadCopy(event, file.fileNo)}><label>Physical folder part<select name="partCode" defaultValue={file.parts[0]}>{file.parts.map((part) => <option key={part} value={part}>Part {part}</option>)}</select></label><label>Existing PDF<input name="document" type="file" accept=".pdf,application/pdf" required /></label><button className="secondary-action archive-camera-button" type="button" disabled={uploadingFileNo === file.fileNo} onClick={(event) => { const form = event.currentTarget.form; if (form) setScanTarget({ fileNo: file.fileNo, partCode: String(new FormData(form).get("partCode") ?? file.parts[0]) }); }}>Scan pages</button><button className="primary-action" type="submit" disabled={uploadingFileNo === file.fileNo}>{uploadingFileNo === file.fileNo ? "Adding PDF…" : "Attach to file"}</button><small className="archive-attach-note">PDF attaches to {file.fileNo}, volume {file.volume}, at {file.location || "its current unassigned location"}.</small></form>}
            {recordMessage && <p className={recordMessage.error ? "archive-error" : "archive-success"} role="status">{recordMessage.text}</p>}
          </details>
        </article>;
      })}
    </div> : <p className="empty-state">{demoEnabled ? "No file records match this search." : isDemo ? "Your account does not have permission to view file records." : "The shared file-record service is not connected in this starter project yet."}</p>}
    {demoEnabled && <p className="archive-footnote">A local demo copy is a convenience preview, not an official Registry record. Production softcopies need approved private shared storage, staff access policies, audit history, backup, and retention rules before real records are uploaded.</p>}
    {scanTarget && <DocumentScanDialog key={`${scanTarget.fileNo}-${scanTarget.partCode}`} fileNo={scanTarget.fileNo} partCode={scanTarget.partCode} saveError={message?.fileNo === scanTarget.fileNo && message.error ? message.text : ""} onClose={() => setScanTarget(null)} onSave={(pdf) => saveCopy(scanTarget.fileNo, scanTarget.partCode, pdf)} />}
  </section>;
}
