import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useAuth } from "../../services/auth/useAuth";
import { LOCAL_DEMO_ENABLED } from "../../services/auth/demo";
import { QUALIFICATION_LEVELS, normalizeQualification as normalizeCatalogQualification, resolveProgramme, type QualificationLevel } from "./academicCatalog";
import { readImportSnapshot, saveImportSnapshot } from "./importBatchStore";
import { formatPhysicalLocation, isCanonicalPhysicalLocation, normalizePhysicalLocation, parsePhysicalLocation } from "./physicalLocation";

export type AcademicStatus = "CURRENT" | "DEFERRED" | "WITHDRAWN" | "DISCONTINUED" | "GRADUATED";
export type FileCondition = "GOOD" | "INCOMPLETE" | "DAMAGED" | "MISSING";
export type { QualificationLevel } from "./academicCatalog";
export type DisciplinaryEvent = { eventId: string; action: "SUSPENDED" | "EXPELLED"; effectiveMonth: string; startSemester?: "JAN-APR" | "MAY-AUG" | "SEP-DEC"; suspensionSemesters?: number; recordedAt: string; recordedBy: string };
export type StudentRegistration = { registrationNo: string; programme: string; school: string; level: QualificationLevel; intake: string; year: string; academicStatus: AcademicStatus; startMonth: string; endMonth?: string; crossReferenceRegistrationNo?: string; };
export type DemoFile = {
  fileNo: string;
  admissionNo: string;
  studentId?: string;
  studentName: string;
  programme: string;
  level?: QualificationLevel;
  school: string;
  intake: string;
  fileStatus: "ACTIVE" | "OUT" | "INCOMPLETE" | "MISSING" | "CLOSED" | "RECONSTRUCTED" | "TRANSFERRED";
  conditionStatus?: FileCondition;
  conditionNote?: string;
  conditionCheckedAt?: string;
  conditionCheckedBy?: string;
  conditionHistory?: { status: FileCondition; note: string; changedAt: string; changedBy: string }[];
  studentStatus: AcademicStatus;
  statusHistory?: { status: DemoFile["studentStatus"]; effectiveMonth: string; suspensionSemesters?: number; recordedAt: string; recordedBy: string }[];
  registrationHistory?: StudentRegistration[];
  disciplinaryHistory?: DisciplinaryEvent[];
  locationHistory?: { oldLocation: string; newLocation: string; changedAt: string; reason: string }[];
  scanStatus: "NOT-SCANNED" | "SCANNED" | "VERIFIED";
  completeness: "COMPLETE" | "INCOMPLETE";
  location: string;
  volume: number;
  parts: string[];
  borrower?: string;
  office?: string;
  dueDate?: string;
  movementId?: string;
  preIssueStatus?: "ACTIVE" | "INCOMPLETE";
};
export type DemoMovement = {
  movementId: string; fileNo: string; borrower: string; office: string; formNo: string;
  issueCondition?: FileCondition; returnCondition?: FileCondition; returnConditionNote?: string;
  borrowerEmail?: string;
  dateOut: string; dateDue: string; dateIn?: string;
  borrowerSignature?: string; issuerName?: string; issuerSignature?: string;
  collectedByName?: string; collectionSignature?: string; collectionSignedAt?: string;
  returnerName?: string; returnerSignature?: string; receiverName?: string; receiverSignature?: string;
  returnerRole?: "BORROWER" | "AUTHORIZED_DELEGATE";
  borrowerSignedAt?: string; issuerSignedAt?: string; returnerSignedAt?: string; receiverSignedAt?: string;
  reminderHistory?: { channel: "EMAIL"; sentAt: string; sentBy: string }[];
  returnToken?: string;
};
export type DemoFileRequest = {
  requestId: string; requesterName: string; requesterEmail: string; requesterPhone?: string; requesterWhatsAppOptIn?: boolean; fileNo: string; purpose: string;
  authorizedCollectorName?: string; authorizedCollectorEmail?: string;
  neededBy: string; requestedAt: string; status: "NEW" | "IN_REVIEW" | "APPROVED" | "AUTHORIZED" | "FULFILLED" | "DECLINED"; staffNote?: string; reservationExpiresAt?: string;
  signingToken?: string; linkExpiresAt?: string; linkRevokedAt?: string; linkRevokedBy?: string; signingStartedAt?: string; signingExpiresAt?: string; signingConsumedAt?: string; linkDelivery?: { channel: "EMAIL" | "WHATSAPP"; sentAt: string; sentBy: string }; accessCode?: string; borrowerSignature?: string; borrowerSignedAt?: string; borrowerSignerName?: string;
};
export type PublicSigningDetails = Pick<DemoFileRequest, "requestId" | "requesterName" | "fileNo" | "purpose" | "neededBy" | "status" | "authorizedCollectorName" | "signingExpiresAt">;
export type PublicRequestStatus = Pick<DemoFileRequest, "requestId" | "fileNo" | "status" | "requestedAt" | "neededBy" | "reservationExpiresAt">;

export type NewDemoFile = Pick<DemoFile, "admissionNo" | "studentName" | "programme" | "school" | "intake" | "location"> & { fileNo?: string; studentId?: string; level: QualificationLevel; year?: string; studentStatus?: AcademicStatus; disciplinaryHistory?: DisciplinaryEvent[]; registrationHistory?: StudentRegistration[] };
export type DemoCabinet = { code: string; createdAt: string };
export type ImportBatchSummary = { id: string; importedAt: string; importedBy: string; created: number; updated: number; placed: number; status: "COMPLETED" | "ROLLED_BACK"; rollbackAvailable: boolean; historyError?: string };
export type DemoRegistryBackup = { product: "UMMA Registry"; formatVersion: 1; createdAt: string; files: DemoFile[]; movements: DemoMovement[]; requests: DemoFileRequest[]; cabinets: DemoCabinet[]; importBatches: ImportBatchSummary[]; folderColours: Record<string, string> };
type RegistryDemoValue = {
  files: DemoFile[];
  movements: DemoMovement[];
  requests: DemoFileRequest[];
  cabinets: DemoCabinet[];
  demoEnabled: boolean;
  importBatches: ImportBatchSummary[];
  createDemoBackup: () => DemoRegistryBackup | null;
  restoreDemoBackup: (backup: unknown) => string | null;
  addFiles: (files: NewDemoFile[]) => { created: number; updated: number; error: string | null };
  importFilesBatch: (files: NewDemoFile[], actor: string) => Promise<{ created: number; updated: number; placed: number; error: string | null; batchId?: string; historyError?: string }>;
  rollbackImportBatch: (id: string) => Promise<string | null>;
  addCabinet: () => string | null;
  assignFileLocation: (fileNo: string, cabinetCode?: string, sectionNumber?: number, moveReason?: string) => string | null;
  restoreFileLocations: (locations: { fileNo: string; location: string }[]) => string | null;
  assignUnlocatedFiles: () => { assigned: number; error: string | null };
  issueFile: (fileNo: string, borrower: string, office: string, formNo: string, dueDate: string, borrowerSignature: string, issuerName: string, issuerSignature: string, returnToken: string, requestId?: string, collection?: { delegateName: string; delegateSignature: string }, borrowerEmail?: string, conditionAcknowledged?: boolean) => string | null;
  returnFile: (movementId: string, returnerName: string, returnerSignature: string, receiverName: string, receiverSignature: string, returnerRole?: "BORROWER" | "AUTHORIZED_DELEGATE", condition?: { status: FileCondition; note: string }) => string | null;
  recordMovementReminder: (movementId: string, sentBy: string) => string | null;
  getPublicReturnMovement: (token: string) => Pick<DemoMovement, "movementId" | "fileNo" | "borrower" | "dateDue" | "returnerName" | "returnerSignature"> | null;
  signPublicReturn: (token: string, returnerName: string, returnerSignature: string, returnerRole?: "BORROWER" | "AUTHORIZED_DELEGATE") => string | null;
  addFileRequest: (request: Omit<DemoFileRequest, "requestId" | "requestedAt" | "status" | "accessCode">) => { requestId: string } | string;
  updateFileRequest: (requestId: string, status: DemoFileRequest["status"], staffNote: string) => string | null;
  approveFileRequest: (requestId: string, staffNote: string) => string | null;
  renewRequestSigningLink: (requestId: string) => string | null;
  revokeRequestSigningLink: (requestId: string, revokedBy: string) => string | null;
  markRequestSigningLinkSent: (requestId: string, channel: "EMAIL" | "WHATSAPP", sentBy: string) => string | null;
  beginPublicRequestSigning: (token: string) => { request: PublicSigningDetails } | { error: string };
  lookupPublicRequestStatus: (requestId: string, requesterEmail: string) => PublicRequestStatus | null;
  signPublicRequestByToken: (token: string, signerName: string, signature: string) => string | null;
  updateStudentStatus: (fileNo: string, status: DemoFile["studentStatus"], effectiveMonth: string, recordedBy: string) => void;
  addDisciplinaryEvent: (fileNo: string, event: Omit<DisciplinaryEvent, "eventId" | "recordedAt" | "recordedBy">, recordedBy: string) => void;
  updateScanStatus: (fileNo: string, status: DemoFile["scanStatus"]) => boolean;
  updateParts: (fileNo: string, parts: string[]) => string | null;
  updateFileCondition: (fileNo: string, status: FileCondition, note: string, checkedBy: string) => string | null;
};

