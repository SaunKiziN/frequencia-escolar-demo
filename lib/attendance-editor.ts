import type { AttendanceRecord, CivilDate } from "@/lib/types";

export type AttendanceEditor = {
  records: AttendanceRecord[];
  values: Record<string, string>;
  // A successful request may have changed the server even when a subsequent
  // edit returns to the old displayed value. Such an edit must still be sent.
  forced: string[];
};

export type AttendanceAcknowledgement = Record<string, {
  value: string;
  id: string | null;
  revision: number | null;
}>;

export function synchronizeAttendanceEditor(
  current: AttendanceEditor,
  incoming: AttendanceRecord[],
  classIds: string[],
  date: CivilDate,
  acknowledged: AttendanceAcknowledgement = {},
): AttendanceEditor {
  let records = [...incoming];
  const values = { ...current.values };
  const forced = new Set(current.forced);
  const activeIds = new Set(classIds);
  for (const id of new Set([...classIds, ...Object.keys(current.values)])) {
    const original = current.records.find(row => row.data === date && row.turmaId === id);
    const latest = incoming.find(row => row.data === date && row.turmaId === id);
    const base = original ? String(original.presentes) : "";
    const value = current.values[id] ?? "";
    const ack = acknowledged[id];
    const matchesAck = ack && ack.id === (original?.id ?? null) &&
      ack.revision === (original?.revision ?? null);
    const dirty = matchesAck ? value !== ack.value : forced.has(id) || value !== base;
    if (dirty) {
      // Preserve the entire precondition, not just the displayed number.
      records = records.filter(row => !(row.data === date && row.turmaId === id));
      if (original) records.push(original);
      if (matchesAck) forced.add(id);
    } else {
      if (activeIds.has(id)) values[id] = latest ? String(latest.presentes) : "";
      else delete values[id];
      forced.delete(id);
    }
  }
  return { records, values, forced: [...forced] };
}
