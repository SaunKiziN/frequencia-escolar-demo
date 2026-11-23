import { calculateFrequency, getRecordsForRange, summarizeAttendanceRange } from "@/lib/attendance";
import { analyzeAttendance, type AttendanceAnalysisResult } from "@/lib/attendance-analysis";
import type { AnalysisPeriod } from "@/lib/analysis-period";
import type { AcademicFilters } from "@/lib/academic-filters";
import type { AppRole } from "@/lib/auth/types";
import { isSchoolShift, validateEnrollmentEffectiveDate } from "@/lib/class-management";
import { demoSlug } from "@/lib/demo-brand";
import type {
  DemoAcademicOperations,
  DemoAccessOperations,
  DemoEnrollment,
  DemoState,
} from "@/lib/demo-operations";
import { normalizeClassName } from "@/lib/form-utils";
import {
  getCalendarWeekEnd,
  getSchoolDayInfo,
  getSchoolDaysForWeek,
  getSchoolWeekDisplayEnd,
  getSchoolWeekStart,
  isValidCivilDate,
} from "@/lib/school-calendar";
import type {
  AcademicYear,
  AttendanceEntry,
  AttendanceRecord,
  AttendanceSummaryReadResult,
  CivilDate,
  SchoolClass,
} from "@/lib/types";
import { isAppRole } from "@/lib/user-access";

const maxDomainInteger = 2_147_483_647;
const inactiveProfile = "Selecione um perfil demonstrativo ativo.";
const adminRequired = "Esta operação exige um perfil demonstrativo de administrador.";
const noActiveYear = "Nenhum ano letivo ativo foi encontrado.";
const classNotFound = "A turma não foi encontrada no ano letivo ativo.";
const staleAdministration = {
  status: "error",
  code: "stale-administration",
  message: "Os dados mudaram em outra aba. Revise o valor atual antes de confirmar novamente.",
} as const;

function error(message: string) {
  return { status: "error" as const, message };
}

function success(message: string) {
  return { status: "success" as const, message };
}

export function isPositiveDemoInteger(count: unknown): count is number {
  return typeof count === "number" && Number.isInteger(count) && count > 0 && count <= maxDomainInteger;
}

function isAttendanceBatch(entries: AttendanceEntry[]) {
  if (!Array.isArray(entries)) return false;
  const classIds = new Set<string>();

  for (const entry of entries) {
    if (!entry || typeof entry.turmaId !== "string" || !entry.turmaId ||
      classIds.has(entry.turmaId) || !Number.isInteger(entry.presentes)) {
      return false;
    }
    const expectsAbsence = entry.expectedId === null && entry.expectedRevision === null;
    const expectsRecord = typeof entry.expectedId === "string" && entry.expectedId.length > 0 &&
      isPositiveDemoInteger(entry.expectedRevision);
    if (!expectsAbsence && !expectsRecord) return false;
    classIds.add(entry.turmaId);
  }
  return true;
}

function isInYear(date: CivilDate, year: AcademicYear) {
  return Number(date.slice(0, 4)) === year.ano;
}

function nextId(prefix: string, rows: { id: string }[]) {
  let sequence = rows.length + 1;
  while (rows.some((row) => row.id === `${prefix}-${sequence}`)) sequence++;
  return `${prefix}-${sequence}`;
}

function schoolClassView({ id, nome, turno, quantidadeAtualMatriculados, ativa }: SchoolClass): SchoolClass {
  return { id, nome, turno, quantidadeAtualMatriculados, ativa };
}

export function getDemoEnrollmentAt(history: DemoEnrollment[], classId: string, date: CivilDate) {
  let latest: DemoEnrollment | undefined;
  for (const entry of history) {
    if (entry.classId === classId && entry.effectiveFrom <= date &&
      (!latest || entry.effectiveFrom > latest.effectiveFrom)) {
      latest = entry;
    }
  }
  return latest?.count;
}

