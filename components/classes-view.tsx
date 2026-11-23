"use client";

import {
  Archive,
  History,
  Pencil,
  Plus,
  RotateCcw,
  Users,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { FormEvent, useMemo, useState } from "react";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { getActiveClasses, getTotalActiveStudents } from "@/lib/attendance";
import {
  isSchoolShift,
  schoolShiftLabels,
  validateEnrollmentEffectiveDate,
} from "@/lib/class-management";
import { formatCivilDate, getTodayCivilDate } from "@/lib/date-utils";
import {
  blurNumberInputOnWheel,
  validatePositiveInteger,
} from "@/lib/form-utils";
import type {
  ClassesManagementReadResult,
  CivilDate,
  EnrollmentHistoryEntry,
  SchoolClass,
} from "@/lib/types";
import type { DemoAcademicOperations, MutationResult } from "@/lib/demo-operations";
import { cn } from "@/lib/utils";
import { academicClass } from "@/lib/academic-filters";
import { classListPage, classPageSize, filterClassList } from "@/lib/class-list-view";

type ClassFormErrors = {
  enrollment?: string;
  name?: string;
  shift?: string;
};

type ClassesViewOptions = {
  commands: Pick<DemoAcademicOperations, "createClass" | "renameClass" | "setClassEnrollment" | "setClassStatus">;
  referenceDate?: CivilDate;
  readOnly?: boolean;
  onRefresh?: () => void;
};

function DataStateCard({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <Card>
      <CardContent>
        <p className="text-base font-semibold text-zinc-950">{title}</p>
        <p className="mt-2 text-sm leading-6 text-zinc-700">{description}</p>
      </CardContent>
    </Card>
  );
}

export function ClassesView({
  result,
  ...options
}: { result: ClassesManagementReadResult } & ClassesViewOptions) {
  const [lastGood, setLastGood] = useState(result.status === "ok" ? result.data : null);
  if (result.status === "ok" && lastGood !== result.data) setLastGood(result.data);
  const data = result.status === "ok" ? result.data : result.status === "error" ? lastGood : null;

  if (data) {
    return (
      <>
        {result.status === "error" ? (
          <p role="alert" className="mb-5 rounded-md border border-amber-300 bg-amber-50 p-4">
            {result.message}
          </p>
        ) : null}
        <ClassesManagementContent
          data={data}
          {...options}
          readOnly={options.readOnly || result.status !== "ok"}
        />
      </>
    );
  }
  if (result.status !== "ok") {
    const title =
      result.status === "error"
        ? "Não foi possível carregar as turmas."
        : "Nenhum ano letivo ativo encontrado.";
    const description =
      result.status === "error"
        ? result.message
        : "As turmas poderão ser gerenciadas assim que houver um ano letivo ativo.";

    return (
      <div className="space-y-6">
        <PageHeader
          title="Turmas"
          description="Gerencie turmas e matrículas do ano letivo ativo."
        />
        <DataStateCard title={title} description={description} />
      </div>
    );
  }

  return null;
}

function ClassesManagementContent({
  data,
  commands,
  referenceDate,
  readOnly = false,
  onRefresh,
}: {
  data: Extract<ClassesManagementReadResult, { status: "ok" }>["data"];
} & ClassesViewOptions) {
  const router = useRouter();
  const { toast } = useToast();
  const classes = data.classes;
  const activeClasses = useMemo(() => getActiveClasses(classes), [classes]);
  const archivedClasses = useMemo(
    () => classes.filter((schoolClass) => !schoolClass.ativa),
    [classes],
  );
  const canManageClasses = data.canManageClasses && !readOnly;
  const today = referenceDate ?? getTodayCivilDate();
  const history = data.enrollmentHistory;
  const [search, setSearch] = useState("");
  const [shift, setShift] = useState("");
  const [status, setStatus] = useState("active");
  const [requestedPage, setRequestedPage] = useState(1);
  const filteredClasses = filterClassList(classes, search, shift).filter((row) =>
    status === "all" || (status === "active" ? row.ativa : !row.ativa));
  const classPage = classListPage(filteredClasses, requestedPage);
  const [historyClassId, setHistoryClassId] = useState<string | null>(null);
  const [newClassName, setNewClassName] = useState("");
  const [newClassEnrollment, setNewClassEnrollment] = useState("");
  const [newClassShift, setNewClassShift] = useState("");
  const [newClassErrors, setNewClassErrors] = useState<ClassFormErrors>({});
  const [isCreating, setIsCreating] = useState(false);
  const [renamingClassId, setRenamingClassId] = useState<string | null>(null);
  const [renameName, setRenameName] = useState("");
  const [renameBase, setRenameBase] = useState("");
  const [renameTouched, setRenameTouched] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [editingEnrollmentClassId, setEditingEnrollmentClassId] = useState<string | null>(
    null,
  );
  const [editEnrollment, setEditEnrollment] = useState("");
  const [editEffectiveFrom, setEditEffectiveFrom] = useState("");
  const [enrollmentBase, setEnrollmentBase] = useState<EnrollmentHistoryEntry[]>();
  const [editTouched, setEditTouched] = useState(false);
  const [isUpdatingEnrollment, setIsUpdatingEnrollment] = useState(false);
  const [archiveClassId, setArchiveClassId] = useState<string | null>(null);
  const [statusChangingClassId, setStatusChangingClassId] = useState<string | null>(null);
  const renamingClass = classes.find((schoolClass) => schoolClass.id === renamingClassId);
  const editingEnrollmentClass = classes.find(
    (schoolClass) => schoolClass.id === editingEnrollmentClassId,
  );
  const archiveClass = classes.find((schoolClass) => schoolClass.id === archiveClassId);
  const historyClass = classes.find((schoolClass) => schoolClass.id === historyClassId);
  const renameError = renameName.trim() ? null : "Informe o nome da turma.";
  const renameChanged = renamingClass !== undefined && renamingClass.nome !== renameBase;
  const previousCount = enrollmentBase?.find((item) => item.effectiveFrom === editEffectiveFrom)?.count ?? null;
  const currentCount = history?.find((item) =>
    item.classId === editingEnrollmentClassId && item.effectiveFrom === editEffectiveFrom,
  )?.count ?? null;
  const enrollmentChanged = enrollmentBase !== undefined && previousCount !== currentCount;
  const editError = editingEnrollmentClass
    ? validatePositiveInteger(editEnrollment, "Informe a nova quantidade de alunos.")
    : null;
  const editDateError = editingEnrollmentClass
    ? validateEnrollmentEffectiveDate(editEffectiveFrom, data.academicYear.ano, today)
    : null;
  const maxEffectiveDate = [today, `${data.academicYear.ano}-12-31`].sort()[0];
  const editNewEnrollment =
    editEnrollment.trim() !== "" && /^\d+$/.test(editEnrollment.trim())
      ? Number(editEnrollment)
      : null;

  function showActionResult(
    actionResult: MutationResult,
    successTitle: string,
    errorTitle: string,
  ) {
    if (actionResult.status === "error") {
      toast({
        variant: "error",
        title: errorTitle,
        description: actionResult.message,
      });
      if (actionResult.code === "stale-administration" || actionResult.code === "write-unconfirmed") onRefresh?.();
      return false;
    }

    toast({
      variant: "success",
      title: successTitle,
      description: actionResult.message,
    });
    if (onRefresh) onRefresh();
    else router.refresh();
    return true;
  }

  function validateNewClassForm() {
    const trimmedName = newClassName.trim();
    const errors: ClassFormErrors = {};
    const nameError = trimmedName ? null : "Informe o nome da turma.";
    const enrollmentError = validatePositiveInteger(
      newClassEnrollment,
      "Informe a quantidade de matriculados.",
    );

    if (nameError) {
      errors.name = nameError;
    }

    if (enrollmentError) {
      errors.enrollment = enrollmentError;
    }

    if (!isSchoolShift(newClassShift)) {
      errors.shift = "Selecione o turno da turma.";
    }

    return { errors, trimmedName };
  }

  async function handleAddClass(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!canManageClasses || isCreating) {
      return;
    }

    const { errors, trimmedName } = validateNewClassForm();

    if (errors.name || errors.enrollment || !isSchoolShift(newClassShift)) {
      setNewClassErrors(errors);
      return;
    }

    setIsCreating(true);
    const actionResult = await commands.createClass({
      enrollment: Number(newClassEnrollment),
      name: trimmedName,
      shift: newClassShift,
    });
    setIsCreating(false);

    if (showActionResult(actionResult, "Turma criada", "Não foi possível criar a turma")) {
      setNewClassName("");
      setNewClassEnrollment("");
      setNewClassShift("");
      setNewClassErrors({});
    }
  }

  function openRenameDialog(schoolClass: SchoolClass) {
    setRenamingClassId(schoolClass.id);
    setRenameName(schoolClass.nome);
    setRenameBase(schoolClass.nome);
    setRenameTouched(false);
  }

  function closeRenameDialog() {
    setRenamingClassId(null);
    setRenameName("");
    setRenameTouched(false);
  }

  async function confirmRename() {
    if (!renamingClass || !canManageClasses || isRenaming || renameChanged) {
      return;
    }

    const trimmedName = renameName.trim();

    if (renameError) {
      setRenameTouched(true);
      return;
    }

    setIsRenaming(true);
    const actionResult = await commands.renameClass({
      classId: renamingClass.id,
      name: trimmedName,
      expectedName: renameBase,
    });
    setIsRenaming(false);

    if (showActionResult(actionResult, "Turma renomeada", "Não foi possível renomear")) {
      closeRenameDialog();
    }
  }

  function openEnrollmentDialog(schoolClass: SchoolClass) {
    setEditingEnrollmentClassId(schoolClass.id);
    setEditEnrollment(String(schoolClass.quantidadeAtualMatriculados));
    setEditEffectiveFrom("");
    setEnrollmentBase(history?.filter(({ classId }) => classId === schoolClass.id));
    setEditTouched(false);
  }

  function closeEnrollmentDialog() {
    setEditingEnrollmentClassId(null);
    setEditEnrollment("");
    setEditEffectiveFrom("");
    setEditTouched(false);
  }

  async function confirmEnrollmentChange() {
    if (
      !editingEnrollmentClass ||
      !canManageClasses ||
      isUpdatingEnrollment ||
      !editingEnrollmentClass.ativa ||
      enrollmentChanged
    ) {
      return;
    }

    if (editError || editDateError) {
      setEditTouched(true);
      return;
    }

    setIsUpdatingEnrollment(true);
    const actionResult = await commands.setClassEnrollment({
      classId: editingEnrollmentClass.id,
      enrollment: Number(editEnrollment),
      effectiveFrom: editEffectiveFrom,
      expectedCount: enrollmentBase === undefined ? undefined : previousCount,
    });
    setIsUpdatingEnrollment(false);

    if (
      showActionResult(
        actionResult,
        "Matrícula atualizada",
        "Não foi possível alterar a matrícula",
      )
    ) {
      closeEnrollmentDialog();
    }
  }

  async function handleReactivate(schoolClass: SchoolClass) {
    if (!canManageClasses || statusChangingClassId) {
      return;
    }

    setStatusChangingClassId(schoolClass.id);
    const actionResult = await commands.setClassStatus({
      active: true,
      classId: schoolClass.id,
      expectedActive: false,
    });
    setStatusChangingClassId(null);

    showActionResult(actionResult, "Turma reativada", "Não foi possível reativar");
  }

  async function confirmArchive() {
    if (!archiveClass || !canManageClasses || statusChangingClassId) {
      return;
    }

    setStatusChangingClassId(archiveClass.id);
    const actionResult = await commands.setClassStatus({
      active: false,
      classId: archiveClass.id,
      expectedActive: true,
    });
    setStatusChangingClassId(null);

    if (showActionResult(actionResult, "Turma arquivada", "Não foi possível arquivar")) {
      setArchiveClassId(null);
    }
  }

  function renderActions(schoolClass: SchoolClass, mobile = false) {
    const historyAction = history && (
      <Button variant="secondary" onClick={() => setHistoryClassId(schoolClass.id)}
        aria-label={`Histórico de matrículas: ${schoolClass.nome}`}>
        <History className="h-4 w-4" aria-hidden="true" />
        Histórico
      </Button>
    );
    if (!canManageClasses) {
      return historyAction;
    }

    const isStatusChanging = statusChangingClassId === schoolClass.id;

    return (
      <div className={cn("flex flex-wrap gap-2", mobile ? "flex-col sm:flex-row" : "justify-end")}>
        {historyAction}
        <Button
          variant="secondary"
          className={mobile ? "w-full sm:w-auto" : ""}
          onClick={() => openRenameDialog(schoolClass)}
          disabled={isRenaming || isStatusChanging}
        >
          <Pencil className="h-4 w-4" aria-hidden="true" />
          Renomear
        </Button>
        {schoolClass.ativa ? (
          <>
            <Button
              variant="secondary"
              className={mobile ? "w-full sm:w-auto" : ""}
              onClick={() => openEnrollmentDialog(schoolClass)}
              disabled={isUpdatingEnrollment || isStatusChanging}
            >
              <Users className="h-4 w-4" aria-hidden="true" />
              Matrícula
            </Button>
            <Button
              variant="secondary"
              className={mobile ? "w-full sm:w-auto" : ""}
              onClick={() => setArchiveClassId(schoolClass.id)}
              disabled={isStatusChanging}
            >
              <Archive className="h-4 w-4" aria-hidden="true" />
              Arquivar
            </Button>
          </>
        ) : (
          <Button
            variant="ghost"
            className={mobile ? "w-full sm:w-auto" : ""}
            onClick={() => handleReactivate(schoolClass)}
            disabled={isStatusChanging}
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            {isStatusChanging ? "Reativando..." : "Reativar"}
          </Button>
        )}
      </div>
    );
  }

  function renderClassRows(sectionClasses: SchoolClass[], emptyLabel: string) {
    if (sectionClasses.length === 0) {
      return <p className="text-sm leading-6 text-zinc-700">{emptyLabel}</p>;
    }

    return (
      <>
        <div className="divide-y divide-slate-200 xl:hidden">
          {sectionClasses.map((schoolClass) => (
            <div key={schoolClass.id} className="space-y-4 py-4 first:pt-0 last:pb-0">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-lg font-bold text-foreground [overflow-wrap:anywhere]">{schoolClass.nome}</p>
                  {!academicClass(schoolClass.id) ? <p className="mt-1 text-xs text-muted">Sem classificação acadêmica</p> : null}
                  <p className="mt-1 text-sm font-semibold text-zinc-700">
                    {schoolShiftLabels[schoolClass.turno]}
                  </p>
                  <p className="mt-1 text-sm font-medium text-zinc-700">
                    {schoolClass.quantidadeAtualMatriculados} matriculados atuais
                  </p>
                </div>
                <Badge tone={schoolClass.ativa ? "success" : "neutral"}>
                  {schoolClass.ativa ? "Ativa" : "Arquivada"}
                </Badge>
              </div>
              {renderActions(schoolClass, true)}
            </div>
          ))}
        </div>

        <div className="hidden xl:block">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-muted">
                <th scope="col" className="rounded-l-lg px-3 py-3">Turma</th>
                <th className="px-4 py-3">Turno</th>
                <th className="px-4 py-3">Matriculados atuais</th>
                <th className="px-4 py-3">Status</th>
                {canManageClasses || history ? (
                  <th className="py-3 pl-4 text-right">Ações</th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {sectionClasses.map((schoolClass) => (
                <tr key={schoolClass.id} className="border-b border-zinc-100 last:border-0">
                  <th scope="row" className="px-3 py-4 font-semibold text-foreground [overflow-wrap:anywhere]">{schoolClass.nome}
                    {!academicClass(schoolClass.id) ? <small className="mt-1 block font-normal text-muted">Sem classificação acadêmica</small> : null}</th>
                  <td className="px-4 py-4 text-zinc-700">
                    {schoolShiftLabels[schoolClass.turno]}
                  </td>
                  <td className="px-4 py-4 font-semibold text-zinc-800">
                    {schoolClass.quantidadeAtualMatriculados}
                  </td>
                  <td className="px-4 py-4">
                    <Badge tone={schoolClass.ativa ? "success" : "neutral"}>
                      {schoolClass.ativa ? "Ativa" : "Arquivada"}
                    </Badge>
                  </td>
                  {canManageClasses || history ? (
                    <td className="py-4 pl-4 text-right">{renderActions(schoolClass)}</td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Turmas"
        description={`Ano letivo ${data.academicYear.ano}. Gerencie turmas, turnos e matrículas com data efetiva.`}
      />

      {!canManageClasses ? (
        <div
          className="rounded-lg border border-zinc-200 bg-white p-4 text-sm font-semibold text-zinc-700"
          role="status"
        >
          {readOnly ? "Edição indisponível. As turmas podem ser consultadas."
            : "Apenas administradores podem criar, renomear, arquivar ou alterar matrículas."}
        </div>
      ) : null}

      <section className="flex flex-wrap gap-x-5 gap-y-2 rounded-xl border border-border bg-white p-4 text-sm text-muted" aria-label="Resumo das turmas">
        <p><strong className="text-foreground">{activeClasses.length}</strong> turmas ativas</p>
        <p><strong className="text-foreground">{getTotalActiveStudents(classes)}</strong> matriculados atuais</p>
        <p><strong className="text-foreground">{archivedClasses.length}</strong> turmas arquivadas</p>
      </section>

      <Card><CardContent>
        <div className="grid min-w-0 gap-3 md:grid-cols-3">
          <label className="grid min-w-0 gap-1 text-sm font-semibold">Buscar turma
            <input type="search" value={search} placeholder="Nome da turma" onChange={(event) => { setSearch(event.target.value); setRequestedPage(1); }}
              className="min-h-11 min-w-0 rounded-lg border border-slate-500 bg-white px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700" /></label>
          <label className="grid min-w-0 gap-1 text-sm font-semibold">Turno das turmas
            <select value={shift} onChange={(event) => { setShift(event.target.value); setRequestedPage(1); }}
              className="min-h-11 min-w-0 rounded-lg border border-slate-500 bg-white px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700">
              <option value="">Todos</option>{Object.entries(schoolShiftLabels).filter(([value]) => classes.some((row) => row.turno === value))
                .map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select></label>
          <label className="grid min-w-0 gap-1 text-sm font-semibold">Situação das turmas
            <select value={status} onChange={(event) => { setStatus(event.target.value); setRequestedPage(1); }}
              className="min-h-11 min-w-0 rounded-lg border border-slate-500 bg-white px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700">
              <option value="active">Ativas ({activeClasses.length})</option><option value="archived">Arquivadas ({archivedClasses.length})</option><option value="all">Todas ({classes.length})</option>
            </select></label>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
          <p role="status">{filteredClasses.length} {filteredClasses.length === 1 ? "turma encontrada" : "turmas encontradas"}</p>
          <Button variant="ghost" disabled={!search && !shift && status === "active"}
            onClick={() => { setSearch(""); setShift(""); setStatus("active"); setRequestedPage(1); }}>Ver todas as ativas</Button>
        </div>
      </CardContent></Card>

      {canManageClasses ? (
        <Card><details>
          <summary className="flex min-h-14 cursor-pointer items-center gap-2 rounded-lg px-5 font-semibold text-blue-900 focus-visible:outline-2 focus-visible:outline-offset-2"><Plus size={18} aria-hidden="true" /> Adicionar turma</summary>
          <CardContent>
            <form
              onSubmit={handleAddClass}
              noValidate
              className="grid gap-3 md:grid-cols-2 xl:grid-cols-[minmax(140px,1fr)_160px_160px_auto]"
            >
              <div>
                <label htmlFor="new-class-name" className="text-sm font-bold text-zinc-950">
                  Nome da turma
                </label>
                <input
                  id="new-class-name"
                  value={newClassName}
                  onChange={(event) => {
                    setNewClassName(event.target.value);
                    setNewClassErrors((currentErrors) => ({
                      ...currentErrors,
                      name: undefined,
                    }));
                  }}
                  placeholder="Ex.: Demo Aurora"
                  aria-invalid={Boolean(newClassErrors.name)}
                  aria-describedby={newClassErrors.name ? "new-class-name-error" : undefined}
                  disabled={isCreating}
                  className={cn(
                    "mt-2 h-11 w-full rounded-md border bg-white px-3 text-base outline-none transition focus:ring-2 disabled:cursor-not-allowed disabled:bg-zinc-100 disabled:text-zinc-500",
                    newClassErrors.name
                      ? "border-red-400 focus:border-red-600 focus:ring-red-100"
                      : "border-zinc-300 focus:border-zinc-950 focus:ring-zinc-200",
                  )}
                />
                {newClassErrors.name ? (
                  <p id="new-class-name-error" className="mt-2 text-sm text-red-700">
                    {newClassErrors.name}
                  </p>
                ) : null}
              </div>
              <div>
                <label htmlFor="new-class-shift" className="text-sm font-bold text-zinc-950">
                  Turno
                </label>
                <select
                  id="new-class-shift"
                  value={newClassShift}
                  onChange={(event) => {
                    setNewClassShift(event.target.value);
                    setNewClassErrors((errors) => ({ ...errors, shift: undefined }));
                  }}
                  disabled={isCreating}
                  aria-invalid={Boolean(newClassErrors.shift)}
                  aria-describedby={newClassErrors.shift ? "new-class-shift-error" : undefined}
                  className={cn(
                    "mt-2 h-11 w-full rounded-md border bg-white px-3 text-base outline-none focus:ring-2 disabled:bg-zinc-100",
                    newClassErrors.shift
                      ? "border-red-400 focus:border-red-600 focus:ring-red-100"
                      : "border-zinc-300 focus:border-zinc-950 focus:ring-zinc-200",
                  )}
                >
                  <option value="">Selecione</option>
                  {Object.entries(schoolShiftLabels).map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
                {newClassErrors.shift ? (
                  <p id="new-class-shift-error" className="mt-2 text-sm text-red-700">
                    {newClassErrors.shift}
                  </p>
                ) : null}
              </div>
              <div>
                <label htmlFor="new-class-enrollment" className="text-sm font-bold text-zinc-950">
                  Matriculados
                </label>
                <input
                  id="new-class-enrollment"
                  type="number"
                  min={1}
                  step={1}
                  inputMode="numeric"
                  value={newClassEnrollment}
                  onWheel={blurNumberInputOnWheel}
                  onChange={(event) => {
                    setNewClassEnrollment(event.target.value);
                    setNewClassErrors((currentErrors) => ({
                      ...currentErrors,
                      enrollment: undefined,
                    }));
                  }}
                  aria-invalid={Boolean(newClassErrors.enrollment)}
                  aria-describedby={
                    newClassErrors.enrollment ? "new-class-enrollment-error" : undefined
                  }
                  disabled={isCreating}
                  className={cn(
                    "mt-2 h-11 w-full rounded-md border bg-white px-3 text-base outline-none transition focus:ring-2 disabled:cursor-not-allowed disabled:bg-zinc-100 disabled:text-zinc-500",
                    newClassErrors.enrollment
                      ? "border-red-400 focus:border-red-600 focus:ring-red-100"
                      : "border-zinc-300 focus:border-zinc-950 focus:ring-zinc-200",
                  )}
                />
                {newClassErrors.enrollment ? (
                  <p id="new-class-enrollment-error" className="mt-2 text-sm text-red-700">
                    {newClassErrors.enrollment}
                  </p>
                ) : null}
              </div>
              <Button type="submit" className="self-end" disabled={isCreating}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                {isCreating ? "Adicionando..." : "Adicionar"}
              </Button>
            </form>
            <p className="mt-3 text-sm leading-6 text-zinc-600">
              A matrícula inicial vale a partir da criação. Para registrar uma quantidade em
              outra data, use Matrícula após criar a turma. O turno não pode ser editado.
              Turmas fora do catálogo demonstrativo ficam sem classificação acadêmica; não inferimos etapa ou série pelo nome.
            </p>
          </CardContent>
        </details></Card>
      ) : null}

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-1">
            <h2 className="text-xl font-bold text-zinc-950">{status === "archived" ? "Turmas arquivadas" : status === "all" ? "Todas as turmas" : "Turmas ativas"}</h2>
            <p className="text-sm text-zinc-700">
              {status === "archived" ? "O histórico permanece disponível. As turmas arquivadas podem ser reativadas."
                : status === "all" ? "Consulte turmas ativas e arquivadas, sem perder o histórico."
                : "Disponíveis para novos lançamentos de presença."}
            </p>
          </div>
        </CardHeader>
        <CardContent>
          {renderClassRows(classPage.rows, "Nenhuma turma corresponde à busca e aos filtros. Ajuste a seleção para consultar outras turmas.")}
          <nav aria-label="Páginas da lista de turmas" className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
            <p role="status">Página {classPage.page} de {classPage.pages} · Até {classPageSize} turmas por página</p>
            <div className="flex flex-wrap gap-2"><Button variant="secondary" disabled={classPage.page === 1} onClick={() => setRequestedPage(classPage.page - 1)}>Turmas anteriores</Button>
              <Button variant="secondary" disabled={classPage.page === classPage.pages} onClick={() => setRequestedPage(classPage.page + 1)}>Próximas turmas</Button></div>
          </nav>
        </CardContent>
      </Card>

      <Dialog
        open={Boolean(renamingClass)}
        onOpenChange={(open) => {
          if (!open) {
            closeRenameDialog();
          }
        }}
        title="Renomear turma"
        description="O nome muda no cadastro da turma, sem alterar lançamentos ou histórico de matrícula."
        footer={
          <>
            <Button variant="secondary" onClick={closeRenameDialog} disabled={isRenaming}>
              Cancelar
            </Button>
            <Button onClick={confirmRename} disabled={isRenaming || !canManageClasses || renameChanged}>
              <Pencil className="h-4 w-4" aria-hidden="true" />
              {isRenaming ? "Salvando..." : "Salvar nome"}
            </Button>
          </>
        }
      >
        {renamingClass ? (
          <div className="space-y-4">
            {renameChanged ? (
              <div className="space-y-2 rounded-md bg-amber-50 p-3 text-sm">
                <p role="status">Nome atual: {renamingClass.nome}. Seu rascunho foi preservado.</p>
                <Button variant="secondary" onClick={() => setRenameBase(renamingClass.nome)}>Usar como referência</Button>
              </div>
            ) : null}
            <div>
              <label htmlFor="rename-class-name" className="text-sm font-bold text-zinc-950">
                Nome da turma
              </label>
              <input
                id="rename-class-name"
                data-autofocus
                value={renameName}
                onChange={(event) => {
                  setRenameName(event.target.value);
                  setRenameTouched(true);
                }}
                aria-invalid={Boolean(renameTouched && renameError)}
                aria-describedby={renameTouched && renameError ? "rename-class-error" : undefined}
                disabled={isRenaming}
                className={cn(
                  "mt-2 h-12 w-full rounded-md border bg-white px-3 text-lg font-semibold text-zinc-950 outline-none transition focus:ring-2 disabled:cursor-not-allowed disabled:bg-zinc-100 disabled:text-zinc-500",
                  renameTouched && renameError
                    ? "border-red-400 focus:border-red-600 focus:ring-red-100"
                    : "border-zinc-300 focus:border-zinc-950 focus:ring-zinc-200",
                )}
              />
              {renameTouched && renameError ? (
                <p id="rename-class-error" className="mt-2 text-sm text-red-700">
                  {renameError}
                </p>
              ) : null}
            </div>
          </div>
        ) : null}
      </Dialog>

      <Dialog
        open={Boolean(editingEnrollmentClass)}
        onOpenChange={(open) => {
          if (!open) {
            closeEnrollmentDialog();
          }
        }}
        title="Alterar matrícula"
        description="Informe a quantidade e a data em que ela passou a valer."
        footer={
          <>
            <Button
              variant="secondary"
              onClick={closeEnrollmentDialog}
              disabled={isUpdatingEnrollment}
            >
              Cancelar
            </Button>
            <Button onClick={confirmEnrollmentChange}
              disabled={isUpdatingEnrollment || !canManageClasses || enrollmentChanged || !editingEnrollmentClass?.ativa}>
              <Users className="h-4 w-4" aria-hidden="true" />
              {isUpdatingEnrollment ? "Salvando..." : "Confirmar matrícula"}
            </Button>
          </>
        }
      >
        {editingEnrollmentClass ? (
          <div className="space-y-5">
            {enrollmentChanged ? (
              <div className="space-y-2 rounded-md bg-amber-50 p-3 text-sm">
                <p role="status">Quantidade nessa data: {currentCount ?? "sem registro"}. Seu rascunho foi preservado.</p>
                <Button variant="secondary" onClick={() =>
                  setEnrollmentBase(history?.filter(({ classId }) => classId === editingEnrollmentClass.id))
                }>Usar como referência</Button>
              </div>
            ) : null}
            <dl className="grid gap-4 rounded-lg border border-zinc-200 bg-zinc-50 p-4 sm:grid-cols-2">
              <div>
                <dt className="text-sm font-bold text-zinc-700">Turma</dt>
                <dd className="mt-1 text-2xl font-bold text-zinc-950">
                  {editingEnrollmentClass.nome}
                </dd>
              </div>
              <div>
                <dt className="text-sm font-bold text-zinc-700">Matriculados atuais</dt>
                <dd className="mt-1 text-2xl font-bold text-zinc-950">
                  {editingEnrollmentClass.quantidadeAtualMatriculados}
                </dd>
              </div>
            </dl>

            <div>
              <label htmlFor="edit-enrollment" className="text-sm font-bold text-zinc-950">
                Nova quantidade de alunos
              </label>
              <input
                id="edit-enrollment"
                data-autofocus
                type="number"
                min={1}
                step={1}
                inputMode="numeric"
                value={editEnrollment}
                onWheel={blurNumberInputOnWheel}
                onChange={(event) => {
                  setEditEnrollment(event.target.value);
                  setEditTouched(true);
                }}
                aria-invalid={Boolean(editTouched && editError)}
                aria-describedby={editTouched && editError ? "edit-enrollment-error" : undefined}
                disabled={isUpdatingEnrollment}
                className={cn(
                  "mt-2 h-12 w-full rounded-md border bg-white px-3 text-lg font-semibold text-zinc-950 outline-none transition focus:ring-2 disabled:cursor-not-allowed disabled:bg-zinc-100 disabled:text-zinc-500",
                  editTouched && editError
                    ? "border-red-400 focus:border-red-600 focus:ring-red-100"
                    : "border-zinc-300 focus:border-zinc-950 focus:ring-zinc-200",
                )}
              />
              {editTouched && editError ? (
                <p id="edit-enrollment-error" className="mt-2 text-sm text-red-700">
                  {editError}
                </p>
              ) : null}
            </div>

            <div>
              <label htmlFor="edit-effective-from" className="text-sm font-bold text-zinc-950">
                Válido a partir de
              </label>
              <input
                id="edit-effective-from"
                type="date"
                min={`${data.academicYear.ano}-01-01`}
                max={maxEffectiveDate}
                value={editEffectiveFrom}
                onChange={(event) => {
                  setEditEffectiveFrom(event.target.value);
                  setEditTouched(true);
                }}
                disabled={isUpdatingEnrollment}
                aria-invalid={Boolean(editTouched && editDateError)}
                aria-describedby={editTouched && editDateError ? "edit-effective-from-error" : undefined}
                className={cn(
                  "mt-2 h-12 w-full rounded-md border bg-white px-3 text-base outline-none focus:ring-2 disabled:bg-zinc-100",
                  editTouched && editDateError
                    ? "border-red-400 focus:border-red-600 focus:ring-red-100"
                    : "border-zinc-300 focus:border-zinc-950 focus:ring-zinc-200",
                )}
              />
              {editTouched && editDateError ? (
                <p id="edit-effective-from-error" className="mt-2 text-sm text-red-700">
                  {editDateError}
                </p>
              ) : null}
            </div>

            {editNewEnrollment !== null && !editError && !editDateError ? (
              <p className="rounded-lg border border-zinc-200 bg-zinc-50 p-4 text-sm font-medium leading-6 text-zinc-800">
                {editingEnrollmentClass.nome}: {editNewEnrollment} alunos a partir de{" "}
                {formatCivilDate(editEffectiveFrom)}. Se já houver uma quantidade nessa data,
                ela será substituída. Uma alteração com data posterior continua valendo após ela.
              </p>
            ) : null}
            <p className="text-sm leading-6 text-zinc-700">
              A alteração não modifica lançamentos de frequência já registrados.
              O total atual considera a quantidade com data efetiva mais recente.
            </p>
          </div>
        ) : null}
      </Dialog>

      <Dialog
        open={Boolean(archiveClass)}
        onOpenChange={(open) => {
          if (!open) {
            setArchiveClassId(null);
          }
        }}
        title={archiveClass ? `Arquivar ${archiveClass.nome}?` : "Arquivar turma?"}
        description="A turma deixará de aparecer para novos lançamentos. Os registros anteriores continuam preservados."
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setArchiveClassId(null)}
              disabled={Boolean(statusChangingClassId)}
            >
              Cancelar
            </Button>
            <Button
              variant="danger"
              onClick={confirmArchive}
              disabled={Boolean(statusChangingClassId) || !canManageClasses || !archiveClass?.ativa}
            >
              <Archive className="h-4 w-4" aria-hidden="true" />
              {statusChangingClassId ? "Arquivando..." : "Arquivar turma"}
            </Button>
          </>
        }
      >
        <p className="text-sm leading-6 text-zinc-700">
          Nenhum lançamento de presença ou histórico de matrícula será apagado.
        </p>
      </Dialog>
      <Dialog
        open={Boolean(historyClass)}
        onOpenChange={(open) => { if (!open) setHistoryClassId(null); }}
        title="Histórico de matrículas"
        description={historyClass?.nome}
      >
        <ul className="divide-y divide-zinc-200">
          {history?.filter(({ classId }) => classId === historyClassId).map(({ effectiveFrom, count }) => (
            <li key={effectiveFrom} className="flex justify-between gap-3 py-3 text-sm">
              <time dateTime={effectiveFrom}>{formatCivilDate(effectiveFrom)}</time>
              <span className="font-semibold">{count} matriculados</span>
            </li>
          ))}
        </ul>
      </Dialog>
    </div>
  );
}
