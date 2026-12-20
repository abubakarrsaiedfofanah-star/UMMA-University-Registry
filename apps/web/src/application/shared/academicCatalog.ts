export const SCHOOL_CATALOG = [
  { code: "SBIT", name: "School of Business and Technology", shortName: "Business and Technology" },
  { code: "SESS", name: "School of Education and Social Sciences", shortName: "Education and Social Sciences", aliases: ["School of Education and Social Science", "Education and Social Science"] },
  { code: "SONAM", name: "School of Nursing", shortName: "Nursing" },
  { code: "SLS", name: "School of Law", shortName: "Law" },
  { code: "SSIS", name: "School of Sharia", shortName: "Sharia" },
] as const;

export type SchoolCode = (typeof SCHOOL_CATALOG)[number]["code"];
export type QualificationLevel = "Artisan / TVET" | "Certificate" | "Diploma" | "Bachelor" | "Postgraduate Diploma" | "Masters" | "PhD";

export const QUALIFICATION_LEVELS: QualificationLevel[] = ["Artisan / TVET", "Certificate", "Diploma", "Bachelor", "Postgraduate Diploma", "Masters", "PhD"];
export const QUALIFICATION_LABELS: Record<QualificationLevel, string> = {
  "Artisan / TVET": "Artisan / TVET",
  Certificate: "Certificate",
  Diploma: "Diploma",
  Bachelor: "Bachelor",
  "Postgraduate Diploma": "Postgraduate Diploma",
  Masters: "Master's Degree",
  PhD: "PhD",
};

export interface ProgrammeOption {
  code: string;
  name: string;
  school: SchoolCode;
  qualification: QualificationLevel;
  aliases?: string[];
  active?: boolean;
}

// This list follows the programme summary supplied for the five schools.
// The PhD qualification is available as a record category, but has no programme listed.
export const PROGRAMME_CATALOG: ProgrammeOption[] = [
  { code: "AICT", name: "ICT", school: "SBIT", qualification: "Artisan / TVET" },
  { code: "ASW", name: "Social Work", school: "SESS", qualification: "Artisan / TVET" },
  { code: "AFD", name: "Fashion Design", school: "SBIT", qualification: "Artisan / TVET" },
  { code: "AEE", name: "Electrical Engineering", school: "SBIT", qualification: "Artisan / TVET" },
  { code: "CICT", name: "ICT", school: "SBIT", qualification: "Certificate" },
  { code: "CBM", name: "Business Management", school: "SBIT", qualification: "Certificate" },
  { code: "CHRM", name: "HR Management", school: "SBIT", qualification: "Certificate" },
  { code: "CSCM", name: "Supply Chain Management", school: "SBIT", qualification: "Certificate" },
  { code: "CBIT", name: "Business IT", school: "SBIT", qualification: "Certificate" },
  { code: "CAIS", name: "Arabic and Islamic Studies", school: "SSIS", qualification: "Certificate" },
  { code: "CCH", name: "Community Health", school: "SONAM", qualification: "Certificate" },
  { code: "CECE", name: "Early Childhood Education (legacy record)", school: "SESS", qualification: "Certificate", active: false },
  { code: "DICT", name: "ICT", school: "SBIT", qualification: "Diploma", aliases: ["DIPICT"] },
  { code: "DBM", name: "Business Management", school: "SBIT", qualification: "Diploma" },
  { code: "DBIT", name: "Business IT", school: "SBIT", qualification: "Diploma" },
  { code: "DHRM", name: "HR Management", school: "SBIT", qualification: "Diploma" },
  { code: "DSCM", name: "Supply Chain Management", school: "SBIT", qualification: "Diploma" },
  { code: "DIBF", name: "Islamic Banking and Finance", school: "SSIS", qualification: "Diploma" },
  { code: "DAIS", name: "Arabic and Islamic Studies", school: "SSIS", qualification: "Diploma" },
  { code: "DECDE", name: "Diploma in Early Childhood Development Education (ECDE)", school: "SESS", qualification: "Diploma", aliases: ["DECE", "DIP ECDE"] },
  { code: "DCH", name: "Community Health", school: "SONAM", qualification: "Diploma" },
  { code: "BCS", name: "Computer Science", school: "SBIT", qualification: "Bachelor" },
  { code: "BIT", name: "Information Technology", school: "SBIT", qualification: "Bachelor", aliases: ["BSCIT"] },
  { code: "BSIT", name: "Business Information Technology", school: "SBIT", qualification: "Bachelor", aliases: ["BBIT"] },
  { code: "BCOM", name: "Commerce", school: "SBIT", qualification: "Bachelor" },
  { code: "BBM", name: "Business Management", school: "SBIT", qualification: "Bachelor" },
  { code: "BIS", name: "Islamic Studies", school: "SSIS", qualification: "Bachelor" },
  { code: "BISH", name: "Islamic Sharia", school: "SSIS", qualification: "Bachelor" },
  { code: "BEDART", name: "Bachelor of Education (Arts)", school: "SESS", qualification: "Bachelor", aliases: ["BEDARTS", "BACHELOR OF EDUCATION ARTS"] },
  { code: "BEDSCI", name: "Bachelor of Education (Science)", school: "SESS", qualification: "Bachelor", aliases: ["BEDSCIENCE", "BACHELOR OF EDUCATION SCIENCE"] },
  { code: "BED", name: "Education (Arts and Science) (legacy combined record)", school: "SESS", qualification: "Bachelor", active: false },
  { code: "LLB", name: "Law and Sharia", school: "SLS", qualification: "Bachelor" },
  { code: "BNS", name: "Nursing", school: "SONAM", qualification: "Bachelor" },
  { code: "PGDE", name: "Postgraduate Diploma in Education (PGDE)", school: "SESS", qualification: "Postgraduate Diploma" },
  { code: "MBA", name: "MBA", school: "SBIT", qualification: "Masters" },
  { code: "MAIS", name: "MA in Islamic Studies", school: "SSIS", qualification: "Masters" },
  { code: "MED", name: "Master of Education (M.Ed.)", school: "SESS", qualification: "Masters", aliases: ["M.Ed.", "M Ed", "Master of Education"] },
];

