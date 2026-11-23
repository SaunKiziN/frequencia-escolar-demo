import type { AttendanceRegisterClass, SchoolShift } from "@/lib/types";

// UI-only state. Attendance values and write preconditions remain in AttendanceEditor.
export type GuidedStep = 1 | 2 | 3 | 4 | 5;
export type GuidedScope = "all" | "missing" | "specific";
export type GuidedState = {
  step: GuidedStep;
  shifts: SchoolShift[];
  scope: GuidedScope;
  chosen: string[];
  sequence: string[];
  currentId: string | null;
  visited: string[];
  skipped: string[];
  completed: boolean;
  savedCount: number;
};
export function createGuidedState(): GuidedState {
  return { step: 1, shifts: [], scope: "all", chosen: [], sequence: [], currentId: null,
    visited: [], skipped: [], completed: false, savedCount: 0 };
}
export type GuidedClass = { turma: AttendanceRegisterClass; eligible: boolean; recorded: boolean;
  changed: boolean; invalid: boolean };
export function guidedSelection(rows: GuidedClass[], state: GuidedState) {
  const seen = new Set<string>();
  return rows.filter(({ turma, eligible, recorded }) => {
    if (!eligible || !state.shifts.includes(turma.turno) || seen.has(turma.id)) return false;
    seen.add(turma.id);
    return state.scope === "all" || (state.scope === "missing" ? !recorded : state.chosen.includes(turma.id));
  }).sort((a, b) => {
    const order: SchoolShift[] = ["morning", "afternoon", "night", "full_time"];
    return order.indexOf(a.turma.turno) - order.indexOf(b.turma.turno) ||
      a.turma.nome.localeCompare(b.turma.nome, "pt-BR", { numeric: true });
  });
}
export function guidedClassState(row: GuidedClass, state: GuidedState) {
  if (!row.eligible) return "Indisponível nesta data";
  if (row.invalid) return "Inválida · confira o campo";
  if (row.changed) return "Alterada no rascunho";
  if (state.skipped.includes(row.turma.id)) return "Pulada · sem alteração";
  if (state.visited.includes(row.turma.id)) return "Visitada sem alteração";
  return "Não visitada";
}