const STORAGE_KEY = "umma-registry-demo-files-v1";
const FILE_SEQUENCE_KEY = "umma-registry-demo-file-sequence-v1";
const CABINETS_KEY = "umma-registry-demo-cabinets-v1";
const MOVEMENTS_KEY = "umma-registry-demo-movements-v1";
const REQUESTS_KEY = "umma-registry-file-requests-v1";
const IMPORT_BATCHES_KEY = "umma-registry-import-batches-v1";
function readImportBatches(): ImportBatchSummary[] { try { const data = localStorage.getItem(IMPORT_BATCHES_KEY); return data ? JSON.parse(data) as ImportBatchSummary[] : []; } catch { return []; } }
const seedFiles: DemoFile[] = [
  { fileNo: "BSIT/2026/65166", admissionNo: "65166", studentName: "Sample Student 01", programme: "BSIT", level: "Bachelor", school: "SBIT", intake: "SEP-DEC26", fileStatus: "ACTIVE", studentStatus: "CURRENT", scanStatus: "VERIFIED", completeness: "COMPLETE", location: "A-SBIT-C01-S3-P17", volume: 1, parts: ["A", "B", "C", "D", "E", "F"] },
  { fileNo: "BSIT/2026/65177", admissionNo: "65177", studentName: "Sample Student 02", programme: "BSIT", level: "Bachelor", school: "SBIT", intake: "SEP-DEC26", fileStatus: "OUT", preIssueStatus: "ACTIVE", studentStatus: "CURRENT", scanStatus: "SCANNED", completeness: "INCOMPLETE", location: "A-SBIT-C01-S3-P18", volume: 1, parts: ["A", "B", "C", "D"], borrower: "Demo Borrower", office: "Registry", dueDate: "2026-12-10" },
  { fileNo: "MBA/2025/45021", admissionNo: "45021", studentName: "Sample Student 03", programme: "MBA", level: "Masters", school: "SBIT", intake: "JAN-APR25", fileStatus: "INCOMPLETE", studentStatus: "CURRENT", scanStatus: "NOT-SCANNED", completeness: "INCOMPLETE", location: "A-SBIT-C01-S2-P09", volume: 1, parts: ["A", "B", "C"] },
  { fileNo: "DICT/2024/30814", admissionNo: "30814", studentName: "Sample Student 04", programme: "DICT", level: "Diploma", school: "SBIT", intake: "MAY-AUG24", fileStatus: "ACTIVE", studentStatus: "GRADUATED", statusHistory: [{ status: "GRADUATED", effectiveMonth: "2024-12", recordedAt: "2024-12-18T10:30:00.000Z", recordedBy: "Demo sample" }], scanStatus: "VERIFIED", completeness: "COMPLETE", location: "A-SBIT-C02-S1-P04", volume: 2, parts: ["A", "B", "C", "D", "E", "F"] },
  { fileNo: "BED/2026/70932", admissionNo: "70932", studentName: "Sample Student 05", programme: "BED", level: "Bachelor", school: "SESS", intake: "SEP-DEC26", fileStatus: "MISSING", studentStatus: "CURRENT", scanStatus: "NOT-SCANNED", completeness: "INCOMPLETE", location: "", volume: 1, parts: ["A", "B"] },
  { fileNo: "BSIT/2023/00871", admissionNo: "00871", studentName: "Sample Student 06", programme: "BSIT", level: "Bachelor", school: "SBIT", intake: "JAN-APR23", fileStatus: "ACTIVE", studentStatus: "CURRENT", statusHistory: [], disciplinaryHistory: [{ eventId: "DISC-DEMO-1", action: "SUSPENDED", effectiveMonth: "2026-09", startSemester: "SEP-DEC", suspensionSemesters: 2, recordedAt: "2026-09-03T09:15:00.000Z", recordedBy: "Demo sample" }], scanStatus: "SCANNED", completeness: "COMPLETE", location: "A-SBIT-C02-S1-P08", volume: 1, parts: ["A", "B", "C", "D", "E", "F"] },
  { fileNo: "LLB/2021/00221", admissionNo: "00221", studentName: "Sample Student 07", programme: "LLB", level: "Bachelor", school: "SLS", intake: "MAY-AUG21", fileStatus: "CLOSED", studentStatus: "DISCONTINUED", statusHistory: [], disciplinaryHistory: [{ eventId: "DISC-DEMO-2", action: "EXPELLED", effectiveMonth: "2025-11", recordedAt: "2025-11-12T08:45:00.000Z", recordedBy: "Demo sample" }], scanStatus: "VERIFIED", completeness: "COMPLETE", location: "A-SLS-C01-S1-P03", volume: 1, parts: ["A", "B", "C", "D", "E", "F"] },
  { fileNo: "BNS/2022/04412", admissionNo: "04412", studentName: "Sample Student 08", programme: "BNS", level: "Bachelor", school: "SONAM", intake: "SEP-DEC22", fileStatus: "CLOSED", studentStatus: "GRADUATED", statusHistory: [{ status: "GRADUATED", effectiveMonth: "2025-06", recordedAt: "2025-06-30T14:00:00.000Z", recordedBy: "Demo sample" }], scanStatus: "VERIFIED", completeness: "COMPLETE", location: "A-SONAM-C01-S1-P06", volume: 1, parts: ["A", "B", "C", "D", "E", "F"] },
];
const seedMovements: DemoMovement[] = [{ movementId: "MV-2026-00041", fileNo: "BSIT/2026/65177", borrower: "Demo Borrower", office: "Registry", formNo: "F4", dateOut: "2026-12-03", dateDue: "2026-12-10" }];

const qualificationLevels: QualificationLevel[] = QUALIFICATION_LEVELS;
function normalizeQualification(level?: string): QualificationLevel {
  return (level ? normalizeCatalogQualification(level) : null) ?? "Bachelor";
}

type LegacyStudentStatus = AcademicStatus | "PAST" | "SUSPENDED" | "EXPELLED";
type LegacyFile = Omit<DemoFile, "studentStatus" | "statusHistory"> & { studentStatus: LegacyStudentStatus; statusHistory?: { status: LegacyStudentStatus; effectiveMonth: string; suspensionSemesters?: number; recordedAt: string; recordedBy: string }[] };

function normalizeLocation(location: string) {
  return normalizePhysicalLocation(location);
}

function normalizeFile(file: LegacyFile): DemoFile {
  const legacyStatus = file.studentStatus;
  const academicStatus: AcademicStatus = legacyStatus === "PAST" ? "DISCONTINUED" : legacyStatus === "EXPELLED" ? "DISCONTINUED" : legacyStatus === "SUSPENDED" ? "CURRENT" : legacyStatus;
  const oldHistory = file.statusHistory ?? [];
  const convertedDiscipline = oldHistory.filter((entry) => entry.status === "SUSPENDED" || entry.status === "EXPELLED").map((entry, index): DisciplinaryEvent => ({
    eventId: `LEGACY-${file.fileNo}-${index}`, action: entry.status as "SUSPENDED" | "EXPELLED", effectiveMonth: entry.effectiveMonth,
    ...(entry.status === "SUSPENDED" ? { suspensionSemesters: entry.suspensionSemesters } : {}), recordedAt: entry.recordedAt, recordedBy: entry.recordedBy,
  }));
  const year = file.fileNo.match(/\/(\d{4})\//)?.[1] ?? String(new Date().getFullYear());
  const intakeTerm = file.intake.match(/^(JAN-APR|MAY-AUG|SEP-DEC)/)?.[1] ?? "JAN-APR";
  const initialRegistration: StudentRegistration = { registrationNo: file.admissionNo, programme: file.programme, school: file.school, level: normalizeQualification(file.level), intake: file.intake, year, academicStatus, startMonth: `${year}-${intakeTerm === "JAN-APR" ? "01" : intakeTerm === "MAY-AUG" ? "05" : "09"}` };
  return {
    ...file,
    conditionStatus: file.conditionStatus ?? (file.fileStatus === "MISSING" ? "MISSING" : file.fileStatus === "INCOMPLETE" || (file.parts?.length ?? 0) < 6 ? "INCOMPLETE" : "GOOD"),
    fileNo: file.fileNo.trim().toUpperCase(),
    admissionNo: file.admissionNo.trim().toUpperCase(),
    programme: file.programme.trim().toUpperCase(),
    studentId: file.studentId?.toUpperCase() ?? `LEGACY-${file.fileNo.trim().toUpperCase()}`,
    location: normalizeLocation(file.location),
    studentStatus: academicStatus,
    level: normalizeQualification(file.level),
    statusHistory: oldHistory.filter((entry) => !["PAST", "SUSPENDED", "EXPELLED"].includes(entry.status)) as DemoFile["statusHistory"],
    registrationHistory: file.registrationHistory?.length ? file.registrationHistory.map((entry) => ({ ...entry, level: normalizeQualification(entry.level) })) : [initialRegistration],
    disciplinaryHistory: [...(file.disciplinaryHistory ?? []), ...convertedDiscipline].filter((event, index, all) => all.findIndex((candidate) => candidate.eventId === event.eventId) === index),
  };
}

function readStoredFiles(): DemoFile[] {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    const records = stored ? JSON.parse(stored) as LegacyFile[] : seedFiles as LegacyFile[];
    return Array.isArray(records) ? records.map((file) => normalizeFile({ ...file, school: file.school === "ESS" ? "SESS" : file.school === "LS" ? "SLS" : file.school })) : seedFiles.map((file) => normalizeFile(file as LegacyFile));
  } catch {
    return seedFiles.map((file) => normalizeFile(file as LegacyFile));
  }
}

function readStoredCabinets(): DemoCabinet[] {
  try {
    const stored = localStorage.getItem(CABINETS_KEY);
    return stored ? JSON.parse(stored) as DemoCabinet[] : [{ code: "C01", createdAt: "" }, { code: "C02", createdAt: "" }];
  } catch { return [{ code: "C01", createdAt: "" }, { code: "C02", createdAt: "" }]; }
}

