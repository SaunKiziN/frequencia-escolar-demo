import type { DemoState } from "@/lib/demo-operations";
import { shiftCivilDate } from "@/lib/analysis-period";
import { getSchoolDayInfo } from "@/lib/school-calendar";
import { academicCatalog } from "@/lib/academic-filters";

export const demoReferenceDate = "2026-03-06";
export type DemoScenario = "historical" | "empty";

export function createDemoSeed(): DemoState {
  return {
    years: [
      { id: "ano-2026", ano: 2026, ativo: true },
      { id: "ano-2025", ano: 2025, ativo: false },
    ],
    classes: [
      { id: "aurora", academicYearId: "ano-2026", nome: "Demo Aurora", turno: "morning", quantidadeAtualMatriculados: 30, ativa: true },
      { id: "brisa", academicYearId: "ano-2026", nome: "Demo Brisa", turno: "afternoon", quantidadeAtualMatriculados: 24, ativa: true },
      { id: "cais", academicYearId: "ano-2026", nome: "Demo Cais", turno: "night", quantidadeAtualMatriculados: 18, ativa: false },
      { id: "delta", academicYearId: "ano-2025", nome: "Demo Delta", turno: "full_time", quantidadeAtualMatriculados: 20, ativa: true },
    ],
    enrollment: [
      { classId: "aurora", effectiveFrom: "2026-01-12", count: 30 },
      { classId: "brisa", effectiveFrom: "2026-01-12", count: 24 },
      { classId: "cais", effectiveFrom: "2026-01-12", count: 18 },
      { classId: "delta", effectiveFrom: "2025-01-13", count: 20 },
    ],
    attendance: [
      { id: "presenca-aurora", turmaId: "aurora", data: "2026-03-02", revision: 1, presentes: 28, matriculadosNaData: 30 },
      { id: "presenca-cais", turmaId: "cais", data: "2026-03-02", revision: 1, presentes: 16, matriculadosNaData: 18 },
      { id: "presenca-delta", turmaId: "delta", data: "2025-12-30", revision: 1, presentes: 17, matriculadosNaData: 20 },
    ],
    exceptions: [
      { id: "calendario-1", academicYearId: "ano-2026", data: "2026-03-04", tipo: "no_school", motivo: "Pausa do cenário demonstrativo", ativa: true },
    ],
    profiles: [
      { id: "admin-demo", fullName: "Administração Demo", role: "admin", active: true },
      { id: "gestao-demo", fullName: "Gestão Demo", role: "gestao", active: true },
      { id: "inativo-demo", fullName: "Gestão Demo Inativa", role: "gestao", active: false },
    ],
  };
}

export function createHistoricalDemoSeed(): DemoState {
  const state = createDemoSeed();
  const academicYearId = "ano-2026";
  state.classes = state.classes.filter((row) => row.academicYearId !== academicYearId);
  state.attendance = state.attendance.filter(({ turmaId }) => turmaId === "delta");
  state.enrollment = state.enrollment.filter(({ classId }) => classId === "delta");
  state.exceptions.push(
    { id: "historico-reposicao", academicYearId, data: "2026-05-16", tipo: "extra_school_day", motivo: "Reposição demonstrativa", ativa: true },
    { id: "historico-pausa", academicYearId, data: "2026-07-15", tipo: "no_school", motivo: "Pausa do cenário demonstrativo", ativa: true },
  );

  const curves = [
    [97, 96, 95, 94, 94, 92, 93, 94, 95, 96],
    [93, 92, 88, 84, 79, 73, 67, 75, 83, 90],
    [88, 88, 87, 84, 82, 80, 75, 82, 89, 93],
  ];
  const classes = academicCatalog.map(({ id, name, shift, active }, index) => {
    const initial = 22 + (index * 7) % 13;
    const revised = index % 4 === 0 ? initial + 2 : initial;
    state.classes.push({ id, academicYearId, nome: name, turno: shift, ativa: active, quantidadeAtualMatriculados: revised });
    state.enrollment.push({ classId: id, effectiveFrom: "2026-01-12", count: initial });
    if (initial !== revised) state.enrollment.push({ classId: id, effectiveFrom: "2026-02-16", count: revised });
    return { id, active, initial, revised, rates: curves[index % curves.length] };
  });
  let schoolDay = 0;
  for (let date = "2026-01-12", index = 0; date <= "2026-10-30"; date = shiftCivilDate(date, 1), index++) {
    if (!getSchoolDayInfo(date, state.exceptions).letivo) continue;
    schoolDay++;
    const special = date === "2026-05-16" || date === "2026-06-11";
    const openingWeek = date >= "2026-03-02" && date <= demoReferenceDate;
    if (!special && !openingWeek && index % 17 === 8) continue;
    for (const [classIndex, { id, active, initial, revised, rates }] of classes.entries()) {
      if ((!active && date > "2026-07-10") || (!openingWeek && !special && (schoolDay + classIndex) % 6 !== 0)) continue;
      if (special && classIndex > 5) continue;
      const enrollment = date < "2026-02-16" ? initial : revised;
      const rate = rates[Number(date.slice(5, 7)) - 1] + ((index * (classIndex + 2)) % 19) - 9;
      const present = date === "2026-06-11" ? 0 : Math.round(enrollment * Math.min(100, rate) / 100);
      state.attendance.push({
        id: `historico-${id}-${date}`, turmaId: id, data: date, revision: 1,
        presentes: present, matriculadosNaData: enrollment,
      });
    }
  }
  return state;
}
