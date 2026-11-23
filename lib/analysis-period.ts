import type { CivilDate } from "@/lib/types";

export type AnalysisPeriod =
  | { kind: "week"; anchor: CivilDate }
  | { kind: "month"; anchor: CivilDate }
  | { kind: "custom"; start: CivilDate; end: CivilDate };

type Search = Record<string, string | string[] | undefined>;

export const periodLabels = { week: "Semana", month: "Mês", custom: "Intervalo personalizado" };

function first(value: Search[string]) {
  return Array.isArray(value) ? value[0] : value;
}

export function resolveAnalysisPeriod(search: Search, fallback: CivilDate): AnalysisPeriod {
  const kind = first(search.periodo);
  if (kind === "custom") return { kind, start: first(search.inicio) ?? "", end: first(search.fim) ?? "" };
  if (kind === "month") return { kind, anchor: first(search.mes) ?? "" };
  const week = first(search.semana);
  return { kind: "week", anchor: isAnalysisDate(week) ? week : fallback };
}

export function analysisHref(path: "/" | "/relatorios", period: AnalysisPeriod, extra = "") {
  const params = period.kind === "custom"
    ? { periodo: "custom", inicio: period.start, fim: period.end }
    : period.kind === "month" ? { periodo: "month", mes: period.anchor } : { semana: period.anchor };
  return `${path}?${new URLSearchParams(Object.entries(params))}${extra ? "&" + extra : ""}`;
}

export function shiftAnalysisMonth(date: CivilDate, amount: number) {
  const month = new Date(civilStamp(date.slice(0, 7) + "-01"));
  month.setUTCMonth(month.getUTCMonth() + amount);
  return month.toISOString().slice(0, 10);
}

export function civilStamp(date: CivilDate) {
  return Date.parse(`${date}T00:00:00Z`);
}

export function shiftCivilDate(date: CivilDate, days: number): CivilDate {
  return new Date(civilStamp(date) + days * 86_400_000).toISOString().slice(0, 10);
}

export function isAnalysisDate(date: unknown): date is CivilDate {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const stamp = civilStamp(date);
  return Number.isFinite(stamp) && new Date(stamp).toISOString().slice(0, 10) === date;
}

export function analysisWeekStart(date: CivilDate) {
  const weekday = new Date(civilStamp(date)).getUTCDay();
  return shiftCivilDate(date, -((weekday + 6) % 7));
}

export function analysisPeriodError(period: AnalysisPeriod) {
  const start = period.kind === "custom" ? period.start : period.anchor;
  const end = period.kind === "custom" ? period.end : period.anchor;
  if (!isAnalysisDate(start) || !isAnalysisDate(end)) return "Informe datas válidas para consultar o período.";
  if ([start, end].some((date) => date < "2000-01-01" || date > "2100-12-31")) return "Escolha datas entre 2000 e 2100.";
  if (start > end) return "A data final deve ser igual ou posterior à inicial.";
  if (start.slice(0, 4) !== end.slice(0, 4)) return "Escolha início e fim no mesmo ano letivo.";
  return null;
}

export function formatAnalysisDate(date: CivilDate) {
  return date.split("-").reverse().join("/");
}

export function formatAnalysisRange(start: CivilDate, end: CivilDate) {
  return `${formatAnalysisDate(start)} a ${formatAnalysisDate(end)}`;
}

export function analysisAnchor(period: AnalysisPeriod) {
  return period.kind === "custom" ? period.start : period.anchor;
}

export function analyzeWeekNavigation(anchor: CivilDate) {
  return { previousDate: shiftCivilDate(anchor, -7), nextDate: shiftCivilDate(anchor, 7) };
}