function normalized(value: string) {
  return value.normalize("NFKD").toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}

export function normalizeQualification(value: string): QualificationLevel | null {
  const key = normalized(value);
  const aliases: Record<string, QualificationLevel> = {
    "artisan tvet": "Artisan / TVET", artisan: "Artisan / TVET", tvet: "Artisan / TVET",
    certificate: "Certificate", diploma: "Diploma", bachelor: "Bachelor", "bachelors degree": "Bachelor", degree: "Bachelor",
    "postgraduate diploma": "Postgraduate Diploma", pgd: "Postgraduate Diploma", pgde: "Postgraduate Diploma",
    masters: "Masters", "masters degree": "Masters", "master degree": "Masters", "master s degree": "Masters", mba: "Masters", phd: "PhD", doctorate: "PhD",
  };
  return aliases[key] ?? null;
}

export function normalizeSchool(value: string): SchoolCode | null {
  const key = normalized(value);
  const school = SCHOOL_CATALOG.find((item) => [item.code, item.name, item.shortName].some((candidate) => normalized(candidate) === key));
  return school?.code ?? null;
}

export function programmesFor(school?: string, qualification?: string) {
  const level = qualification ? normalizeQualification(qualification) : null;
  return PROGRAMME_CATALOG.filter((item) => item.active !== false && (!school || item.school === school) && (!level || item.qualification === level));
}

export function resolveProgramme(value: string, school?: string, qualification?: string) {
  const key = normalized(value);
  const level = qualification ? normalizeQualification(qualification) : null;
  const normalizedSchool = school ? normalizeSchool(school) : null;
  return PROGRAMME_CATALOG.find((item) => (!school || item.school === normalizedSchool) && (!level || item.qualification === level) && [item.code, item.name, ...(item.aliases ?? [])].some((candidate) => normalized(candidate) === key));
}

export function resolveAcademicRecord(programme: string, school?: string, qualification?: string) {
  const key = normalized(programme);
  const knownSchool = school ? normalizeSchool(school) : null;
  const knownLevel = qualification ? normalizeQualification(qualification) : null;
  if ((school && !knownSchool) || (qualification && !knownLevel)) return null;
  const candidates = PROGRAMME_CATALOG.filter((item) =>
    (!knownSchool || item.school === knownSchool) &&
    (!knownLevel || item.qualification === knownLevel) &&
    [item.code, item.name, ...(item.aliases ?? [])].some((candidate) => normalized(candidate) === key),
  );
  return candidates.length === 1 ? candidates[0] : null;
}

export function programmeMatches(value: string, selectedCode: string) {
  const selected = resolveProgramme(selectedCode);
  if (!selected) return value.toUpperCase() === selectedCode.toUpperCase();
  return [selected.code, ...(selected.aliases ?? [])].some((candidate) => candidate.toUpperCase() === value.toUpperCase());
}

export function programmeLabel(value: string) {
  return resolveProgramme(value)?.name ?? value;
}