function allocatePosition(file: DemoFile, allFiles: DemoFile[], cabinets: DemoCabinet[], cabinetCode?: string, sectionNumber?: number) {
  const occupiedFiles = allFiles.filter((item) => item.fileNo !== file.fileNo).map((item) => ({ file: item, position: parsePhysicalLocation(item.location) })).filter((item): item is { file: DemoFile; position: NonNullable<ReturnType<typeof parsePhysicalLocation>> } => Boolean(item.position));
  const oldPosition = parsePhysicalLocation(file.location);
  let choices = cabinets.flatMap((cabinet) => Array.from({ length: 6 }, (_, index) => ({ cabinet: cabinet.code, section: index + 1 })));
  if (cabinetCode && sectionNumber) choices = choices.filter((choice) => choice.cabinet === cabinetCode && choice.section === sectionNumber);
  else if (oldPosition) choices = choices.filter((choice) => !(choice.cabinet === oldPosition.cabinetCode && choice.section === oldPosition.sectionNumber));
  const occupancy = (choice: { cabinet: string; section: number }) => occupiedFiles.filter(({ position }) => position.cabinetCode === choice.cabinet && position.sectionNumber === choice.section).length;
  choices = choices.filter((choice) => occupancy(choice) < 60);
  choices.sort((a, b) => {
    const sameProgramme = (choice: { cabinet: string; section: number }) => occupiedFiles.some(({ file: other, position }) => position.cabinetCode === choice.cabinet && position.sectionNumber === choice.section && other.school === file.school && other.programme === file.programme && other.level === file.level);
    return Number(sameProgramme(b)) - Number(sameProgramme(a)) || occupancy(b) - occupancy(a) || a.cabinet.localeCompare(b.cabinet) || a.section - b.section;
  });
  const target = choices[0];
  if (!target) return null;
  const occupiedPositions = new Set(occupiedFiles.filter(({ position }) => position.cabinetCode === target.cabinet && position.sectionNumber === target.section).map(({ position }) => position.positionNumber));
  let position = 1; while (occupiedPositions.has(position) && position <= 60) position += 1;
  return position > 60 ? null : formatPhysicalLocation({ cabinetNumber: Number(target.cabinet.slice(1)), sectionNumber: target.section, positionNumber: position });
}
function readStoredMovements(): DemoMovement[] {
  try {
    const stored = localStorage.getItem(MOVEMENTS_KEY);
    return stored ? JSON.parse(stored) as DemoMovement[] : seedMovements;
  } catch {
    return seedMovements;
  }
}
function readStoredRequests(): DemoFileRequest[] {
  try {
    const stored = localStorage.getItem(REQUESTS_KEY);
    return stored ? JSON.parse(stored) as DemoFileRequest[] : [];
  } catch { return []; }
}
function ensureDemoSigningRequest() {
  const existing = readStoredRequests();
  const existingSample = existing.find((request) => request.requestId === "REQ-DEMO-SAMPLE-001");
  if (existingSample) {
    if (existingSample.status === "APPROVED" && existingSample.signingToken && existingSample.linkExpiresAt && new Date(existingSample.linkExpiresAt).getTime() > Date.now()) return existing;
    const upgraded = existing.map((request) => request.requestId === "REQ-DEMO-SAMPLE-001" ? { ...request, requesterName: "Demo Borrower (sample)", requesterEmail: "demo.borrower@umma.local", fileNo: "BSIT/2026/65166", purpose: "Fictional sample request to preview remote borrower signing.", status: "APPROVED" as const, borrowerSignature: undefined, borrowerSignedAt: undefined, borrowerSignerName: undefined, accessCode: undefined, signingToken: "0000000000000000000000000000000000000000000000000000000000000041", linkExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(), signingStartedAt: undefined, signingExpiresAt: undefined, signingConsumedAt: undefined } : request);
    try { localStorage.setItem(REQUESTS_KEY, JSON.stringify(upgraded)); } catch { /* Existing sample remains available in memory. */ }
    return upgraded;
  }
  const now = new Date();
  const neededBy = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const sample: DemoFileRequest = {
    requestId: "REQ-DEMO-SAMPLE-001",
    requesterName: "Demo Borrower (sample)",
    requesterEmail: "demo.borrower@umma.local",
    fileNo: "BSIT/2026/65166",
    purpose: "Fictional sample request to preview remote borrower signing.",
    neededBy: neededBy.toISOString(),
    requestedAt: now.toISOString(),
    status: "APPROVED",
    staffNote: "Fictional demo data. No real borrower or contact details.",
    authorizedCollectorName: "Demo Collector (sample)",
    signingToken: "0000000000000000000000000000000000000000000000000000000000000041",
    linkExpiresAt: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString(),
  };
  try { const next = [sample, ...existing].slice(0, 2000); localStorage.setItem(REQUESTS_KEY, JSON.stringify(next)); return next; }
  catch { return []; }
}

const RegistryDemoContext = createContext<RegistryDemoValue | null>(null);

