import type { QualificationLevel } from "./academicCatalog";

export type LocationPlanFile = { fileNo: string; admissionNo: string; school: string; programme: string; level?: QualificationLevel; location: string };
export type LocationPlanCabinet = { code: string };

/** Mirrors RegistryDemoContext's group-aware allocation order for an import preview. */
export function planFileLocations(files: LocationPlanFile[], cabinets: LocationPlanCabinet[]) {
  const group = (file: LocationPlanFile) => `${file.school}\u0000${file.programme}\u0000${file.level ?? "Bachelor"}`;
  const slots = cabinets.flatMap((cabinet) => Array.from({ length: 6 }, (_, index) => ({ cabinet: cabinet.code, section: index + 1, count: 0, positions: new Set<number>(), groups: new Map<string, number>() })));
  const slotByKey = new Map(slots.map((slot) => [`${slot.cabinet}-S${String(slot.section).padStart(2, "0")}`, slot]));
  for (const file of files) {
    const match = file.location.match(/^C(\d+)-S(\d+)-P(\d+)$/);
    if (!match) continue;
    const slot = slotByKey.get(`C${match[1]}-S${String(Number(match[2])).padStart(2, "0")}`); const position = Number(match[3]);
    if (!slot || position < 1 || position > 60 || slot.positions.has(position)) continue;
    slot.positions.add(position); slot.count += 1; const key = group(file); slot.groups.set(key, (slot.groups.get(key) ?? 0) + 1);
  }
  const pending = files.filter((file) => !/^C\d+-S0[1-6]-P0(?:0[1-9]|[1-5]\d|60)$/.test(file.location)).sort((a, b) => a.school.localeCompare(b.school) || a.programme.localeCompare(b.programme) || (a.level ?? "Bachelor").localeCompare(b.level ?? "Bachelor") || a.admissionNo.localeCompare(b.admissionNo, undefined, { numeric: true }));
  const assignments = new Map<string, string>();
  for (const file of pending) {
    const key = group(file);
    const target = slots.filter((slot) => slot.count < 60).sort((a, b) => Number(b.groups.has(key)) - Number(a.groups.has(key)) || b.count - a.count || Number(a.cabinet.slice(1)) - Number(b.cabinet.slice(1)) || a.section - b.section)[0];
    if (!target) continue;
    let position = 1; while (target.positions.has(position) && position <= 60) position += 1;
    if (position > 60) continue;
    target.positions.add(position); target.count += 1; target.groups.set(key, (target.groups.get(key) ?? 0) + 1);
    assignments.set(file.fileNo, `${target.cabinet}-S${String(target.section).padStart(2, "0")}-P${String(position).padStart(3, "0")}`);
  }
  return { assignments, unplaced: pending.length - assignments.size };
}
