import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../../services/auth/useAuth";
import { useRegistryDemo, type AcademicStatus, type DisciplinaryEvent, type NewDemoFile, type QualificationLevel, type StudentRegistration } from "../shared/RegistryDemoContext";
import { planFileLocations } from "../shared/locationPlanner";
import { isCanonicalPhysicalLocation, meaningfulLocationHistory } from "../shared/physicalLocation";
import { listDigitalArchiveDocuments, openDigitalArchiveDocument, type DigitalArchiveDocument } from "../archive/digitalArchiveStore";
import { QUALIFICATION_LABELS, QUALIFICATION_LEVELS, SCHOOL_CATALOG, normalizeQualification, normalizeSchool, programmeLabel, programmesFor, resolveAcademicRecord, resolveProgramme } from "../shared/academicCatalog";
import "../shared/RegistryPages.css";
import "./StudentsPage.css";

const schoolNames: Record<string, string> = Object.fromEntries(SCHOOL_CATALOG.map(({ code, shortName }) => [code, shortName]));
const academicStatuses: AcademicStatus[] = ["CURRENT", "GRADUATED", "DEFERRED", "WITHDRAWN", "DISCONTINUED"];
const csvHeaders = ["studentId", "fileId", "registrationNo", "studentName", "school", "programme", "qualification", "intake", "year", "academicStatus", "disciplinaryAction", "suspensionStartMonth", "suspensionSemester", "suspensionSemesters", "location", "registrationHistoryJson", "disciplinaryHistoryJson"];
const csvTemplateHeaders = ["Registration Number", "Student Name", "Programme", "School", "Qualification", "Intake", "Year", "Academic Status", "Disciplinary Action", "Suspension Start Month", "Suspension Starts In", "Suspension Duration (1-3 semesters)", "Student ID", "Permanent File ID", "Location"];
const levels: QualificationLevel[] = QUALIFICATION_LEVELS;
const semesterOptions = ["JAN-APR", "MAY-AUG", "SEP-DEC"] as const;
const levelOrder = (level?: string) => levels.indexOf(normalizeQualification(level ?? "") as QualificationLevel) < 0 ? 9 : levels.indexOf(normalizeQualification(level ?? "") as QualificationLevel);

function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = []; let cell = ""; let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === '"' && quoted && text[index + 1] === '"') { cell += '"'; index += 1; }
    else if (char === '"') quoted = !quoted;
    else if (char === "," && !quoted) { row.push(cell.trim()); cell = ""; }
    else if ((char === "\n" || char === "\r") && !quoted) { if (char === "\r" && text[index + 1] === "\n") index += 1; row.push(cell.trim()); if (row.some(Boolean)) rows.push(row); row = []; cell = ""; }
    else cell += char;
  }
  if (quoted) throw new Error("CSV contains an unclosed quote. Save it again as comma-delimited CSV.");
  row.push(cell.trim()); if (row.some(Boolean)) rows.push(row);
  return rows;
}
function canonicalCsvHeader(value: string) {
  const key = value.toLowerCase().replace(/[^a-z0-9]/g, "");
  const aliases: Record<string, string> = {
    registration: "registrationNo", registrationnumber: "registrationNo", admissionnumber: "registrationNo", admissionno: "registrationNo", regno: "registrationNo",
    name: "studentName", fullname: "studentName", studentfullname: "studentName",
    program: "programme", course: "programme", programcode: "programme", coursecode: "programme",
    schoolname: "school", faculty: "school", qualificationlevel: "qualification", level: "qualification",
    admissionyear: "year", academicyear: "year", semester: "intake", status: "academicStatus",
    studentid: "studentId", studentnumber: "studentId", fileid: "fileId", permanentfileid: "fileId",
    suspensionstarts: "suspensionSemester", suspensionstartsin: "suspensionSemester", suspensionstartsintake: "suspensionSemester", suspensionduration: "suspensionSemesters", suspensiondurationsemesters: "suspensionSemesters", suspensionduration13semesters: "suspensionSemesters",
  };
  return aliases[key] ?? key;
}
function normalizeCsvIntake(value: string, year: string) {
  const key = value.toLowerCase().replace(/[^a-z0-9]/g, "");
  const term = key.includes("jan") ? "JAN-APR" : key.includes("may") ? "MAY-AUG" : key.includes("sep") ? "SEP-DEC" : "";
  if (!term) return "";
  const yearInValue = key.match(/(?:19|20)?(\d{2})$/)?.[1];
  if (yearInValue && yearInValue !== year.slice(-2)) return "";
  return `${term}${year.slice(-2)}`;
}
function normalizeCsvStatus(value: string): { status: AcademicStatus; discipline?: "SUSPENDED" | "EXPELLED" } | null {
  const key = value.toUpperCase().replace(/[^A-Z]/g, "");
  if (!key || ["CURRENT", "CURRENTSTUDENT", "ACTIVE", "ENROLLED"].includes(key)) return { status: "CURRENT" };
  if (["GRADUATED", "GRADUATE"].includes(key)) return { status: "GRADUATED" };
  if (["DEFERRED", "DEFERMENT"].includes(key)) return { status: "DEFERRED" };
  if (["WITHDRAWN", "WITHDRAWAL"].includes(key)) return { status: "WITHDRAWN" };
  if (["DISCONTINUED", "PAST", "FORMER"].includes(key)) return { status: "DISCONTINUED" };
  if (["SUSPENDED", "SUSPENSION"].includes(key)) return { status: "CURRENT", discipline: "SUSPENDED" };
  if (["EXPELLED", "EXPULSION", "EXPEL"].includes(key)) return { status: "DISCONTINUED", discipline: "EXPELLED" };
  return null;
}
function normalizeCsvDiscipline(value: string): "SUSPENDED" | "EXPELLED" | "" {
  const key = value.toUpperCase().replace(/[^A-Z]/g, "");
  return ["SUSPENDED", "SUSPENSION"].includes(key) ? "SUSPENDED" : ["EXPELLED", "EXPULSION", "EXPEL"].includes(key) ? "EXPELLED" : "";
}
function csvCell(value: string) { const safe = /^[=+\-@]/.test(value) ? `'${value}` : value; return `"${safe.replace(/"/g, '""')}"`; }
function htmlCell(value: string) { return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/\r?\n/g, "<br>"); }
function jsonColumn<T>(value: string, label: string): T | undefined {
  if (!value) return undefined;
  try { const parsed: unknown = JSON.parse(value); if (!Array.isArray(parsed)) throw new Error(); return parsed as T; } catch { throw new Error(`${label} must contain a JSON array.`); }
}
function normalizedPersonName(value: string) { return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }

