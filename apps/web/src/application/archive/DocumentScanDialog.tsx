import { useEffect, useRef, useState } from "react";

type CapturedPage = { blob: Blob; previewUrl: string; width: number; height: number };
type Props = { fileNo: string; partCode: string; saveError?: string; onClose: () => void; onSave: (pdf: File) => Promise<boolean> };
const maxPages = 30;
const maxPdfSize = 25 * 1024 * 1024;
const encoder = new TextEncoder();

function joinBytes(parts: Uint8Array[]) {
  const result = new Uint8Array(parts.reduce((total, part) => total + part.byteLength, 0));
  let offset = 0;
  for (const part of parts) { result.set(part, offset); offset += part.byteLength; }
  return result;
}

async function makePdf(pages: CapturedPage[]) {
  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const objects: Uint8Array[] = [];
  objects.push(encoder.encode("<< /Type /Catalog /Pages 2 0 R >>"));
  const pageRefs = pages.map((_, index) => `${3 + index * 3} 0 R`).join(" ");
  objects.push(encoder.encode(`<< /Type /Pages /Kids [${pageRefs}] /Count ${pages.length} >>`));

  for (let index = 0; index < pages.length; index += 1) {
    const page = pages[index];
    const pageId = 3 + index * 3;
    const contentId = pageId + 1;
    const imageId = pageId + 2;
    const scale = Math.min(pageWidth / page.width, pageHeight / page.height);
    const drawWidth = page.width * scale;
    const drawHeight = page.height * scale;
    const left = (pageWidth - drawWidth) / 2;
    const bottom = (pageHeight - drawHeight) / 2;
    const content = encoder.encode(`q ${drawWidth.toFixed(2)} 0 0 ${drawHeight.toFixed(2)} ${left.toFixed(2)} ${bottom.toFixed(2)} cm /Scan Do Q`);
    const imageBytes = new Uint8Array(await page.blob.arrayBuffer());
    objects.push(encoder.encode(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /XObject << /Scan ${imageId} 0 R >> >> /Contents ${contentId} 0 R >>`));
    objects.push(joinBytes([encoder.encode(`<< /Length ${content.byteLength} >>\nstream\n`), content, encoder.encode("\nendstream")]));
    objects.push(joinBytes([encoder.encode(`<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${imageBytes.byteLength} >>\nstream\n`), imageBytes, encoder.encode("\nendstream")]));
  }

  const pdfParts: Uint8Array[] = [encoder.encode("%PDF-1.4\n")];
  const offsets = [0];
  let byteLength = pdfParts[0].byteLength;
  for (let index = 0; index < objects.length; index += 1) {
    offsets.push(byteLength);
    const objectBytes = joinBytes([encoder.encode(`${index + 1} 0 obj\n`), objects[index], encoder.encode("\nendobj\n")]);
    pdfParts.push(objectBytes);
    byteLength += objectBytes.byteLength;
  }
  const xrefOffset = byteLength;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let id = 1; id < offsets.length; id += 1) xref += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
  xref += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  pdfParts.push(encoder.encode(xref));
  return new Blob(pdfParts.map((part) => part.buffer as ArrayBuffer), { type: "application/pdf" });
}

export function DocumentScanDialog({ fileNo, partCode, saveError, onClose, onSave }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const previewUrlsRef = useRef<string[]>([]);
  const [pages, setPages] = useState<CapturedPage[]>([]);
  const [cameraError, setCameraError] = useState("");
  const [cameraReady, setCameraReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [working, setWorking] = useState(false);

  useEffect(() => {
    let active = true;
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("Camera capture is unavailable in this browser or connection. Close this window and choose a PDF from your device.");
      return () => { active = false; };
    }
    void navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false }).then(async (stream) => {
      if (!active) { stream.getTracks().forEach((track) => track.stop()); return; }
      streamRef.current = stream;
      if (!videoRef.current) return;
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      if (active) setCameraReady(true);
    }).catch((error: unknown) => {
      if (!active) return;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setCameraError(error instanceof Error && error.name === "NotAllowedError" ? "Camera permission was blocked. Allow camera access, or close this window and choose a PDF from your device." : "The camera could not start. You can still add a PDF from your device.");
    });
    return () => {
      active = false;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      previewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      previewUrlsRef.current = [];
    };
  }, []);

  async function capturePage() {
    const video = videoRef.current;
    if (!video || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || pages.length >= maxPages) return;
    setWorking(true);
    try {
      const scale = Math.min(1, 2000 / Math.max(video.videoWidth, video.videoHeight));
      const canvas = window.document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
      canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Could not prepare this scan page.");
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error("Could not capture this page.")), "image/jpeg", 0.82));
      const previewUrl = URL.createObjectURL(blob);
      previewUrlsRef.current.push(previewUrl);
      setPages((current) => [...current, { blob, width: canvas.width, height: canvas.height, previewUrl }]);
      setCameraError("");
    } catch (error) {
      setCameraError(error instanceof Error ? error.message : "Could not capture this page.");
    } finally {
      setWorking(false);
    }
  }

  function removeLastPage() {
    setPages((current) => {
      const removed = current[current.length - 1];
      if (removed) {
        URL.revokeObjectURL(removed.previewUrl);
        previewUrlsRef.current = previewUrlsRef.current.filter((url) => url !== removed.previewUrl);
      }
      return current.slice(0, -1);
    });
  }

  async function saveScan() {
    if (!pages.length || saving) return;
    setSaving(true);
    setCameraError("");
    try {
      const blob = await makePdf(pages);
      if (blob.size > maxPdfSize) throw new Error("This scan is larger than 25 MB. Remove some pages or capture them again at a lower resolution.");
      const safeFileNo = fileNo.replace(/[^a-z0-9-]+/gi, "-").replace(/^-|-$/g, "");
      const pdf = new File([blob], `${safeFileNo}-part-${partCode.toLowerCase()}-scan.pdf`, { type: "application/pdf" });
      if (await onSave(pdf)) onClose();
    } catch (error) {
      setCameraError(error instanceof Error ? error.message : "Could not prepare the scanned PDF.");
    } finally {
      setSaving(false);
    }
  }

  function closeDialog() {
    if (saving) return;
    if (pages.length && !window.confirm(`Discard the ${pages.length} captured page${pages.length === 1 ? "" : "s"}?`)) return;
    onClose();
  }

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeDialog();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pages.length, saving, onClose]);

  return <div className="archive-scan-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeDialog(); }}><section className="archive-scan-dialog" role="dialog" aria-modal="true" aria-labelledby="archive-scan-title">
    <header><div><p className="archive-kicker">DIGITAL COPY · {fileNo}</p><h2 id="archive-scan-title">Scan folder part {partCode}</h2><p>Capture the pages in order. They’ll be saved as one PDF linked to this Registry file.</p></div><button className="secondary-action" type="button" disabled={saving} onClick={closeDialog}>Close</button></header>
    {cameraError && <p className="archive-error" role="status">{cameraError}</p>}
    {saveError && <p className="archive-error" role="alert">{saveError}</p>}
    <div className="archive-scan-camera"><video ref={videoRef} muted playsInline aria-label="Live camera view of the page to scan" />{!cameraReady && !cameraError && <span>Starting camera…</span>}{cameraError && <p>Camera preview is unavailable. You can close this window and attach an existing PDF.</p>}</div>
    <div className="archive-scan-actions"><span>{pages.length} of {maxPages} pages captured</span><div><button className="secondary-action" type="button" disabled={!pages.length || working} onClick={removeLastPage}>Remove last page</button><button className="primary-action" type="button" disabled={!cameraReady || working || pages.length >= maxPages} onClick={() => void capturePage()}>{working ? "Capturing…" : "Capture page"}</button></div></div>
    {pages.length > 0 && <ol className="archive-scan-pages" aria-label="Captured scan pages">{pages.map((page, index) => <li key={page.previewUrl}><img src={page.previewUrl} alt={`Captured page ${index + 1}`} /><span>Page {index + 1}</span></li>)}</ol>}
    <footer><span>PDF scans are limited to 25 MB and stay in this browser’s demo archive.</span><button className="primary-action" type="button" disabled={!pages.length || saving || working} onClick={() => void saveScan()}>{saving ? "Preparing PDF…" : `Save ${pages.length} page${pages.length === 1 ? "" : "s"} as PDF`}</button></footer>
  </section></div>;
}
