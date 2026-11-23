import { calculateFrequency, isValidRecord, summarizeAttendanceRange } from "@/lib/attendance";
import {
  analysisPeriodError, analysisWeekStart, civilStamp, formatAnalysisDate, shiftCivilDate, type AnalysisPeriod,
} from "@/lib/analysis-period";
import { getDailyFrequency } from "@/lib/dashboard-series";
import { emptyAcademicFilters, matchesAcademicFilters, type AcademicFilters } from "@/lib/academic-filters";
import type { DemoState } from "@/lib/demo-operations";
import type { AttendanceSummaryData, CivilDate, SchoolWeekDay } from "@/lib/types";

const weekdays = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export type AnalysisPoint = {
  start: CivilDate;
  end: CivilDate;
  label: string;
  frequency: number | null;
  present: number;
  enrolled: number;
  schoolDays: number;
  recordedDays: number;
};

export type AttendanceAnalysisData = Omit<AttendanceSummaryData, "schoolDays"> & {
  dayDetails: {
    date: CivilDate;
    recordedClasses: number;
    zeroRecords: number;
    calendarState: "regular" | "extra" | "closed";
    reason: string | null;
  }[];
  daily: AnalysisPoint[];
  series: AnalysisPoint[];
  grouping: "day" | "week" | "month";
  coverage: { schoolDays: number; recordedDays: number };
};

export type AttendanceAnalysisResult =
  | { status: "ok"; data: AttendanceAnalysisData }
  | { status: "academic-year-not-found" }
  | { status: "error"; message: string };

export function analyzeAttendance(
  state: Pick<DemoState, "years" | "classes" | "attendance" | "exceptions">,
  period: AnalysisPeriod,
  filters: AcademicFilters = emptyAcademicFilters,
): AttendanceAnalysisResult {
  const error = analysisPeriodError(period);
  if (error) return { status: "error", message: error };
  const anchor = period.kind === "custom" ? period.start : period.anchor;
  const year = state.years.find(({ ano }) => ano === Number(anchor.slice(0, 4)));
  if (!year) return { status: "academic-year-not-found" };

  const yearStart = `${year.ano}-01-01`;
  const yearEnd = `${year.ano}-12-31`;
  const exceptions = state.exceptions.filter((item) => item.ativa && item.academicYearId === year.id);
  let start = anchor;
  let end = anchor;
  if (period.kind === "week") {
    start = analysisWeekStart(anchor);
    end = shiftCivilDate(start, 4);
    const sunday = shiftCivilDate(start, 6);
    for (const exception of exceptions) {
      if (exception.tipo === "extra_school_day" && exception.data > end && exception.data <= sunday) end = exception.data;
    }
  } else if (period.kind === "month") {
    start = anchor.slice(0, 7) + "-01";
    const nextMonth = new Date(civilStamp(start));
    nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
    end = shiftCivilDate(nextMonth.toISOString().slice(0, 10), -1);
  } else {
    end = period.end;
  }

  const calendarExceptions = exceptions.filter(({ data }) => data >= start && data <= end)
    .sort((a, b) => a.data.localeCompare(b.data));
  const exceptionByDate = new Map(calendarExceptions.map((item) => [item.data, item]));
  const days: SchoolWeekDay[] = [];
  for (let date = start; date <= end; date = shiftCivilDate(date, 1)) {
    if (date < yearStart || date > yearEnd) continue;
    const weekday = new Date(civilStamp(date)).getUTCDay();
    const letivoPadrao = weekday >= 1 && weekday <= 5;
    const excecao = exceptionByDate.get(date) ?? null;
    if (period.kind === "week" && !letivoPadrao && !excecao) continue;
    days.push({
      data: date, label: weekdays[weekday], letivoPadrao, excecao,
      letivo: excecao ? excecao.tipo === "extra_school_day" : letivoPadrao,
    });
  }

  const schoolDates = new Set(days.filter(({ letivo }) => letivo).map(({ data }) => data));
  const classes = state.classes.filter((row) => row.academicYearId === year.id && matchesAcademicFilters(row, filters))
    .map(({ id, nome, turno, quantidadeAtualMatriculados, ativa }) => ({ id, nome, turno, quantidadeAtualMatriculados, ativa }))
    .sort((a, b) => Number(b.ativa) - Number(a.ativa) || a.nome.localeCompare(b.nome, "pt-BR"));
  const classIds = new Set(classes.map(({ id }) => id));
  const records = state.attendance.filter((record) =>
    classIds.has(record.turmaId) && schoolDates.has(record.data) && isValidRecord(record));
  const summary = summarizeAttendanceRange({ classes, records, startDate: start, endDate: end });
  const daily = getDailyFrequency(days, records).map((day): AnalysisPoint => ({
    start: day.data, end: day.data, label: `${day.label} ${formatAnalysisDate(day.data).slice(0, 5)}`,
    frequency: day.frequency, present: day.present, enrolled: day.enrolled,
    schoolDays: Number(day.letivo), recordedDays: Number(day.frequency !== null),
  }));
  const coverage = { schoolDays: schoolDates.size, recordedDays: daily.filter(({ recordedDays }) => recordedDays).length };
  const recordsByDate = new Map<CivilDate, typeof records>();
  for (const record of records) {
    const rows = recordsByDate.get(record.data) ?? [];
    rows.push(record);
    recordsByDate.set(record.data, rows);
  }
  const dayDetails: AttendanceAnalysisData["dayDetails"] = days.map((day) => {
    const rows = recordsByDate.get(day.data) ?? [];
    return { date: day.data, recordedClasses: new Set(rows.map((row) => row.turmaId)).size,
      zeroRecords: rows.filter((row) => row.presentes === 0).length,
      calendarState: !day.letivo ? "closed" : day.excecao?.tipo === "extra_school_day" ? "extra" : "regular",
      reason: day.excecao?.motivo ?? null };
  });
  const grouping = daily.length <= 7 ? "day" : daily.length <= 62 ? "week" : "month";
  const series = grouping === "day" ? daily : groupAnalysisDays(daily, grouping);
  return { status: "ok", data: structuredClone({ academicYear: year, classes, calendarExceptions, summary, daily, dayDetails, series, grouping, coverage }) };
}

function groupAnalysisDays(days: AnalysisPoint[], grouping: "week" | "month") {
  const groups = new Map<string, AnalysisPoint>();
  for (const day of days) {
    const key = grouping === "week" ? analysisWeekStart(day.start) : day.start.slice(0, 7);
    const current = groups.get(key) ?? {
      start: day.start, end: day.end, label: grouping === "week" ? formatAnalysisDate(day.start).slice(0, 5) : key.slice(5),
      present: 0, enrolled: 0, schoolDays: 0, recordedDays: 0, frequency: null,
    };
    current.end = day.end;
    current.present += day.present;
    current.enrolled += day.enrolled;
    current.schoolDays += day.schoolDays;
    current.recordedDays += day.recordedDays;
    groups.set(key, current);
  }
  return [...groups.values()].map((group) => ({
    ...group, frequency: calculateFrequency(group.present, group.enrolled),
  }));
}

