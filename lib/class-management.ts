import { getTodayCivilDate, isValidCivilDate } from "@/lib/school-calendar";
import type { SchoolShift } from "@/lib/types";

export const schoolShiftLabels: Record<SchoolShift, string> = {
  morning: "Manhã",
  afternoon: "Tarde",
  night: "Noite",
  full_time: "Integral",
};

export function isSchoolShift(value: unknown): value is SchoolShift {
  return typeof value === "string" && Object.hasOwn(schoolShiftLabels, value);
}

export function validateEnrollmentEffectiveDate(
  value: unknown,
  academicYear: number,
  today = getTodayCivilDate(),
): string | null {
  if (typeof value !== "string" || !isValidCivilDate(value)) {
    return "Informe uma data válida.";
  }

  if (value < `${academicYear}-01-01` || value > `${academicYear}-12-31`) {
    return `A data precisa pertencer ao ano letivo ${academicYear}.`;
  }

  if (value > today) {
    return "A data efetiva não pode estar no futuro.";
  }

  return null;
}
