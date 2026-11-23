import { formatDecimal, formatPercent } from "@/lib/attendance";
import { formatAnalysisDate, formatAnalysisRange, type AnalysisPeriod } from "@/lib/analysis-period";
import { demoName, demoSlug } from "@/lib/demo-brand";
import type { CivilDate, WeeklySummary } from "@/lib/types";

function escapeCsv(value: string | number): string {
  const text = String(value);
  const formulaLike = typeof value === "string" &&
    (/^\s*[\t\r\n]/u.test(text) || /^[\s\u200b-\u200f\u202a-\u202e\u2060-\u206f]*[=+\-@＝＋－＠]/u.test(text));
  const normalized = formulaLike ? "'" + text : text;

  if (formulaLike || /[;"\r\n]/.test(normalized)) {
    return `"${normalized.replaceAll('"', '""')}"`;
  }

  return normalized;
}

export function buildAttendanceCsv(summary: WeeklySummary, kind: AnalysisPeriod["kind"]): string {
  const title = { week: "semanal", month: "mensal", custom: "por intervalo" }[kind];
  const rows: (string | number)[][] = [
    [`${demoName} | Relatório ${title}`],
    ["Período", formatAnalysisRange(summary.inicio, summary.fim)],
    ["Dados", "Cenário demonstrativo"],
    ["Frequência geral", formatPercent(summary.frequencia)],
    ["Média geral de presentes", formatDecimal(summary.mediaPresentes)],
    ["Registros considerados", summary.registros],
    ["Total de presentes", summary.presentes],
    ["Total de matrículas nos lançamentos", summary.matriculados],
    [],
    [
      "Turma",
      "Média de matriculados no período",
      "Média de presentes",
      "Frequência",
      "Registros considerados",
      "Total de presentes",
      "Total de matrículas nos lançamentos",
      "Situação",
    ],
    ...summary.porTurma.map((item) => [
      item.turma.nome,
      formatDecimal(item.mediaMatriculados),
      formatDecimal(item.mediaPresentes),
      formatPercent(item.frequencia),
      item.registros,
      item.registros > 0 ? item.presentes : "",
      item.registros > 0 ? item.matriculados : "",
      item.turma.ativa ? "Ativa" : "Arquivada",
    ]),
  ];

  return rows.map((row) => row.map(escapeCsv).join(";")).join("\r\n");
}

export function makeAttendanceCsvFilename(from: CivilDate, to: CivilDate, kind: AnalysisPeriod["kind"]) {
  const label = { week: "semana", month: "mes", custom: "intervalo" }[kind];
  const start = formatAnalysisDate(from).replaceAll("/", "-");
  const end = formatAnalysisDate(to).replaceAll("/", "-");
  return `${demoSlug}-${label}-${start}-a-${end}.csv`;
}

export const buildWeeklyCsv = (summary: WeeklySummary) => buildAttendanceCsv(summary, "week");
export const makeWeeklyCsvFilename = (start: CivilDate, end: CivilDate) => makeAttendanceCsvFilename(start, end, "week");