export function RegistryDemoProvider({ children }: { children: ReactNode }) {
  const { isDemo, permissions } = useAuth();
  const [files, setFiles] = useState<DemoFile[]>(() => isDemo && LOCAL_DEMO_ENABLED ? readStoredFiles() : []);
  const [movements, setMovements] = useState<DemoMovement[]>(() => isDemo && LOCAL_DEMO_ENABLED ? readStoredMovements() : []);
  const [requests, setRequests] = useState<DemoFileRequest[]>(() => LOCAL_DEMO_ENABLED ? readStoredRequests() : []);
  const [cabinets, setCabinets] = useState<DemoCabinet[]>(() => isDemo && LOCAL_DEMO_ENABLED ? readStoredCabinets() : []);
  const [importBatches, setImportBatches] = useState<ImportBatchSummary[]>(() => isDemo && LOCAL_DEMO_ENABLED ? readImportBatches() : []);

  useEffect(() => {
    setFiles(isDemo && LOCAL_DEMO_ENABLED ? readStoredFiles() : []);
    setMovements(isDemo && LOCAL_DEMO_ENABLED ? readStoredMovements() : []);
    setRequests(LOCAL_DEMO_ENABLED ? ensureDemoSigningRequest() : []);
    setCabinets(isDemo && LOCAL_DEMO_ENABLED ? readStoredCabinets() : []);
    setImportBatches(isDemo && LOCAL_DEMO_ENABLED ? readImportBatches() : []);
  }, [isDemo]);

  useEffect(() => {
    function syncDemoStorage(event: StorageEvent) {
      if (!LOCAL_DEMO_ENABLED) return;
      if (event.key === null || event.key === STORAGE_KEY) setFiles(isDemo ? readStoredFiles() : []);
      if (event.key === null || event.key === MOVEMENTS_KEY) setMovements(isDemo ? readStoredMovements() : []);
      if (event.key === null || event.key === REQUESTS_KEY) setRequests(readStoredRequests());
      if (event.key === null || event.key === CABINETS_KEY) setCabinets(isDemo ? readStoredCabinets() : []);
    }
    window.addEventListener("storage", syncDemoStorage);
    return () => window.removeEventListener("storage", syncDemoStorage);
  }, [isDemo]);

  function save(next: DemoFile[]) {
    if (!isDemo || !LOCAL_DEMO_ENABLED) return false;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); }
    catch { return false; }
    setFiles(next);
    return true;
  }
  function commitDemoStorage(records: Record<string, string>) {
    let previous: Record<string, string | null> = {};
    try {
      previous = Object.fromEntries(Object.keys(records).map((key) => [key, localStorage.getItem(key)]));
      for (const [key, value] of Object.entries(records)) localStorage.setItem(key, value);
      return true;
    } catch {
      for (const [key, value] of Object.entries(previous)) {
        try { value === null ? localStorage.removeItem(key) : localStorage.setItem(key, value); } catch { /* Best-effort rollback when browser storage is full. */ }
      }
      return false;
    }
  }
  async function importFilesBatch(input: NewDemoFile[], actor: string) {
    const before = readStoredFiles();
    const result = addFiles(input);
    if (result.error) return { ...result, placed: 0 };
    const placement = permissions.includes("LOCATIONS_WRITE") ? assignUnlocatedFiles() : null;
    const after = readStoredFiles();
    const beforeByNo = new Map(before.map((file) => [file.fileNo, file]));
    const changedIds = new Set<string>();
    for (const file of after) if (JSON.stringify(beforeByNo.get(file.fileNo)) !== JSON.stringify(file)) changedIds.add(file.fileNo);
    const snapshotId = `import-${Date.now()}-${crypto.randomUUID?.() ?? Math.random().toString(36).slice(2)}`;
    let historyError: string | undefined;
    try {
      await saveImportSnapshot({ id: snapshotId, before: before.filter((file) => changedIds.has(file.fileNo)), after: after.filter((file) => changedIds.has(file.fileNo)) });
    } catch (error) { historyError = error instanceof Error ? error.message : "Import history could not be saved; undo is unavailable."; }
    const summary: ImportBatchSummary = { id: snapshotId, importedAt: new Date().toISOString(), importedBy: actor, created: result.created, updated: result.updated, placed: placement?.assigned ?? 0, status: "COMPLETED", rollbackAvailable: !historyError, ...(historyError ? { historyError } : {}) };
    const next = [summary, ...readImportBatches()].slice(0, 50);
    try { localStorage.setItem(IMPORT_BATCHES_KEY, JSON.stringify(next)); setImportBatches(next); } catch { historyError = "Import saved, but its audit summary could not be saved."; }
    return { ...result, placed: summary.placed, batchId: snapshotId, ...(historyError ? { historyError } : {}) };
  }
  async function rollbackImportBatch(id: string): Promise<string | null> {
    const batches = readImportBatches();
    const batch = batches.find((entry) => entry.id === id);
    if (!batch || batch.status !== "COMPLETED" || !batch.rollbackAvailable) return "This import has no available rollback snapshot.";
    let snapshot;
    try { snapshot = await readImportSnapshot(id); } catch { return "Could not read the rollback snapshot."; }
    if (!snapshot) return "The rollback snapshot is missing.";
    const current = readStoredFiles(); const currentByNo = new Map(current.map((file) => [file.fileNo, file]));
    const movementsNow = readStoredMovements(); const requestsNow = readStoredRequests();
    const stripLocation = (file: DemoFile | undefined) => file && JSON.stringify({ ...file, location: "", locationHistory: [] });
    for (const expected of snapshot.after) {
      const actual = currentByNo.get(expected.fileNo);
      if (stripLocation(actual) !== stripLocation(expected)) return `Rollback stopped: ${expected.fileNo} has changed since this import.`;
      if (!snapshot.before.some((file) => file.fileNo === expected.fileNo) && (movementsNow.some((movement) => movement.fileNo === expected.fileNo) || requestsNow.some((request) => request.fileNo === expected.fileNo) || actual?.fileStatus === "OUT")) return `Rollback stopped: ${expected.fileNo} is now referenced by a request or movement.`;
    }
    const afterIds = new Set(snapshot.after.map((file) => file.fileNo));
    const restored = current.filter((file) => !afterIds.has(file.fileNo));
    for (const prior of snapshot.before) {
      const actual = currentByNo.get(prior.fileNo);
      restored.push(actual ? { ...prior, location: actual.location, locationHistory: actual.locationHistory } : prior);
    }
    if (!save(restored)) return "Could not restore the import because browser storage is full.";
    const next = batches.map((entry) => entry.id === id ? { ...entry, status: "ROLLED_BACK" as const, rollbackAvailable: false } : entry);
    try { localStorage.setItem(IMPORT_BATCHES_KEY, JSON.stringify(next)); setImportBatches(next); } catch { return "Records were restored, but the import history status could not be updated."; }
    return null;
  }
  function createDemoBackup(): DemoRegistryBackup | null {
    if (!isDemo || !LOCAL_DEMO_ENABLED || !permissions.includes("SETTINGS_MANAGE")) return null;
    let folderColours: Record<string, string> = {};
    try { folderColours = JSON.parse(localStorage.getItem("umma-registry-demo-folder-colours") ?? "{}"); } catch { /* Keep empty defaults in backup. */ }
    return { product: "UMMA Registry", formatVersion: 1, createdAt: new Date().toISOString(), files: readStoredFiles(), movements: readStoredMovements(), requests: readStoredRequests(), cabinets: readStoredCabinets(), importBatches: readImportBatches().map((batch) => ({ ...batch, rollbackAvailable: false, ...(batch.status === "COMPLETED" ? { historyError: "Rollback snapshots are not included in this backup." } : {}) })), folderColours };
  }
  function restoreDemoBackup(input: unknown): string | null {
    if (!isDemo || !LOCAL_DEMO_ENABLED || !permissions.includes("SETTINGS_MANAGE")) return "Your account cannot restore a Registry backup.";
    if (!input || typeof input !== "object") return "The backup file is not a valid Registry archive.";
    const backup = input as Partial<DemoRegistryBackup>;
    if (backup.product !== "UMMA Registry" || backup.formatVersion !== 1 || !Array.isArray(backup.files) || !Array.isArray(backup.movements) || !Array.isArray(backup.requests) || !Array.isArray(backup.cabinets) || !Array.isArray(backup.importBatches)) return "Unsupported or incomplete backup format.";
    if (backup.files.some((file) => !file || typeof file.fileNo !== "string" || typeof file.admissionNo !== "string" || typeof file.studentName !== "string") || backup.movements.some((item) => !item || typeof item.movementId !== "string" || typeof item.fileNo !== "string") || backup.requests.some((item) => !item || typeof item.requestId !== "string" || typeof item.fileNo !== "string") || backup.cabinets.some((item) => !item || !/^C\d{2,}$/.test(item.code))) return "The backup contains invalid record data. Nothing was restored.";
    const fileIds = new Set<string>(); const registrations = new Set<string>();
    for (const file of backup.files) {
      if (fileIds.has(file.fileNo.toUpperCase()) || registrations.has(file.admissionNo.toUpperCase())) return "The backup has duplicate file IDs or current registration numbers. Nothing was restored.";
      fileIds.add(file.fileNo.toUpperCase()); registrations.add(file.admissionNo.toUpperCase());
    }
    const values: Record<string, string> = {
      [STORAGE_KEY]: JSON.stringify(backup.files), [MOVEMENTS_KEY]: JSON.stringify(backup.movements), [REQUESTS_KEY]: JSON.stringify(backup.requests), [CABINETS_KEY]: JSON.stringify(backup.cabinets), [IMPORT_BATCHES_KEY]: JSON.stringify(backup.importBatches), "umma-registry-demo-folder-colours": JSON.stringify(backup.folderColours ?? {}),
    };
    const previous = Object.fromEntries(Object.keys(values).map((key) => [key, localStorage.getItem(key)]));
    try { for (const [key, value] of Object.entries(values)) localStorage.setItem(key, value); }
    catch { for (const [key, value] of Object.entries(previous)) { try { value === null ? localStorage.removeItem(key) : localStorage.setItem(key, value); } catch { /* Best-effort rollback after quota failure. */ } } return "Restore failed because browser storage is full. Existing data was retained where possible."; }
    setFiles(backup.files); setMovements(backup.movements); setRequests(backup.requests); setCabinets(backup.cabinets); setImportBatches(backup.importBatches);
    return null;
  }
  function saveMovements(next: DemoMovement[]) {
    if (!isDemo || !LOCAL_DEMO_ENABLED) return false;
    try { localStorage.setItem(MOVEMENTS_KEY, JSON.stringify(next)); }
    catch { return false; }
    setMovements(next);
    return true;
  }
  function saveRequests(next: DemoFileRequest[]) {
    if (!LOCAL_DEMO_ENABLED) return false;
    try { localStorage.setItem(REQUESTS_KEY, JSON.stringify(next)); }
    catch { return false; }
    setRequests(next);
    return true;
  }

  function saveCabinets(next: DemoCabinet[]) {
    if (!isDemo || !LOCAL_DEMO_ENABLED) return false;
    try { localStorage.setItem(CABINETS_KEY, JSON.stringify(next)); }
    catch { return false; }
    setCabinets(next);
    return true;
  }

  function addFiles(input: NewDemoFile[]) {
    if (!isDemo || !LOCAL_DEMO_ENABLED || !permissions.includes("FILES_WRITE")) return { created: 0, updated: 0, error: "Your account cannot add student records." };
    const staged = readStoredFiles();
    const stagedIndexByNo = new Map(staged.map((file, index) => [file.fileNo.toUpperCase(), index]));
    const filesByNo = new Map<string, DemoFile>();
    const filesByStudentId = new Map<string, string>();
    const filesByRegistration = new Map<string, string>();
    const filesByLocation = new Map<string, string>();
    const cabinetCodes = new Set(readStoredCabinets().map((cabinet) => cabinet.code));
    function indexFile(file: DemoFile) {
      filesByNo.set(file.fileNo.toUpperCase(), file);
      if (file.studentId) filesByStudentId.set(file.studentId.toUpperCase(), file.fileNo);
      filesByRegistration.set(file.admissionNo.toUpperCase(), file.fileNo);
      for (const entry of file.registrationHistory ?? []) filesByRegistration.set(entry.registrationNo.toUpperCase(), file.fileNo);
      const location = normalizeLocation(file.location);
      if (location) filesByLocation.set(location, file.fileNo);
    }
    staged.forEach(indexFile);
    const seenInUpload = new Set<string>();
    let created = 0; let updated = 0;
    const maxStoredSerial = staged.reduce((max, item) => Math.max(max, Number(item.fileNo.match(/^UMF-(\d+)$/)?.[1] ?? 0)), 0);
    let nextSerial = Math.max(Number(localStorage.getItem(FILE_SEQUENCE_KEY) ?? 0), maxStoredSerial) + 1;
    const now = new Date(); const effectiveMonth = now.toISOString().slice(0, 7);
    for (const inputFile of input) {
      const registrationNo = inputFile.admissionNo.trim().toUpperCase();
      const programmeInput = inputFile.programme.trim();
      const studentName = inputFile.studentName.trim();
      const fileNo = inputFile.fileNo?.trim().toUpperCase();
      const studentId = inputFile.studentId?.trim().toUpperCase();
      const normalizedLevel = normalizeCatalogQualification(inputFile.level as string);
      const programmeDefinition = normalizedLevel ? resolveProgramme(programmeInput, inputFile.school, normalizedLevel) : undefined;
      const programme = programmeDefinition?.code ?? programmeInput.toUpperCase();
      if (!/^[A-Z0-9][A-Z0-9/-]{1,79}$/.test(registrationNo)) return { created: 0, updated: 0, error: `Invalid registration number: ${registrationNo}. No rows were saved.` };
      if (inputFile.studentStatus && inputFile.studentStatus !== "CURRENT" && !permissions.includes("STUDENTS_STATUS_WRITE")) return { created: 0, updated: 0, error: "Your role cannot import confidential academic status. No rows were saved." };
      if ((inputFile.disciplinaryHistory?.length || inputFile.registrationHistory?.some((entry) => entry.academicStatus !== "CURRENT")) && !permissions.includes("STUDENTS_STATUS_WRITE")) return { created: 0, updated: 0, error: "Your role cannot import disciplinary or academic history. No rows were saved." };
      if (seenInUpload.has(registrationNo)) return { created: 0, updated: 0, error: `Registration number ${registrationNo} appears more than once in this CSV. No rows were saved.` };
      seenInUpload.add(registrationNo);
      if (!studentName || !/^[A-Z0-9]+$/.test(programme) || !["SBIT", "SESS", "SONAM", "SLS", "SSIS"].includes(inputFile.school) || !normalizedLevel || !programmeDefinition) return { created: 0, updated: 0, error: `Choose a programme offered by the selected school and qualification for registration ${registrationNo}. No rows were saved.` };
      const registrationOwnerNo = filesByRegistration.get(registrationNo);
      const registrationOwner = registrationOwnerNo ? filesByNo.get(registrationOwnerNo) : undefined;
      const byStudentNo = studentId ? filesByStudentId.get(studentId) : undefined;
      const byStudent = byStudentNo ? filesByNo.get(byStudentNo) : undefined;
      const byFile = fileNo ? filesByNo.get(fileNo) : undefined;
      if (byStudent && byFile && byStudent.fileNo !== byFile.fileNo) return { created: 0, updated: 0, error: `Student ID ${studentId} and permanent file ID ${fileNo} point to different student files. No rows were saved.` };
      if (fileNo && registrationOwner && registrationOwner.fileNo.toUpperCase() !== fileNo && !byFile) return { created: 0, updated: 0, error: `Registration ${registrationNo} already belongs to file ${registrationOwner.fileNo}. No rows were saved.` };
      if (fileNo && byFile && !studentId && byFile.admissionNo.toUpperCase() !== registrationNo) return { created: 0, updated: 0, error: `Add the existing student ID to change registration on file ${fileNo}. No rows were saved.` };
      const matched = byStudent ?? byFile ?? registrationOwner;
      if (fileNo && !/^[A-Z0-9][A-Z0-9/-]{1,79}$/.test(fileNo)) return { created: 0, updated: 0, error: `Invalid permanent file ID: ${fileNo}. No rows were saved.` };
      if (registrationOwner && matched && registrationOwner.fileNo !== matched.fileNo) return { created: 0, updated: 0, error: `Registration number ${registrationNo} belongs to another student/file. No rows were saved.` };
      if (registrationOwner && studentId && registrationOwner.studentId?.toUpperCase() !== studentId) return { created: 0, updated: 0, error: `Registration number ${registrationNo} is already assigned to a different student ID. No rows were saved.` };
      if (matched && studentId && matched.studentId?.toUpperCase() !== studentId) return { created: 0, updated: 0, error: `Student ID ${studentId} does not match the existing file. No rows were saved.` };
      if (matched && matched.studentStatus !== (inputFile.studentStatus ?? "CURRENT") && !permissions.includes("STUDENTS_STATUS_WRITE")) return { created: 0, updated: 0, error: "Your role cannot change academic status. No rows were saved." };
      if (matched && registrationOwner?.fileNo === matched.fileNo && matched.admissionNo !== registrationNo && matched.registrationHistory?.some((entry) => entry.registrationNo === registrationNo)) return { created: 0, updated: 0, error: `${registrationNo} is an earlier registration for this student. Use a new registration number for a course change.` };
      const uploadedHistoryNos = new Set<string>();
      for (const historical of inputFile.registrationHistory ?? []) {
        const historicalNo = historical.registrationNo.trim().toUpperCase();
        if (!historicalNo || uploadedHistoryNos.has(historicalNo)) return { created: 0, updated: 0, error: `Duplicate registration ${historicalNo} in imported course history. No rows were saved.` };
        uploadedHistoryNos.add(historicalNo);
        const historicalOwnerNo = filesByRegistration.get(historicalNo);
        const historicalOwner = historicalOwnerNo ? filesByNo.get(historicalOwnerNo) : undefined;
        if (historicalOwner && historicalOwner.fileNo !== (matched?.fileNo ?? fileNo)) return { created: 0, updated: 0, error: `Historical registration ${historicalNo} is already linked to another student. No rows were saved.` };
      }
      const rawLocation = inputFile.location.trim();
      const normalizedLocation = normalizeLocation(rawLocation);
      if (rawLocation && !normalizedLocation) return { created: 0, updated: 0, error: `Invalid cabinet position ${rawLocation}. Use Cnn-Snn-Pnnn, with sections 01–06 and positions 001–060.` };
      if (normalizedLocation && !isCanonicalPhysicalLocation(normalizedLocation)) return { created: 0, updated: 0, error: `Invalid cabinet position ${normalizedLocation}. Use Cnn-Snn-Pnnn within the 60-position limit.` };
      const parsedLocation = parsePhysicalLocation(normalizedLocation);
      if (parsedLocation && !cabinetCodes.has(parsedLocation.cabinetCode)) return { created: 0, updated: 0, error: `Cabinet ${parsedLocation.cabinetCode} does not exist. No rows were saved.` };
      const positionOwner = normalizedLocation ? filesByLocation.get(normalizedLocation) : undefined;
      if (positionOwner && positionOwner !== matched?.fileNo) return { created: 0, updated: 0, error: `Position ${normalizedLocation} is already occupied. No rows were saved.` };
      const status = inputFile.studentStatus ?? "CURRENT";
      const registrationYear = inputFile.year ?? inputFile.fileNo?.match(/(19|20)\d{2}/)?.[0] ?? `20${inputFile.intake.slice(-2)}`;
      const registrationStartMonth = `${registrationYear}-${inputFile.intake.startsWith("MAY") ? "05" : inputFile.intake.startsWith("SEP") ? "09" : "01"}`;
        const registration: StudentRegistration = { registrationNo, programme, school: inputFile.school, level: normalizedLevel, intake: inputFile.intake, year: registrationYear, academicStatus: status, startMonth: registrationStartMonth };
      if (matched) {
        const sameCurrentRegistration = matched.admissionNo.toUpperCase() === registrationNo;
        const previousRegistrationNo = sameCurrentRegistration ? undefined : matched.admissionNo;
        if (previousRegistrationNo) registration.crossReferenceRegistrationNo = previousRegistrationNo;
        const history = matched.registrationHistory ?? [];
        const nextHistory = sameCurrentRegistration
          ? history.map((entry) => entry.registrationNo.toUpperCase() === registrationNo ? { ...entry, ...registration } : entry)
          : [...history.map((entry) => entry.registrationNo === matched.admissionNo && !entry.endMonth ? { ...entry, endMonth: registration.startMonth, academicStatus: matched.studentStatus, crossReferenceRegistrationNo: registrationNo } : entry), { ...registration }];
        const previousYear = matched.fileNo.match(/\/(\d{4})\//)?.[1] ?? String(now.getFullYear());
        const previousStartMonth = `${previousYear}-${matched.intake.startsWith("MAY") ? "05" : matched.intake.startsWith("SEP") ? "09" : "01"}`;
        const normalizedHistory = history.length ? nextHistory : [
          { registrationNo: matched.admissionNo, programme: matched.programme, school: matched.school, level: normalizeQualification(matched.level), intake: matched.intake, year: previousYear, academicStatus: matched.studentStatus, startMonth: previousStartMonth, ...(!sameCurrentRegistration ? { endMonth: registration.startMonth, crossReferenceRegistrationNo: registrationNo } : {}) },
          ...(!sameCurrentRegistration ? [registration] : []),
        ];
        const statusHistory = matched.studentStatus === status ? matched.statusHistory ?? [] : [...(matched.statusHistory ?? []), { status, effectiveMonth, recordedAt: now.toISOString(), recordedBy: "CSV import" }];
        const historyMap = new Map<string, StudentRegistration>();
        for (const entry of [...(inputFile.registrationHistory ?? []), ...normalizedHistory]) {
          const prior = historyMap.get(entry.registrationNo);
          historyMap.set(entry.registrationNo, { ...prior, ...entry, level: normalizeQualification(entry.level), endMonth: entry.endMonth ?? prior?.endMonth });
        }
        historyMap.set(registrationNo, registration);
        const mergedHistory = [...historyMap.values()];
        const mergedDiscipline = [...(matched.disciplinaryHistory ?? []), ...(inputFile.disciplinaryHistory ?? [])].filter((entry, index, all) => all.findIndex((candidate) => candidate.eventId === entry.eventId) === index);
        const updatedFile: DemoFile = { ...matched, admissionNo: registrationNo, studentName, programme, school: inputFile.school, level: normalizedLevel, intake: inputFile.intake, studentStatus: status, statusHistory, registrationHistory: mergedHistory, disciplinaryHistory: mergedDiscipline };
        const matchedIndex = stagedIndexByNo.get(matched.fileNo.toUpperCase());
        if (matchedIndex !== undefined) staged[matchedIndex] = updatedFile;
        indexFile(updatedFile);
        updated += 1;
      } else {
        let generatedFileNo = fileNo;
        if (!generatedFileNo) {
          do { generatedFileNo = `UMF-${String(nextSerial).padStart(6, "0")}`; nextSerial += 1; } while (filesByNo.has(generatedFileNo));
        }
        if (filesByNo.has(generatedFileNo)) return { created: 0, updated: 0, error: `Duplicate permanent file ID ${generatedFileNo}. No rows were saved.` };
        const generatedStudentId = studentId || (crypto.randomUUID ? `STU-${crypto.randomUUID()}` : `STU-${now.getTime()}-${created}`);
        if (filesByStudentId.has(generatedStudentId.toUpperCase())) return { created: 0, updated: 0, error: `Student ID ${generatedStudentId} is already in use. No rows were saved.` };
        const importedHistory = (inputFile.registrationHistory ?? []).map((entry) => ({ ...entry, level: normalizeQualification(entry.level) }));
        const fullHistory = new Map(importedHistory.map((entry) => [entry.registrationNo, entry])); fullHistory.set(registrationNo, registration);
        const newFile: DemoFile = { fileNo: generatedFileNo, studentId: generatedStudentId, admissionNo: registrationNo, studentName, programme, level: normalizedLevel, school: inputFile.school, intake: inputFile.intake, fileStatus: "INCOMPLETE", studentStatus: status, statusHistory: [{ status, effectiveMonth, recordedAt: now.toISOString(), recordedBy: "CSV import" }], registrationHistory: [...fullHistory.values()], disciplinaryHistory: inputFile.disciplinaryHistory ?? [], scanStatus: "NOT-SCANNED", completeness: "INCOMPLETE", location: normalizedLocation, volume: 1, parts: [] };
        stagedIndexByNo.set(generatedFileNo.toUpperCase(), staged.length);
        staged.push(newFile);
        indexFile(newFile);
        created += 1;
      }
    }
    if (created) { try { localStorage.setItem(FILE_SEQUENCE_KEY, String(nextSerial - 1)); } catch { /* the next ID is also derived from saved file IDs */ } }
    if (!save(staged)) return { created: 0, updated: 0, error: "The browser demo storage is full. No student rows were saved; use a smaller batch or connect the Registry database for large imports." };
    return { created, updated, error: null };
  }

  function addCabinet() {
    if (!isDemo || !LOCAL_DEMO_ENABLED || !permissions.includes("LOCATIONS_WRITE")) return "Your account cannot manage cabinets.";
    const current = readStoredCabinets();
    const number = Math.max(0, ...current.map((cabinet) => Number(cabinet.code.match(/^C(\d+)$/)?.[1] ?? 0))) + 1;
    const code = `C${String(number).padStart(2, "0")}`;
    if (!saveCabinets([...current, { code, createdAt: new Date().toISOString() }])) return "Could not add the cabinet. Browser storage may be full.";
    return code;
  }

  function assignFileLocation(fileNo: string, cabinetCode?: string, sectionNumber?: number, moveReason?: string) {
    if (!isDemo || !LOCAL_DEMO_ENABLED || !permissions.includes("LOCATIONS_WRITE")) return "Your account cannot change file locations.";
    const currentFiles = readStoredFiles();
    const file = currentFiles.find((item) => item.fileNo === fileNo);
    if (!file) return "File not found.";
    if (file.fileStatus === "OUT") return "This file is on loan. Record its return before moving or assigning its shelf position.";
    if (file.fileStatus === "MISSING" || file.conditionStatus === "MISSING") return "This file is marked missing. Record that it has been found before assigning a shelf position.";
    const cabinetList = readStoredCabinets();
    if (!cabinetList.length) return "Add a cabinet first.";
    const currentPosition = parsePhysicalLocation(file.location);
    if (cabinetCode && sectionNumber && currentPosition && currentPosition.cabinetCode === cabinetCode && currentPosition.sectionNumber === sectionNumber) return file.location;
    const nextLocation = allocatePosition(file, currentFiles, cabinetList, cabinetCode, sectionNumber);
    if (!nextLocation) return cabinetCode ? "That section is full or unavailable." : "All sections are full. Add another cabinet.";
    if (nextLocation === file.location) return file.location;
    if (currentFiles.some((item) => item.fileNo !== fileNo && item.location === nextLocation)) return "That position is already occupied.";
    const reason = moveReason?.trim().slice(0, 200) || (file.location ? "Moved by Registry staff" : "Initial shelf assignment");
    const history = [...(file.locationHistory ?? []), { oldLocation: file.location, newLocation: nextLocation, changedAt: new Date().toISOString(), reason }];
    if (!save(currentFiles.map((item) => item.fileNo === fileNo ? { ...item, location: nextLocation, locationHistory: history } : item))) return "Could not save the shelf position. No location change was made; browser storage may be full.";
    return nextLocation;
  }

  function restoreFileLocations(locations: { fileNo: string; location: string }[]) {
    if (!isDemo || !LOCAL_DEMO_ENABLED || !permissions.includes("LOCATIONS_WRITE")) return "Your account cannot change file locations.";
    if (!locations.length) return "There are no locations to restore.";
    const current = readStoredFiles(); const cabinetList = readStoredCabinets();
    const restoreMap = new Map(locations.map((item) => [item.fileNo, item.location]));
    const blockedFile = current.find((file) => restoreMap.has(file.fileNo) && (file.fileStatus === "OUT" || file.fileStatus === "MISSING" || file.conditionStatus === "MISSING"));
    if (blockedFile) return `${blockedFile.fileNo} is ${blockedFile.fileStatus === "OUT" ? "on loan" : "marked missing"}. Its shelf position was not changed.`;
    if ([...restoreMap.values()].some((location) => location && (!isCanonicalPhysicalLocation(location) || !cabinetList.some((cabinet) => location.startsWith(`${cabinet.code}-`))))) return "A previous location is no longer valid. No files were changed.";
    const occupied = new Set<string>();
    for (const file of current) {
      const location = restoreMap.has(file.fileNo) ? restoreMap.get(file.fileNo)! : file.location;
      if (!location) continue;
      if (occupied.has(location)) return `Location ${location} is occupied. No files were changed.`;
      occupied.add(location);
    }
    const now = new Date().toISOString();
    const staged = current.map((file) => {
      if (!restoreMap.has(file.fileNo)) return file;
      const target = restoreMap.get(file.fileNo)!;
      if (target === file.location) return file;
      return { ...file, location: target, locationHistory: [...(file.locationHistory ?? []), { oldLocation: file.location, newLocation: target, changedAt: now, reason: "Restored previous shelf move" }] };
    });
    if (!save(staged)) return "Could not save restored locations. No files were changed.";
    return null;
  }

  function assignUnlocatedFiles() {
    if (!isDemo || !LOCAL_DEMO_ENABLED || !permissions.includes("LOCATIONS_WRITE")) return { assigned: 0, error: "Your account cannot change file locations." };
    const staged = readStoredFiles(); const cabinetList = readStoredCabinets();
    if (!cabinetList.length) return { assigned: 0, error: "Add a cabinet first." };
    const rank = (level?: string) => qualificationLevels.indexOf(normalizeQualification(level));
    const pending = staged.filter((file) => !parsePhysicalLocation(file.location) && file.fileStatus !== "OUT" && file.fileStatus !== "MISSING" && file.conditionStatus !== "MISSING").sort((a, b) => a.school.localeCompare(b.school) || a.programme.localeCompare(b.programme) || rank(a.level) - rank(b.level) || a.admissionNo.localeCompare(b.admissionNo, undefined, { numeric: true }));
    const skipped = staged.filter((file) => !parsePhysicalLocation(file.location) && (file.fileStatus === "OUT" || file.fileStatus === "MISSING" || file.conditionStatus === "MISSING")).length;
    const groupKey = (file: DemoFile) => `${file.school}\u0000${file.programme}\u0000${normalizeQualification(file.level)}`;
    const slots = cabinetList.flatMap((cabinet) => Array.from({ length: 6 }, (_, index) => ({ cabinet: cabinet.code, section: index + 1, count: 0, positions: new Set<number>(), groups: new Map<string, number>() })));
    const slotByKey = new Map(slots.map((slot) => [`${slot.cabinet}-S${String(slot.section).padStart(2, "0")}`, slot]));
    for (const file of staged) {
      const position = parsePhysicalLocation(file.location);
      if (!position) continue;
      const slot = slotByKey.get(`${position.cabinetCode}-S${String(position.sectionNumber).padStart(2, "0")}`);
      if (!slot || slot.positions.has(position.positionNumber)) continue;
      slot.positions.add(position.positionNumber); slot.count += 1;
      const key = groupKey(file); slot.groups.set(key, (slot.groups.get(key) ?? 0) + 1);
    }
    const stagedIndexByNo = new Map(staged.map((file, index) => [file.fileNo, index]));
    let assigned = 0;
    for (const file of pending) {
      const key = groupKey(file);
      const target = slots.filter((slot) => slot.count < 60).sort((a, b) => Number(b.groups.has(key)) - Number(a.groups.has(key)) || b.count - a.count || Number(a.cabinet.slice(1)) - Number(b.cabinet.slice(1)) || a.section - b.section)[0];
      if (!target) {
        if (assigned && !save(staged)) return { assigned: 0, error: "Could not save shelf assignments because browser storage is full." };
        return { assigned, error: "All sections are full. Add another cabinet." };
      }
      let positionNumber = 1; while (target.positions.has(positionNumber) && positionNumber <= 60) positionNumber += 1;
      const position = positionNumber <= 60 ? `${target.cabinet}-S${String(target.section).padStart(2, "0")}-P${String(positionNumber).padStart(3, "0")}` : null;
      if (!position) {
        if (assigned && !save(staged)) return { assigned: 0, error: "Could not save shelf assignments because browser storage is full." };
        return { assigned, error: "All sections are full. Add another cabinet." };
      }
      target.positions.add(positionNumber); target.count += 1; target.groups.set(key, (target.groups.get(key) ?? 0) + 1);
      const index = stagedIndexByNo.get(file.fileNo);
      if (index === undefined) continue;
      staged[index] = { ...file, location: position, locationHistory: [...(file.locationHistory ?? []), { oldLocation: "", newLocation: position, changedAt: new Date().toISOString(), reason: "Initial shelf assignment" }] };
      assigned += 1;
    }
    if (assigned && !save(staged)) return { assigned: 0, error: "Could not save shelf assignments because browser storage is full." };
    return { assigned, error: skipped ? `${skipped} unassigned file(s) were left untouched because they are on loan or marked missing.` : null };
  }

  function issueFile(fileNo: string, borrower: string, office: string, formNo: string, dueDate: string, borrowerSignature: string, issuerName: string, issuerSignature: string, returnToken: string, requestId?: string, collection?: { delegateName: string; delegateSignature: string }, borrowerEmail?: string, conditionAcknowledged = false) {
    if (!isDemo || !LOCAL_DEMO_ENABLED || !permissions.includes("MOVEMENTS_WRITE")) return "Your account does not have permission to issue files.";
    const file = files.find((item) => item.fileNo === fileNo);
    if (!file) return "Select a file from the demo register.";
    if (file.fileStatus === "OUT") return "This file is already out. Record its return before issuing it again.";
    if (file.fileStatus !== "ACTIVE" && file.fileStatus !== "INCOMPLETE") return `A ${file.fileStatus} file cannot be issued.`;
    if ((file.conditionStatus === "INCOMPLETE" || file.conditionStatus === "DAMAGED") && !conditionAcknowledged) return "Review and acknowledge the file's recorded condition before issuing it.";
    if (file.conditionStatus === "MISSING") return "A file marked missing cannot be issued.";
    if (!borrowerSignature || !issuerSignature || !issuerName.trim()) return "Both signatures and the issuing officer's name are required.";
    if (collection && (!collection.delegateName.trim() || !collection.delegateSignature)) return "The nominated collector must enter their name and sign at collection.";
    if (requestId) {
      const request = readStoredRequests().find((item) => item.requestId === requestId);
      if (!request || request.status !== "AUTHORIZED" || request.fileNo.toUpperCase() !== fileNo.toUpperCase() || !request.borrowerSignature) return "This request is not authorized for issue. Ask the borrower to sign through the public request status page first.";
      if (borrowerSignature !== request.borrowerSignature) return "Use the borrower's saved authorization signature for this approved request.";
      if (request.authorizedCollectorName && (!collection || collection.delegateName.trim().toLowerCase() !== request.authorizedCollectorName.trim().toLowerCase())) return "The borrower named a collector. That person must sign at handover before Registry releases the file.";
      if (!request.authorizedCollectorName && collection) return "The borrower did not nominate a collector in this request. Ask them to submit or approve the request again with the collector's name.";
    }
    const dueTime = new Date(dueDate).getTime();
    if (!Number.isFinite(dueTime) || dueTime <= Date.now()) return "Choose a return date and time in the future.";
    if (dueTime > Date.now() + 5 * 24 * 60 * 60 * 1000) return "Registry borrowing is limited to five days. Set the return date within five days of issue.";
    const currentMovements = readStoredMovements();
    const borrowerKey = borrower.trim().toLocaleLowerCase();
    const previousOverdue = currentMovements.find((movement) => !movement.dateIn && movement.borrower.trim().toLocaleLowerCase() === borrowerKey && new Date(movement.dateDue).getTime() < Date.now());
    if (previousOverdue) return `This borrower has an overdue file (${previousOverdue.fileNo}, due ${new Date(previousOverdue.dateDue).toLocaleString()}). Record its return before issuing another file.`;
    const sequences = currentMovements.filter((item) => item.movementId.startsWith(`MV-${new Date().getFullYear()}-`)).map((item) => Number(item.movementId.slice(-5)) || 0);
    let nextSequence = Math.max(0, ...sequences) + 1;
    let movementId = `MV-${new Date().getFullYear()}-${String(nextSequence).padStart(5, "0")}`;
    while (currentMovements.some((item) => item.movementId === movementId)) {
      nextSequence += 1;
      movementId = `MV-${new Date().getFullYear()}-${String(nextSequence).padStart(5, "0")}`;
    }
    const now = new Date().toISOString();
    const requestEmail = requestId ? readStoredRequests().find((request) => request.requestId === requestId)?.requesterEmail : undefined;
    const contactEmail = borrowerEmail?.trim() || requestEmail;
    if (contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) return "Enter a valid borrower email address.";
    const borrowerSignedAt = requestId ? readStoredRequests().find((request) => request.requestId === requestId)?.borrowerSignedAt ?? now : now;
    const nextFiles: DemoFile[] = readStoredFiles().map((item) => item.fileNo === fileNo ? { ...item, preIssueStatus: item.fileStatus as "ACTIVE" | "INCOMPLETE", fileStatus: "OUT", borrower, office, dueDate, movementId } : item);
    const nextMovements = [...currentMovements, { movementId, fileNo, borrower, office, formNo, issueCondition: file.conditionStatus ?? "GOOD", dateOut: now, dateDue: new Date(dueDate).toISOString(), ...(contactEmail ? { borrowerEmail: contactEmail } : {}), borrowerSignature, issuerName: issuerName.trim(), issuerSignature, ...(collection ? { collectedByName: collection.delegateName.trim(), collectionSignature: collection.delegateSignature, collectionSignedAt: now } : {}), borrowerSignedAt, issuerSignedAt: now, returnToken }];
    const nextRequests = requestId ? readStoredRequests().map((request) => request.requestId === requestId ? { ...request, status: "FULFILLED" as const } : request) : null;
    const storageRecords = { [STORAGE_KEY]: JSON.stringify(nextFiles), [MOVEMENTS_KEY]: JSON.stringify(nextMovements), ...(nextRequests ? { [REQUESTS_KEY]: JSON.stringify(nextRequests) } : {}) };
    if (!commitDemoStorage(storageRecords)) return "Could not save the issue. No file, movement, or request status was changed; browser storage may be full.";
    setFiles(nextFiles); setMovements(nextMovements); if (nextRequests) setRequests(nextRequests);
    return null;
  }

  function getPublicReturnMovement(token: string) {
    if (!LOCAL_DEMO_ENABLED || !token) return null;
    const movement = readStoredMovements().find((item) => item.returnToken === token && !item.dateIn);
    return movement ? { movementId: movement.movementId, fileNo: movement.fileNo, borrower: movement.borrower, dateDue: movement.dateDue, returnerName: movement.returnerName, returnerSignature: movement.returnerSignature } : null;
  }

  function signPublicReturn(token: string, returnerName: string, returnerSignature: string, returnerRole: "BORROWER" | "AUTHORIZED_DELEGATE" = "BORROWER") {
    if (!LOCAL_DEMO_ENABLED) return "Public return signing is unavailable.";
    if (!returnerName.trim() || !returnerSignature) return "Enter your name and sign before submitting.";
    const current = readStoredMovements();
    const movement = current.find((item) => item.returnToken === token && !item.dateIn);
    if (!movement) return "This return link is invalid or the file is already returned.";
    if (movement.returnerSignature) return "The borrower has already signed this return.";
    const signedAt = new Date().toISOString();
    const next = current.map((item) => item.movementId === movement.movementId ? { ...item, returnerName: returnerName.trim(), returnerSignature, returnerRole, returnerSignedAt: signedAt } : item);
    if (!saveMovements(next)) return "Could not save the return signature. Check browser storage and try again.";
    return null;
  }

  function returnFile(movementId: string, returnerName: string, returnerSignature: string, receiverName: string, receiverSignature: string, returnerRole: "BORROWER" | "AUTHORIZED_DELEGATE" = "BORROWER", condition: { status: FileCondition; note: string } = { status: "GOOD", note: "" }) {
    if (!isDemo || !LOCAL_DEMO_ENABLED || !permissions.includes("MOVEMENTS_WRITE")) return "Your account does not have permission to record returns.";
    if (!receiverName.trim() || !receiverSignature) return "The receiving officer must sign to confirm receipt.";
    const currentMovements = readStoredMovements();
    const movement = currentMovements.find((item) => item.movementId === movementId && !item.dateIn);
    if (!movement) return "This movement has already been returned.";
    const now = new Date().toISOString();
    const currentFiles = readStoredFiles();
    const finalReturnerName = movement.returnerName ?? returnerName.trim();
    const finalReturnerSignature = movement.returnerSignature ?? returnerSignature;
    if (!finalReturnerName || !finalReturnerSignature) return "The borrower must sign on the return page or at the Registry counter.";
    const returnedFile = currentFiles.find((item) => item.fileNo === movement.fileNo && item.fileStatus === "OUT" && item.movementId === movementId);
    if (!returnedFile) return "The issued file record does not match this movement. Ask an administrator to review it.";
    if (condition.status === "DAMAGED" && !condition.note.trim()) return "Add a short note describing the damage.";
    const nextFiles: DemoFile[] = currentFiles.map((item) => item.fileNo === movement.fileNo ? { ...item, fileStatus: condition.status === "MISSING" ? "MISSING" : condition.status === "GOOD" ? item.preIssueStatus ?? "ACTIVE" : "INCOMPLETE", conditionStatus: condition.status, conditionNote: condition.note.trim() || undefined, conditionCheckedAt: now, conditionCheckedBy: receiverName.trim(), preIssueStatus: undefined, borrower: undefined, office: undefined, dueDate: undefined, movementId: undefined } : item);
    const nextMovements = currentMovements.map((item) => item.movementId === movementId ? { ...item, dateIn: now, returnCondition: condition.status, returnConditionNote: condition.note.trim() || undefined, returnerName: finalReturnerName, returnerSignature: finalReturnerSignature, returnerRole: item.returnerRole ?? returnerRole, receiverName: receiverName.trim(), receiverSignature, returnerSignedAt: item.returnerSignedAt ?? now, receiverSignedAt: now } : item);
    if (!commitDemoStorage({ [STORAGE_KEY]: JSON.stringify(nextFiles), [MOVEMENTS_KEY]: JSON.stringify(nextMovements) })) return "Could not save the return. The file and movement were left unchanged; browser storage may be full.";
    setFiles(nextFiles); setMovements(nextMovements);
    return null;
  }

  function recordMovementReminder(movementId: string, sentBy: string) {
    if (!isDemo || !LOCAL_DEMO_ENABLED || !permissions.includes("MOVEMENTS_WRITE")) return "Your account cannot record borrowing reminders.";
    const current = readStoredMovements();
    const movement = current.find((item) => item.movementId === movementId);
    if (!movement || movement.dateIn) return "This borrowing is not open, so a reminder cannot be recorded.";
    if (!movement.borrowerEmail) return "Add a borrower email before recording an email reminder.";
    const reminder = { channel: "EMAIL" as const, sentAt: new Date().toISOString(), sentBy: sentBy.trim().slice(0, 160) || "Registry" };
    if (!saveMovements(current.map((item) => item.movementId === movementId ? { ...item, reminderHistory: [...(item.reminderHistory ?? []), reminder] } : item))) return "Could not save the reminder record. Check browser storage and try again.";
    return null;
  }

  function addFileRequest(request: Omit<DemoFileRequest, "requestId" | "requestedAt" | "status" | "accessCode">) {
    if (!LOCAL_DEMO_ENABLED) return "ERROR: Online file requests are not connected yet.";
    const requesterName = request.requesterName.trim();
    const requesterEmail = request.requesterEmail.trim();
    const requesterPhone = request.requesterPhone?.trim() ?? "";
    const fileNo = request.fileNo.trim();
    const purpose = request.purpose.trim();
    const neededBy = new Date(request.neededBy);
    if (requesterName.length < 1 || requesterName.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(requesterEmail) || requesterEmail.length > 254 || fileNo.length < 1 || fileNo.length > 80 || purpose.length < 1 || purpose.length > 1200 || !Number.isFinite(neededBy.getTime()) || neededBy.getTime() <= Date.now()) return "ERROR: Check the request details and choose a future date and time.";
    const existingRequests = readStoredRequests();
    if (existingRequests.length >= 2000) return "ERROR: The local demo request list is full. Sign in and clear old demo requests before adding more.";
    const requestId = `REQ-${crypto.randomUUID().replace(/-/g, "").slice(0, 16).toUpperCase()}`;
    const authorizedCollectorName = request.authorizedCollectorName?.trim() ?? "";
    const authorizedCollectorEmail = request.authorizedCollectorEmail?.trim() ?? "";
    if (authorizedCollectorName.length > 120 || (authorizedCollectorEmail && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(authorizedCollectorEmail) || authorizedCollectorEmail.length > 254))) return "ERROR: Check the nominated collector's name and email address.";
    if (requesterPhone && !/^\+?[\d ()-]{8,20}$/.test(requesterPhone)) return "ERROR: Enter a valid phone number, including country code for WhatsApp.";
    if (!saveRequests([{ requesterName, requesterEmail, ...(requesterPhone ? { requesterPhone } : {}), ...(request.requesterWhatsAppOptIn && requesterPhone ? { requesterWhatsAppOptIn: true } : {}), fileNo, purpose, neededBy: neededBy.toISOString(), ...(authorizedCollectorName ? { authorizedCollectorName } : {}), ...(authorizedCollectorEmail ? { authorizedCollectorEmail } : {}), requestId, requestedAt: new Date().toISOString(), status: "NEW" }, ...existingRequests])) return "ERROR: Could not save the request. No request was created; browser storage may be full.";
    return { requestId };
  }

  function updateFileRequest(requestId: string, status: DemoFileRequest["status"], staffNote: string) {
    if (!LOCAL_DEMO_ENABLED || !isDemo || !permissions.includes("FILE_REQUESTS_WRITE")) return "Your account cannot update file requests.";
    if (!["NEW", "IN_REVIEW", "DECLINED"].includes(status) || staffNote.length > 1000) return "Check the request status and staff note before saving.";
    if (!saveRequests(readStoredRequests().map((request) => request.requestId === requestId ? { ...request, status, staffNote: staffNote.trim() } : request))) return "Could not save the request update. No changes were made; browser storage may be full.";
    return null;
  }

  function approveFileRequest(requestId: string, staffNote: string) {
    if (!LOCAL_DEMO_ENABLED || !isDemo || !permissions.includes("FILE_REQUESTS_WRITE") || staffNote.length > 1000) return null;
    const current = readStoredRequests();
    const request = current.find((item) => item.requestId === requestId);
    if (!request || !["NEW", "IN_REVIEW", "APPROVED"].includes(request.status)) return null;
    if (current.some((item) => item.requestId !== requestId && item.fileNo.trim().toLocaleLowerCase() === request.fileNo.trim().toLocaleLowerCase() && ["APPROVED", "AUTHORIZED"].includes(item.status))) return null;
    if (request.status === "APPROVED" && request.signingToken && request.linkExpiresAt && new Date(request.linkExpiresAt).getTime() > Date.now()) return null;
    const tokenBytes = crypto.getRandomValues(new Uint8Array(32));
    const signingToken = Array.from(tokenBytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
    const linkExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    if (!saveRequests(current.map((item) => item.requestId === requestId ? { ...item, status: "APPROVED", staffNote: staffNote.trim(), reservationExpiresAt: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(), signingToken, linkExpiresAt, linkRevokedAt: undefined, linkRevokedBy: undefined, signingStartedAt: undefined, signingExpiresAt: undefined, signingConsumedAt: undefined, linkDelivery: undefined } : item))) return null;
    return requestId;
  }

  function renewRequestSigningLink(requestId: string) {
    if (!isDemo || !LOCAL_DEMO_ENABLED || !permissions.includes("FILE_REQUESTS_WRITE")) return null;
    const current = readStoredRequests();
    const request = current.find((item) => item.requestId === requestId && item.status === "APPROVED");
    if (!request) return null;
    const tokenBytes = crypto.getRandomValues(new Uint8Array(32));
    const signingToken = Array.from(tokenBytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
    const linkExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    if (!saveRequests(current.map((item) => item.requestId === requestId ? { ...item, signingToken, linkExpiresAt, linkRevokedAt: undefined, linkRevokedBy: undefined, signingStartedAt: undefined, signingExpiresAt: undefined, signingConsumedAt: undefined, linkDelivery: undefined } : item))) return null;
    return signingToken;
  }

  function revokeRequestSigningLink(requestId: string, revokedBy: string) {
    if (!isDemo || !LOCAL_DEMO_ENABLED || !permissions.includes("FILE_REQUESTS_WRITE")) return "Your account cannot revoke signing links.";
    const current = readStoredRequests();
    const request = current.find((item) => item.requestId === requestId && item.status === "APPROVED");
    if (!request?.signingToken) return "No active signing link is available to revoke.";
    const revokedAt = new Date().toISOString();
    if (!saveRequests(current.map((item) => item.requestId === requestId ? { ...item, signingToken: undefined, linkExpiresAt: revokedAt, linkRevokedAt: revokedAt, linkRevokedBy: revokedBy.trim().slice(0, 120) || "Registry", signingStartedAt: undefined, signingExpiresAt: undefined, linkDelivery: undefined } : item))) return "Could not save the revocation. The signing link remains active; check browser storage and try again.";
    return null;
  }

  function markRequestSigningLinkSent(requestId: string, channel: "EMAIL" | "WHATSAPP", sentBy: string) {
    if (!isDemo || !LOCAL_DEMO_ENABLED || !permissions.includes("FILE_REQUESTS_WRITE")) return "Your account cannot update delivery records.";
    const current = readStoredRequests();
    const request = current.find((item) => item.requestId === requestId && item.status === "APPROVED");
    if (!request?.signingToken || !request.linkExpiresAt || new Date(request.linkExpiresAt).getTime() <= Date.now()) return "This link is expired or unavailable. Create a replacement before recording delivery.";
    if (!saveRequests(current.map((item) => item.requestId === requestId ? { ...item, linkDelivery: { channel, sentAt: new Date().toISOString(), sentBy: sentBy.trim().slice(0, 160) || "Registry" } } : item))) return "Could not save the delivery record. No delivery status was changed.";
    return null;
  }

  function lookupPublicRequestStatus(requestId: string, requesterEmail: string) {
    if (!LOCAL_DEMO_ENABLED || !requestId.trim() || !requesterEmail.trim()) return null;
    const request = readStoredRequests().find((item) => item.requestId.toLowerCase() === requestId.trim().toLowerCase() && item.requesterEmail.toLowerCase() === requesterEmail.trim().toLowerCase());
    if (!request) return null;
    return { requestId: request.requestId, fileNo: request.fileNo, status: request.status, requestedAt: request.requestedAt, neededBy: request.neededBy, reservationExpiresAt: request.reservationExpiresAt };
  }

  function beginPublicRequestSigning(token: string) {
    if (!LOCAL_DEMO_ENABLED || !/^[a-f0-9]{64}$/i.test(token)) return { error: "This private signing link is invalid or unavailable." };
    const current = readStoredRequests();
    const request = current.find((item) => item.signingToken === token && item.status === "APPROVED");
    if (!request || !request.linkExpiresAt || new Date(request.linkExpiresAt).getTime() <= Date.now()) return { error: "This private signing link is expired or unavailable. Contact Registry for a replacement." };
    const now = new Date();
    let startedAt = request.signingStartedAt;
    let expiresAt = request.signingExpiresAt;
    if (startedAt && expiresAt && new Date(expiresAt).getTime() <= now.getTime()) return { error: "The 10-minute signing session expired. Contact Registry for a new link." };
    if (!startedAt || !expiresAt) {
      startedAt = now.toISOString();
      expiresAt = new Date(now.getTime() + 10 * 60 * 1000).toISOString();
      if (!saveRequests(current.map((item) => item.requestId === request.requestId ? { ...item, signingStartedAt: startedAt, signingExpiresAt: expiresAt } : item))) return { error: "Could not start the signing session because browser storage is full. Contact Registry for help." };
    }
    return { request: { requestId: request.requestId, requesterName: request.requesterName, fileNo: request.fileNo, purpose: request.purpose, neededBy: request.neededBy, status: request.status, authorizedCollectorName: request.authorizedCollectorName, signingExpiresAt: expiresAt } };
  }

  function signPublicRequestByToken(token: string, signerName: string, signature: string) {
    if (!LOCAL_DEMO_ENABLED) return "Request signing is unavailable.";
    if (!signerName.trim() || !signature) return "Enter your name and sign before submitting.";
    const current = readStoredRequests();
    const request = current.find((item) => item.signingToken === token && item.status === "APPROVED");
    if (!request) return "This signing link is invalid, expired, or already used.";
    if (!request.signingStartedAt || !request.signingExpiresAt || new Date(request.signingExpiresAt).getTime() <= Date.now()) return "The 10-minute signing session expired. Contact Registry staff for a replacement link.";
    const normalizedName = (value: string) => value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    if (normalizedName(signerName) !== normalizedName(request.requesterName)) return "Enter the same full name used on the request. Registry will verify the signer at handover.";
    const signedAt = new Date().toISOString();
    if (!saveRequests(current.map((item) => item.requestId === request.requestId ? { ...item, status: "AUTHORIZED", borrowerSignature: signature, borrowerSignedAt: signedAt, borrowerSignerName: signerName.trim(), signingConsumedAt: signedAt, signingToken: undefined } : item))) return "Could not save the signature. Nothing was submitted; please retry or contact Registry.";
    return null;
  }

  function updateStudentStatus(fileNo: string, status: DemoFile["studentStatus"], effectiveMonth: string, recordedBy: string) {
    if (!isDemo || !LOCAL_DEMO_ENABLED || !permissions.includes("STUDENTS_STATUS_WRITE")) return;
    const now = new Date().toISOString();
    save(readStoredFiles().map((item) => item.fileNo !== fileNo ? item : {
      ...item,
      studentStatus: status,
      statusHistory: [...(item.statusHistory ?? []), { status, effectiveMonth, recordedAt: now, recordedBy }],
      registrationHistory: (item.registrationHistory ?? []).map((entry) => entry.registrationNo === item.admissionNo ? { ...entry, academicStatus: status } : entry),
    }));
  }

  function addDisciplinaryEvent(fileNo: string, event: Omit<DisciplinaryEvent, "eventId" | "recordedAt" | "recordedBy">, recordedBy: string) {
    if (!isDemo || !LOCAL_DEMO_ENABLED || !permissions.includes("STUDENTS_STATUS_WRITE")) return;
    if (event.action === "SUSPENDED" && (!event.startSemester || !Number.isInteger(event.suspensionSemesters) || !event.suspensionSemesters || event.suspensionSemesters < 1 || event.suspensionSemesters > 3)) return;
    const now = new Date().toISOString();
    save(readStoredFiles().map((item) => item.fileNo !== fileNo ? item : {
      ...item,
      disciplinaryHistory: [...(item.disciplinaryHistory ?? []), { ...event, eventId: `DISC-${crypto.randomUUID()}`, recordedAt: now, recordedBy }],
    }));
  }

  function updateScanStatus(fileNo: string, status: DemoFile["scanStatus"]) {
    if (!isDemo || !LOCAL_DEMO_ENABLED || !permissions.includes("ARCHIVE_WRITE")) return false;
    return save(readStoredFiles().map((item) => item.fileNo === fileNo ? { ...item, scanStatus: status } : item));
  }

  function updateParts(fileNo: string, parts: string[]) {
    if (!isDemo || !LOCAL_DEMO_ENABLED || !permissions.includes("FILES_WRITE")) return "Your account cannot update physical file parts.";
    if (!files.some((item) => item.fileNo === fileNo)) return "This physical file record is no longer available. Refresh and try again.";
    const uniqueParts = [...new Set(parts)].filter((part) => ["A", "B", "C", "D", "E", "F"].includes(part));
    const saved = save(files.map((item) => {
      if (item.fileNo !== fileNo) return item;
      const fileStatus = item.fileStatus === "OUT" || item.fileStatus === "MISSING" || item.fileStatus === "CLOSED" || item.fileStatus === "RECONSTRUCTED" || item.fileStatus === "TRANSFERRED"
        ? item.fileStatus
        : uniqueParts.length === 6 ? "ACTIVE" : "INCOMPLETE";
      return { ...item, parts: uniqueParts, completeness: uniqueParts.length === 6 ? "COMPLETE" : "INCOMPLETE", conditionStatus: item.conditionStatus === "DAMAGED" || item.conditionStatus === "MISSING" ? item.conditionStatus : uniqueParts.length === 6 ? "GOOD" : "INCOMPLETE", fileStatus };
    }));
    return saved ? null : "Could not save file parts. Existing file details were kept; check browser storage and try again.";
  }

  function updateFileCondition(fileNo: string, status: FileCondition, note: string, checkedBy: string) {
    if (!isDemo || !LOCAL_DEMO_ENABLED || !permissions.includes("FILES_WRITE")) return "Your account cannot update file condition.";
    if (note.trim().length > 500) return "Condition notes must be 500 characters or fewer.";
    const file = readStoredFiles().find((item) => item.fileNo === fileNo);
    if (!file) return "File not found.";
    if (file.fileStatus === "OUT" || file.fileStatus === "CLOSED" || file.fileStatus === "TRANSFERRED") return "Return or reopen this file before changing its condition.";
    if (status === "DAMAGED" && !note.trim()) return "Add a short note describing the damage.";
    const now = new Date().toISOString();
    save(readStoredFiles().map((item) => item.fileNo !== fileNo ? item : { ...item, conditionStatus: status, conditionNote: note.trim() || undefined, conditionCheckedAt: now, conditionCheckedBy: checkedBy.trim() || "Registry", conditionHistory: [...(item.conditionHistory ?? []), { status, note: note.trim(), changedAt: now, changedBy: checkedBy.trim() || "Registry" }], fileStatus: status === "MISSING" ? "MISSING" : status === "GOOD" ? (item.parts.length === 6 ? "ACTIVE" : "INCOMPLETE") : "INCOMPLETE" }));
    return null;
  }

  const demoEnabled = isDemo && LOCAL_DEMO_ENABLED;
  const visibleFiles = demoEnabled && permissions.includes("FILES_READ") ? files : [];
  const visibleMovements = demoEnabled && permissions.includes("MOVEMENTS_READ") ? movements : [];
  const visibleRequests = demoEnabled && permissions.includes("FILE_REQUESTS_READ") ? requests : [];
  const visibleCabinets = demoEnabled && permissions.includes("LOCATIONS_READ") ? cabinets : [];
  return <RegistryDemoContext.Provider value={{ files: visibleFiles, movements: visibleMovements, requests: visibleRequests, cabinets: visibleCabinets, demoEnabled, importBatches: isDemo ? importBatches : [], createDemoBackup, restoreDemoBackup, addFiles, importFilesBatch, rollbackImportBatch, addCabinet, assignFileLocation, restoreFileLocations, assignUnlocatedFiles, issueFile, returnFile, recordMovementReminder, getPublicReturnMovement, signPublicReturn, addFileRequest, updateFileRequest, approveFileRequest, renewRequestSigningLink, revokeRequestSigningLink, markRequestSigningLinkSent, beginPublicRequestSigning, lookupPublicRequestStatus, signPublicRequestByToken, updateStudentStatus, addDisciplinaryEvent, updateScanStatus, updateParts, updateFileCondition }}>{children}</RegistryDemoContext.Provider>;
}

export function useRegistryDemo() {
  const value = useContext(RegistryDemoContext);
  if (!value) throw new Error("useRegistryDemo must be used inside RegistryDemoProvider");
  return value;
}