export function createDemoEngine(
  state: DemoState,
  today: CivilDate,
  attendanceIdPrefix = "",
): DemoAcademicOperations & DemoAccessOperations & {
  getAttendanceAnalysis(period: AnalysisPeriod, filters?: AcademicFilters): Promise<AttendanceAnalysisResult>;
  getAnalysisYears(): number[];
  getAnalysisClasses(period: AnalysisPeriod): SchoolClass[];
} {
  if (!isValidCivilDate(today)) throw new RangeError("Data de referência da demo inválida.");

  let profileId: string | null = null;
  let simulatedRole: AppRole | null = null;

  function currentProfile() {
    if (simulatedRole) {
      return {
        id: `papel/${simulatedRole}`,
        fullName: simulatedRole === "admin" ? "Administração Demo" : "Gestão Demo",
        role: simulatedRole,
        active: true,
      };
    }
    return state.profiles.find((profile) => profile.id === profileId && profile.active) ?? null;
  }

  function isAdmin() {
    return currentProfile()?.role === "admin";
  }

  function activeYear() {
    return state.years.find((year) => year.ativo);
  }

  function classesForYear(yearId: string) {
    return state.classes
      .filter((schoolClass) => schoolClass.academicYearId === yearId)
      .sort((a, b) => Number(b.ativa) - Number(a.ativa) || a.nome.localeCompare(b.nome, "pt-BR"));
  }

  function duplicateName(classes: SchoolClass[], name: string) {
    const normalized = normalizeClassName(name);
    const duplicate = classes.find((schoolClass) => normalizeClassName(schoolClass.nome) === normalized);
    if (!duplicate) return null;
    return error(duplicate.ativa
      ? "Já existe uma turma com esse nome neste ano letivo."
      : "Já existe uma turma arquivada com este nome. Reative a turma existente.");
  }

  function enrollmentAt(classId: string, date: CivilDate) {
    return getDemoEnrollmentAt(state.enrollment, classId, date);
  }

  function attendanceForClasses(classes: SchoolClass[]) {
    const ids = new Set(classes.map((schoolClass) => schoolClass.id));
    return state.attendance.filter((record) => ids.has(record.turmaId));
  }

  function hasAttendance(yearId: string, date: CivilDate) {
    return attendanceForClasses(classesForYear(yearId)).some((record) => record.data === date);
  }

  function weeklyCalendar(yearId: string, weekStart: CivilDate) {
    const calendarEnd = getCalendarWeekEnd(weekStart);
    const calendarExceptions = state.exceptions
      .filter((item) => item.ativa && item.academicYearId === yearId &&
        item.data >= weekStart && item.data <= calendarEnd)
      .sort((a, b) => a.data.localeCompare(b.data));
    return {
      calendarExceptions,
      schoolDays: getSchoolDaysForWeek(weekStart, calendarExceptions),
      weekEnd: getSchoolWeekDisplayEnd(weekStart, calendarExceptions),
      calendarEnd,
    };
  }

  function weeklySummary(year: AcademicYear, weekStart: CivilDate): AttendanceSummaryReadResult {
    const classes = classesForYear(year.id).map(schoolClassView);
    const { calendarExceptions, schoolDays, weekEnd } = weeklyCalendar(year.id, weekStart);
    const summary = summarizeAttendanceRange({
      classes,
      records: attendanceForClasses(classes),
      startDate: weekStart,
      endDate: weekEnd,
    });
    return { status: "ok", data: structuredClone({ academicYear: year, classes, calendarExceptions, schoolDays, summary }) };
  }

  return {
    async getCurrentProfile() {
      return structuredClone(currentProfile());
    },
    async selectProfile(id) {
      const profile = state.profiles.find((item) => item.id === id && item.active);
      if (!profile) return error(inactiveProfile);
      profileId = profile.id;
      simulatedRole = null;
      return success("Perfil demonstrativo selecionado.");
    },
    async selectRole(role) {
      if (!isAppRole(role)) return error(inactiveProfile);
      simulatedRole = role;
      profileId = null;
      return success("Papel demonstrativo selecionado.");
    },
    async listUsers() {
      if (!isAdmin()) return error(adminRequired);
      return { status: "ok", users: state.profiles.map((item) => ({ ...item, email: `${item.id}@${demoSlug}.example` })) };
    },
    async createUser({ identifier, role }) {
      if (!isAdmin()) return error(adminRequired);
      if (typeof identifier !== "string" || !/^[1-9][0-9]{0,5}$/.test(identifier) || !isAppRole(role)) {
        return error("Informe um identificador de 1 a 999999, sem zeros à esquerda, e escolha um papel.");
      }
      const id = `perfil-demo-${identifier}`;
      if (state.profiles.some((item) => item.id === id)) {
        return error("Já existe um perfil fictício com esse identificador.");
      }
      state.profiles.push({ id, fullName: `Perfil Demo ${identifier}`, role, active: true });
      return success("Perfil fictício criado.");
    },
    async updateUser({ userId, role, active, expected }) {
      if (!isAdmin()) return error(adminRequired);
      if (!isAppRole(role) || typeof active !== "boolean") return error("Informe um papel e uma situação válidos.");
      const user = state.profiles.find((item) => item.id === userId);
      if (!user) return error("O perfil fictício não foi encontrado.");
      if (expected?.role !== user.role || expected.active !== user.active) return staleAdministration;
      if (userId === profileId && !active) return error("Você não pode desativar o próprio perfil.");
      if (user.active && user.role === "admin" && (!active || role !== "admin") &&
        !state.profiles.some((item) => item.id !== userId && item.active && item.role === "admin")) {
        return error("É necessário manter pelo menos um administrador ativo.");
      }
      user.role = role;
      user.active = active;
      return success("Perfil fictício atualizado.");
    },
    async getAttendanceRecord(classId, date) {
      if (!currentProfile()) return error(inactiveProfile);
      if (!isValidCivilDate(date)) return error("Informe uma data válida.");
      const record = state.attendance.find((item) => item.turmaId === classId && item.data === date);
      return { status: "ok", record: structuredClone(record ?? null) };
    },
    async getDashboard(weekStart) {
      if (!currentProfile()) return error(inactiveProfile);
      if (!isValidCivilDate(weekStart)) return error("Informe uma data válida.");
      const year = activeYear();
      return year ? weeklySummary(year, weekStart) : { status: "no-active-year" };
    },
    async getReport(selectedDate) {
      if (!currentProfile()) return error(inactiveProfile);
      if (!isValidCivilDate(selectedDate)) return error("Informe uma data válida.");
      const year = state.years.find((item) => isInYear(selectedDate, item));
      return year ? weeklySummary(year, getSchoolWeekStart(selectedDate)) : { status: "academic-year-not-found" };
    },
    getAnalysisYears: () => state.years.map(({ ano }) => ano).sort((a, b) => a - b),
    getAnalysisClasses(period) {
      if (!currentProfile()) return [];
      const year = Number((period.kind === "custom" ? period.start : period.anchor).slice(0, 4));
      const yearId = state.years.find(({ ano }) => ano === year)?.id;
      return state.classes.filter(({ academicYearId }) => academicYearId === yearId)
        .map(({ id, nome, turno, quantidadeAtualMatriculados, ativa }) => ({ id, nome, turno, quantidadeAtualMatriculados, ativa }));
    },
    async getAttendanceAnalysis(period, filters) {
      if (!currentProfile()) return error(inactiveProfile);
      return analyzeAttendance(state, period, filters);
    },
    async getRegister(selectedDate) {
      if (!currentProfile()) return error(inactiveProfile);
      if (!isValidCivilDate(selectedDate)) return error("Informe uma data válida.");
      const year = activeYear();
      if (!year) return { status: "no-active-year" };
      if (!isInYear(selectedDate, year)) {
        return { status: "date-outside-active-year", academicYear: structuredClone(year), selectedDate };
      }
      const weekStart = getSchoolWeekStart(selectedDate);
      const { calendarExceptions, schoolDays, weekEnd, calendarEnd } = weeklyCalendar(year.id, weekStart);
      const classes = classesForYear(year.id).filter((schoolClass) => schoolClass.ativa).map((schoolClass) => {
        const matriculadosNaData = enrollmentAt(schoolClass.id, selectedDate) ?? null;
        const primeiraMatriculaEm = matriculadosNaData === null ? state.enrollment.reduce<CivilDate | undefined>(
          (earliest, item) => item.classId === schoolClass.id && (!earliest || item.effectiveFrom < earliest)
            ? item.effectiveFrom : earliest, undefined,
        ) : undefined;
        return { ...schoolClassView(schoolClass), matriculadosNaData, primeiraMatriculaEm };
      });
      const records = getRecordsForRange(attendanceForClasses(classes), weekStart, calendarEnd)
        .sort((a, b) => a.data.localeCompare(b.data) || a.turmaId.localeCompare(b.turmaId));
      return {
        status: "ok",
        data: structuredClone({
          academicYear: year, classes, calendarExceptions, schoolDays, records,
          selectedDate, weekStart, weekEnd, canManageCalendar: isAdmin(),
        }),
      };
    },
    async getClasses() {
      if (!currentProfile()) return error(inactiveProfile);
      const year = activeYear();
      if (!year) return { status: "no-active-year" };
      const classes = classesForYear(year.id);
      const classIds = new Set(classes.map(({ id }) => id));
      const enrollmentHistory = state.enrollment
        .filter(({ classId }) => classIds.has(classId))
        .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
      return {
        status: "ok",
        data: structuredClone({
          academicYear: year, classes: classes.map(schoolClassView),
          canManageClasses: isAdmin(), enrollmentHistory,
        }),
      };
    },
    async saveAttendance({ date, entries }) {
      if (!currentProfile()) return error(inactiveProfile);
      if (!isValidCivilDate(date)) return error("Informe uma data válida para o lançamento.");
      if (!isAttendanceBatch(entries)) return error("Lote de frequência inválido.");

      const unchanged = { status: "unchanged" as const, savedCount: 0, message: "Nenhuma alteração de presença para salvar." };
      if (!entries.length) return unchanged;

      const year = activeYear();
      if (!year) return error(noActiveYear);
      if (!isInYear(date, year)) return error(`A data precisa pertencer ao ano letivo ${year.ano}.`);
      const day = getSchoolDayInfo(date, state.exceptions.filter((item) => item.academicYearId === year.id));
      if (!day.letivo) return error("A data selecionada não é letiva.");

      const classes = classesForYear(year.id).filter((schoolClass) => schoolClass.ativa);
      const classNames = new Map(classes.map((schoolClass) => [schoolClass.id, schoolClass.nome]));
      for (const entry of entries) {
        if (!classNames.has(entry.turmaId)) return error("Há uma turma inválida ou inativa no lançamento.");
        if (entry.presentes < 0) return error("Informe um número não negativo de presentes.");
      }

      const dailyRecords = state.attendance.filter((item) => item.data === date);
      const existing = new Map(dailyRecords.map((item) => [item.turmaId, item]));
      const conflicts = entries.flatMap((entry) => {
        const current = existing.get(entry.turmaId) ?? null;
        return entry.expectedId === (current?.id ?? null) && entry.expectedRevision === (current?.revision ?? null)
          ? []
          : [{ turmaId: entry.turmaId, current }];
      });
      if (conflicts.length) {
        return {
          status: "conflict",
          message: "Os registros mudaram. Revise os valores antes de confirmar novamente.",
          conflicts: structuredClone(conflicts),
        };
      }

      const changes = new Map<string, AttendanceRecord>();
      for (const { turmaId, presentes } of entries) {
        const current = existing.get(turmaId);
        const count = current?.matriculadosNaData ?? enrollmentAt(turmaId, date);
        if (count === undefined) return error("Não há histórico de matrículas suficiente para essa data.");
        if (calculateFrequency(presentes, count) === null) {
          return error(`Informe presentes entre 0 e ${count} para ${classNames.get(turmaId)}.`);
        }
        if (current?.presentes === presentes) continue;
        if (current?.revision === maxDomainInteger) return error("Limite de revisão do lançamento atingido.");
        changes.set(turmaId, {
          id: current?.id ?? `${attendanceIdPrefix}presenca:${turmaId}:${date}`,
          turmaId, data: date, presentes, matriculadosNaData: count,
          revision: (current?.revision ?? 0) + 1,
        });
      }

      if (!changes.size) return unchanged;
      // Publish the entire batch after every precondition and value has been checked.
      state.attendance = state.attendance
        .filter((record) => record.data !== date || !changes.has(record.turmaId))
        .concat([...changes.values()]);
      return { ...success("Presença salva na memória da demo."), savedCount: changes.size };
    },
    async createClass(input) {
      if (!isAdmin()) return error(adminRequired);
      const name = typeof input?.name === "string" ? input.name.trim().replace(/\s+/g, " ") : "";
      if (!name) return error("Informe o nome da turma.");
      if (!isSchoolShift(input.shift)) return error("Selecione o turno da turma.");
      if (!isPositiveDemoInteger(input.enrollment)) return error("Informe uma quantidade válida de alunos.");

      const year = activeYear();
      if (!year) return error(noActiveYear);
      const duplicate = duplicateName(classesForYear(year.id), name);
      if (duplicate) return duplicate;
      if (!isInYear(today, year)) return error("A criação requer que a data atual pertença ao ano letivo ativo.");

      const id = nextId("turma", state.classes);
      state.classes.push({ id, academicYearId: year.id, nome: name, turno: input.shift, quantidadeAtualMatriculados: input.enrollment, ativa: true });
      state.enrollment.push({ classId: id, effectiveFrom: today, count: input.enrollment });
      return success("Turma criada.");
    },
    async renameClass({ classId, name, expectedName }) {
      if (!isAdmin()) return error(adminRequired);
      const year = activeYear();
      if (!year) return error(noActiveYear);
      const classes = classesForYear(year.id);
      const target = classes.find((schoolClass) => schoolClass.id === classId);
      if (!target) return error(classNotFound);
      if (expectedName !== undefined && target.nome !== expectedName) return staleAdministration;

      const trimmed = typeof name === "string" ? name.trim().replace(/\s+/g, " ") : "";
      if (!trimmed) return error("Informe o nome da turma.");
      if (normalizeClassName(target.nome) === normalizeClassName(trimmed)) {
        return error("Informe um nome diferente do atual.");
      }
      const duplicate = duplicateName(classes, trimmed);
      if (duplicate) return duplicate;
      target.nome = trimmed;
      return success("Turma renomeada.");
    },
    async setClassEnrollment({ classId, enrollment, effectiveFrom, expectedCount }) {
      if (!isAdmin()) return error(adminRequired);
      if (!isPositiveDemoInteger(enrollment)) return error("Informe uma quantidade válida de alunos.");
      const year = activeYear();
      if (!year) return error(noActiveYear);
      const target = classesForYear(year.id).find((schoolClass) => schoolClass.id === classId);
      if (!target) return error(classNotFound);
      if (!target.ativa) return error("Reative a turma antes de alterar a matrícula atual.");
      const dateError = validateEnrollmentEffectiveDate(effectiveFrom, year.ano, today);
      if (dateError) return error(dateError);

      const entry = state.enrollment.find((row) => row.classId === classId && row.effectiveFrom === effectiveFrom);
      if (expectedCount !== undefined && (entry?.count ?? null) !== expectedCount) return staleAdministration;
      if (entry) entry.count = enrollment;
      else state.enrollment.push({ classId, effectiveFrom, count: enrollment });
      target.quantidadeAtualMatriculados = enrollmentAt(classId, today) ?? enrollment;
      return success("Histórico de matrículas atualizado.");
    },
    async setClassStatus({ classId, active, expectedActive }) {
      if (!isAdmin()) return error(adminRequired);
      if (typeof active !== "boolean") return error("Status de turma inválido.");
      const year = activeYear();
      if (!year) return error(noActiveYear);
      const target = classesForYear(year.id).find((schoolClass) => schoolClass.id === classId);
      if (!target) return error(classNotFound);
      if (expectedActive !== undefined && target.ativa !== expectedActive) return staleAdministration;
      target.ativa = active;
      return success(active ? "Turma ativa." : "Turma arquivada.");
    },
    async saveCalendarException({ date, type, reason, expected }) {
      if (!isAdmin()) return error(adminRequired);
      if (!isValidCivilDate(date)) return error("Informe uma data válida.");
      if (type !== "no_school" && type !== "extra_school_day") return error("Tipo de exceção inválido.");
      const trimmed = typeof reason === "string" ? reason.trim().replace(/\s+/g, " ") : "";
      if (!trimmed || trimmed.length > 240) return error("Informe um motivo com até 240 caracteres.");

      const year = activeYear();
      if (!year) return error(noActiveYear);
      if (!isInYear(date, year)) return error(`A data precisa pertencer ao ano letivo ${year.ano}.`);
      const existing = state.exceptions.find((item) => item.ativa && item.academicYearId === year.id && item.data === date);
      if (expected !== undefined &&
        (existing?.id !== expected?.id || existing?.motivo !== expected?.reason)) return staleAdministration;
      if (existing) {
        if (existing.tipo !== type) return error("Desative a exceção atual antes de criar outra com tipo diferente.");
        existing.motivo = trimmed;
      } else {
        if (type === "no_school" && hasAttendance(year.id, date)) {
          return error("Já existem lançamentos nessa data.");
        }
        state.exceptions.push({
          id: nextId("calendario", state.exceptions), academicYearId: year.id,
          data: date, tipo: type, motivo: trimmed, ativa: true,
        });
      }
      return success("Exceção do calendário salva.");
    },
    async deactivateCalendarException(exceptionId, expectedReason) {
      if (!isAdmin()) return error(adminRequired);
      const existing = state.exceptions.find((item) => item.id === exceptionId && item.ativa);
      if (expectedReason !== undefined && existing?.motivo !== expectedReason) return staleAdministration;
      if (!existing) return error("Exceção ativa não encontrada.");
      if (existing.tipo === "extra_school_day" && hasAttendance(existing.academicYearId, existing.data)) {
        return error("Este dia letivo excepcional possui lançamentos de presença.");
      }
      existing.ativa = false;
      return success("Exceção do calendário desativada.");
    },
  };
}
