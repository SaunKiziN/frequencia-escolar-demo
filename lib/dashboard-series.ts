import { calculateFrequency, isValidRecord } from "@/lib/attendance";
import type { AttendanceRecord, CivilDate, SchoolWeekDay } from "@/lib/types";

export function getDailyFrequency(days: SchoolWeekDay[], records: AttendanceRecord[]) {
  const totals = new Map<CivilDate, { present: number; enrolled: number }>();

  for (const record of records) {
    if (!isValidRecord(record)) continue;
    const total = totals.get(record.data) ?? { present: 0, enrolled: 0 };
    total.present += record.presentes;
    total.enrolled += record.matriculadosNaData;
    totals.set(record.data, total);
  }

  return days.map((day) => {
    const total = totals.get(day.data);
    return {
      ...day,
      frequency: total ? calculateFrequency(total.present, total.enrolled) : null,
      present: total?.present ?? 0,
      enrolled: total?.enrolled ?? 0,
    };
  });
}

