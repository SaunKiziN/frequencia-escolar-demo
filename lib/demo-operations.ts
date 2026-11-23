import type { AppRole, AuthProfile } from "@/lib/auth/types";
import type {
  AcademicYear,
  AttendanceEntry,
  AttendanceRecord,
  AttendanceSummaryReadResult,
  CivilDate,
  ClassesManagementReadResult,
  EnrollmentHistoryEntry,
  RegisterAttendanceReadResult,
  SchoolCalendarException,
  SchoolCalendarExceptionType,
  SchoolClass,
  SchoolShift,
} from "@/lib/types";

export interface DemoClass extends SchoolClass {
  academicYearId: string;
}

export type DemoEnrollment = EnrollmentHistoryEntry;

export interface DemoState {
  years: AcademicYear[];
  classes: DemoClass[];
  enrollment: DemoEnrollment[];
  attendance: AttendanceRecord[];
  exceptions: SchoolCalendarException[];
  profiles: AuthProfile[];
}

export type MutationResult =
  | { status: "success"; message: string }
  | { status: "error"; message: string; code?: string };

export type CalendarExpectation = { id: string; reason: string } | null;

export type AttendanceSaveResult =
  | { status: "success" | "unchanged"; message: string; savedCount: number }
  | { status: "error"; message: string }
  | {
      status: "conflict";
      message: string;
      conflicts: { turmaId: string; current: AttendanceRecord | null }[];
    };

export interface DemoAcademicOperations {
  getAttendanceRecord(classId: string, date: CivilDate): Promise<
    | { status: "ok"; record: AttendanceRecord | null }
    | { status: "error"; message: string }
  >;
  getDashboard(weekStart: CivilDate): Promise<AttendanceSummaryReadResult>;
  getReport(selectedDate: CivilDate): Promise<AttendanceSummaryReadResult>;
  getRegister(selectedDate: CivilDate): Promise<RegisterAttendanceReadResult>;
  getClasses(): Promise<ClassesManagementReadResult>;
  saveAttendance(input: {
    date: CivilDate;
    entries: AttendanceEntry[];
  }): Promise<AttendanceSaveResult>;
  saveCalendarException(input: {
    date: CivilDate;
    type: SchoolCalendarExceptionType;
    reason: string;
    expected?: CalendarExpectation;
  }): Promise<MutationResult>;
  deactivateCalendarException(exceptionId: string, expectedReason?: string): Promise<MutationResult>;
  createClass(input: {
    name: string;
    shift: SchoolShift;
    enrollment: number;
  }): Promise<MutationResult>;
  renameClass(input: { classId: string; name: string; expectedName?: string }): Promise<MutationResult>;
  setClassEnrollment(input: {
    classId: string;
    enrollment: number;
    effectiveFrom: CivilDate;
    expectedCount?: number | null;
  }): Promise<MutationResult>;
  setClassStatus(input: { classId: string; active: boolean; expectedActive?: boolean }): Promise<MutationResult>;
}

export interface DemoAccessOperations {
  getCurrentProfile(): Promise<AuthProfile | null>;
  selectProfile(profileId: string): Promise<MutationResult>;
  selectRole(role: AppRole): Promise<MutationResult>;
  listUsers(): Promise<
    | { status: "ok"; users: DemoUser[] }
    | { status: "error"; message: string }
  >;
  createUser(input: { identifier: string; role: AppRole }): Promise<MutationResult>;
  updateUser(input: {
    userId: string;
    role: AppRole;
    active: boolean;
    expected: Pick<AuthProfile, "role" | "active">;
  }): Promise<MutationResult>;
}

export type DemoUser = AuthProfile & { email: string };
export type DemoMutations =
  Pick<DemoAcademicOperations, "saveAttendance" | "saveCalendarException" |
    "deactivateCalendarException" | "createClass" | "renameClass" | "setClassEnrollment" | "setClassStatus"> &
  Pick<DemoAccessOperations, "createUser" | "updateUser">;
