import { getSchoolWeekEnd } from "@/lib/school-calendar";
import type {
  AttendanceRecord,
  CivilDate,
  SchoolClass,
  WeeklyClassSummary,
  WeeklySummary,
} from "@/lib/types";

interface AttendanceRangeSummaryInput {
  classes: SchoolClass[];
  records: AttendanceRecord[];
  startDate: CivilDate;
  endDate: CivilDate;
}

export function calculateFrequency(
  presentes: number,
  matriculadosNaData: number,
): number | null {
  if (
    !Number.isInteger(presentes) ||
    presentes < 0 ||
    !Number.isInteger(matriculadosNaData) ||
    matriculadosNaData <= 0 ||
    presentes > matriculadosNaData
  ) {
    return null;
  }

  return (presentes / matriculadosNaData) * 100;
}

export function validateAttendanceValue(value: string, matriculados: number): string | null {
  if (value.trim() === "") {
    return null;
  }

  if (!/^\d+$/.test(value.trim())) {
    return `Informe um número inteiro entre 0 e ${matriculados}.`;
  }

  const presentes = Number(value);

  if (matriculados <= 0) {
    return "A turma precisa ter matriculados antes do lançamento.";
  }

  if (presentes > matriculados) {
    return `Informe um número entre 0 e ${matriculados}.`;
  }

  return null;
}

export function isValidRecord(record: AttendanceRecord): boolean {
  return calculateFrequency(record.presentes, record.matriculadosNaData) !== null;
}

export function formatPercent(value: number | null): string {
  if (value === null) {
    return "Sem dados";
  }

  return `${new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(value)}%`;
}

export function formatDecimal(value: number | null): string {
  if (value === null) {
    return "Sem dados";
  }

  return new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(value);
}

export function getActiveClasses(classes: SchoolClass[]): SchoolClass[] {
  return classes.filter((schoolClass) => schoolClass.ativa);
}

export function getTotalActiveStudents(classes: SchoolClass[]): number {
  return getActiveClasses(classes).reduce(
    (total, schoolClass) => total + schoolClass.quantidadeAtualMatriculados,
    0,
  );
}

export function getRecordsForWeek(
  records: AttendanceRecord[],
  weekStart: CivilDate,
): AttendanceRecord[] {
  return getRecordsForRange(records, weekStart, getSchoolWeekEnd(weekStart));
}

export function getRecordsForRange(
  records: AttendanceRecord[],
  startDate: CivilDate,
  endDate: CivilDate,
): AttendanceRecord[] {
  return records.filter((record) => record.data >= startDate && record.data <= endDate);
}

export function summarizeClassForWeek(
  schoolClass: SchoolClass,
  records: AttendanceRecord[],
): WeeklyClassSummary {
  const validRecords = records
    .filter((record) => record.turmaId === schoolClass.id)
    .filter(isValidRecord);

  const presentes = validRecords.reduce((total, record) => total + record.presentes, 0);
  const matriculados = validRecords.reduce(
    (total, record) => total + record.matriculadosNaData,
    0,
  );
  const registros = validRecords.length;
  const frequencia = registros > 0 ? calculateFrequency(presentes, matriculados) : null;
  const mediaPresentes = registros > 0 ? presentes / registros : null;

  return {
    turma: schoolClass,
    mediaMatriculados: registros > 0 ? matriculados / registros : null,
    presentes,
    matriculados,
    registros,
    mediaPresentes,
    frequencia,
  };
}

export function summarizeWeek(
  classes: SchoolClass[],
  records: AttendanceRecord[],
  weekStart: CivilDate,
): WeeklySummary {
  return summarizeAttendanceRange({
    classes,
    records,
    startDate: weekStart,
    endDate: getSchoolWeekEnd(weekStart),
  });
}

export function summarizeAttendanceRange({
  classes,
  records,
  startDate,
  endDate,
}: AttendanceRangeSummaryInput): WeeklySummary {
  const rangeRecords = getRecordsForRange(records, startDate, endDate).filter(isValidRecord);
  const classesWithWeekRecords = new Set(rangeRecords.map((record) => record.turmaId));
  const reportClasses = classes.filter(
    (schoolClass) => schoolClass.ativa || classesWithWeekRecords.has(schoolClass.id),
  );
  const porTurma = reportClasses.map((schoolClass) =>
    summarizeClassForWeek(schoolClass, rangeRecords),
  );

  const presentes = porTurma.reduce((total, item) => total + item.presentes, 0);
  const matriculados = porTurma.reduce((total, item) => total + item.matriculados, 0);
  const registros = porTurma.reduce((total, item) => total + item.registros, 0);
  const frequencia = registros > 0 ? calculateFrequency(presentes, matriculados) : null;
  const mediaPresentes = registros > 0 ? presentes / registros : null;
  const withData = porTurma.filter((item) => item.frequencia !== null);
  const sortedByFrequency = [...withData].sort(
    (left, right) => (right.frequencia ?? 0) - (left.frequencia ?? 0),
  );

  return {
    inicio: startDate,
    fim: endDate,
    presentes,
    matriculados,
    registros,
    mediaPresentes,
    frequencia,
    porTurma,
    maiorFrequencia: sortedByFrequency[0] ?? null,
    menorFrequencia: sortedByFrequency.at(-1) ?? null,
  };
}
