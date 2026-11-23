import { isSchoolShift } from "@/lib/class-management";
import type { SchoolClass, SchoolShift } from "@/lib/types";

export const stageLabels = { fundamental: "Ensino Fundamental", medio: "Ensino Médio" };
export type Stage = keyof typeof stageLabels;
export type AcademicFilters = { stage?: Stage; grade?: string; shift?: SchoolShift; classes: string[] };
export const emptyAcademicFilters: AcademicFilters = { classes: [] };
export const academicCatalog = (["fundamental", "medio"] as const).flatMap((stage) =>
  Array.from({ length: stage === "fundamental" ? 9 : 3 }, (_, index) => index + 1).flatMap((grade) =>
    ["A", "B", "C"].map((letter, index) => ({
      id: `escola-2026-${stage}-${grade}-${letter.toLowerCase()}`,
      stage, grade, letter,
      name: stage === "fundamental" ? `${grade}º Ano ${letter} — Fundamental` : `${grade}ª Série ${letter} — Médio`,
      shift: (index === 1 || (index === 2 && grade % 2 === 0) ? "afternoon" : "morning") as SchoolShift,
      active: !(stage === "fundamental" && grade === 9 && letter === "C"),
    }))));

const byId = new Map(academicCatalog.map((row) => [row.id, row]));
export const academicClass = (id: string) => byId.get(id);
export const gradeKey = (stage: Stage, grade: number) => `${stage}-${grade}`;
export const gradeLabel = (stage: Stage, grade: number) => stage === "fundamental" ? `${grade}º Ano` : `${grade}ª Série`;

export function matchesAcademicFilters(row: Pick<SchoolClass, "id" | "turno">, filters: AcademicFilters) {
  const meta = academicClass(row.id);
  return (!filters.stage || filters.stage === meta?.stage) &&
    (!filters.grade || (meta && filters.grade === gradeKey(meta.stage, meta.grade))) &&
    (!filters.shift || filters.shift === row.turno) &&
    (!filters.classes.length || filters.classes.includes(row.id));
}

export function readAcademicFilters(params: URLSearchParams): AcademicFilters {
  const stage = params.get("etapa");
  const shift = params.get("turno");
  return {
    stage: stage === "fundamental" || stage === "medio" ? stage : undefined,
    grade: params.get("serie") || undefined,
    shift: isSchoolShift(shift) ? shift : undefined,
    classes: [...new Set(params.getAll("turma").filter(Boolean))].sort(),
  };
}

export function academicSearch(filters: AcademicFilters) {
  const params = new URLSearchParams();
  if (filters.stage) params.set("etapa", filters.stage);
  if (filters.grade) params.set("serie", filters.grade);
  if (filters.shift) params.set("turno", filters.shift);
  for (const id of [...filters.classes].sort()) params.append("turma", id);
  return params.toString();
}
