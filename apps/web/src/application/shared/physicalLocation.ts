export type PhysicalLocation = {
  cabinetCode: string;
  cabinetNumber: number;
  sectionNumber: number;
  positionNumber: number;
};

export type PhysicalLocationHistoryEntry = { oldLocation: string; newLocation: string; changedAt: string; reason: string };

export function meaningfulLocationHistory<T extends PhysicalLocationHistoryEntry>(entries: T[]): T[] {
  const seen = new Set<string>();
  return entries.filter((entry) => {
    const oldLocation = entry.oldLocation.trim().toUpperCase();
    const newLocation = entry.newLocation.trim().toUpperCase();
    if (oldLocation === newLocation) return false;
    const key = `${entry.changedAt}\u0000${oldLocation}\u0000${newLocation}\u0000${entry.reason}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function formatPhysicalLocation(location: Pick<PhysicalLocation, "cabinetNumber" | "sectionNumber" | "positionNumber">): string {
  return `C${String(location.cabinetNumber).padStart(2, "0")}-S${String(location.sectionNumber).padStart(2, "0")}-P${String(location.positionNumber).padStart(3, "0")}`;
}

export function parsePhysicalLocation(value: string | null | undefined): PhysicalLocation | null {
  const match = value?.trim().toUpperCase().match(/^C(\d+)-S(\d+)-P(\d+)$/);
  if (!match) return null;
  const cabinetNumber = Number(match[1]);
  const sectionNumber = Number(match[2]);
  const positionNumber = Number(match[3]);
  if (!Number.isSafeInteger(cabinetNumber) || cabinetNumber < 1 || !Number.isInteger(sectionNumber) || sectionNumber < 1 || sectionNumber > 6 || !Number.isInteger(positionNumber) || positionNumber < 1 || positionNumber > 60) return null;
  return { cabinetCode: `C${String(cabinetNumber).padStart(2, "0")}`, cabinetNumber, sectionNumber, positionNumber };
}

export function normalizePhysicalLocation(value: string): string {
  const match = value.trim().toUpperCase().match(/C(\d+)-S(\d+)-P(\d+)/);
  if (!match) return "";
  const parsed = parsePhysicalLocation(`C${match[1]}-S${match[2]}-P${match[3]}`);
  return parsed ? formatPhysicalLocation(parsed) : "";
}

export function isCanonicalPhysicalLocation(value: string): boolean {
  const parsed = parsePhysicalLocation(value);
  return Boolean(parsed && value.trim().toUpperCase() === formatPhysicalLocation(parsed));
}
