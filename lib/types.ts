export type CivilDate = string;

export type SchoolShift = "morning" | "afternoon" | "night" | "full_time";

export interface AcademicYear {
  id: string;
  ano: number;
  ativo: boolean;
}

export interface SchoolClass {
  id: string;
  nome: string;
  turno: SchoolShift;
  quantidadeAtualMatriculados: number;
  ativa: boolean;
}

export interface AttendanceRecord {
  revision: number;
  id: string;
  turmaId: string;
  data: CivilDate;
  presentes: number;
  matriculadosNaData: number;
}

export interface AttendanceEntry {
  expectedId: string | null;
  expectedRevision: number | null;
  turmaId: string;
  presentes: number;
}

export type SchoolCalendarExceptionType = "no_school" | "extra_school_day";

export interface SchoolCalendarException {
  id: string;
  academicYearId: string;
  data: CivilDate;
  tipo: SchoolCalendarExceptionType;
  motivo: string;
  ativa: boolean;
}

export interface SchoolWeekDay {
  data: CivilDate;
  label: string;
  letivoPadrao: boolean;
  letivo: boolean;
  excecao: SchoolCalendarException | null;
}

export interface AttendanceRegisterClass extends SchoolClass {
  matriculadosNaData: number | null;
  primeiraMatriculaEm?: CivilDate;
}

export interface WeeklyClassSummary {
  turma: SchoolClass;
  presentes: number;
  matriculados: number;
  registros: number;
  mediaPresentes: number | null;
  mediaMatriculados: number | null;
  frequencia: number | null;
}

export interface WeeklySummary {
  inicio: CivilDate;
  fim: CivilDate;
  presentes: number;
  matriculados: number;
  registros: number;
  mediaPresentes: number | null;
  frequencia: number | null;
  porTurma: WeeklyClassSummary[];
  maiorFrequencia: WeeklyClassSummary | null;
  menorFrequencia: WeeklyClassSummary | null;
}

export interface AttendanceSummaryData {
  academicYear: AcademicYear;
  classes: SchoolClass[];
  calendarExceptions: SchoolCalendarException[];
  schoolDays: SchoolWeekDay[];
  summary: WeeklySummary;
}

export type AttendanceSummaryReadResult =
  | {
      status: "ok";
      data: AttendanceSummaryData;
    }
  | {
      status: "no-active-year";
    }
  | {
      status: "academic-year-not-found";
    }
  | {
      status: "error";
      message: string;
    };

export interface RegisterAttendanceData {
  academicYear: AcademicYear;
  classes: AttendanceRegisterClass[];
  calendarExceptions: SchoolCalendarException[];
  records: AttendanceRecord[];
  schoolDays: SchoolWeekDay[];
  selectedDate: CivilDate;
  weekStart: CivilDate;
  weekEnd: CivilDate;
  canManageCalendar: boolean;
}

export type RegisterAttendanceReadResult =
  | {
      status: "ok";
      data: RegisterAttendanceData;
    }
  | {
      status: "no-active-year";
    }
  | {
      status: "date-outside-active-year";
      academicYear: AcademicYear;
      selectedDate: CivilDate;
    }
  | {
      status: "error";
      message: string;
    };

export interface EnrollmentHistoryEntry {
  classId: string;
  effectiveFrom: CivilDate;
  count: number;
}

export interface ClassesManagementData {
  academicYear: AcademicYear;
  classes: SchoolClass[];
  canManageClasses: boolean;
  enrollmentHistory?: EnrollmentHistoryEntry[];
}

export type ClassesManagementReadResult =
  | {
      status: "ok";
      data: ClassesManagementData;
    }
  | {
      status: "no-active-year";
    }
  | {
      status: "error";
      message: string;
    };
