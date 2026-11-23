import { calculateFrequency } from "@/lib/attendance";
import type { AuthProfile } from "@/lib/auth/types";
import { isSchoolShift } from "@/lib/class-management";
import { getDemoEnrollmentAt, isPositiveDemoInteger } from "@/lib/demo-engine";
import type { DemoClass, DemoEnrollment, DemoState } from "@/lib/demo-operations";
import { createHistoricalDemoSeed, demoReferenceDate } from "@/lib/demo-seed";
import { normalizeClassName } from "@/lib/form-utils";
import { getSchoolDayInfo, isValidCivilDate } from "@/lib/school-calendar";
import type { AcademicYear, AttendanceRecord, CivilDate, SchoolCalendarException } from "@/lib/types";
import { isAppRole } from "@/lib/user-access";

const currentVersion = 1;
const generationFormat = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface DemoDocument {
  version: typeof currentVersion;
  generation: string;
  today: CivilDate;
  state: DemoState;
}

export function createDemoDocument(state = createHistoricalDemoSeed()): DemoDocument {
  const generation = crypto.randomUUID();
  const attendance = state.attendance.map((record) => ({ ...record, id: `${generation}/${record.id}` }));
  return { version: currentVersion, generation, today: demoReferenceDate, state: { ...state, attendance } };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasFields<K extends string>(value: unknown, fields: K[]): value is Record<K, unknown> {
  return isObject(value) && Object.keys(value).length === fields.length &&
    fields.every((field) => Object.hasOwn(value, field));
}

function isText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isArrayOf<T>(value: unknown, check: (item: unknown) => item is T): value is T[] {
  return Array.isArray(value) && value.every(check);
}

function isAcademicYear(value: unknown): value is AcademicYear {
  return hasFields(value, ["id", "ano", "ativo"]) && isText(value.id) &&
    typeof value.ano === "number" && Number.isInteger(value.ano) &&
    value.ano >= 2000 && value.ano <= 2100 && typeof value.ativo === "boolean";
}

function isClass(value: unknown): value is DemoClass {
  return hasFields(value, ["id", "academicYearId", "nome", "turno", "quantidadeAtualMatriculados", "ativa"]) &&
    isText(value.id) && isText(value.academicYearId) && isText(value.nome) && isSchoolShift(value.turno) &&
    isPositiveDemoInteger(value.quantidadeAtualMatriculados) && typeof value.ativa === "boolean";
}

function isEnrollment(value: unknown): value is DemoEnrollment {
  return hasFields(value, ["classId", "effectiveFrom", "count"]) && isText(value.classId) &&
    isValidCivilDate(value.effectiveFrom) && isPositiveDemoInteger(value.count);
}

function isAttendance(value: unknown): value is AttendanceRecord {
  return hasFields(value, ["id", "turmaId", "data", "revision", "presentes", "matriculadosNaData"]) &&
    isText(value.id) && isText(value.turmaId) && isValidCivilDate(value.data) &&
    isPositiveDemoInteger(value.revision) && isPositiveDemoInteger(value.matriculadosNaData) &&
    typeof value.presentes === "number" && calculateFrequency(value.presentes, value.matriculadosNaData) !== null;
}

function isException(value: unknown): value is SchoolCalendarException {
  return hasFields(value, ["id", "academicYearId", "data", "tipo", "motivo", "ativa"]) &&
    isText(value.id) && isText(value.academicYearId) && isValidCivilDate(value.data) &&
    (value.tipo === "no_school" || value.tipo === "extra_school_day") &&
    isText(value.motivo) && value.motivo.length <= 240 && typeof value.ativa === "boolean";
}

function isProfile(value: unknown): value is AuthProfile {
  return hasFields(value, ["id", "fullName", "role", "active"]) && isText(value.id) &&
    isText(value.fullName) && Array.from(value.fullName).length <= 160 &&
    isAppRole(value.role) && typeof value.active === "boolean";
}

function isUnique<T>(items: T[], key: (item: T) => string | number) {
  return new Set(items.map(key)).size === items.length;
}

function isValidState(value: unknown, today: CivilDate, generation: string): value is DemoState {
  if (!hasFields(value, ["years", "classes", "enrollment", "attendance", "exceptions", "profiles"])) {
    return false;
  }
  const { years, classes, enrollment, attendance, exceptions, profiles } = value;
  if (!isArrayOf(years, isAcademicYear) || !isArrayOf(classes, isClass) ||
    !isArrayOf(enrollment, isEnrollment) || !isArrayOf(attendance, isAttendance) ||
    !isArrayOf(exceptions, isException) || !isArrayOf(profiles, isProfile)) {
    return false;
  }

  if (!isUnique(years, (year) => year.id) || !isUnique(years, (year) => year.ano) ||
    years.filter((year) => year.ativo).length > 1 ||
    !isUnique(classes, (item) => item.id) ||
    !isUnique(classes, (item) => JSON.stringify([item.academicYearId, normalizeClassName(item.nome)])) ||
    !isUnique(enrollment, (item) => JSON.stringify([item.classId, item.effectiveFrom])) ||
    !isUnique(attendance, (item) => item.id) ||
    !isUnique(attendance, (item) => JSON.stringify([item.turmaId, item.data])) ||
    !isUnique(exceptions, (item) => item.id) ||
    !isUnique(exceptions.filter((item) => item.ativa), (item) => JSON.stringify([item.academicYearId, item.data])) ||
    !isUnique(profiles, (item) => item.id)) {
    return false;
  }

  const yearById = new Map(years.map((year) => [year.id, year.ano]));
  const classById = new Map(classes.map((item) => [item.id, item]));
  const exceptionsByYear = new Map(years.map((year) => [
    year.id, exceptions.filter((item) => item.academicYearId === year.id),
  ]));
  const inYear = (date: CivilDate, yearId: string | undefined) =>
    yearId !== undefined && yearById.get(yearId) === Number(date.slice(0, 4));

  return classes.every((item) => yearById.has(item.academicYearId) &&
    getDemoEnrollmentAt(enrollment, item.id, today) === item.quantidadeAtualMatriculados) &&
    enrollment.every((item) => item.effectiveFrom <= today &&
      inYear(item.effectiveFrom, classById.get(item.classId)?.academicYearId)) &&
    exceptions.every((item) => inYear(item.data, item.academicYearId)) &&
    attendance.every((item) => {
      const yearId = classById.get(item.turmaId)?.academicYearId;
      return yearId !== undefined && inYear(item.data, yearId) && item.id.startsWith(`${generation}/`) &&
        getDemoEnrollmentAt(enrollment, item.turmaId, item.data) !== undefined &&
        getSchoolDayInfo(item.data, exceptionsByYear.get(yearId) ?? []).letivo;
    });
}

type ParseResult =
  | { status: "ok"; document: DemoDocument }
  | { status: "error"; code: "corrupt-document" | "unsupported-version" };

export function parseDemoDocument(raw: string): ParseResult {
  const corrupt = { status: "error", code: "corrupt-document" } as const;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return corrupt;
  }
  if (!isObject(value) || typeof value.version !== "number" || !Number.isInteger(value.version)) return corrupt;
  if (value.version !== currentVersion) return { status: "error", code: "unsupported-version" };
  if (!hasFields(value, ["version", "generation", "today", "state"]) ||
    typeof value.generation !== "string" || !generationFormat.test(value.generation) ||
    !isValidCivilDate(value.today) || !isValidState(value.state, value.today, value.generation)) {
    return corrupt;
  }
  return {
    status: "ok",
    document: { version: currentVersion, generation: value.generation, today: value.today, state: value.state },
  };
}
