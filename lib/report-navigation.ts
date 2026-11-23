import { addDays } from "date-fns";
import { isValidCivilDate, parseCivilDate, toCivilDate } from "@/lib/date-utils";
import type { CivilDate } from "@/lib/types";

export function resolveReportDate(value: string | string[] | undefined, fallback: CivilDate): CivilDate {
  const date = Array.isArray(value) ? value[0] : value;
  return isValidCivilDate(date) ? date : fallback;
}

export function parseReportDateInput(value: string): CivilDate | null {
  const match = value.trim().match(/^(?:(\d{2})\/(\d{2})\/(\d{4})|(\d{2})(\d{2})(\d{4}))$/);
  if (!match) return null;
  const date = `${match[3] ?? match[6]}-${match[2] ?? match[5]}-${match[1] ?? match[4]}`;
  return isValidCivilDate(date) ? date : null;
}

export function getReportNavigation(selectedDate: CivilDate, todayDate: CivilDate) {
  const anchor = parseCivilDate(selectedDate);

  return {
    previousDate: toCivilDate(addDays(anchor, -7)),
    nextDate: toCivilDate(addDays(anchor, 7)),
    isToday: selectedDate === todayDate,
  };
}
