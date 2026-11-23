import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { getSchoolWeekEnd, parseCivilDate } from "@/lib/school-calendar";
import type { CivilDate } from "@/lib/types";

export * from "@/lib/school-calendar";

export function formatCivilDate(date: CivilDate): string {
  return format(parseCivilDate(date), "dd/MM/yyyy", { locale: ptBR });
}

export function formatLongCivilDate(date: CivilDate): string {
  return format(parseCivilDate(date), "EEEE, d 'de' MMMM 'de' yyyy", {
    locale: ptBR,
  });
}

export function formatDateRange(startDate: CivilDate, endDate: CivilDate): string {
  return `${formatCivilDate(startDate)} a ${formatCivilDate(endDate)}`;
}

export function formatWeekRange(weekStart: CivilDate): string {
  return formatDateRange(weekStart, getSchoolWeekEnd(weekStart));
}