export function StudentsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, permissions } = useAuth();
  const { files, cabinets, movements, demoEnabled, importBatches, rollbackImportBatch, importFilesBatch, updateStudentStatus, addDisciplinaryEvent, addFiles } = useRegistryDemo();
  const canViewStatus = permissions.includes("STUDENTS_STATUS_READ");
  const canManage = demoEnabled && permissions.includes("STUDENTS_STATUS_WRITE");
  const suspensionPeriodFilter = searchParams.get("suspensionSemesters") ?? "";
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState(() => searchParams.get("status") ?? "");
  const [selectedFileNo, setSelectedFileNo] = useState("");
  const [duplicateReviews, setDuplicateReviews] = useState<Record<string, string>>(() => { try { return JSON.parse(localStorage.getItem("umma-registry-duplicate-reviews-v1") ?? "{}") as Record<string, string>; } catch { return {}; } });
  const [status, setStatus] = useState<AcademicStatus>("CURRENT");
  const [effectiveMonth, setEffectiveMonth] = useState(new Date().toISOString().slice(0, 7));
  const [disciplineAction, setDisciplineAction] = useState<"SUSPENDED" | "EXPELLED">("SUSPENDED");
  const [disciplineMonth, setDisciplineMonth] = useState(new Date().toISOString().slice(0, 7));
  const [suspensionSemesters, setSuspensionSemesters] = useState("1");
  const [newRegistrationNo, setNewRegistrationNo] = useState("");
  const [newProgramme, setNewProgramme] = useState("CICT");
  const [newSchool, setNewSchool] = useState("SBIT");
  const [newLevel, setNewLevel] = useState<QualificationLevel>("Certificate");
  const [newIntake, setNewIntake] = useState("JAN-APR");
  const [newYear, setNewYear] = useState(String(new Date().getFullYear()));
  const [courseMessage, setCourseMessage] = useState("");
  const [saved, setSaved] = useState(false);
  const [csvMessage, setCsvMessage] = useState("");
  const [csvError, setCsvError] = useState("");
  const [csvPreview, setCsvPreview] = useState<NewDemoFile[] | null>(null);
  const [csvConfirmOpen, setCsvConfirmOpen] = useState(false);
  const [csvRowErrors, setCsvRowErrors] = useState<{ line: number; message: string; values: string[] }[]>([]);
  const [csvSourceHeaders, setCsvSourceHeaders] = useState<string[]>([]);
  const [csvCapacityWarning, setCsvCapacityWarning] = useState("");
  const [rollbackMessage, setRollbackMessage] = useState("");
  const [softcopies, setSoftcopies] = useState<DigitalArchiveDocument[]>([]);
  const [softcopyLoadError, setSoftcopyLoadError] = useState("");
  const [softcopiesLoaded, setSoftcopiesLoaded] = useState(false);
  const [csvLocationPlan, setCsvLocationPlan] = useState<{ registrationNo: string; location: string | null }[]>([]);
  const selected = files.find((file) => file.fileNo === selectedFileNo);
  const requestedFileNo = searchParams.get("file") ?? "";
  useEffect(() => {
    const requested = files.find((file) => file.fileNo.trim().toUpperCase() === requestedFileNo.trim().toUpperCase());
    if (!requestedFileNo || !requested) return;
    setSelectedFileNo(requested.fileNo);
    setStatus(requested.studentStatus);
    setEffectiveMonth(new Date().toISOString().slice(0, 7));
    setSaved(false);
  }, [files, requestedFileNo]);
  useEffect(() => {
    if (!permissions.includes("ARCHIVE_READ")) return;
    let active = true;
    void listDigitalArchiveDocuments().then((items) => {
      if (active) { setSoftcopies(items); setSoftcopiesLoaded(true); }
    }).catch((error: unknown) => {
      if (active) { setSoftcopyLoadError(error instanceof Error ? error.message : "The softcopy archive could not be opened."); setSoftcopiesLoaded(true); }
    });
    return () => { active = false; };
  }, [permissions]);
  const relatedFiles = useMemo(() => {
    if (!selected) return [] as typeof files;
    const related = [selected];
    const registrationNumbers = (file: (typeof files)[number]) => [file.admissionNo, ...(file.registrationHistory ?? []).flatMap((entry) => [entry.registrationNo, entry.crossReferenceRegistrationNo ?? ""])].filter(Boolean).map((value) => value.toUpperCase());
    const referencesAnother = (source: (typeof files)[number], target: (typeof files)[number]) => {
      const sourceRefs = new Set(registrationNumbers(source));
      const targetRefs = new Set(registrationNumbers(target));
      return (source.registrationHistory ?? []).some((entry) => entry.crossReferenceRegistrationNo && targetRefs.has(entry.crossReferenceRegistrationNo.toUpperCase()))
        || (target.registrationHistory ?? []).some((entry) => entry.crossReferenceRegistrationNo && sourceRefs.has(entry.crossReferenceRegistrationNo.toUpperCase()));
    };
    for (let index = 0; index < related.length; index += 1) {
      const current = related[index];
      for (const candidate of files) {
        if (related.some((item) => item.fileNo === candidate.fileNo)) continue;
        const sameStudent = Boolean(current.studentId && candidate.studentId && current.studentId.toUpperCase() === candidate.studentId.toUpperCase());
        if (sameStudent || referencesAnother(current, candidate)) related.push(candidate);
      }
    }
    return related;
  }, [files, selected]);
  const selectedSoftcopies = useMemo(() => {
    const fileNos = new Set(relatedFiles.map((file) => file.fileNo));
    return softcopies.filter((document) => fileNos.has(document.fileNo));
  }, [relatedFiles, softcopies]);
  const selectedTimeline = useMemo(() => {
    if (!selected) return [] as { at: string; title: string; detail: string }[];
    const events: { at: string; title: string; detail: string }[] = [];
    for (const entry of meaningfulLocationHistory(selected.locationHistory ?? [])) events.push({ at: entry.changedAt, title: "Shelf position changed", detail: `${entry.oldLocation || "Unassigned"} → ${entry.newLocation} · ${entry.reason}` });
    if (canViewStatus) {
      for (const entry of selected.registrationHistory ?? []) events.push({ at: entry.startMonth.length === 7 ? `${entry.startMonth}-01T00:00:00` : entry.startMonth, title: "Course registration", detail: `${entry.registrationNo} · ${entry.school} · ${entry.programme} · ${entry.level}${entry.crossReferenceRegistrationNo ? ` · linked to ${entry.crossReferenceRegistrationNo}` : ""}` });
      for (const entry of selected.statusHistory ?? []) events.push({ at: entry.recordedAt, title: `Academic status: ${entry.status}`, detail: `Effective ${entry.effectiveMonth} · recorded by ${entry.recordedBy}` });
      for (const entry of selected.disciplinaryHistory ?? []) events.push({ at: entry.recordedAt, title: entry.action === "SUSPENDED" ? "Suspension recorded" : "Expulsion recorded", detail: `${entry.effectiveMonth}${entry.startSemester ? ` · ${entry.startSemester}` : ""}${entry.suspensionSemesters ? ` · ${entry.suspensionSemesters} semester(s)` : ""} · ${entry.recordedBy}` });
    }
    if (permissions.includes("MOVEMENTS_READ")) for (const movement of movements.filter((item) => item.fileNo === selected.fileNo)) {
      events.push({ at: movement.dateOut, title: "File issued", detail: `${movement.borrower} · ${movement.office} · due ${movement.dateDue} · ${movement.movementId}` });
      if (movement.dateIn) events.push({ at: movement.dateIn, title: "File returned", detail: `${movement.returnerName ?? movement.borrower} · received by ${movement.receiverName ?? "Registry"} · ${movement.movementId}` });
    }
    return events.filter((entry) => Number.isFinite(new Date(entry.at).getTime())).sort((a, b) => b.at.localeCompare(a.at));
  }, [selected, movements, canViewStatus, permissions]);
  const newProgrammeOptions = programmesFor(newSchool, newLevel);

  const rows = useMemo(() => files.filter((file) => {
    if (requestedFileNo && file.fileNo.trim().toUpperCase() !== requestedFileNo.trim().toUpperCase()) return false;
    const priorNumbers = canViewStatus ? (file.registrationHistory ?? []).map((registration) => registration.registrationNo).join(" ") : "";
    const discipline = (file.disciplinaryHistory ?? []).map((event) => event.action).join(" ");
    const haystack = `${file.studentName} ${file.admissionNo} ${file.programme} ${file.intake} ${file.studentStatus} ${priorNumbers} ${canViewStatus ? discipline : ""}`.toLowerCase();
    const latestAction = file.disciplinaryHistory?.at(-1)?.action;
    const statusMatches = !statusFilter || (statusFilter === "SUSPENDED" || statusFilter === "EXPELLED" ? latestAction === statusFilter && (statusFilter !== "SUSPENDED" || !suspensionPeriodFilter || String(file.disciplinaryHistory?.at(-1)?.suspensionSemesters ?? "") === suspensionPeriodFilter) : file.studentStatus === statusFilter);
    return haystack.includes(search.toLowerCase()) && statusMatches;
  }).sort((a, b) => a.school.localeCompare(b.school) || a.programme.localeCompare(b.programme) || levelOrder(a.level) - levelOrder(b.level) || a.admissionNo.localeCompare(b.admissionNo, undefined, { numeric: true })), [files, search, statusFilter, suspensionPeriodFilter, canViewStatus, requestedFileNo]);
  const csvMatchIndex = useMemo(() => {
    const byFile = new Map<string, (typeof files)[number]>(); const byId = new Map<string, (typeof files)[number]>(); const byRegistration = new Map<string, (typeof files)[number]>(); const byName = new Map<string, (typeof files)[number]>();
    for (const file of files) {
      byFile.set(file.fileNo.toUpperCase(), file);
      if (file.studentId) byId.set(file.studentId.toUpperCase(), file);
      for (const registration of [file.admissionNo, ...(file.registrationHistory ?? []).map((entry) => entry.registrationNo)]) if (!byRegistration.has(registration.toUpperCase())) byRegistration.set(registration.toUpperCase(), file);
      const name = normalizedPersonName(file.studentName); if (!byName.has(name)) byName.set(name, file);
    }
    return { byFile, byId, byRegistration, byName };
  }, [files]);
  const dataIssues = useMemo(() => {
    const registrationOwners = new Map<string, Set<string>>(); const fileIds = new Set<string>(); const studentIds = new Set<string>();
    let duplicateFileIds = 0; let duplicateStudentIds = 0; let duplicateRegistrations = 0; let unassigned = 0; let invalidLocations = 0; let invalidPrograms = 0;
    for (const file of files) {
      const fileId = file.fileNo.toUpperCase(); if (fileIds.has(fileId)) duplicateFileIds += 1; fileIds.add(fileId);
      if (file.studentId) { const studentId = file.studentId.toUpperCase(); if (studentIds.has(studentId)) duplicateStudentIds += 1; studentIds.add(studentId); }
      for (const registration of [file.admissionNo, ...(file.registrationHistory ?? []).map((entry) => entry.registrationNo)]) { const key = registration.toUpperCase(); const owners = registrationOwners.get(key) ?? new Set<string>(); owners.add(file.fileNo); registrationOwners.set(key, owners); }
      if (!file.location) unassigned += 1;
      else if (!isCanonicalPhysicalLocation(file.location) || !cabinets.some((cabinet) => file.location.startsWith(`${cabinet.code}-`))) invalidLocations += 1;
      if (!resolveProgramme(file.programme, file.school, file.level)) invalidPrograms += 1;
    }
    duplicateRegistrations = [...registrationOwners.values()].filter((owners) => owners.size > 1).length;
    return [{ label: "Duplicate file IDs", count: duplicateFileIds }, { label: "Duplicate student IDs", count: duplicateStudentIds }, { label: "Registration numbers on multiple folders", count: duplicateRegistrations }, { label: "Unassigned files", count: unassigned }, { label: "Invalid shelf positions", count: invalidLocations }, { label: "Unlisted school or programme", count: invalidPrograms }].filter((issue) => issue.count > 0);
  }, [files, cabinets]);
  const possibleDuplicateStudents = useMemo(() => {
    const groups = new Map<string, typeof files>();
    for (const file of files) {
      const key = normalizedPersonName(file.studentName);
      if (key.length < 5) continue;
      const group = groups.get(key) ?? []; group.push(file); groups.set(key, group);
    }
    return [...groups.entries()].filter(([, group]) => group.length > 1).map(([name, group]) => ({ name, files: group })).slice(0, 100);
  }, [files]);
  function saveDuplicateReview(key: string, value: string) {
    const next = { ...duplicateReviews, [key]: value }; setDuplicateReviews(next);
    try { localStorage.setItem("umma-registry-duplicate-reviews-v1", JSON.stringify(next)); } catch { /* Review status remains in this session. */ }
  }

  function saveAcademicStatus(event: FormEvent) {
    event.preventDefault(); if (!selected) return;
    updateStudentStatus(selected.fileNo, status, effectiveMonth, user?.email ?? "Registry officer"); setSaved(true);
  }
  function saveDiscipline(event: FormEvent) {
    event.preventDefault(); if (!selected) return;
    const entry: Omit<DisciplinaryEvent, "eventId" | "recordedAt" | "recordedBy"> = { action: disciplineAction, effectiveMonth: disciplineMonth, ...(disciplineAction === "SUSPENDED" ? { suspensionSemesters: Number(suspensionSemesters) } : {}) };
    addDisciplinaryEvent(selected.fileNo, entry, user?.email ?? "Registry officer"); setSaved(true);
  }
  function addCourseRegistration(event: FormEvent) {
    event.preventDefault(); if (!selected) return;
    const selectedProgramme = resolveProgramme(newProgramme, newSchool, newLevel);
    if (!selectedProgramme) { setCourseMessage("Choose a programme offered by the selected school and qualification."); return; }
    const intake = `${newIntake}${newYear.slice(-2)}`;
    const result = addFiles([{ fileNo: selected.fileNo, studentId: selected.studentId, admissionNo: newRegistrationNo.trim().toUpperCase(), studentName: selected.studentName, programme: selectedProgramme.code, school: newSchool, level: newLevel, intake, year: newYear, location: selected.location }]);
    if (result.error) setCourseMessage(result.error); else { setCourseMessage(`Registration linked to ${selected.admissionNo}. The old course closed; folder ${selected.fileNo} remains at ${selected.location || "its current shelf position"}.`); setNewRegistrationNo(""); }
  }

  async function importCsv(event: ChangeEvent<HTMLInputElement>) {
    const upload = event.target.files?.[0]; event.target.value = ""; setCsvError(""); setCsvMessage(""); setCsvPreview(null); setCsvRowErrors([]);
    if (!upload) return;
    if (upload.size > 10_000_000) { setCsvError("CSV file is too large (10 MB maximum)."); return; }
    try {
      const parsed = parseCsv((await upload.text()).replace(/^\uFEFF/, ""));
      if (parsed.length < 2) throw new Error("CSV needs a header row and at least one student.");
      if (parsed.length > 10_001) throw new Error("Upload up to 10,000 rows at a time.");
      const sourceHeaders = parsed[0]; setCsvSourceHeaders(sourceHeaders);
      const headers = sourceHeaders.map(canonicalCsvHeader);
      const required = ["registrationNo", "studentName", "intake"];
      const missing = required.filter((header) => !headers.includes(header));
      if (missing.length) throw new Error(`Missing columns: ${missing.join(", ")}. Download the template and use its headings.`);
      if (new Set(headers).size !== headers.length) throw new Error("The CSV has duplicate columns after heading normalization. Keep one column for each field.");
      const indexes = Object.fromEntries(headers.map((header, index) => [header, index]));
      const get = (cells: string[], column: string) => cells[indexes[canonicalCsvHeader(column)] ?? -1]?.trim() ?? "";
      const records: NewDemoFile[] = [];
      const rowErrors: { line: number; message: string; values: string[] }[] = [];
      const recordLineByRegistration = new Map<string, number>();
      const seenRegistrations = new Set<string>();
      const seenStudentIds = new Set<string>();
      const seenFileIds = new Set<string>();
      for (const [rowIndex, cells] of parsed.slice(1).entries()) {
        const line = rowIndex + 2;
        try {
        if (cells.length !== headers.length) throw new Error(`Row ${line} has ${cells.length} values but the header has ${headers.length} columns.`);
        const registrationNo = get(cells, "registrationNo").toUpperCase();
        const studentName = get(cells, "studentName");
        const suppliedSchool = get(cells, "school");
        const suppliedLevel = get(cells, "qualification");
        const programmeValue = get(cells, "programme") || registrationNo.split(/[/-]/)[0];
        const selectedProgramme = resolveAcademicRecord(programmeValue, suppliedSchool || undefined, suppliedLevel || undefined);
        const school = selectedProgramme?.school ?? normalizeSchool(suppliedSchool);
        const level = selectedProgramme?.qualification ?? normalizeQualification(suppliedLevel);
        const programme = selectedProgramme?.code ?? "";
        const rawIntake = get(cells, "intake");
        const year = get(cells, "year") || registrationNo.match(/(?:^|\/)(20\d{2})(?:\/|$)/)?.[1] || rawIntake.match(/20\d{2}/)?.[0] || "";
        const intake = normalizeCsvIntake(rawIntake, year);
        const registrationYear = registrationNo.match(/(?:^|\/)(20\d{2})(?:\/|$)/)?.[1];
        if (registrationYear && year && registrationYear !== year) throw new Error(`Row ${line}: registration number year ${registrationYear} does not match academic year ${year}.`);
        const statusValue = get(cells, "academicStatus");
        const normalizedStatus = normalizeCsvStatus(statusValue);
        const studentStatus = normalizedStatus?.status;
        if (!registrationNo || !studentName || !school || !level || !selectedProgramme || !/^(JAN-APR|MAY-AUG|SEP-DEC)\d{2}$/.test(intake) || !/^\d{4}$/.test(year) || !studentStatus || !academicStatuses.includes(studentStatus)) throw new Error(`Row ${line}: check registration, student, programme, intake, year and academic status. Include school or qualification when the programme name is ambiguous.`);
        if (seenRegistrations.has(registrationNo)) throw new Error(`Registration ${registrationNo} is duplicated in this upload (row ${line}).`);
        seenRegistrations.add(registrationNo);
        const studentId = get(cells, "studentId").toUpperCase();
        if (studentId && seenStudentIds.has(studentId)) throw new Error(`Student ID ${studentId} has multiple rows. Upload one current row per student; registration history is carried in its history column.`);
        if (studentId) seenStudentIds.add(studentId);
        const fileId = get(cells, "fileId").toUpperCase();
        if (fileId && !/^[A-Z0-9][A-Z0-9/-]{1,79}$/.test(fileId)) throw new Error(`Row ${line}: permanent file ID contains invalid characters.`);
        if (fileId && seenFileIds.has(fileId)) throw new Error(`Row ${line}: permanent file ID ${fileId} appears more than once in this upload.`);
        if (fileId) seenFileIds.add(fileId);
        const rawAction = get(cells, "disciplinaryAction");
        const action = normalizeCsvDiscipline(rawAction) || normalizedStatus?.discipline || "";
        if (rawAction && !normalizeCsvDiscipline(rawAction)) throw new Error(`Row ${line}: disciplinary action must be Suspension, Suspended, Expulsion or Expelled.`);
        const importedDisciplineHistory = jsonColumn<DisciplinaryEvent[]>(get(cells, "disciplinaryHistoryJson"), `Row ${line} disciplinary history`);
        if (importedDisciplineHistory?.some((item) => !item || typeof item !== "object" || typeof item.eventId !== "string" || !["SUSPENDED", "EXPELLED"].includes(item.action) || !/^\d{4}-\d{2}$/.test(item.effectiveMonth) || typeof item.recordedAt !== "string" || typeof item.recordedBy !== "string" || (item.action === "SUSPENDED" && (!semesterOptions.includes(item.startSemester as (typeof semesterOptions)[number]) || !Number.isInteger(item.suspensionSemesters) || (item.suspensionSemesters ?? 0) < 1 || (item.suspensionSemesters ?? 0) > 3)))) throw new Error(`Row ${line} disciplinary history contains an invalid event.`);
        let disciplineHistory = importedDisciplineHistory;
        if (action && !importedDisciplineHistory?.length) {
          if (action !== "SUSPENDED" && action !== "EXPELLED") throw new Error(`Row ${line}: disciplinary action must be SUSPENDED or EXPELLED.`);
          const startSemesterValue = get(cells, "suspensionSemester").toUpperCase();
          const startSemester = (semesterOptions.find((term) => startSemesterValue.includes(term)) ?? normalizeCsvIntake(startSemesterValue, year).slice(0, 7)) as DisciplinaryEvent["startSemester"];
          const semesters = Number(get(cells, "suspensionSemesters").match(/[1-3]/)?.[0] ?? "");
          if (action === "SUSPENDED" && (!semesterOptions.includes(startSemester as (typeof semesterOptions)[number]) || !Number.isInteger(semesters) || semesters < 1 || semesters > 3)) throw new Error(`Row ${line}: suspension needs a start semester and 1 to 3 semesters.`);
          const effectiveMonth = get(cells, "suspensionStartMonth") || `${year}-01`;
          if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(effectiveMonth)) throw new Error(`Row ${line}: suspension start month must be YYYY-MM.`);
          const event: DisciplinaryEvent = { eventId: `CSV-${Date.now()}-${line}`, action, effectiveMonth, ...(action === "SUSPENDED" ? { startSemester, suspensionSemesters: semesters } : {}), recordedAt: new Date().toISOString(), recordedBy: "CSV import" };
          disciplineHistory = [...(disciplineHistory ?? []), event];
        }
        const historyInput = jsonColumn<StudentRegistration[]>(get(cells, "registrationHistoryJson"), `Row ${line} registration history`);
        const registrationHistory = historyInput?.map((entry) => {
          const historySchool = normalizeSchool(entry.school);
          const historyLevel = normalizeQualification(entry.level);
          const historyProgramme = historySchool && historyLevel ? resolveProgramme(entry.programme, historySchool, historyLevel) : undefined;
          if (!historySchool || !historyLevel || !historyProgramme || typeof entry.registrationNo !== "string" || typeof entry.intake !== "string" || typeof entry.year !== "string" || !academicStatuses.includes(entry.academicStatus) || typeof entry.startMonth !== "string") throw new Error(`Row ${line} registration history contains an invalid or unlisted school/programme/qualification.`);
          return { ...entry, school: historySchool, level: historyLevel, programme: historyProgramme.code };
        });
        records.push({ fileNo: fileId || undefined, studentId: studentId || undefined, admissionNo: registrationNo, studentName, programme, school, level, intake, year, location: get(cells, "location"), studentStatus, registrationHistory, disciplinaryHistory: disciplineHistory });
        recordLineByRegistration.set(registrationNo, line);
        } catch (error) { rowErrors.push({ line, message: error instanceof Error ? error.message : "Invalid row.", values: cells }); }
      }
      const registrationCounts = new Map<string, number>();
      for (const record of records) registrationCounts.set(record.admissionNo.toUpperCase(), (registrationCounts.get(record.admissionNo.toUpperCase()) ?? 0) + 1);
      const duplicateRegistrationRecords = records.filter((record) => (registrationCounts.get(record.admissionNo.toUpperCase()) ?? 0) > 1);
      for (const record of duplicateRegistrationRecords) { const line = recordLineByRegistration.get(record.admissionNo) ?? 2; rowErrors.push({ line, message: `Registration ${record.admissionNo} appears more than once in this upload.`, values: parsed[line - 1] ?? [] }); }
      const importableRecords = records.filter((record) => !duplicateRegistrationRecords.includes(record));
      const newUnlocated = importableRecords.filter((record) => classifyCsvRecord(record) === "New" && !record.location);
      const synthetic = newUnlocated.map((record) => ({ fileNo: `CSV-${record.admissionNo}`, admissionNo: record.admissionNo, school: record.school, programme: record.programme, level: record.level, location: "" }));
      const plan = planFileLocations([...files, ...synthetic], cabinets);
      setCsvLocationPlan(newUnlocated.map((record) => ({ registrationNo: record.admissionNo, location: plan.assignments.get(`CSV-${record.admissionNo}`) ?? null })));
      setCsvCapacityWarning(plan.unplaced ? `${plan.unplaced} new file${plan.unplaced === 1 ? "" : "s"} cannot be placed with current cabinet capacity. Add a cabinet or plan a position before importing.` : "");
      setCsvRowErrors(rowErrors);
      setCsvError(rowErrors.length ? `${rowErrors.length} invalid or duplicate row${rowErrors.length === 1 ? "" : "s"}. Correct them before importing.` : "");
      setCsvPreview(importableRecords);
    } catch (error) { const message = error instanceof Error ? error.message : "Could not read this CSV."; setCsvError(message); setCsvRowErrors([{ line: Number(message.match(/row (\d+)/i)?.[1] ?? 1), message, values: [] }]); }
  }

  function classifyCsvRecord(record: NewDemoFile) {
    const registration = record.admissionNo.toUpperCase();
    const byFile = record.fileNo ? csvMatchIndex.byFile.get(record.fileNo.toUpperCase()) : undefined;
    const byId = record.studentId ? csvMatchIndex.byId.get(record.studentId.toUpperCase()) : undefined;
    const byRegistration = csvMatchIndex.byRegistration.get(registration);
    if ((byFile && byId && byFile.fileNo !== byId.fileNo) || (byFile && byRegistration && byFile.fileNo !== byRegistration.fileNo) || (byId && byRegistration && byId.fileNo !== byRegistration.fileNo)) return "Conflict";
    const match = byId ?? byFile ?? byRegistration;
    if (!match) {
      const possibleNameMatch = !record.fileNo && !record.studentId && csvMatchIndex.byName.has(normalizedPersonName(record.studentName));
      return possibleNameMatch ? "Needs ID" : "New";
    }
    if (record.fileNo && match.fileNo !== record.fileNo && record.studentId !== match.studentId) return "Conflict";
    if (record.studentId && match.studentId && record.studentId !== match.studentId) return "Conflict";
    if (record.fileNo === match.fileNo && !record.studentId && registration !== match.admissionNo.toUpperCase()) return "Conflict";
    return "Existing student";
  }

  async function confirmCsvImport() {
    if (!csvPreview?.length) return;
    const result = await importFilesBatch(csvPreview, user?.email ?? "Registry officer");
    if (result.error) { setCsvError(result.error); return; }
    const placementMessage = permissions.includes("LOCATIONS_WRITE") ? ` · ${result.placed} shelf positions assigned` : " · files without a shelf position need a Registry location manager";
    const rejectedMessage = csvRowErrors.length ? ` · ${csvRowErrors.length} rejected rows remain available to download and correct` : "";
    setCsvMessage(`${result.created} new · ${result.updated} updated${placementMessage}${rejectedMessage}${result.historyError ? ` · ${result.historyError}` : result.batchId ? " · import recorded; undo is available below" : ""}`);
    if (!csvRowErrors.length) setCsvError("");
    setCsvPreview(null);
  }

  function downloadCsvErrors() {
    if (!csvError) return;
    const errors = csvRowErrors.length ? csvRowErrors : [{ line: Number(csvError.match(/row (\d+)/i)?.[1] ?? 1), message: csvError, values: [] }];
    const body = [["Source row", ...csvSourceHeaders, "Import error"].map(csvCell).join(","), ...errors.map((issue) => [String(issue.line), ...csvSourceHeaders.map((_, index) => issue.values[index] ?? ""), issue.message].map(csvCell).join(","))].join("\r\n");
    const url = URL.createObjectURL(new Blob([`\uFEFF${body}`], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = "umma-import-errors.csv"; link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function downloadCsv(sourceRows: typeof files = files, filename = "umma-students.csv") {
    const headers = csvHeaders;
    const exportRows = [...sourceRows].sort((a, b) => a.school.localeCompare(b.school) || a.programme.localeCompare(b.programme) || levelOrder(a.level) - levelOrder(b.level) || a.admissionNo.localeCompare(b.admissionNo, undefined, { numeric: true }));
    const lines = [headers.join(","), ...exportRows.map((file) => {
      const latestDiscipline = file.disciplinaryHistory?.at(-1);
      const values: Record<string, string> = {
        studentId: file.studentId ?? "", fileId: file.fileNo, registrationNo: file.admissionNo, studentName: file.studentName,
        school: SCHOOL_CATALOG.find((item) => item.code === file.school)?.name ?? file.school, programme: programmeLabel(file.programme), qualification: QUALIFICATION_LABELS[file.level ?? "Bachelor"], intake: file.intake,
        year: file.registrationHistory?.find((entry) => entry.registrationNo === file.admissionNo)?.year ?? file.fileNo.match(/\/(\d{4})\//)?.[1] ?? "", academicStatus: canViewStatus ? file.studentStatus : "", disciplinaryAction: canViewStatus ? latestDiscipline?.action ?? "" : "",
        suspensionStartMonth: canViewStatus ? latestDiscipline?.effectiveMonth ?? "" : "", suspensionSemester: canViewStatus ? latestDiscipline?.startSemester ?? "" : "",
        suspensionSemesters: canViewStatus && latestDiscipline?.suspensionSemesters ? String(latestDiscipline.suspensionSemesters) : "", location: file.location,
        registrationHistoryJson: canViewStatus ? JSON.stringify(file.registrationHistory ?? []) : "", disciplinaryHistoryJson: canViewStatus ? JSON.stringify(file.disciplinaryHistory ?? []) : "",
      };
      return headers.map((header) => csvCell(values[header] ?? "")).join(",");
    })];
    const url = URL.createObjectURL(new Blob([`\uFEFF${lines.join("\r\n")}`], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = filename; link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function downloadExcelSheet() {
    const exportRows = [...rows].sort((a, b) => a.school.localeCompare(b.school) || a.programme.localeCompare(b.programme) || levelOrder(a.level) - levelOrder(b.level) || a.admissionNo.localeCompare(b.admissionNo, undefined, { numeric: true }));
    const columns = [
      { title: "Registration number", width: 145, value: (file: typeof files[number]) => file.admissionNo },
      { title: "Student name", width: 190, value: (file: typeof files[number]) => file.studentName },
      { title: "School", width: 220, value: (file: typeof files[number]) => SCHOOL_CATALOG.find((item) => item.code === file.school)?.name ?? file.school },
      { title: "Programme", width: 220, value: (file: typeof files[number]) => programmeLabel(file.programme) },
      { title: "Qualification", width: 155, value: (file: typeof files[number]) => QUALIFICATION_LABELS[file.level ?? "Bachelor"] },
      { title: "Intake", width: 115, value: (file: typeof files[number]) => file.intake },
      { title: "Year", width: 75, value: (file: typeof files[number]) => file.registrationHistory?.find((entry) => entry.registrationNo === file.admissionNo)?.year ?? file.fileNo.match(/\/(\d{4})\//)?.[1] ?? "" },
      { title: "Student ID", width: 200, value: (file: typeof files[number]) => file.studentId ?? "" },
      ...(canViewStatus ? [
        { title: "Academic status", width: 125, value: (file: typeof files[number]) => file.studentStatus },
        { title: "Disciplinary action", width: 145, value: (file: typeof files[number]) => file.disciplinaryHistory?.at(-1)?.action ?? "" },
        { title: "Suspension semesters", width: 145, value: (file: typeof files[number]) => file.disciplinaryHistory?.at(-1)?.suspensionSemesters ? String(file.disciplinaryHistory.at(-1)?.suspensionSemesters) : "" },
      ] : []),
      { title: "Permanent file ID", width: 170, value: (file: typeof files[number]) => file.fileNo },
      { title: "Shelf position", width: 150, value: (file: typeof files[number]) => file.location || "Unassigned" },
      ...(canViewStatus ? [
        { title: "Registration history", width: 380, value: (file: typeof files[number]) => (file.registrationHistory ?? []).map((entry) => `${entry.registrationNo} · ${schoolNames[entry.school] ?? entry.school} · ${programmeLabel(entry.programme)} · ${QUALIFICATION_LABELS[entry.level]} · ${entry.intake} · ${entry.academicStatus} · ${entry.startMonth}${entry.endMonth ? ` to ${entry.endMonth}` : " to current"}${entry.crossReferenceRegistrationNo ? ` · ref ${entry.crossReferenceRegistrationNo}` : ""}`).join("\n") },
        { title: "Disciplinary history", width: 300, value: (file: typeof files[number]) => (file.disciplinaryHistory ?? []).map((entry) => `${entry.action} · ${entry.effectiveMonth}${entry.startSemester ? ` · ${entry.startSemester}` : ""}${entry.suspensionSemesters ? ` · ${entry.suspensionSemesters} semester(s)` : ""} · recorded by ${entry.recordedBy}`).join("\n") },
      ] : []),
    ];
    const body = exportRows.map((file) => `<tr>${columns.map((column) => `<td>${htmlCell(column.value(file))}</td>`).join("")}</tr>`).join("");
    const sheet = `<!doctype html><html><head><meta charset="utf-8"><style>body{font-family:Arial,sans-serif;color:#17345b}h1{font-size:18pt}p{color:#526781}table{border-collapse:collapse}th{background:#17345b;color:#fff;font-weight:bold;text-align:left}th,td{border:1px solid #d5dfeb;padding:8px;vertical-align:top;mso-number-format:"\\@"}td{white-space:normal;mso-wrap-text:yes}tr:nth-child(even) td{background:#f2f6fa}</style></head><body><h1>Umma University · Registry student records</h1><p>${exportRows.length} records · Exported ${new Date().toLocaleDateString()}</p><table><colgroup>${columns.map((column) => `<col style="width:${column.width}px">`).join("")}</colgroup><thead><tr>${columns.map((column) => `<th>${htmlCell(column.title)}</th>`).join("")}</tr></thead><tbody>${body}</tbody></table></body></html>`;
    const url = URL.createObjectURL(new Blob([`\uFEFF${sheet}`], { type: "application/vnd.ms-excel;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = "umma-students.xls"; link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function downloadExcelTemplate() {
    const templateColumns = [
      ["Registration number", 150], ["Student name", 190], ["School (optional if programme is unique)", 240],
      ["Programme code or name", 210], ["Qualification (optional if unique)", 200], ["Intake", 130], ["Year", 80],
      ["Academic status", 140], ["Disciplinary action", 150], ["Suspension start month", 155], ["Suspension starts in", 155], ["Suspension duration (1–3 semesters)", 220],
      ["Student ID (optional)", 145], ["Permanent file ID (optional)", 190], ["Location (optional)", 150],
    ] as const;
    const template = `<!doctype html><html><head><meta charset="utf-8"><style>body{font-family:Arial,sans-serif;color:#17345b}h1{font-size:18pt}p{color:#526781}table{border-collapse:collapse}th,td{border:1px solid #d5dfeb;padding:9px;text-align:left;vertical-align:top;mso-number-format:"\\@"}th{background:#17345b;color:#fff}td{height:24px}</style></head><body><h1>Umma University · Student import template</h1><p>One row per student. Use January–April, May–August or September–December for intake. The system can detect school and qualification from a unique programme code or name. If a programme name is shared, include school and qualification to disambiguate it. Academic status: Current, Graduated, Deferred, Withdrawn, Discontinued, Suspended or Expelled. Suspension needs start month, start intake and duration from 1–3. Leave optional columns blank when unknown.</p><table><colgroup>${templateColumns.map(([, width]) => `<col style="width:${width}px">`).join("")}</colgroup><thead><tr>${templateColumns.map(([title]) => `<th>${htmlCell(title)}</th>`).join("")}</tr></thead><tbody><tr>${templateColumns.map(() => "<td></td>").join("")}</tr></tbody></table></body></html>`;
    const url = URL.createObjectURL(new Blob([`\uFEFF${template}`], { type: "application/vnd.ms-excel;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = "umma-student-import-template.xls"; link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function closeHistory() { setSelectedFileNo(""); setSaved(false); if (searchParams.has("file")) { const next = new URLSearchParams(searchParams); next.delete("file"); setSearchParams(next, { replace: true }); } }

  return <section className="registry-page" aria-labelledby="page-title">
    <div className="registry-heading"><h1 id="page-title">Student records</h1><div className="registry-actions">{permissions.includes("FILES_WRITE") && <Link className="secondary-action" to="/app/files#new-file">Add one</Link>}{permissions.includes("STUDENTS_EXPORT") && <><button className="secondary-action" type="button" onClick={downloadExcelSheet}>Export filtered Excel</button><button className="secondary-action" type="button" onClick={() => downloadCsv(rows, "umma-students-filtered.csv")}>Export filtered CSV</button><button className="secondary-action" type="button" onClick={() => downloadCsv()}>Full CSV backup</button></>}</div></div>
    {permissions.includes("FILES_WRITE") && <section className="csv-tools" id="csv-import" aria-label="Student CSV tools"><label className="secondary-action csv-upload">Import CSV<input type="file" accept=".csv,text/csv" onChange={(event) => void importCsv(event)} disabled={!demoEnabled} /></label><a className="text-action" href={`data:text/csv;charset=utf-8,${encodeURIComponent(`${csvTemplateHeaders.join(",")}\r\n`)}`} download="umma-student-import-template.csv">CSV template</a><button className="text-action" type="button" onClick={downloadExcelTemplate}>Excel template</button><span>Prepare in Excel if convenient, then save as CSV UTF-8 to import. Up to 10,000 students per batch; rows are matched, checked and placed by school, programme and qualification.</span>{csvMessage && <p className="inline-success" role="status">{csvMessage}</p>}</section>}
    {csvError && <div className="csv-error-actions"><p className="inline-error" role="alert">{csvError}</p><button className="text-action" type="button" onClick={downloadCsvErrors}>Download rejected rows</button></div>}{csvPreview && <section className="csv-preview" aria-label="CSV import preview"><header><div><strong>Review import</strong><span>{csvPreview.length} valid rows · {csvPreview.filter((record) => classifyCsvRecord(record) === "New").length} new · {csvPreview.filter((record) => classifyCsvRecord(record) === "Existing student").length} matched · {csvRowErrors.length} rejected</span></div><button className="secondary-action" type="button" onClick={() => setCsvPreview(null)}>Cancel</button></header>{csvCapacityWarning && <p className="inline-error" role="status">{csvCapacityWarning}</p>}{csvRowErrors.length > 0 && <div className="registry-table-wrap"><table className="registry-table"><thead><tr><th>Source row</th><th>Reason rejected</th></tr></thead><tbody>{csvRowErrors.map((issue) => <tr key={`${issue.line}-${issue.message}`}><td>{issue.line}</td><td>{issue.message}</td></tr>)}</tbody></table></div>}<div className="registry-table-wrap"><table className="registry-table"><thead><tr><th>Row</th><th>Registration</th><th>Student</th><th>School / programme</th><th>Qualification</th><th>Planned shelf</th><th>Result</th></tr></thead><tbody>{csvPreview.map((record, index) => <tr key={`${record.admissionNo}-${index}`}><td>{index + 2}</td><td>{record.admissionNo}</td><td>{record.studentName}</td><td>{schoolNames[record.school] ?? record.school} / {programmeLabel(record.programme)}</td><td>{QUALIFICATION_LABELS[record.level ?? "Bachelor"]}</td><td>{csvLocationPlan.find((item) => item.registrationNo === record.admissionNo)?.location ?? (classifyCsvRecord(record) === "Existing student" ? "Current position" : record.location || "No space")}</td><td><span className={`csv-result csv-result-${classifyCsvRecord(record).toLowerCase().replace(" ", "-")}`}>{classifyCsvRecord(record)}</span></td></tr>)}</tbody></table></div><p className="history-note">You can import these valid rows now. Rejected rows stay out of the register; download them, correct the file, and import again. Registration and Student ID checks prevent duplicate records.</p><button className="primary-action" type="button" disabled={!csvPreview.length || csvPreview.some((record) => ["Conflict", "Needs ID"].includes(classifyCsvRecord(record)))} onClick={() => setCsvConfirmOpen(true)}>Review and confirm {csvPreview.length} rows</button></section>}{csvConfirmOpen && csvPreview && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setCsvConfirmOpen(false); }}><section className="registry-modal csv-import-confirm" role="dialog" aria-modal="true" aria-labelledby="csv-import-confirm-title"><button className="modal-close" type="button" aria-label="Close confirmation" onClick={() => setCsvConfirmOpen(false)}>×</button><h2 id="csv-import-confirm-title">Confirm student import</h2><p>Review the changes before writing them to the register.</p><dl><dt>New records</dt><dd>{csvPreview.filter((record) => classifyCsvRecord(record) === "New").length}</dd><dt>Matched records to update</dt><dd>{csvPreview.filter((record) => classifyCsvRecord(record) === "Existing student").length}</dd><dt>Rejected source rows</dt><dd>{csvRowErrors.length}</dd><dt>Files with planned shelf position</dt><dd>{csvLocationPlan.filter((item) => item.location).length}</dd></dl>{csvRowErrors.length > 0 && <p className="inline-error">Rejected rows will not be imported. Download and correct them after this batch.</p>}<div className="registry-actions"><button className="primary-action" type="button" onClick={() => { setCsvConfirmOpen(false); void confirmCsvImport(); }}>Import confirmed rows</button><button className="secondary-action" type="button" onClick={() => setCsvConfirmOpen(false)}>Go back</button></div></section></div>}
    {demoEnabled && <details className="import-history-panel"><summary>Recent imports <span>{importBatches.length}</span></summary>{importBatches.length ? <div className="import-history-list">{importBatches.slice(0, 10).map((batch) => <div className="import-history-row" key={batch.id}><div><strong>{new Date(batch.importedAt).toLocaleString()}</strong><span>{batch.importedBy} · {batch.created} new · {batch.updated} updated · {batch.placed} placed · {batch.status === "ROLLED_BACK" ? "undone" : "saved"}</span>{batch.historyError && <small>{batch.historyError}</small>}</div>{batch.status === "COMPLETED" && batch.rollbackAvailable && <button className="secondary-action" type="button" onClick={async () => { const message = await rollbackImportBatch(batch.id); setRollbackMessage(message ?? "Import rolled back safely."); }}>Undo import</button>}</div>)}</div> : <p className="history-note">Imports made in this browser will appear here.</p>}{rollbackMessage && <p className={rollbackMessage.startsWith("Import rolled") ? "inline-success" : "inline-error"} role="status">{rollbackMessage}</p>}</details>}
    <details className="import-history-panel data-checks-panel"><summary>Data checks <span>{dataIssues.reduce((sum, issue) => sum + issue.count, 0)} issues · {possibleDuplicateStudents.length} possible duplicate name groups</span></summary>{dataIssues.length ? <ul>{dataIssues.map((issue) => <li key={issue.label}><span>{issue.label}</span><strong>{issue.count}</strong></li>)}</ul> : <p className="inline-success">No exact data integrity issues found.</p>}{possibleDuplicateStudents.length > 0 && <section className="duplicate-review"><h3>Possible duplicate students</h3><p>Matching names are review prompts only. Confirm identity using registration numbers and student IDs before taking action.</p><ul>{possibleDuplicateStudents.map((group) => <li key={group.name}><strong>{group.files[0]?.studentName}</strong><span>{group.files.map((file) => `${file.fileNo} · ${file.admissionNo}`).join("; ")}</span><label>Review outcome<select value={duplicateReviews[group.name] ?? ""} onChange={(event) => saveDuplicateReview(group.name, event.target.value)}><option value="">Needs review</option><option value="DISTINCT">Confirmed distinct students</option><option value="DUPLICATE">Confirmed duplicate · follow up</option><option value="RESOLVED">Resolved / records corrected</option></select></label></li>)}</ul></section>}</details>
    <div className="registry-toolbar"><label className="registry-search">Search<input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name, registration number or programme" /></label>{canViewStatus && <label className="filter-label">Academic status<select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="">All statuses</option>{academicStatuses.map((item) => <option key={item}>{item}</option>)}<option value="SUSPENDED">Suspended</option><option value="EXPELLED">Expelled</option></select></label>}</div>
    <div className="registry-table-wrap"><table className="registry-table"><thead><tr><th>Registration</th><th>Student</th><th>School</th><th>Programme</th><th>Level</th>{canViewStatus && <><th>Academic</th><th>Disciplinary</th></>}<th>File ID</th><th>Position</th><th></th></tr></thead><tbody>
      {rows.map((file) => <tr key={file.fileNo}><td><strong>{file.admissionNo}</strong>{canViewStatus && (file.registrationHistory?.length ?? 0) > 1 && <small>{file.registrationHistory?.length} registrations</small>}</td><td>{file.studentName}</td><td>{schoolNames[file.school] ?? file.school}</td><td>{programmeLabel(file.programme)}</td><td>{QUALIFICATION_LABELS[file.level ?? "Bachelor"]}</td>{canViewStatus && <><td>{file.studentStatus}</td><td>{file.disciplinaryHistory?.at(-1)?.action ?? "—"}</td></>}<td>{file.fileNo}</td><td>{file.location || "Unassigned"}</td><td><button className="text-action" type="button" onClick={() => { setSelectedFileNo(file.fileNo); setStatus(file.studentStatus); setEffectiveMonth(new Date().toISOString().slice(0, 7)); setSaved(false); }}>Open record</button></td></tr>)}
    </tbody></table>{rows.length === 0 && <p className="empty-state">No matching students.</p>}</div>
    {selected && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeHistory(); }}><section className="registry-modal student-status-modal" role="dialog" aria-modal="true" aria-labelledby="student-history-title"><button className="modal-close" type="button" aria-label="Close" onClick={closeHistory}>×</button><h2 id="student-history-title">{selected.studentName}</h2><p className="generated-code">Student ID: {selected.studentId} · Physical folder {selected.fileNo} · Current registration {selected.admissionNo} · {selected.location || "Position unassigned"}</p>
      {permissions.includes("ARCHIVE_READ") && <section className="student-softcopy-panel" aria-labelledby="student-softcopy-title"><div className="student-softcopy-heading"><div><h3 id="student-softcopy-title">Softcopy file records</h3><p>Copies stay linked to their physical file and part. Current shelf positions follow moves; each PDF keeps its original location history.</p></div></div>{softcopyLoadError && <p className="inline-error" role="alert">{softcopyLoadError}</p>}{!softcopiesLoaded ? <p className="history-note">Loading linked PDFs...</p> : <div className="student-softcopy-files">{relatedFiles.map((file) => { const copies = selectedSoftcopies.filter((document) => document.fileNo === file.fileNo); const covered = new Set(copies.filter((document) => (document.volumeNumber ?? file.volume) === file.volume).map((document) => document.partCode)); const registrations = [...new Set([file.admissionNo, ...(file.registrationHistory ?? []).map((entry) => entry.registrationNo)])]; return <article className="student-softcopy-file" key={file.fileNo}><header><div><strong>{file.fileNo}</strong><span>Vol. {file.volume} | {file.location || "Position unassigned"}{file.fileStatus === "MISSING" || file.conditionStatus === "MISSING" ? " | physical file marked missing" : ""}</span></div><Link className="text-action" to={`/app/archive?file=${encodeURIComponent(file.fileNo)}`}>Open archive entry</Link></header><nav className="student-softcopy-links" aria-label={`Related records for ${file.fileNo}`}>{permissions.includes("FILES_READ") && <Link to={`/app/files?file=${encodeURIComponent(file.fileNo)}`}>Student file</Link>}{permissions.includes("LOCATIONS_READ") && <Link to={`/app/locations?file=${encodeURIComponent(file.fileNo)}`}>Physical location</Link>}{permissions.includes("MOVEMENTS_READ") && <Link to={`/app/movements?focusFile=${encodeURIComponent(file.fileNo)}`}>Movement history</Link>}</nav>{file.parts.length ? <p className="student-softcopy-coverage">{covered.size} of {file.parts.length} recorded parts have PDFs: {file.parts.map((part) => `Part ${part} ${covered.has(part) ? ": PDF linked" : ": no PDF"}`).join(" | ")}</p> : <p className="student-softcopy-coverage">No physical folder parts are recorded yet. Add the file parts before indexing copies.</p>}{copies.length ? <ul>{copies.map((document) => <li key={document.id}><div><strong>{document.fileName}</strong><span>Vol. {document.volumeNumber ?? file.volume} | Part {document.partCode} | Added {new Date(document.uploadedAt).toLocaleDateString()}</span><small>Registration links: {registrations.join(", ")}</small></div><button className="secondary-action" type="button" onClick={() => openDigitalArchiveDocument(document)}>Open PDF</button></li>)}</ul> : <p className="history-note">No softcopy is indexed for this physical file.</p>}</article>; })}</div>}{relatedFiles.length > 1 && <p className="history-note">Related files were found through the student ID or explicit registration cross-references. Each PDF remains attached to its source file.</p>}</section>}
      <h3>Course history</h3><p className="history-note">A course change, even at the same qualification level, closes the old registration and links both records to this physical folder and shelf position.</p><ol className="student-status-history">{[...(selected.registrationHistory ?? [])].reverse().map((entry) => <li key={entry.registrationNo}><strong>{entry.registrationNo}</strong><span>{schoolNames[entry.school] ?? entry.school} · {programmeLabel(entry.programme)} · {QUALIFICATION_LABELS[entry.level]}</span><small>{entry.intake} · {entry.academicStatus}{entry.endMonth ? ` · closed ${entry.endMonth}` : " · current"}{entry.crossReferenceRegistrationNo ? ` · cross-reference ${entry.crossReferenceRegistrationNo}` : ""}</small></li>)}</ol>
      {canManage && <form className="registry-form status-update-form" onSubmit={addCourseRegistration}><h3>Add course registration</h3><p className="history-note">Use for progression or a different course at the same level; registrations are cross-referenced.</p><p className="progression-preview" aria-live="polite">Close current registration {selected.admissionNo} and link it to {newRegistrationNo.trim() || "the new registration number"} · {programmeLabel(newProgramme)} · {QUALIFICATION_LABELS[newLevel]}. Keep folder {selected.fileNo} at {selected.location || "its current unassigned position"}.</p><div className="form-grid"><label>New registration number<input required value={newRegistrationNo} onChange={(event) => setNewRegistrationNo(event.target.value)} /></label><label>Programme<select required value={newProgramme} onChange={(event) => setNewProgramme(event.target.value)}>{newProgrammeOptions.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}</select></label><label>School<select value={newSchool} onChange={(event) => { const nextSchool = event.target.value; setNewSchool(nextSchool); const options = programmesFor(nextSchool, newLevel); if (!options.some((item) => item.code === newProgramme)) setNewProgramme(options[0]?.code ?? ""); }}>{SCHOOL_CATALOG.map(({ code, name }) => <option key={code} value={code}>{name}</option>)}</select></label><label>Qualification<select value={newLevel} onChange={(event) => { const nextLevel = event.target.value as QualificationLevel; setNewLevel(nextLevel); const options = programmesFor(newSchool, nextLevel); if (!options.some((item) => item.code === newProgramme)) setNewProgramme(options[0]?.code ?? ""); }}>{levels.map((value) => <option key={value} value={value}>{QUALIFICATION_LABELS[value]}</option>)}</select></label><label>Intake<select value={newIntake} onChange={(event) => setNewIntake(event.target.value)}>{semesterOptions.map((value) => <option key={value}>{value}</option>)}</select></label><label>Year<input required pattern="[0-9]{4}" value={newYear} onChange={(event) => setNewYear(event.target.value)} /></label></div>{courseMessage && <p className={courseMessage.startsWith("Registration linked") ? "inline-success" : "inline-error"} role="status">{courseMessage}</p>}<button className="primary-action" type="submit">Add registration</button></form>}
      {canViewStatus && <details className="disciplinary-details"><summary>Disciplinary <span>{selected.disciplinaryHistory?.length ?? 0} records</span></summary>
        {canManage && !saved && <form className="registry-form status-update-form" onSubmit={saveDiscipline}><h3>Add disciplinary action</h3><div className="form-grid"><label>Action<select value={disciplineAction} onChange={(event) => setDisciplineAction(event.target.value as "SUSPENDED" | "EXPELLED")}><option value="SUSPENDED">Suspension</option><option value="EXPELLED">Expulsion</option></select></label>{disciplineAction === "SUSPENDED" && <label>Suspension period<select required value={suspensionSemesters} onChange={(event) => setSuspensionSemesters(event.target.value)}><option value="1">1 semester</option><option value="2">2 semesters</option><option value="3">3 semesters</option></select></label>}<label>Effective month<input required type="month" value={disciplineMonth} onChange={(event) => setDisciplineMonth(event.target.value)} /></label></div><button className="primary-action" type="submit">Save disciplinary action</button></form>}
        <h3>History</h3>{selected.disciplinaryHistory?.length ? <ol className="student-status-history">{[...selected.disciplinaryHistory].reverse().map((event) => <li key={event.eventId}><strong>{event.action === "SUSPENDED" ? "Suspension" : "Expulsion"}</strong><span>{event.effectiveMonth}{event.startSemester ? ` · ${event.startSemester}` : ""}{event.suspensionSemesters ? ` · ${event.suspensionSemesters} semester(s)` : ""}</span><small>Recorded by {event.recordedBy}</small></li>)}</ol> : <p className="empty-state">No disciplinary actions recorded.</p>}
      </details>}
      {canManage && !saved && <><form className="registry-form status-update-form" onSubmit={saveAcademicStatus}><h3>Academic status</h3><div className="form-grid"><label>Status<select value={status} onChange={(event) => setStatus(event.target.value as AcademicStatus)}>{academicStatuses.map((item) => <option key={item}>{item}</option>)}</select></label><label>Effective month<input required type="month" value={effectiveMonth} onChange={(event) => setEffectiveMonth(event.target.value)} /></label></div><button className="primary-action" type="submit">Save status</button></form>
</>}
      {saved && <p className="inline-success" role="status">Record saved.</p>}<section className="student-activity-timeline" aria-labelledby="student-activity-title"><h3 id="student-activity-title">Record activity</h3>{selectedTimeline.length ? <ol>{selectedTimeline.map((entry, index) => <li key={`${entry.at}-${entry.title}-${index}`}><strong>{entry.title}</strong><span>{entry.detail}</span><small>{new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(entry.at))}</small></li>)}</ol> : <p className="empty-state">No recorded activity is available for your role.</p>}</section>
    </section></div>}
  </section>;
}
