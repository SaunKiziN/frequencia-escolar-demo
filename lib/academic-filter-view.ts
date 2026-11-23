import { academicClass, gradeKey, gradeLabel, stageLabels, type AcademicFilters } from "@/lib/academic-filters";
import { schoolShiftLabels } from "@/lib/class-management";
import type { SchoolClass } from "@/lib/types";
type Choice = { value: string; label: string; unavailable?: boolean };
export type AcademicFilterTag = { key: string; label: string };
function selectedChoice(choices: Choice[], value: string | undefined, label: string): Choice[] {
  return value && !choices.some((row) => row.value === value)
    ? [...choices, { value, label: `${label} — sem correspondência`, unavailable: true }] : choices;
}
function selectedGradeLabel(value: string) {
  const match = /^(fundamental|medio)-(\d+)$/.exec(value);
  return match ? gradeLabel(match[1] as keyof typeof stageLabels, Number(match[2])) : "Ano ou série selecionado";
}
export function academicFilterTags(filters: AcademicFilters, options: SchoolClass[]): AcademicFilterTag[] {
  return [
    ...(filters.stage ? [{ key: "stage", label: stageLabels[filters.stage] }] : []),
    ...(filters.grade ? [{ key: "grade", label: selectedGradeLabel(filters.grade) }] : []),
    ...(filters.shift ? [{ key: "shift", label: schoolShiftLabels[filters.shift] }] : []),
    ...filters.classes.map((id, index) => ({ key: `class:${id}`, label: options.find((row) => row.id === id)?.nome ?? `Turma indisponível ${index + 1}` })),
  ];
}
export function academicFilterChoices(options: SchoolClass[], filters: AcademicFilters) {
  const stages = Object.entries(stageLabels).filter(([stage]) => options.some(({ id }) => academicClass(id)?.stage === stage)).map(([value, label]) => ({ value, label }));
  const grades = new Map<string, string>();
  for (const row of options) {
    const meta = academicClass(row.id);
    if (meta && (!filters.stage || meta.stage === filters.stage)) grades.set(gradeKey(meta.stage, meta.grade), `${gradeLabel(meta.stage, meta.grade)}${filters.stage ? "" : ` · ${stageLabels[meta.stage]}`}`);
  }
  const shifts = Object.entries(schoolShiftLabels).filter(([shift]) => options.some((row) => {
    const meta = academicClass(row.id);
    return row.turno === shift && (!filters.stage || meta?.stage === filters.stage) && (!filters.grade || (meta && gradeKey(meta.stage, meta.grade) === filters.grade));
  })).map(([value, label]) => ({ value, label }));
  const choices = {
    stages: selectedChoice(stages, filters.stage, filters.stage ? stageLabels[filters.stage] : ""),
    grades: selectedChoice([...grades].map(([value, label]) => ({ value, label })), filters.grade, filters.grade ? selectedGradeLabel(filters.grade) : ""),
    shifts: selectedChoice(shifts, filters.shift, filters.shift ? schoolShiftLabels[filters.shift] : ""),
  };
  return { ...choices, unavailable: Object.values(choices).flat().some((choice) => choice.unavailable) };
}
export function removeAcademicFilter(filters: AcademicFilters, key: string): AcademicFilters {
  if (key.startsWith("class:")) return { ...filters, classes: filters.classes.filter((id) => id !== key.slice(6)) };
  if (key === "stage" || key === "grade" || key === "shift") return { ...filters, [key]: undefined };
  return filters;
}
export function academicScopeLabel(filters: AcademicFilters) {
  return [filters.stage && stageLabels[filters.stage], filters.grade && selectedGradeLabel(filters.grade), filters.shift && schoolShiftLabels[filters.shift],
    filters.classes.length ? `${filters.classes.length} ${filters.classes.length === 1 ? "turma selecionada" : "turmas selecionadas"}` : "Todas as turmas correspondentes"].filter(Boolean).join(" · ");
}
