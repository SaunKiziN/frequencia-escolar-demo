import type { CivilDate, SchoolCalendarException, SchoolWeekDay } from "@/lib/types";

const weekDayLabels = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const schoolTimeZone = "America/Sao_Paulo";
const schoolDateFormatter = new Intl.DateTimeFormat("en-US", {
  day: "2-digit",
  month: "2-digit",
  timeZone: schoolTimeZone,
  year: "numeric",
});

export function parseCivilDate(date: CivilDate): Date {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function toCivilDate(date: Date): CivilDate {
  const calendarYear = date.getFullYear();
  if (!Number.isFinite(calendarYear)) throw new RangeError("Invalid time value");
  const year = String(calendarYear > 0 ? calendarYear : 1 - calendarYear).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function addCivilDays(date: CivilDate, amount: number): CivilDate {
  const day = parseCivilDate(date);
  day.setDate(day.getDate() + amount);
  return toCivilDate(day);
}

export function getTodayCivilDate(now = new Date()): CivilDate {
  const parts = schoolDateFormatter.formatToParts(now);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;

  if (!year || !month || !day) {
    throw new Error("Não foi possível determinar a data civil no fuso escolar.");
  }

  return `${year}-${month}-${day}`;
}

export function isValidCivilDate(date: unknown): date is CivilDate {
  return typeof date === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    toCivilDate(parseCivilDate(date)) === date;
}

export function getSchoolWeekStart(date: CivilDate): CivilDate {
  const dayOfWeek = parseCivilDate(date).getDay();
  return addCivilDays(date, -((dayOfWeek + 6) % 7));
}

export function getSchoolWeekEnd(weekStart: CivilDate): CivilDate {
  return addCivilDays(weekStart, 4);
}

export function getCalendarWeekEnd(weekStart: CivilDate): CivilDate {
  return addCivilDays(weekStart, 6);
}

export function addSchoolWeeks(weekStart: CivilDate, amount: number): CivilDate {
  return getSchoolWeekStart(addCivilDays(weekStart, amount * 7));
}

export function isDateInSchoolWeek(date: CivilDate, weekStart: CivilDate): boolean {
  const weekEnd = getSchoolWeekEnd(weekStart);
  return date >= weekStart && date <= weekEnd;
}

export function getSchoolWeekDays(weekStart: CivilDate): CivilDate[] {
  return Array.from({ length: 5 }, (_, index) =>
    addCivilDays(weekStart, index),
  );
}

export function getCalendarWeekDays(weekStart: CivilDate): CivilDate[] {
  return Array.from({ length: 7 }, (_, index) =>
    addCivilDays(weekStart, index),
  );
}

export function getSchoolWeekDayLabel(date: CivilDate): string {
  return weekDayLabels[parseCivilDate(date).getDay()] ?? "";
}

export function isSchoolDay(date: CivilDate): boolean {
  const day = parseCivilDate(date).getDay();
  return day >= 1 && day <= 5;
}

function getActiveExceptionForDate(
  date: CivilDate,
  exceptions: SchoolCalendarException[],
) {
  return exceptions.find((exception) => exception.ativa && exception.data === date) ?? null;
}

export function getSchoolDayInfo(
  date: CivilDate,
  exceptions: SchoolCalendarException[],
): SchoolWeekDay {
  const excecao = getActiveExceptionForDate(date, exceptions);
  const letivoPadrao = isSchoolDay(date);
  const letivo = excecao
    ? excecao.tipo === "extra_school_day"
    : letivoPadrao;

  return {
    data: date,
    label: getSchoolWeekDayLabel(date),
    letivoPadrao,
    letivo,
    excecao,
  };
}

export function getSchoolDaysForWeek(
  weekStart: CivilDate,
  exceptions: SchoolCalendarException[],
): SchoolWeekDay[] {
  return getCalendarWeekDays(weekStart)
    .map((date) => getSchoolDayInfo(date, exceptions))
    .filter((day) => day.letivoPadrao || day.letivo || Boolean(day.excecao));
}

export function getSchoolWeekDisplayEnd(
  weekStart: CivilDate,
  exceptions: SchoolCalendarException[],
): CivilDate {
  const weekEnd = getSchoolWeekEnd(weekStart);
  const extraWeekendDays = exceptions
    .filter(
      (exception) =>
        exception.ativa &&
        exception.tipo === "extra_school_day" &&
        exception.data > weekEnd &&
        exception.data <= getCalendarWeekEnd(weekStart),
    )
    .map((exception) => exception.data)
    .sort();

  return extraWeekendDays.at(-1) ?? weekEnd;
}
