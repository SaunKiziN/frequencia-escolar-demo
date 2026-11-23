"use client";

import { synchronizeAttendanceEditor } from "@/lib/attendance-editor";
import type { AttendanceEditor, AttendanceAcknowledgement } from "@/lib/attendance-editor";

import {
  AlertCircle,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  ClipboardCheck,
  ListChecks,
  RotateCcw,
  Route,
} from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent, FormEvent, KeyboardEvent, ReactNode } from "react";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import {
  calculateFrequency,
  formatPercent,
  validateAttendanceValue,
} from "@/lib/attendance";
import {
  formatCivilDate,
  formatDateRange,
  formatLongCivilDate,
  getSchoolDayInfo,
  getTodayCivilDate,
  isValidCivilDate,
  isSchoolDay,
} from "@/lib/date-utils";
import { blurNumberInputOnWheel } from "@/lib/form-utils";
import type {
  AttendanceEntry,
  AttendanceRecord,
  AttendanceRegisterClass,
  CivilDate,
  RegisterAttendanceData,
  RegisterAttendanceReadResult,
  SchoolCalendarExceptionType,
  SchoolWeekDay,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import type { CalendarExpectation } from "@/lib/demo-operations";
import styles from "./register-attendance.module.css";
import { AttendanceCalendar } from "@/components/attendance-calendar";
import { classListPage, classPageSize, filterClassList } from "@/lib/class-list-view";
import { schoolShiftLabels } from "@/lib/class-management";
import { GuidedAttendance, GuidedProgress } from "@/components/guided-attendance";
import { createGuidedState, type GuidedClass, type GuidedStep } from "@/lib/guided-attendance";
import guidedStyles from "./guided-attendance.module.css";

type InlineMessage = {
  tone: "warning" | "danger" | "info";
  text: string;
};

function AttendanceNotice({ title, children, tone = "warning", id }: {
  title: string;
  children: ReactNode;
  tone?: InlineMessage["tone"];
  id?: string;
}) {
  return <div id={id} className={styles.attendanceNotice} data-tone={tone} role={tone === "danger" ? "alert" : "status"}>
    <AlertCircle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
    <div><p className="font-bold">{title}</p><div className="mt-1">{children}</div></div>
  </div>;
}

type AttendanceConflict = {
  turmaId: string;
  presentes: number | null;
  id: string | null;
  revision: number | null;
  matriculadosNaData: number | null;
};

type RegistrationResult =
  | { status: "conflict"; message: string; conflicts: AttendanceConflict[] }
  | { status: "success" | "unchanged"; message: string; savedCount?: number }
  | { status: "error"; message: string; code?: string };

type RegisterCommands = {
  saveAttendance: (input: { date: CivilDate; entries: AttendanceEntry[] }) => Promise<RegistrationResult>;
  saveCalendarException?: (input: {
    date: CivilDate; reason: string; type: SchoolCalendarExceptionType; expected?: CalendarExpectation;
  }) => Promise<RegistrationResult>;
  deactivateCalendarException?: (input: { exceptionId: string; expectedReason?: string }) => Promise<RegistrationResult>;
};

type RegisterViewOptions = {
  commands: RegisterCommands;
  referenceDate?: CivilDate;
  onRefresh?: () => void;
  readOnly?: boolean;
  loadingDate?: boolean;
};

type WeekdayStatus = "none" | "partial" | "complete" | "no-school" | "not-school";

type ReviewEntry = {
  turma: AttendanceRegisterClass;
  presentes: number;
  matriculadosNaData: number;
  before: number | null;
  changed: boolean;
};

const noSchoolReasons = [
  "Feriado",
  "Conselho de classe",
  "Suspensão de atividades",
  "Evento institucional",
  "Outro",
];

const extraSchoolDayReasons = ["Reposição", "Evento institucional", "Outro"];
const readOnlyCursor = "cursor-default";
const dateInputErrorMessage = "Informe uma data válida no formato DD/MM/AAAA.";
const dateInputYearErrorMessage = "Informe o ano com quatro dígitos.";

type DateInputFormatOptions = {
  padCompleteSegments?: boolean;
};

function formatCountLabel(count: number, singular: string, plural: string) {
  return `${count} ${count === 1 ? singular : plural}`;
}

function parsePresentes(value: string): number | null {
  return /^\d+$/.test(value.trim()) ? Number(value) : null;
}

function getDateInputDigits(value: string) {
  return value.replace(/\D/g, "").slice(0, 8);
}

function getDateInputSlashCount(value: string) {
  return (value.match(/\//g) ?? []).length;
}

function formatDateInputDigits(digits: string) {
  const day = digits.slice(0, 2);
  const month = digits.slice(2, 4);
  const year = digits.slice(4, 8);

  return [day, month, year].filter(Boolean).join("/");
}

function getSeparatedDateInputParts(value: string) {
  const [day = "", month = "", year = ""] = value
    .split("/")
    .slice(0, 3)
    .map((part) => part.replace(/\D/g, ""));

  return {
    day: day.slice(0, 2),
    month: month.slice(0, 2),
    year: year.slice(0, 4),
  };
}

function getSeparatedDateInputPartsForFormatting(value: string) {
  const segments = value
    .split("/")
    .slice(0, 3)
    .map((part) => part.replace(/\D/g, ""));
  const [day = "", initialMonth = "", initialYear = ""] = segments;
  let month = initialMonth;
  let year = initialYear;

  if (segments.length === 2 && month.length > 2) {
    const monthDigitCount = month.startsWith("0") || month.startsWith("1") ? 2 : 1;

    year = month.slice(monthDigitCount);
    month = month.slice(0, monthDigitCount);
  } else if (segments.length === 2 && month.length === 2 && /^[2-9]/.test(month)) {
    year = month.slice(1);
    month = month.slice(0, 1);
  }

  return {
    day: day.slice(0, 2),
    month: month.slice(0, 2),
    year: year.slice(0, 4),
  };
}

function formatSeparatedDateInputValue(
  value: string,
  { padCompleteSegments = true }: DateInputFormatOptions = {},
) {
  const { day, month, year } = getSeparatedDateInputPartsForFormatting(value);
  const isComplete = day.length > 0 && month.length > 0 && year.length === 4;
  const shouldPadSegments = padCompleteSegments && isComplete;
  const formattedDay = shouldPadSegments ? day.padStart(2, "0") : day;
  const formattedMonth = shouldPadSegments ? month.padStart(2, "0") : month;
  const parts = value.split("/");
  const shouldShowMonth = parts.length > 1 || month.length > 0 || year.length > 0;
  const shouldShowYear = parts.length > 2 || year.length > 0;

  return [
    formattedDay,
    shouldShowMonth ? formattedMonth : null,
    shouldShowYear ? year : null,
  ]
    .filter((part): part is string => part !== null)
    .join("/");
}

function shouldUseSeparatedDateInputMode(value: string) {
  const slashCount = (value.match(/\//g) ?? []).length;

  if (slashCount === 0) {
    return false;
  }

  if (slashCount >= 2 || value.endsWith("/")) {
    return true;
  }

  const [day = ""] = value.split("/");
  const dayDigits = day.replace(/\D/g, "");

  return dayDigits.length <= 2;
}

function formatDateInputValue(value: string, options?: DateInputFormatOptions) {
  if (shouldUseSeparatedDateInputMode(value)) {
    return formatSeparatedDateInputValue(value, options);
  }

  return formatDateInputDigits(getDateInputDigits(value));
}

function civilDateToDateInputValue(date: CivilDate) {
  const [year, month, day] = date.split("-");

  return `${day}/${month}/${year}`;
}

function parseDateInputValue(value: string):
  | { status: "incomplete" }
  | { status: "incomplete-year" }
  | { status: "invalid" }
  | { status: "valid"; date: CivilDate } {
  if (value.includes("/")) {
    const { day, month, year } = getSeparatedDateInputParts(value);

    if (!day || !month || !year) {
      return { status: "incomplete" };
    }

    if (year.length < 4) {
      return { status: "incomplete-year" };
    }

    const date = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;

    if (!isValidCivilDate(date)) {
      return { status: "invalid" };
    }

    return { status: "valid", date };
  }

  const digits = getDateInputDigits(value);

  if (digits.length < 8) {
    return digits.length > 4 ? { status: "incomplete-year" } : { status: "incomplete" };
  }

  const day = digits.slice(0, 2);
  const month = digits.slice(2, 4);
  const year = digits.slice(4, 8);
  const date = `${year}-${month}-${day}`;

  if (!isValidCivilDate(date)) {
    return { status: "invalid" };
  }

  return { status: "valid", date };
}

function getDateInputErrorMessage(status: "incomplete" | "incomplete-year" | "invalid") {
  return status === "incomplete-year" ? dateInputYearErrorMessage : dateInputErrorMessage;
}

function getDigitCountBeforePosition(value: string, position: number) {
  return getDateInputDigits(value.slice(0, position)).length;
}

function shouldUseDigitCountCaret(rawValue: string, formattedValue: string) {
  return getDateInputSlashCount(rawValue) !== getDateInputSlashCount(formattedValue);
}

function getDateInputChangeInputType(event: ChangeEvent<HTMLInputElement>) {
  const { nativeEvent } = event;

  return "inputType" in nativeEvent && typeof nativeEvent.inputType === "string"
    ? nativeEvent.inputType
    : "";
}

function getCaretPositionForDigitCount(value: string, digitCount: number) {
  if (digitCount <= 0) {
    return 0;
  }

  let seenDigits = 0;

  for (let index = 0; index < value.length; index += 1) {
    if (/\d/.test(value[index])) {
      seenDigits += 1;
    }

    if (seenDigits === digitCount) {
      return index + 1;
    }
  }

  return value.length;
}

function getCaretPositionForSeparatedInput(
  originalValue: string,
  formattedValue: string,
  originalPosition: number,
) {
  const partsBeforeCaret = originalValue.slice(0, originalPosition).split("/");
  const segmentIndex = Math.min(partsBeforeCaret.length - 1, 2);
  const digitOffset = partsBeforeCaret[segmentIndex]?.replace(/\D/g, "").length ?? 0;
  const originalSegments = originalValue.split("/");
  const formattedSegments = formattedValue.split("/");
  const formattedSegment = formattedSegments[segmentIndex] ?? "";
  const originalSegmentDigits = originalSegments[segmentIndex]?.replace(/\D/g, "") ?? "";
  const formattedOffset =
    digitOffset >= originalSegmentDigits.length
      ? formattedSegment.length
      : Math.min(digitOffset, formattedSegment.length);

  return (
    formattedSegments
      .slice(0, segmentIndex)
      .reduce((position, segment) => position + segment.length + 1, 0) + formattedOffset
  );
}

function getDateInputPositionForSegmentOffset(
  segments: string[],
  segmentIndex: number,
  offset: number,
) {
  return segments
    .slice(0, segmentIndex)
    .reduce((position, segment) => position + segment.length + 1, 0) + offset;
}

function removeDateInputDigitNearSeparator(
  value: string,
  separatorIndex: number,
  direction: "backward" | "forward",
) {
  const segments = value
    .split("/")
    .slice(0, 3)
    .map((part) => part.replace(/\D/g, ""));
  const separatorSegmentIndex = value.slice(0, separatorIndex).split("/").length - 1;
  const targetSegmentIndex =
    direction === "backward" ? separatorSegmentIndex : separatorSegmentIndex + 1;
  const targetSegment = segments[targetSegmentIndex] ?? "";

  if (!targetSegment) {
    return null;
  }

  const nextSegments = [...segments];
  const nextOffset = direction === "backward" ? targetSegment.length - 1 : 0;

  nextSegments[targetSegmentIndex] =
    direction === "backward" ? targetSegment.slice(0, -1) : targetSegment.slice(1);

  return {
    caretPosition: getDateInputPositionForSegmentOffset(
      nextSegments,
      targetSegmentIndex,
      nextOffset,
    ),
    value: nextSegments.join("/"),
  };
}

function getRegisterHref(date: CivilDate) {
  return `/registrar?data=${date}`;
}

function getActiveRecordForClass(
  date: CivilDate,
  records: AttendanceRecord[],
  classId: string,
) {
  return records.find((record) => record.data === date && record.turmaId === classId);
}

function getEnrollmentForClassDate(
  date: CivilDate,
  records: AttendanceRecord[],
  schoolClass: AttendanceRegisterClass,
) {
  return (
    getActiveRecordForClass(date, records, schoolClass.id)?.matriculadosNaData ??
    schoolClass.matriculadosNaData
  );
}

function enrollmentHint(schoolClass: AttendanceRegisterClass) {
  return schoolClass.primeiraMatriculaEm
    ? `A primeira matrícula de ${schoolClass.nome} vale a partir de ${formatCivilDate(schoolClass.primeiraMatriculaEm)}. Selecione essa data ou outro dia letivo posterior.`
    : `Não há matrícula vigente para ${schoolClass.nome} nesta data. Consulte o histórico da turma e selecione outro dia letivo.`;
}

function getValuesForDate(
  date: CivilDate,
  records: AttendanceRecord[],
  activeClasses: AttendanceRegisterClass[],
) {
  return Object.fromEntries(
    activeClasses.map((schoolClass) => {
      const existingRecord = getActiveRecordForClass(date, records, schoolClass.id);

      return [schoolClass.id, existingRecord ? String(existingRecord.presentes) : ""];
    }),
  );
}

function getDayRecordCount(
  date: CivilDate,
  records: AttendanceRecord[],
  activeClasses: AttendanceRegisterClass[],
) {
  const activeClassIds = new Set(activeClasses.map((schoolClass) => schoolClass.id));
  const recordedClassIds = new Set(
    records
      .filter((record) => record.data === date && activeClassIds.has(record.turmaId))
      .map((record) => record.turmaId),
  );

  return recordedClassIds.size;
}

function getWeekdayStatus(
  day: SchoolWeekDay,
  records: AttendanceRecord[],
  activeClasses: AttendanceRegisterClass[],
) {
  if (day.excecao?.tipo === "no_school") {
    return { count: 0, label: "Sem aula", status: "no-school" as WeekdayStatus };
  }

  if (!day.letivo) {
    return { count: 0, label: "Não letivo", status: "not-school" as WeekdayStatus };
  }

  const count = getDayRecordCount(day.data, records, activeClasses);
  const total = activeClasses.length;
  const status: WeekdayStatus =
    count === 0 ? "none" : count >= total && total > 0 ? "complete" : "partial";
  const label =
    status === "complete" ? "Todas as turmas atuais com registro" : status === "partial" ? "Parte das turmas atuais com registro" : "Sem registros nas turmas atuais";

  return { count, label, status };
}

function DataStateCard({
  actions,
  title,
  description,
}: {
  actions?: ReactNode;
  title: string;
  description: string;
}) {
  return (
    <Card>
      <CardContent>
        <p className="text-base font-semibold text-zinc-950">{title}</p>
        <p className="mt-2 text-sm leading-6 text-zinc-700">{description}</p>
        {actions ? <div className="mt-4">{actions}</div> : null}
      </CardContent>
    </Card>
  );
}

function isDateInsideAcademicYear(date: CivilDate, year: number) {
  return date >= `${year}-01-01` && date <= `${year}-12-31`;
}

function getActionReason(selectedReason: string, customReason: string) {
  if (selectedReason !== "Outro") {
    return selectedReason;
  }

  return customReason.trim();
}

export function RegisterAttendanceLoading() {
  return (
    <div className={styles.register} aria-busy="true">
      <header className={styles.heading}><h1>Registrar presença</h1></header>
      <p role="status" className="sr-only">Carregando registro de presença…</p>
      <Card className={styles.loadingCalendar} aria-hidden="true">{null}</Card>
      <div className={styles.classGrid} aria-hidden="true">
        <Card className={styles.loadingClass}>{null}</Card>
        <Card className={styles.loadingClass}>{null}</Card>
      </div>
    </div>
  );
}

export function RegisterAttendanceView({
  result,
  ...options
}: { result: RegisterAttendanceReadResult } & RegisterViewOptions) {
  const [lastGood, setLastGood] = useState<RegisterAttendanceData | null>(
    result.status === "ok" ? result.data : null,
  );
  if (result.status === "ok" && lastGood !== result.data) setLastGood(result.data);
  const [mode, setMode] = useState<"quick" | "guided">("quick");
  const retained = result.status === "ok" ? result.data : result.status === "error" ? lastGood : null;
  if (retained) {
    return (
      <>
        {result.status === "error" ? (
          <p role="alert" className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
            Não foi possível atualizar os dados. O formulário anterior e seus valores foram preservados.
            {" "}{result.message}
          </p>
        ) : null}
        <RegisterAttendanceContent key={retained.selectedDate} data={retained} {...options} mode={mode} onModeChange={setMode} />
      </>
    );
  }
  if (result.status !== "ok") {
    const today = options.referenceDate ?? getTodayCivilDate();
    const title =
      result.status === "error"
        ? "Não foi possível carregar os dados."
        : result.status === "date-outside-active-year"
          ? "Data fora do ano letivo ativo."
          : "Nenhum ano letivo ativo está configurado.";
    const description =
      result.status === "error"
        ? result.message
        : result.status === "date-outside-active-year"
          ? `O ano letivo ativo é ${result.academicYear.ano}. Selecione uma data de ${result.academicYear.ano} para registrar presença.`
          : "Procure um administrador para configurar o período letivo.";
    const canReturnToToday =
      result.status === "date-outside-active-year" &&
      isDateInsideAcademicYear(today, result.academicYear.ano);

    return (
      <div className="space-y-6">
        <PageHeader
          title="Registrar presença"
          description="Selecione uma data dentro do período letivo para registrar presença."
        />
        <DataStateCard
          title={title}
          description={description}
          actions={
            result.status === "error" && options.onRefresh ? (
              <Button onClick={options.onRefresh}>Tentar novamente</Button>
            ) : canReturnToToday ? (
              <Button onClick={() => window.history.pushState(null, "", getRegisterHref(today))}>
                <CalendarDays className="h-4 w-4" aria-hidden="true" />
                {options.referenceDate ? "Voltar para a data da demo" : "Voltar para hoje"}
              </Button>
            ) : undefined
          }
        />
      </div>
    );
  }

  return (
    <RegisterAttendanceContent
      key={result.data.selectedDate}
      data={result.data}
      {...options}
      mode={mode} onModeChange={setMode}
    />
  );
}

function RegisterAttendanceContent({
  data, commands, referenceDate, onRefresh, readOnly = false, loadingDate = false, mode, onModeChange,
}: { data: RegisterAttendanceData; mode: "quick" | "guided"; onModeChange: (mode: "quick" | "guided") => void } & RegisterViewOptions) {
  const router = useRouter();
  const pathname = usePathname();
  const { toast } = useToast();
  const today = useMemo(() => referenceDate ?? getTodayCivilDate(), [referenceDate]);
  const savedLocation = referenceDate ? "navegador" : "servidor";
  const selectedDate = data.selectedDate;
  const dateTextInputRef = useRef<HTMLInputElement>(null);
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const calendarTriggerRef = useRef<HTMLButtonElement>(null);
  const pendingDateInputCaretRef = useRef<number | null>(null);
  const pendingDateCommitRef = useRef<CivilDate | null>(null);
  const [dateInputValue, setDateInputValue] = useState(() =>
    civilDateToDateInputValue(selectedDate),
  );
  const [dateInputError, setDateInputError] = useState<string | null>(null);
  const [dateInputCaretVersion, setDateInputCaretVersion] = useState(0);
  const [editor, setEditor] = useState<AttendanceEditor>(() => ({
    values: getValuesForDate(data.selectedDate, data.records, data.classes),
    records: data.records,
    forced: [],
  }));
  const { values, records } = editor;
  const [classSearch, setClassSearch] = useState("");
  const [classShift, setClassShift] = useState("");
  const [classStatus, setClassStatus] = useState("all");
  const [requestedPage, setRequestedPage] = useState(1);
  const pendingEntryFocusRef = useRef<string | null>(null);
  const [guided, setGuided] = useState(createGuidedState);
  const [guidedSearch, setGuidedSearch] = useState("");
  const [guidedError, setGuidedError] = useState<string | null>(null);
  const [skipClassId, setSkipClassId] = useState<string | null>(null);
  const [guidedFocusToken, setGuidedFocusToken] = useState(0);
  useEffect(() => {
    if (mode !== "guided" || !guidedFocusToken) return;
    const target = guided.step === 4 && guided.currentId ? `presentes-${guided.currentId}` : guided.step === 1 ? "attendance-date-title" : "guided-step-title";
    const element = document.getElementById(target);
    element?.focus({ preventScroll: true });
    element?.scrollIntoView({ block: "center", behavior: "instant" });
  }, [mode, guided.step, guided.currentId, guided.completed, guidedFocusToken]);
  const [inlineMessage, setInlineMessage] = useState<InlineMessage | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [unsavedOpen, setUnsavedOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [calendarType, setCalendarType] = useState<SchoolCalendarExceptionType | null>(null);
  const [calendarBase, setCalendarBase] = useState<CalendarExpectation>(null);
  const [calendarReason, setCalendarReason] = useState(noSchoolReasons[0]);
  const [calendarCustomReason, setCalendarCustomReason] = useState("");
  const [calendarReasonError, setCalendarReasonError] = useState<string | null>(null);
  const [isSavingCalendar, setIsSavingCalendar] = useState(false);
  const [deactivateTarget, setDeactivateTarget] = useState<RegisterAttendanceData["calendarExceptions"][number] | null>(null);

  const activeClasses = data.classes;
  const acknowledgedRef = useRef<AttendanceAcknowledgement>({});
  const [conflicts, setConflicts] = useState<AttendanceConflict[]>([]);
  const conflictHeadingRef = useRef<HTMLHeadingElement>(null);
  const conflictFocusPendingRef = useRef(false);
  useEffect(() => {
    if (!conflictFocusPendingRef.current || !conflictHeadingRef.current) return;
    conflictFocusPendingRef.current = false;
    // The dialog restores focus on close before this effect brings the banner into view.
    conflictHeadingRef.current.focus({ preventScroll: true });
    conflictHeadingRef.current.scrollIntoView({ block: "start", behavior: "instant" });
  }, [conflicts]);
  useEffect(() => {
    const acknowledged = acknowledgedRef.current;
    acknowledgedRef.current = {};
    setEditor(current => synchronizeAttendanceEditor(current, data.records,
      data.classes.map(row => row.id), selectedDate, acknowledged));
  }, [data.records, data.classes, selectedDate]);
  const calendarExceptions = data.calendarExceptions;
  const selectedDayInfo = getSchoolDayInfo(selectedDate, calendarExceptions);
  const selectedException = selectedDayInfo.excecao;
  const calendarChanged = calendarType !== null &&
    (selectedException?.id !== calendarBase?.id || selectedException?.motivo !== calendarBase?.reason);
  const deactivationChanged = deactivateTarget !== null &&
    (selectedException?.id !== deactivateTarget.id || selectedException.motivo !== deactivateTarget.motivo);
  const selectedIsSchoolDay = selectedDayInfo.letivo;
  const selectedIsToday = selectedDate === today;
  const selectedDateLabel = formatLongCivilDate(selectedDate);
  const canManageCalendar = data.canManageCalendar && !readOnly &&
    Boolean(commands.saveCalendarException && commands.deactivateCalendarException);
  const baseValues = useMemo(
    () => getValuesForDate(selectedDate, records, activeClasses),
    [activeClasses, records, selectedDate],
  );
  const selectedDayRecordCount = useMemo(
    () => getDayRecordCount(selectedDate, records, activeClasses),
    [activeClasses, records, selectedDate],
  );
  const hasExistingRecords = selectedDayRecordCount > 0;
  const filledCount = activeClasses.filter(
    (schoolClass) => (values[schoolClass.id] ?? "").trim() !== "",
  ).length;
  const fieldErrors = activeClasses
    .map((schoolClass) =>
      validateAttendanceValue(values[schoolClass.id] ?? "",
        getEnrollmentForClassDate(selectedDate, records, schoolClass) ?? 0),
    )
    .filter(Boolean);
  const reviewEntries = activeClasses.flatMap<ReviewEntry>((schoolClass) => {
    const value = values[schoolClass.id] ?? "";
    const matriculadosNaData = getEnrollmentForClassDate(selectedDate, records, schoolClass);
    const presentes = parsePresentes(value);
    const error = validateAttendanceValue(value, matriculadosNaData ?? 0);

    if (presentes === null || matriculadosNaData === null || error) {
      return [];
    }

    const existingRecord = getActiveRecordForClass(selectedDate, records, schoolClass.id);

    return [
      {
        turma: schoolClass,
        presentes,
        matriculadosNaData,
        before: existingRecord?.presentes ?? null,
        changed: editor.forced.includes(schoolClass.id) || (existingRecord ? existingRecord.presentes !== presentes : true),
      },
    ];
  });
  const changedEntries = reviewEntries.filter((entry) => entry.changed);
  const guidedRows: GuidedClass[] = activeClasses.map(turma => ({ turma,
    eligible: turma.ativa && selectedIsSchoolDay && getEnrollmentForClassDate(selectedDate, records, turma) !== null,
    recorded: Boolean(getActiveRecordForClass(selectedDate, data.records, turma.id)),
    changed: changedEntries.some(entry => entry.turma.id === turma.id),
    invalid: Boolean(validateAttendanceValue(values[turma.id] ?? "", getEnrollmentForClassDate(selectedDate, records, turma) ?? 0)),
  }));
  const filteredClasses = filterClassList(activeClasses, classSearch, classShift).filter((row) => {
    const existing = getActiveRecordForClass(selectedDate, records, row.id);
    const unavailable = !selectedIsSchoolDay || getEnrollmentForClassDate(selectedDate, records, row) === null;
    const edited = editor.forced.includes(row.id) || (values[row.id] ?? "") !== (baseValues[row.id] ?? "");
    return classStatus === "all" || (classStatus === "recorded" && Boolean(existing)) ||
      (classStatus === "missing" && !existing && !unavailable) || (classStatus === "editing" && edited) ||
      (classStatus === "unavailable" && unavailable);
  });
  const classPage = classListPage(filteredClasses, requestedPage);
  const visibleIds = new Set(classPage.rows.map((row) => row.id));
  const hiddenChanges = changedEntries.filter((entry) => !visibleIds.has(entry.turma.id)).length;
  const visibleRecorded = filteredClasses.filter((row) => getActiveRecordForClass(selectedDate, records, row.id)).length;
  const visibleUnavailable = filteredClasses.filter((row) => !selectedIsSchoolDay || getEnrollmentForClassDate(selectedDate, records, row) === null).length;
  useEffect(() => {
    const fieldToFocus = pendingEntryFocusRef.current;
    if (!fieldToFocus) return;
    pendingEntryFocusRef.current = null;
    const field = document.getElementById(fieldToFocus === "@review" ? "review-all" : `presentes-${fieldToFocus}`);
    field?.focus({ preventScroll: true });
    field?.scrollIntoView({ block: "center", behavior: "instant" });
  }, [classSearch, classShift, classStatus, requestedPage, inlineMessage, conflicts]);
  // Presentation only: a cleared field still preserves an existing record.
  const preservedEntries = activeClasses.flatMap((schoolClass) => {
    const record = getActiveRecordForClass(selectedDate, records, schoolClass.id);
    return record && !changedEntries.some(entry => entry.turma.id === schoolClass.id)
      ? [{ turma: schoolClass, record }]
      : [];
  });
  const unrecordedClasses = activeClasses.filter(schoolClass =>
    !getActiveRecordForClass(selectedDate, records, schoolClass.id) &&
    !reviewEntries.some(entry => entry.turma.id === schoolClass.id),
  );
  const activeClassIds = new Set(activeClasses.map(({ id }) => id));
  const hasArchivedDraft = Object.entries(values).some(([id, value]) => {
    if (activeClassIds.has(id)) return false;
    const saved = getActiveRecordForClass(selectedDate, records, id);
    return editor.forced.includes(id) || value !== (saved ? String(saved.presentes) : "");
  });
  const hasUnsavedChanges = hasArchivedDraft || activeClasses.some(
    (schoolClass) => editor.forced.includes(schoolClass.id) ||
      (values[schoolClass.id] ?? "") !== (baseValues[schoolClass.id] ?? ""),
  );
  const calendarReasonOptions =
    calendarType === "extra_school_day" ? extraSchoolDayReasons : noSchoolReasons;
  const calendarActionReason = getActionReason(calendarReason, calendarCustomReason);
  const appliedDateInputValue = civilDateToDateInputValue(selectedDate);
  const parsedDateInput = parseDateInputValue(dateInputValue);
  const pendingDate = parsedDateInput.status === "valid" ? parsedDateInput.date : null;
  const hasDateDraftChanges = dateInputValue !== appliedDateInputValue;
  const hasPendingNewDate = pendingDate !== null && pendingDate !== selectedDate;
  const dateScopedActionsDisabled = hasDateDraftChanges || loadingDate;

  useLayoutEffect(() => {
    const caretPosition = pendingDateInputCaretRef.current;

    if (caretPosition === null) {
      return;
    }

    pendingDateInputCaretRef.current = null;
    dateTextInputRef.current?.setSelectionRange(caretPosition, caretPosition);
  }, [dateInputValue, dateInputCaretVersion]);

  useEffect(() => {
    if (!hasUnsavedChanges) {
      return;
    }

    function handleDocumentClick(event: globalThis.MouseEvent) {
      const target = event.target instanceof Element ? event.target : null;
      const anchor = target?.closest<HTMLAnchorElement>("a[href]");

      if (!anchor || anchor.target || anchor.hasAttribute("download")) {
        return;
      }

      const nextUrl = new URL(anchor.href);

      if (
        nextUrl.origin !== window.location.origin ||
        `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}` ===
          `${pathname}${window.location.search}${window.location.hash}`
      ) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      window.dispatchEvent(new CustomEvent("demo:request-close-mobile-menu"));
      setPendingAction(() => () =>
        router.push(`${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`),
      );
      setUnsavedOpen(true);
    }

    document.addEventListener("click", handleDocumentClick, true);

    return () => {
      document.removeEventListener("click", handleDocumentClick, true);
    };
  }, [hasUnsavedChanges, pathname, router]);

  function validateDateInputForCommit() {
    const parsedDate = parseDateInputValue(dateInputValue);

    if (parsedDate.status !== "valid") {
      setDateInputError(getDateInputErrorMessage(parsedDate.status));
      return null;
    }

    setDateInputError(null);
    setDateInputValue(civilDateToDateInputValue(parsedDate.date));

    return parsedDate.date;
  }

  function validateDateInputDraft() {
    const parsedDate = parseDateInputValue(dateInputValue);

    if (parsedDate.status === "valid" || parsedDate.status === "incomplete") {
      setDateInputError(null);
      return;
    }

    setDateInputError(getDateInputErrorMessage(parsedDate.status));
  }

  function cancelDateInputDraft() {
    pendingDateCommitRef.current = null;
    setDateInputValue(appliedDateInputValue);
    setDateInputError(null);
    dateTextInputRef.current?.focus();
  }

  function applyDateInput() {
    const nextDate = validateDateInputForCommit();

    if (!nextDate) {
      return false;
    }

    if (nextDate !== selectedDate) {
      pendingDateCommitRef.current = nextDate;
      handleDateChange(nextDate);
    }

    return true;
  }

  function updateDateInputFromRawValue(
    rawValue: string,
    caretPosition: number,
    options?: DateInputFormatOptions,
  ) {
    const usesSeparatedInput = shouldUseSeparatedDateInputMode(rawValue);
    const formattedValue = formatDateInputValue(rawValue, options);
    const nextCaretPosition =
      !usesSeparatedInput || shouldUseDigitCountCaret(rawValue, formattedValue)
        ? getCaretPositionForDigitCount(
            formattedValue,
            Math.min(
              getDigitCountBeforePosition(rawValue, caretPosition),
              getDateInputDigits(rawValue).length,
            ),
          )
        : getCaretPositionForSeparatedInput(rawValue, formattedValue, caretPosition);

    pendingDateInputCaretRef.current = nextCaretPosition;
    if (formattedValue === dateInputValue) {
      setDateInputCaretVersion((version) => version + 1);
    }
    setDateInputValue(formattedValue);
    setDateInputError(null);
  }

  function handleDateInputChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const selectionStart = input.selectionStart ?? input.value.length;
    const inputType = getDateInputChangeInputType(event);

    updateDateInputFromRawValue(input.value, selectionStart, {
      padCompleteSegments: !inputType.startsWith("delete"),
    });
  }

  function handleDateInputKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      applyDateInput();
      return;
    }

    const input = event.currentTarget;
    const selectionStart = input.selectionStart ?? 0;
    const selectionEnd = input.selectionEnd ?? selectionStart;

    if (selectionStart !== selectionEnd) {
      return;
    }

    if (event.key === "Backspace" && input.value[selectionStart - 1] === "/") {
      const nextInput = removeDateInputDigitNearSeparator(
        input.value,
        selectionStart - 1,
        "backward",
      );

      if (!nextInput) {
        return;
      }

      event.preventDefault();
      updateDateInputFromRawValue(nextInput.value, nextInput.caretPosition, {
        padCompleteSegments: false,
      });
      return;
    }

    if (event.key === "Delete" && input.value[selectionStart] === "/") {
      event.preventDefault();
      pendingDateInputCaretRef.current = selectionStart;
      setDateInputCaretVersion((version) => version + 1);
    }
  }

  function navigateToDate(nextDate: CivilDate) {
    if (nextDate === selectedDate) {
      return;
    }

    window.history.pushState(null, "", getRegisterHref(nextDate));
  }

  function runOrConfirmDiscard(action: () => void) {
    if (!hasUnsavedChanges) {
      action();
      return;
    }

    setPendingAction(() => action);
    setUnsavedOpen(true);
  }

  function handleDateChange(nextDate: CivilDate) {
    if (nextDate === selectedDate) {
      cancelDateInputDraft();
      return;
    }
    runOrConfirmDiscard(() => navigateToDate(nextDate));
  }

  function continueEditing() {
    pendingDateCommitRef.current = null;
    setDateInputValue(civilDateToDateInputValue(selectedDate));
    setDateInputError(null);
    setPendingAction(null);
    setUnsavedOpen(false);
  }

  function discardChanges() {
    pendingAction?.();
    setPendingAction(null);
    setUnsavedOpen(false);
  }

  function openCalendarDialog(type: SchoolCalendarExceptionType) {
    const options = type === "extra_school_day" ? extraSchoolDayReasons : noSchoolReasons;
    const existingReasonMatchesOption = options.includes(selectedException?.motivo ?? "");

    setCalendarType(type);
    setCalendarBase(selectedException ? { id: selectedException.id, reason: selectedException.motivo } : null);
    setCalendarReason(
      !selectedException || existingReasonMatchesOption ? selectedException?.motivo ?? options[0] : "Outro",
    );
    setCalendarCustomReason(existingReasonMatchesOption ? "" : selectedException?.motivo ?? "");
    setCalendarReasonError(null);
  }

  function closeCalendarDialog() {
    setCalendarType(null);
    setCalendarReason(noSchoolReasons[0]);
    setCalendarCustomReason("");
    setCalendarReasonError(null);
  }

  function resolveConflict(conflict: typeof conflicts[number], keepDraft: boolean) {
    setEditor(current => {
      const others = current.records.filter(row => !(row.data === selectedDate && row.turmaId === conflict.turmaId));
      const schoolClass = data.classes.find(row => row.id === conflict.turmaId);
      if (conflict.id !== null && conflict.revision !== null && conflict.presentes !== null) {
        others.push({ id: conflict.id, revision: conflict.revision, turmaId: conflict.turmaId,
          data: selectedDate, presentes: conflict.presentes,
          matriculadosNaData: conflict.matriculadosNaData ?? schoolClass?.matriculadosNaData ?? 0 });
      }
      return { records: others,
        values: keepDraft ? current.values : { ...current.values, [conflict.turmaId]: conflict.presentes === null ? "" : String(conflict.presentes) },
        forced: current.forced.filter(id => id !== conflict.turmaId) };
    });
    setConflicts(current => current.filter(row => row.turmaId !== conflict.turmaId));
  }

  function chooseConflictValue(conflict: typeof conflicts[number], keepDraft: boolean) {
    resolveConflict(conflict, keepDraft);
    if (conflicts.length > 1) {
      conflictFocusPendingRef.current = true;
    } else if (mode === "guided") {
      goGuided(5);
    } else if (!visibleIds.has(conflict.turmaId) || (!keepDraft && classStatus === "editing")) {
      pendingEntryFocusRef.current = "@review";
    } else {
      document.getElementById(`presentes-${conflict.turmaId}`)?.focus();
    }
  }

  function openReview() {
    if (readOnly) return;
    if (conflicts.length > 0) {
      conflictHeadingRef.current?.focus({ preventScroll: true });
      conflictHeadingRef.current?.scrollIntoView({ block: "start", behavior: "instant" });
      return;
    }
    if (dateScopedActionsDisabled) {
      setInlineMessage({
        tone: "warning",
        text: "Aplique a nova data antes de revisar lançamentos.",
      });
      return;
    }

    if (!selectedIsSchoolDay) {
      setInlineMessage({
        tone: "warning",
        text:
          selectedException?.tipo === "no_school"
            ? "Esta data está marcada como sem aula."
            : "Esta data não é um dia letivo padrão. Ela só deve aceitar presença se fizer parte do calendário letivo da demonstração.",
      });
      return;
    }

    if (fieldErrors.length > 0) {
      const invalid = activeClasses.find((row) => validateAttendanceValue(values[row.id] ?? "", getEnrollmentForClassDate(selectedDate, records, row) ?? 0));
      if (invalid) {
        setClassSearch(""); setClassShift(""); setClassStatus("all");
        setRequestedPage(Math.floor(activeClasses.findIndex((row) => row.id === invalid.id) / classPageSize) + 1);
        pendingEntryFocusRef.current = invalid.id;
      }
      setInlineMessage({
        tone: "danger",
        text: `Corrija os campos destacados antes de revisar.${invalid ? ` Confira ${invalid.nome}. A lista foi ajustada para mostrar o campo.` : ""}`,
      });
      return;
    }

    if (reviewEntries.length === 0) {
      setInlineMessage({
        tone: "warning",
        text:
          "Nenhuma turma foi informada. Campos vazios não removem lançamentos existentes.",
      });
      return;
    }

    setInlineMessage(null);
    setReviewOpen(true);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextDate = validateDateInputForCommit();

    if (!nextDate) {
      return;
    }

    if (nextDate !== selectedDate) {
      if (pendingDateCommitRef.current !== nextDate) {
        pendingDateCommitRef.current = nextDate;
        handleDateChange(nextDate);
      }
      return;
    }

    if (mode === "guided") {
      if (guided.step === 1 && selectedIsSchoolDay && !dateScopedActionsDisabled) goGuided(2);
      else if (guided.step === 4) nextGuided();
      return;
    }
    openReview();
  }

  async function confirmSave() {
    if (readOnly || isSaving || conflicts.length > 0 || fieldErrors.length > 0 || !selectedIsSchoolDay || dateScopedActionsDisabled) return;
    const entries: AttendanceEntry[] = changedEntries.map((entry) => {
      const original = getActiveRecordForClass(selectedDate, records, entry.turma.id);
      return { turmaId: entry.turma.id, presentes: entry.presentes,
        expectedId: original?.id ?? null, expectedRevision: original?.revision ?? null };
    });
    if (entries.length === 0) {
      setReviewOpen(false);
      toast({ variant: "info", title: "Nenhuma alteração para salvar" });
      return;
    }

    const acknowledged = Object.fromEntries(entries.map(entry => [entry.turmaId, {
      value: values[entry.turmaId], id: entry.expectedId, revision: entry.expectedRevision,
    }]));
    setIsSaving(true);
    let actionResult;
    try {
      actionResult = await commands.saveAttendance({ date: selectedDate, entries });
    } catch {
      toast({ variant: "error", title: "Resultado não confirmado",
        description: "Seus valores foram preservados. Tente novamente para verificar se houve gravação ou conflito." });
      return;
    } finally {
      setIsSaving(false);
    }
    if (actionResult.status === "conflict") {
      conflictFocusPendingRef.current = true;
      setConflicts(actionResult.conflicts);
      setReviewOpen(false);
      setInlineMessage(null);
      return;
    }

    if (actionResult.status === "error") {
      toast({
        variant: "error",
        title: "Não foi possível salvar",
        description: actionResult.message,
      });
      if (actionResult.code === "write-unconfirmed") onRefresh?.();
      return;
    }

    const savedCount = actionResult.savedCount ?? entries.length;
    const formattedDate = formatCivilDate(selectedDate);

    if (savedCount === 0) {
      toast({
        variant: "info",
        title: "Tudo atualizado",
        description: `Os lançamentos de ${formattedDate} já estão atualizados.`,
      });
    } else if (referenceDate) {
      toast({ variant: "success", title: "Presença salva neste navegador", description: actionResult.message });
    } else if (hasExistingRecords) {
      toast({
        variant: "success",
        title: "Lançamentos atualizados",
        description: `${formatCountLabel(
          savedCount,
          "lançamento atualizado",
          "lançamentos atualizados",
        )} para ${formattedDate}.`,
      });
    } else {
      toast({
        variant: "success",
        title: "Lançamentos salvos",
        description: `${formatCountLabel(
          savedCount,
          "turma registrada",
          "turmas registradas",
        )} para ${formattedDate}.`,
      });
    }

    setReviewOpen(false);
    setInlineMessage(null);
    if (mode === "guided") {
      setGuidedFocusToken(value => value + 1);
      setGuided(current => ({ ...current, completed: true, savedCount }));
    }
    acknowledgedRef.current = acknowledged;
    if (onRefresh) onRefresh();
    else router.refresh();
  }

  async function confirmCalendarException() {
    if (!calendarType || !commands.saveCalendarException || !canManageCalendar || calendarChanged || isSavingCalendar) {
      return;
    }

    if (!calendarActionReason) {
      setCalendarReasonError("Informe o motivo da exceção do calendário.");
      return;
    }

    setCalendarReasonError(null);
    setIsSavingCalendar(true);
    const actionResult = await commands.saveCalendarException({
      date: selectedDate,
      reason: calendarActionReason,
      type: calendarType,
      expected: calendarBase,
    });
    setIsSavingCalendar(false);

    if (actionResult.status === "error") {
      toast({
        variant: "error",
        title: "Não foi possível alterar o calendário",
        description: actionResult.message,
      });
      if (actionResult.code === "stale-administration" || actionResult.code === "write-unconfirmed") onRefresh?.();
      return;
    }

    const savedCalendarType = calendarType;

    closeCalendarDialog();
    setInlineMessage(null);
    toast({
      variant: "success",
      title:
        calendarBase ? "Motivo atualizado" : savedCalendarType === "no_school"
          ? "Dia marcado sem aula"
          : "Dia letivo excepcional marcado",
      description: actionResult.message,
    });
    if (onRefresh) onRefresh();
    else router.refresh();
  }

  async function confirmDeactivateException() {
    if (!deactivateTarget || !commands.deactivateCalendarException || !canManageCalendar || deactivationChanged || isSavingCalendar) {
      return;
    }

    setIsSavingCalendar(true);
    const actionResult = await commands.deactivateCalendarException({
      exceptionId: deactivateTarget.id,
      expectedReason: deactivateTarget.motivo,
    });
    setIsSavingCalendar(false);

    if (actionResult.status === "error") {
      toast({
        variant: "error",
        title: "Não foi possível desfazer a exceção",
        description: actionResult.message,
      });
      if (actionResult.code === "stale-administration" || actionResult.code === "write-unconfirmed") onRefresh?.();
      return;
    }

    setDeactivateTarget(null);
    setInlineMessage(null);
    toast({
      variant: "success",
      title: "Exceção desativada",
      description: actionResult.message,
    });
    if (onRefresh) onRefresh();
    else router.refresh();
  }

  const registerData = data;
  const dateInputDescriptionIds = dateInputError
    ? "attendance-date-hint attendance-date-error"
    : "attendance-date-hint";
  const selectedIsDefaultSchoolDay = isSchoolDay(selectedDate);
  const calendarStatusText = selectedException
    ? `${selectedException.tipo === "no_school" ? "Sem aula" : "Dia letivo excepcional"}: ${selectedException.motivo}`
    : selectedIsDefaultSchoolDay
      ? "Dia letivo padrão."
      : "Esta data não é um dia letivo padrão.";
  const deactivateCalendarLabel =
    selectedException?.tipo === "no_school"
      ? "Desfazer sem aula"
      : "Desfazer dia letivo excepcional";
  const reviewDisabled = readOnly || dateScopedActionsDisabled || !selectedIsSchoolDay ||
    activeClasses.every((schoolClass) => getEnrollmentForClassDate(selectedDate, records, schoolClass) === null) || isSaving;


  function goGuided(step: GuidedStep, classId?: string) {
    setGuidedError(null);
    setGuidedFocusToken(value => value + 1);
    setGuided(current => {
      const id = classId ?? current.currentId ?? current.sequence[0] ?? null;
      return { ...current, step, completed: false,
        currentId: step === 4 ? id : current.currentId,
        sequence: step === 4 && id && !current.sequence.includes(id) ? [...current.sequence, id] : current.sequence,
        visited: step === 4 && id ? [...new Set([...current.visited, id])] : current.visited };
    });
  }
  function changeMode(next: "quick" | "guided") {
    if (isSaving) return;
    if (next === "guided") setGuidedFocusToken(value => value + 1);
    setReviewOpen(false);
    onModeChange(next);
  }
  function nextGuided() {
    const row = guidedRows.find(row => row.turma.id === guided.currentId);
    if (!row?.eligible || row.invalid) {
      setGuidedError(row?.invalid ? "Confira a quantidade de presentes antes de avançar. Você também pode pular esta turma ou revisar a sequência." : "Esta turma não está disponível para lançamento. Ajuste a seleção.");
      document.getElementById(`presentes-${guided.currentId}`)?.focus();
      return;
    }
    const sequence = guided.sequence.filter(id => activeClasses.some(row => row.id === id));
    const index = sequence.indexOf(row.turma.id);
    if (index < sequence.length - 1) goGuided(4, sequence[index + 1]);
    else goGuided(5);
  }
  function finishSkip(id: string) {
    // Explicit skip keeps the existing record; no command is executed.
    setEditor(current => ({ ...current, values: { ...current.values, [id]: baseValues[id] ?? "" }, forced: current.forced.filter(value => value !== id) }));
    setGuided(current => ({ ...current, skipped: [...new Set([...current.skipped, id])] }));
    setSkipClassId(null);
    setGuidedError(null);
    const sequence = guided.sequence.filter(id => activeClasses.some(row => row.id === id));
    const index = sequence.indexOf(id);
    if (index < sequence.length - 1) goGuided(4, sequence[index + 1]);
    else goGuided(5);
  }
  function skipGuided() {
    if (!guided.currentId || isSaving) return;
    if (editor.forced.includes(guided.currentId) || (values[guided.currentId] ?? "") !== (baseValues[guided.currentId] ?? "")) setSkipClassId(guided.currentId);
    else finishSkip(guided.currentId);
  }
  function restartGuided() {
    setGuidedFocusToken(value => value + 1);
    setGuided(createGuidedState()); setGuidedSearch(""); setGuidedError(null);
  }
  const consideredIds = new Set([...guided.sequence, ...changedEntries.map(entry => entry.turma.id)]);
  const reviewClasses = mode === "guided" ? activeClasses.filter(row => consideredIds.has(row.id)) : activeClasses;
  const reviewPreservedEntries = preservedEntries.filter(entry => reviewClasses.some(row => row.id === entry.turma.id));
  const reviewUnrecordedClasses = unrecordedClasses.filter(entry => reviewClasses.some(row => row.id === entry.id));
  function renderAttendanceClass(schoolClass: AttendanceRegisterClass) {
                const value = values[schoolClass.id] ?? "";
                const matriculadosNaData = getEnrollmentForClassDate(
                  selectedDate,
                  records,
                  schoolClass,
                );
                const missingEnrollment = matriculadosNaData === null;
                const error = missingEnrollment ? null : validateAttendanceValue(value, matriculadosNaData);
                const presentes = parsePresentes(value);
                const percentage =
                  presentes === null || matriculadosNaData === null
                    ? null
                    : calculateFrequency(presentes, matriculadosNaData);
                const existingRecord = getActiveRecordForClass(
                  selectedDate,
                  records,
                  schoolClass.id,
                );
                const changedFromExisting =
                  existingRecord && presentes !== null && existingRecord.presentes !== presentes;
                const hasConflict = conflicts.some(conflict => conflict.turmaId === schoolClass.id);
                const isEdited = editor.forced.includes(schoolClass.id) || value !== (baseValues[schoolClass.id] ?? "");
                const fieldId = `presentes-${schoolClass.id}`;

                return (
                  <Card
                    key={schoolClass.id}
                    className={styles.classCard}
                    data-edited={isEdited}
                    data-invalid={Boolean(error)}
                  >
                    <CardContent className={styles.classContent}>
                      <div className={styles.classHeader}>
                        <div className="min-w-0">
                          <h3 id={`class-name-${schoolClass.id}`} className={styles.className}>{schoolClass.nome}</h3>
                          {mode === "guided" ? <p className="mt-1 text-sm text-slate-600">{schoolShiftLabels[schoolClass.turno]}</p> : null}
                          <p id={`class-enrollment-${schoolClass.id}`} className="mt-1 text-sm font-medium text-zinc-700">
                            {missingEnrollment ? null : `${matriculadosNaData} matriculados nesta data`}
                          </p>
                          {!missingEnrollment && matriculadosNaData !== schoolClass.quantidadeAtualMatriculados ? (
                            <p className="mt-1 text-xs font-semibold text-zinc-600">
                              Atual: {schoolClass.quantidadeAtualMatriculados}
                            </p>
                          ) : null}
                        </div>
                        {percentage !== null ? <Badge
                          tone="info"
                          className={cn(readOnlyCursor, hasConflict && "shrink-0 flex-col")}
                        >
                          {hasConflict ? <span>Rascunho</span> : null}
                          {formatPercent(percentage)}
                        </Badge> : null}
                      </div>

                      <div id={`class-state-${schoolClass.id}`} className={styles.classStatus}>
                        {existingRecord ? <Badge tone="success">Com registro</Badge> : <Badge>{missingEnrollment || !selectedIsSchoolDay ? "Lançamento indisponível" : "Sem lançamento"}</Badge>}
                        {isEdited ? <Badge className={styles.draftBadge}>Em edição</Badge> : null}
                      </div>

                      {hasConflict ? (
                        <p id={`conflict-context-${schoolClass.id}`} className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm leading-6 text-amber-950">
                          <span className="block font-bold">Conflito pendente</span>
                          Valor ao iniciar a edição: {existingRecord?.presentes ?? "Sem lançamento"}.
                          Compare com o valor salvo no {savedLocation} no aviso de conflito acima.
                        </p>
                      ) : existingRecord ? (
                        <p id={`class-record-${schoolClass.id}`} className={styles.savedValue}>
                          Registrado: {existingRecord.presentes} /{" "}
                          {existingRecord.matriculadosNaData}
                          {changedFromExisting ? `, novo valor: ${presentes}` : ""}
                        </p>
                      ) : null}

                      <div>
                        <label
                          htmlFor={fieldId}
                          id={`class-label-${schoolClass.id}`}
                          className="text-sm font-bold text-zinc-950"
                        >
                          {hasConflict ? "Seu rascunho (presentes)" : "Presentes"}
                        </label>
                        <input
                          id={fieldId}
                          type="number"
                          min={0}
                          max={matriculadosNaData ?? undefined}
                          step={1}
                          inputMode="numeric"
                          value={value}
                          disabled={readOnly || dateScopedActionsDisabled || !selectedIsSchoolDay || isSaving || missingEnrollment}
                          onWheel={blurNumberInputOnWheel}
                          onChange={(event) => {
                            const value = event.target.value;
                            setEditor(current => ({ ...current,
                              values: { ...current.values, [schoolClass.id]: value } }));
                            setGuided(current => ({ ...current, completed: false, skipped: current.skipped.filter(id => id !== schoolClass.id) }));
                            setGuidedError(null);
                            setInlineMessage(null);
                          }}
                          placeholder="—"
                          aria-invalid={Boolean(error)}
                          aria-labelledby={`class-label-${schoolClass.id} class-name-${schoolClass.id}`}
                          className={styles.attendanceField}
                          aria-describedby={[
                            `class-enrollment-${schoolClass.id}`, `class-state-${schoolClass.id}`, `class-limit-${schoolClass.id}`,
                            existingRecord && !hasConflict ? `class-record-${schoolClass.id}` : "",
                            hasConflict ? `conflict-context-${schoolClass.id}` : "",
                            error ? `error-${schoolClass.id}` : "",
                            missingEnrollment ? `enrollment-${schoolClass.id}` : "",
                          ].filter(Boolean).join(" ") || undefined}
                        />
                        {missingEnrollment ? (
                          <AttendanceNotice id={`enrollment-${schoolClass.id}`} title="Sem matrícula vigente nesta data">
                            <p>{enrollmentHint(schoolClass)}</p>
                          </AttendanceNotice>
                        ) : error ? (
                          <p id={`error-${schoolClass.id}`} role="alert" className="mt-2 text-sm text-red-700">
                            {error}
                          </p>
                        ) : null}
                          <p id={`class-limit-${schoolClass.id}`} className={styles.fieldHint}>
                            {dateScopedActionsDisabled
                              ? "Aplique a nova data antes de editar presença."
                              : selectedIsSchoolDay
                                ? missingEnrollment ? "Sem matrícula vigente. Campo indisponível." : `De 0 a ${matriculadosNaData} presentes. Vazio preserva o registro; zero é válido.`
                                : "Dia sem aula. Campo indisponível."}
                          </p>
                      </div>
                    </CardContent>
                  </Card>
                );

  }
  function renderAttendanceReview() {
    return (
        <div className="space-y-5">
          <p className="text-sm font-semibold text-zinc-700">
            {mode === "guided"
              ? `${formatCountLabel(reviewClasses.length, "turma considerada", "turmas consideradas")} nesta revisão.`
              : `${formatCountLabel(reviewClasses.length, "turma disponível", "turmas disponíveis")} nesta data.`}
          </p>
          <dl className="grid grid-cols-2 gap-3">
            <div className="rounded-md border border-zinc-200 bg-zinc-50 p-3">
              <dt className="text-sm font-semibold text-zinc-700">Com lançamento existente ou preenchido</dt>
              <dd className="mt-1 text-2xl font-bold text-zinc-950">{reviewClasses.length - reviewUnrecordedClasses.length}</dd>
            </div>
            <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-blue-950">
              <dt className="text-sm font-semibold">Alterações a salvar</dt>
              <dd className="mt-1 text-2xl font-bold">{changedEntries.length}</dd>
            </div>
            <div className="rounded-md border border-zinc-200 bg-zinc-50 p-3">
              <dt className="text-sm font-semibold text-zinc-700">Preservadas sem alteração</dt>
              <dd className="mt-1 text-2xl font-bold text-zinc-950">{reviewPreservedEntries.length}</dd>
            </div>
            <div className="rounded-md border border-zinc-200 bg-zinc-50 p-3">
              <dt className="text-sm font-semibold text-zinc-700">Continuam sem lançamento</dt>
              <dd className="mt-1 text-2xl font-bold text-zinc-950">{reviewUnrecordedClasses.length}</dd>
            </div>
          </dl>

          <p className="text-sm leading-6 text-zinc-700">
            {changedEntries.length > 0
              ? "Somente as alterações listadas abaixo serão enviadas. Se outra pessoa tiver alterado uma dessas turmas, será necessário revisar novamente."
              : "Nenhuma alteração para salvar. Os lançamentos existentes serão preservados."}
          </p>

          {changedEntries.length > 0 ? (
            <section aria-label="Alterações que serão salvas">
              <h3 className="text-sm font-bold text-zinc-950">Alterações que serão salvas</h3>
              <div className="mt-2 rounded-lg border border-slate-200">
                {changedEntries.map((entry) => (
                  <div
                    key={entry.turma.id}
                    className={styles.reviewRow}
                  >
                    <div>
                      <p className="font-bold text-zinc-950 [overflow-wrap:anywhere]">{entry.turma.nome}</p>
                      <p className="text-sm text-zinc-700">{entry.matriculadosNaData} matriculados nesta data</p>
                      {mode === "guided" ? <Button type="button" variant="ghost" disabled={isSaving} onClick={() => goGuided(4, entry.turma.id)}>Corrigir: {entry.turma.nome}</Button> : null}
                    </div>
                    <p className={styles.reviewValues}>
                      <span>Antes <strong>{entry.before ?? "Sem lançamento"}</strong></span>
                      <span>Após salvar <strong>{entry.presentes}</strong></span>
                    </p>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {reviewPreservedEntries.length > 0 ? (
            <details aria-label="Preservadas sem alteração" className="rounded-md border border-zinc-200 bg-zinc-50 p-3">
              <summary className="flex min-h-11 cursor-pointer items-center font-bold focus-visible:outline-2">Preservadas sem alteração · {reviewPreservedEntries.length}</summary>
              <p className="mt-1 text-sm leading-6 text-zinc-700">
                Estas turmas não serão enviadas. Campos vazios também preservam os registros existentes.
              </p>
              <ul className="mt-2 space-y-1 text-sm text-zinc-700">
                {reviewPreservedEntries.map(({ turma, record }) => (
                  <li key={turma.id}>{turma.nome}: {record.presentes} presentes no registro carregado.</li>
                ))}
              </ul>
            </details>
          ) : null}

          {reviewUnrecordedClasses.length > 0 ? (
            <details aria-label="Continuam sem lançamento" className="rounded-md border border-zinc-200 bg-zinc-50 p-3">
              <summary className="flex min-h-11 cursor-pointer items-center font-bold focus-visible:outline-2">Continuam sem lançamento · {reviewUnrecordedClasses.length}</summary>
              <p className="mt-2 text-sm leading-6 text-zinc-700">
                {reviewUnrecordedClasses.map((schoolClass) => schoolClass.nome).join(", ")}
              </p>
              <p className="mt-2 text-sm font-semibold text-zinc-700">
                Nenhum valor foi preenchido e não havia lançamento nos dados carregados.
              </p>
            </details>
          ) : null}
        </div>
    );
  }

  return (
    <div className={styles.register}>
      <header className={styles.heading}>
        <h1>Registrar presença</h1>
        <p>Controle de frequência <span>Ano letivo {registerData.academicYear.ano}</span></p>
      </header>

      <section aria-label="Modo de registro" className={guidedStyles.modePanel}>
        <div className={guidedStyles.modes} role="group" aria-label="Escolher modo de registro">
          <button type="button" className={guidedStyles.modeCard} aria-label="Registro Rápido" aria-describedby="quick-mode-description"
            aria-pressed={mode === "quick"} disabled={isSaving} onClick={() => changeMode("quick")}>
            <ListChecks className={guidedStyles.modeIcon} size={20} aria-hidden="true" />
            <span><strong>Registro Rápido</strong><small id="quick-mode-description">Preencha pela lista, com busca e filtros.</small></span>
            {mode === "quick" ? <CheckCircle2 className={guidedStyles.modeCheck} size={18} aria-hidden="true" /> : null}
          </button>
          <button type="button" className={guidedStyles.modeCard} aria-label="Registro Guiado" aria-describedby="guided-mode-description"
            aria-pressed={mode === "guided"} disabled={isSaving} onClick={() => changeMode("guided")}>
            <Route className={guidedStyles.modeIcon} size={20} aria-hidden="true" />
            <span><strong>Registro Guiado</strong><small id="guided-mode-description">Preencha uma turma por vez, em cinco etapas.</small></span>
            {mode === "guided" ? <CheckCircle2 className={guidedStyles.modeCheck} size={18} aria-hidden="true" /> : null}
          </button>
        </div>
        <p className={guidedStyles.hint}>Os rascunhos ficam disponíveis nos dois modos até você confirmar ou descartar as alterações.</p>
        {mode === "guided" ? <GuidedProgress step={guided.step} onStep={goGuided} disabled={isSaving || loadingDate} /> : null}
      </section>

      {conflicts.length > 0 ? (
        <section aria-labelledby="attendance-conflict-title" className="space-y-4 rounded-lg border border-amber-400 border-l-4 bg-amber-50 p-4 shadow-sm sm:p-5">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-6 w-6 shrink-0 text-amber-900" aria-hidden="true" />
            <div className="min-w-0 space-y-2">
              <h2 ref={conflictHeadingRef} id="attendance-conflict-title" tabIndex={-1}
                className="scroll-mt-28 rounded-sm text-lg font-bold text-zinc-950 focus:outline-2 focus:outline-offset-4 focus:outline-zinc-950 lg:scroll-mt-6">
                Não foi possível salvar: os lançamentos foram alterados
              </h2>
              <p role="alert" className="text-sm font-semibold text-amber-950">
                Nenhuma alteração deste envio foi salva. Seus rascunhos foram preservados.
              </p>
              <p className="text-sm leading-6 text-zinc-800">
                Escolha um valor para cada turma abaixo. Para salvar seu rascunho,
                será preciso revisar e confirmar novamente.
              </p>
            </div>
          </div>
          {conflicts.map(conflict => {
            const original = getActiveRecordForClass(selectedDate, records, conflict.turmaId);
            const className = activeClasses.find(row => row.id === conflict.turmaId)?.nome ?? "Turma indisponível";
            return (
              <section key={conflict.turmaId} aria-labelledby={`conflict-class-${conflict.turmaId}`}
                className="space-y-3 rounded-md border border-amber-200 bg-white p-3 sm:p-4">
                <h3 id={`conflict-class-${conflict.turmaId}`} className="font-bold text-zinc-950">{className}</h3>
                <dl className="grid gap-3 text-sm sm:grid-cols-3">
                  <div>
                    <dt className="text-zinc-700">Valor ao iniciar a edição</dt>
                    <dd className="mt-1 text-lg font-bold text-zinc-950">{original?.presentes ?? "Sem lançamento"}</dd>
                  </div>
                  <div>
                    <dt className="text-zinc-700">Valor salvo atualmente no {savedLocation}</dt>
                    <dd className="mt-1 text-lg font-bold text-zinc-950">{conflict.presentes ?? "Sem lançamento"}</dd>
                  </div>
                  <div>
                    <dt className="text-zinc-700">Seu rascunho</dt>
                    <dd className="mt-1 text-lg font-bold text-zinc-950">{values[conflict.turmaId]?.trim() || "Campo vazio"}</dd>
                  </div>
                </dl>
                <p className="text-xs leading-5 text-zinc-600">Valor no {savedLocation} verificado neste envio. Ele pode mudar novamente.</p>
                <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                  <Button type="button" variant="secondary" className="min-h-11 motion-reduce:transform-none motion-reduce:transition-none focus-visible:ring-zinc-950"
                    aria-label={`Usar valor salvo: ${className}`} onClick={() => chooseConflictValue(conflict, false)}>Usar valor salvo</Button>
                  <Button type="button" className="min-h-11 motion-reduce:transform-none motion-reduce:transition-none focus-visible:ring-zinc-950"
                    aria-label={`Manter meu valor para revisão: ${className}`} onClick={() => chooseConflictValue(conflict, true)}>Manter meu valor para revisão</Button>
                </div>
              </section>
            );
          })}
        </section>
      ) : null}

      <form onSubmit={handleSubmit} className={styles.form} aria-busy={isSaving || loadingDate}>
        {loadingDate ? <p role="status" className="sr-only">Atualizando data do lançamento…</p> : null}
        {mode === "quick" || guided.step === 1 ? <section aria-labelledby="attendance-date-title">
          <Card className={styles.panel}>
            <CardContent className={styles.calendarLayout}>
              <div className={styles.stepHeading}>
                <span aria-hidden="true">1</span>
                <div><h2 id="attendance-date-title" className={guidedStyles.stepFocus} tabIndex={mode === "guided" ? -1 : undefined}>Data e semana letiva</h2>
                  <p>{selectedDateLabel}</p></div>
              </div>
              <div className="min-w-0">
                <label htmlFor="attendance-date" className="text-sm font-bold text-zinc-950">
                  Data do lançamento
                </label>
                <div className={styles.dateControls}>
                  <div
                    className={styles.dateField}
                  >
                    <input
                      ref={dateTextInputRef}
                      id="attendance-date"
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      placeholder="DD/MM/AAAA"
                      value={dateInputValue}
                      onChange={handleDateInputChange}
                      onKeyDown={handleDateInputKeyDown}
                      onBlur={validateDateInputDraft}
                      aria-invalid={Boolean(dateInputError)}
                      aria-describedby={dateInputDescriptionIds}
                      className="h-11 w-full min-w-0 bg-transparent px-3 text-base tabular-nums outline-none placeholder:text-slate-500"
                    />
                    <button
                      ref={calendarTriggerRef}
                      type="button"
                      onClick={() => setDatePickerOpen(true)}
                      className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center border-l border-slate-200 text-blue-700 transition hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-700 disabled:opacity-60"
                      disabled={loadingDate || isSaving}
                      aria-label="Selecionar data no calendário"
                      aria-haspopup="dialog"
                      aria-expanded={datePickerOpen}
                    >
                      <CalendarDays className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                  {!selectedIsToday ? (
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => handleDateChange(today)}
                      className={styles.referenceButton}
                      disabled={loadingDate || isSaving}
                    >
                      <CalendarDays className="h-4 w-4" aria-hidden="true" />
                      {referenceDate ? "Ir para a data da demo" : "Ir para hoje"}
                    </Button>
                  ) : null}
                </div>
                <p id="attendance-date-hint" className="mt-2 text-xs font-semibold text-zinc-600">
                  Digite a data ou selecione no calendário.
                </p>
                {hasDateDraftChanges ? (
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                    <Button
                      type="button"
                      onClick={applyDateInput}
                      disabled={!hasPendingNewDate || loadingDate || isSaving}
                      className="w-full sm:w-auto"
                    >
                      Aplicar data
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={cancelDateInputDraft}
                      className="w-full sm:w-auto"
                    >
                      Cancelar
                    </Button>
                  </div>
                ) : null}
                {dateInputError ? (
                  <AttendanceNotice id="attendance-date-error" title="Confira a data do lançamento" tone="danger">
                    <p>{dateInputError} Você também pode escolher um dia pelo calendário.</p>
                  </AttendanceNotice>
                ) : null}
                {hasDateDraftChanges ? (
                  <div
                    className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900"
                    role="status"
                  >
                    Aplique a nova data para carregar os dados correspondentes. Dados atuais:{" "}
                    {formatCivilDate(selectedDate)}.
                  </div>
                ) : null}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {selectedIsToday ? (
                    <Badge tone="success" className={readOnlyCursor}>
                      {referenceDate ? "Data da demo" : "Hoje"}
                    </Badge>
                  ) : null}
                  {selectedException?.tipo === "no_school" ? (
                    <Badge tone="warning" className={readOnlyCursor}>
                      Sem aula
                    </Badge>
                  ) : null}
                  {selectedException?.tipo === "extra_school_day" ? (
                    <Badge tone="info" className={readOnlyCursor}>
                      Dia letivo excepcional
                    </Badge>
                  ) : null}
                  {hasExistingRecords ? (
                    <Badge tone="success" className={readOnlyCursor}>
                      Dia com lançamentos
                    </Badge>
                  ) : null}
                </div>
              </div>

              <section aria-label="Progresso da semana letiva" className="min-w-0">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <h2 className="text-sm font-bold text-zinc-950">Semana letiva</h2>
                  <span className="text-xs font-semibold text-zinc-600">
                    {formatDateRange(registerData.weekStart, registerData.weekEnd)}
                  </span>
                </div>
                <div
                  className={styles.days}
                >
                  {registerData.schoolDays.map((day) => {
                    const dayProgress = getWeekdayStatus(day, records, activeClasses);
                    const isSelected = day.data === selectedDate;
                    const zeroRecorded = records.some((record) => record.data === day.data && record.presentes === 0);
                    const extra = day.excecao?.tipo === "extra_school_day";

                    return (
                      <button
                        key={day.data}
                        type="button"
                        onClick={() => handleDateChange(day.data)}
                        aria-pressed={isSelected}
                        aria-label={`${day.label}, ${formatCivilDate(day.data)}: ${dayProgress.label}${extra ? ", letivo excepcional" : ""}${zeroRecorded ? ", presença zero registrada" : ""}`}
                        className={styles.day}
                        data-status={dayProgress.status}
                        data-extra={extra}
                      >
                        <span className="block text-xs font-bold">{day.label}</span>
                        <span className="mt-1 block text-xs font-semibold">
                          {formatCivilDate(day.data).slice(0, 5)}
                        </span>
                        <span className={styles.dayStatus}>
                          {dayProgress.status === "no-school" || dayProgress.status === "not-school"
                            ? dayProgress.label
                            : dayProgress.status === "none"
                              ? "Pendente"
                              : `${dayProgress.status === "partial" ? "Parcial " : "Com reg. "}${dayProgress.count}/${activeClasses.length}`}
                        </span>
                        {extra ? <span className={styles.dayStatus}>+ Letivo extra</span> : null}
                        {zeroRecorded ? <span className={styles.dayStatus}>0 registrado</span> : null}
                      </button>
                    );
                  })}
                </div>
                <p className={styles.weekHint}>Contagem de registros nas turmas ativas atuais; não comprova a cobertura histórica completa. Presença zero é um registro válido. + Letivo extra identifica uma exceção do calendário.</p>
              </section>
              <div className={styles.calendarNote}>
                <div>
                  <p className="text-sm font-bold text-zinc-950">Calendário escolar</p>
                  {selectedIsSchoolDay
                    ? <p className="mt-1 text-sm leading-6 text-zinc-700">{calendarStatusText}</p>
                    : <AttendanceNotice title="Dia não letivo">
                      <p>{calendarStatusText}</p>
                      <p className="mt-1">Escolha um dia letivo para registrar presença.</p>
                    </AttendanceNotice>}
                </div>
                {canManageCalendar ? (
                  <div className="flex flex-col gap-2 sm:flex-row">
                    {selectedException ? (
                      <>
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => openCalendarDialog(selectedException.tipo)}
                          disabled={dateScopedActionsDisabled}
                        >
                          <CalendarDays className="h-4 w-4" aria-hidden="true" />
                          Corrigir motivo
                        </Button>
                        <Button
                          type="button"
                          variant="danger"
                          onClick={() => setDeactivateTarget(selectedException)}
                          disabled={dateScopedActionsDisabled}
                        >
                          <RotateCcw className="h-4 w-4" aria-hidden="true" />
                          {deactivateCalendarLabel}
                        </Button>
                      </>
                    ) : selectedIsDefaultSchoolDay ? (
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => openCalendarDialog("no_school")}
                        disabled={dateScopedActionsDisabled}
                      >
                        <CalendarDays className="h-4 w-4" aria-hidden="true" />
                        Marcar sem aula
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => openCalendarDialog("extra_school_day")}
                        disabled={dateScopedActionsDisabled}
                      >
                        <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                        Marcar como dia letivo excepcional
                      </Button>
                    )}
                  </div>
                ) : null}
              </div>
            </CardContent>
          </Card>
        </section> : null}
        {mode === "guided" && guided.step === 1 ? <div className={guidedStyles.actions}>
          <p className={guidedStyles.hint}>{selectedIsSchoolDay ? `${selectedDayRecordCount} turmas já têm lançamento nesta data.` : "Escolha um dia letivo para continuar. As ações de calendário disponíveis acima respeitam seu papel."}</p>
          <Button type="button" disabled={readOnly || dateScopedActionsDisabled || !selectedIsSchoolDay || isSaving} onClick={() => goGuided(2)}>Continuar para turnos</Button>
        </div> : null}

        {hasArchivedDraft ? (
          <p role="status" className="rounded-md border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            Uma turma com alterações foi arquivada. Seu rascunho ficará disponível se ela for reativada enquanto esta tela estiver aberta.
          </p>
        ) : null}

        {mode === "guided" && guided.step > 1 && !selectedIsSchoolDay ? <AttendanceNotice title="A data não permite lançamento">
          <p>{calendarStatusText} Volte à etapa Data para escolher um dia letivo.</p>
        </AttendanceNotice> : null}

        {inlineMessage ? (
          <AttendanceNotice tone={inlineMessage.tone}
            title={inlineMessage.tone === "info" ? "Orientação para o lançamento" : "Operação bloqueada"}>
            <p>{inlineMessage.text}</p>
          </AttendanceNotice>
        ) : null}

        {mode === "quick" ? <>
        <section aria-labelledby="attendance-classes-title" className={styles.entrySection}>
          <div className={styles.stepHeading}>
            <span aria-hidden="true">2</span>
            <div><h2 id="attendance-classes-title">Presença por turma</h2>
              <p>Digite <strong>0</strong> se ninguém compareceu. Campo vazio preserva um registro existente ou deixa a turma sem lançamento.</p>
            </div>
          </div>
          <div className={styles.entryFilters}>
            <div className={styles.entryFilterFields}>
              <label>Turno das turmas<select value={classShift} onChange={(event) => { setClassShift(event.target.value); setRequestedPage(1); }}>
                <option value="">Todos</option>{Object.entries(schoolShiftLabels).filter(([shift]) => activeClasses.some((row) => row.turno === shift))
                  .map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select></label>
              <label>Buscar turma<input type="search" value={classSearch} placeholder="Nome da turma"
                onChange={(event) => { setClassSearch(event.target.value); setRequestedPage(1); }} /></label>
              <label>Mostrar turmas<select value={classStatus} onChange={(event) => { setClassStatus(event.target.value); setRequestedPage(1); }}>
                <option value="all">Todas</option><option value="missing">Sem lançamento</option><option value="recorded">Com registro</option>
                <option value="editing">Em edição</option><option value="unavailable">Indisponíveis</option>
              </select></label>
            </div>
            <div className={styles.entrySummary}>
              <p role="status">{filteredClasses.length} de {activeClasses.length} turmas no recorte · {visibleRecorded} com registro · {filteredClasses.length - visibleRecorded - visibleUnavailable} sem lançamento · {visibleUnavailable} indisponíveis</p>
              <Button variant="ghost" disabled={!classSearch && !classShift && classStatus === "all"}
                onClick={() => { setClassSearch(""); setClassShift(""); setClassStatus("all"); setRequestedPage(1); }}>Limpar busca e filtros</Button>
            </div>
            <div className={styles.reviewAccess}>
              <div><p role="status"><strong>{formatCountLabel(changedEntries.length, "alteração para revisar", "alterações para revisar")}</strong>{hiddenChanges ? ` · ${hiddenChanges} fora da lista visível` : ""}</p>
                <small>A revisão reúne todas as alterações, inclusive de outros turnos e páginas. Trocar filtros não apaga o que você digitou.</small></div>
              <Button id="review-all" type="button" onClick={openReview} disabled={reviewDisabled}>
                <ClipboardCheck size={18} aria-hidden="true" /> {conflicts.length ? "Resolver conflitos" : "Revisar tudo"}
              </Button>
            </div>
          </div>
          {activeClasses.length === 0 ? (
            <DataStateCard
              title="Nenhuma turma ativa no ano letivo."
              description="As turmas aparecerão aqui quando estiverem cadastradas e ativas no sistema."
            />
          ) : (
            <div className={styles.classGrid} aria-label="Turmas">
              {classPage.rows.map(renderAttendanceClass)}
            </div>
          )}
          {activeClasses.length > 0 && !filteredClasses.length ? <p role="status" className={styles.emptyClasses}>Nenhuma turma corresponde à busca e aos filtros. Limpe a seleção para ver outras turmas; seus rascunhos continuam preservados.</p> : null}
          {filteredClasses.length > 0 ? <nav className={styles.entryPagination} aria-label="Páginas das turmas para lançamento">
            <p>Página {classPage.page} de {classPage.pages} · Até {classPageSize} turmas por página</p>
            <div><Button variant="secondary" disabled={classPage.page === 1} onClick={() => setRequestedPage(classPage.page - 1)}>Turmas anteriores</Button>
              <Button variant="secondary" disabled={classPage.page === classPage.pages} onClick={() => setRequestedPage(classPage.page + 1)}>Próximas turmas</Button></div>
          </nav> : null}
        </section>

        <section className={styles.reviewStep} aria-labelledby="attendance-review-title">
          <div className={styles.stepHeading}>
            <span aria-hidden="true">3</span>
            <div><h2 id="attendance-review-title">Revisar e confirmar</h2>
              <p>{formatCountLabel(changedEntries.length, "alteração para revisar", "alterações para revisar")} · {filledCount} de {activeClasses.length} campos preenchidos</p>
            </div>
          </div>
          <Button type="submit" disabled={reviewDisabled} className={styles.reviewButton}>
            <ClipboardCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            {conflicts.length > 0 ? "Resolver conflitos" : hasExistingRecords ? "Revisar alterações" : "Revisar lançamentos"}
          </Button>
        </section>
        </> : <>
          <GuidedAttendance state={guided} rows={guidedRows} change={update => { setGuided(current => ({ ...current, ...update })); setGuidedError(null); }} go={goGuided}
            search={guidedSearch} onSearch={setGuidedSearch} disabled={readOnly || isSaving || loadingDate || dateScopedActionsDisabled}
            renderEntry={renderAttendanceClass} skip={skipGuided} next={nextGuided} review={renderAttendanceReview()}
            confirm={confirmSave} canConfirm={!reviewDisabled && !fieldErrors.length && !conflicts.length}
            saving={isSaving} quick={() => changeMode("quick")} restart={restartGuided} dateLabel={`${selectedDateLabel} · Ano letivo ${data.academicYear.ano} · ${calendarStatusText}`}
            error={guidedError} totalChanges={changedEntries.length} />
          <Button type="button" variant="ghost" disabled={isSaving} onClick={() => changeMode("quick")}>Sair do guiado mantendo rascunhos</Button>
        </>}

      </form>

      {datePickerOpen ? <AttendanceCalendar selected={selectedDate} year={data.academicYear.ano}
        onClose={() => setDatePickerOpen(false)}
        onSelect={(date) => {
          calendarTriggerRef.current?.focus({ preventScroll: true });
          setDatePickerOpen(false);
          handleDateChange(date);
        }} /> : null}

      <Dialog
        open={mode === "quick" && reviewOpen}
        onOpenChange={(open) => { if (!isSaving) setReviewOpen(open); }}
        title={hasExistingRecords ? "Revisar alterações" : "Revisar lançamentos"}
        description={`${selectedDateLabel}. Confira antes de confirmar.`}
        panelClassName={cn("max-w-2xl rounded-2xl", styles.reviewDialog)}
        overlayClassName={styles.reviewOverlay}
        keepMounted
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setReviewOpen(false)}
              disabled={isSaving}
            >
              Voltar
            </Button>
            <Button type="button" onClick={confirmSave} data-autofocus disabled={reviewDisabled || fieldErrors.length > 0}>
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              {isSaving
                ? "Salvando..."
                : hasExistingRecords
                  ? "Confirmar alterações"
                  : "Confirmar lançamentos"}
            </Button>
          </>
        }
      >
        {renderAttendanceReview()}
      </Dialog>

      <Dialog open={skipClassId !== null} onOpenChange={open => { if (!open) setSkipClassId(null); }} title="Pular turma com alteração?"
        description="Somente a edição desta turma será descartada. O lançamento existente será mantido; nenhuma presença será salva."
        footer={<><Button type="button" variant="secondary" onClick={() => setSkipClassId(null)}>Continuar preenchendo</Button>
          <Button type="button" onClick={() => { if (skipClassId) finishSkip(skipClassId); }}>Pular e descartar esta edição</Button></>}>
        <p>{activeClasses.find(row => row.id === skipClassId)?.nome}</p>
      </Dialog>

      <Dialog
        open={Boolean(calendarType)}
        onOpenChange={(open) => {
          if (!open) {
            closeCalendarDialog();
          }
        }}
        title={
          calendarBase ? "Corrigir motivo da exceção" : calendarType === "no_school"
            ? "Marcar sem aula?"
            : "Marcar como dia letivo excepcional?"
        }
        description={`${selectedDateLabel}. Esta alteração afeta o calendário da demonstração.`}
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={closeCalendarDialog}
              disabled={isSavingCalendar}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={confirmCalendarException}
              data-autofocus
              disabled={isSavingCalendar || !canManageCalendar || calendarChanged}
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              {isSavingCalendar ? "Salvando..." : "Confirmar"}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {calendarChanged ? (
            <div className="space-y-2 rounded-md bg-amber-50 p-3 text-sm">
              <p role="status">
                {selectedException ? `Motivo atual: ${selectedException.motivo}.` : "A data está sem exceção."}
                {" "}Seu rascunho foi preservado.
              </p>
              {!selectedException || selectedException.tipo === calendarType ? (
                <Button variant="secondary" onClick={() => setCalendarBase(
                  selectedException ? { id: selectedException.id, reason: selectedException.motivo } : null,
                )}>Usar como referência</Button>
              ) : <p>Feche esta revisão para gerenciar a exceção atual.</p>}
            </div>
          ) : null}
          <div>
            <label htmlFor="calendar-reason" className="text-sm font-bold text-zinc-950">
              Motivo
            </label>
            <select
              id="calendar-reason"
              value={calendarReason}
              onChange={(event) => {
                setCalendarReason(event.target.value);
                setCalendarReasonError(null);
              }}
              className={cn(styles.attendanceField, "cursor-pointer text-base font-medium")}
            >
              {calendarReasonOptions.map((reason) => (
                <option key={reason} value={reason}>
                  {reason}
                </option>
              ))}
            </select>
          </div>

          {calendarReason === "Outro" ? (
            <div>
              <label htmlFor="calendar-custom-reason" className="text-sm font-bold text-zinc-950">
                Descrição
              </label>
              <input
                id="calendar-custom-reason"
                value={calendarCustomReason}
                maxLength={240}
                onChange={(event) => {
                  setCalendarCustomReason(event.target.value);
                  setCalendarReasonError(null);
                }}
                aria-invalid={Boolean(calendarReasonError)}
                aria-describedby={calendarReasonError ? "calendar-reason-error" : undefined}
                className={cn(styles.attendanceField, "text-base font-medium")}
              />
              {calendarReasonError ? (
                <p id="calendar-reason-error" className="mt-2 text-sm text-red-700">
                  {calendarReasonError}
                </p>
              ) : null}
            </div>
          ) : null}

          {calendarType === "no_school" ? (
            <p className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm font-medium leading-6 text-amber-900">
              Enquanto esta exceção estiver ativa, o sistema bloqueará lançamentos
              de presença para esta data.
            </p>
          ) : (
            <p className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm font-medium leading-6 text-emerald-900">
              Use esta opção apenas se a data fizer parte do calendário letivo da demonstração.
              A data passará a aceitar lançamentos de presença.
            </p>
          )}
        </div>
      </Dialog>

      <Dialog
        open={Boolean(deactivateTarget)}
        onOpenChange={(open) => { if (!open) setDeactivateTarget(null); }}
        title="Desfazer exceção do calendário?"
        description={`${selectedDateLabel}. O registro será desativado, sem apagar o histórico.`}
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setDeactivateTarget(null)}
              disabled={isSavingCalendar}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="danger"
              onClick={confirmDeactivateException}
              data-autofocus
              disabled={isSavingCalendar || !canManageCalendar || deactivationChanged}
            >
              Desfazer exceção
            </Button>
          </>
        }
      >
        <p className="text-sm leading-6 text-zinc-700">
          {deactivationChanged ? "A exceção mudou. Feche esta revisão e confira o calendário atual."
            : "A exceção deixará de valer para navegação, relatórios e lançamentos futuros."}
        </p>
      </Dialog>

      <Dialog
        open={unsavedOpen}
        onOpenChange={(open) => {
          if (!open) {
            continueEditing();
          }
        }}
        title="Existem alterações não salvas."
        description="Você pode continuar editando ou descartar o rascunho para seguir."
        footer={
          <>
            <Button type="button" variant="secondary" onClick={continueEditing} data-autofocus>
              Continuar editando
            </Button>
            <Button type="button" variant="danger" onClick={discardChanges}>
              Descartar alterações
            </Button>
          </>
        }
      >
        <p className="text-sm leading-6 text-zinc-700">
          As alterações feitas nos campos de presença ainda não foram confirmadas.
        </p>
      </Dialog>
    </div>
  );
}
