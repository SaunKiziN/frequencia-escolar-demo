"use client";

import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { AttendanceCalendar } from "@/components/attendance-calendar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { analysisAnchor, analysisHref, analysisPeriodError, analyzeWeekNavigation, formatAnalysisDate, isAnalysisDate, periodLabels, shiftAnalysisMonth, type AnalysisPeriod } from "@/lib/analysis-period";
import { demoReferenceDate } from "@/lib/demo-seed";
import { focusVisibleRing } from "@/lib/interaction-styles";
import { parseReportDateInput } from "@/lib/report-navigation";
import { cn } from "@/lib/utils";
import styles from "./reports.module.css";

type DateField = "week" | "month" | "start" | "end";

export function AnalysisPeriodControls({ period, applied = period, periodLabel, pending, onApply, years, weekResetLabel = "Semana da demo" }: {
  period: AnalysisPeriod;
  applied?: AnalysisPeriod;
  periodLabel: string;
  pending: boolean;
  onApply: (period: AnalysisPeriod) => void;
  years?: number[];
  weekResetLabel?: string;
}) {
  const periodKey = analysisHref("/", period);
  const formRef = useRef<HTMLFormElement>(null);
  const [picker, setPicker] = useState<{ name: DateField; label: string; date: string } | null>(null);
  const [draft, setDraft] = useState({ periodKey, kind: period.kind, error: null as string | null, dirty: false });
  const { kind, error, dirty } = draft.periodKey === periodKey ? draft : { kind: period.kind, error: null, dirty: false };
  const anchor = analysisAnchor(period);
  const date = isAnalysisDate(anchor) ? anchor : demoReferenceDate;
  const navigation = analyzeWeekNavigation(date);
  const field = cn(styles.dateField, focusVisibleRing);
  const supportedYears = years ?? [Number(date.slice(0, 4))];
  const inputError = (next: AnalysisPeriod) => analysisPeriodError(next) ??
    (years && !years.includes(Number(analysisAnchor(next).slice(0, 4))) ? "Escolha uma data de um ano letivo cadastrado." : null);
  const unavailable = (date: string) => years && !years.includes(Number(date.slice(0, 4)));
  const previousMonth = shiftAnalysisMonth(date, -1);
  const nextMonth = shiftAnalysisMonth(date, 1);

  function openPicker(name: DateField, label: string) {
    const input = formRef.current?.elements.namedItem(name) as HTMLInputElement | null;
    const typed = parseReportDateInput(name === "month" ? `01/${input?.value ?? ""}` : input?.value ?? "");
    const anchor = typed ?? date;
    const selected = supportedYears.includes(Number(anchor.slice(0, 4))) ? anchor
      : supportedYears.includes(Number(demoReferenceDate.slice(0, 4))) ? demoReferenceDate : `${supportedYears[0]}-01-01`;
    setPicker({ name, label, date: selected });
  }

  function selectDate(selected: string) {
    if (!picker) return;
    const { name } = picker;
    setPicker(null);
    if (name === "start" || name === "end") {
      const input = formRef.current?.elements.namedItem(name) as HTMLInputElement | null;
      if (input) input.value = formatAnalysisDate(selected);
      setDraft({ periodKey, kind, error: null, dirty: true });
      return;
    }
    const input = formRef.current?.elements.namedItem(name) as HTMLInputElement | null;
    if (input) input.value = name === "month" ? formatAnalysisDate(selected).slice(3) : formatAnalysisDate(selected);
    setDraft({ periodKey, kind, error: null, dirty: false });
    onApply({ kind: name, anchor: selected });
  }

  function dateControl(name: DateField, label: string, initial: string, hint?: string): ReactNode {
    const month = name === "month";
    return <div className={styles.dateControl}>
      <label className={styles.controlLabel}>{label}
        <input key={periodKey} name={name} id={name === "week" ? "report-date" : undefined}
          className={field} defaultValue={month ? formatAnalysisDate(initial).slice(3) : formatAnalysisDate(initial)}
          placeholder={month ? "MM/AAAA" : "DD/MM/AAAA"} maxLength={month ? 7 : 10} inputMode="numeric"
          disabled={pending} aria-invalid={Boolean(error)} aria-describedby={error ? "analysis-period-error" : hint} />
      </label>
      <Button type="button" variant="secondary" className={styles.calendarTrigger} disabled={pending || !supportedYears.length}
        aria-label={`Selecionar ${label.toLocaleLowerCase("pt-BR")} no calendário`} onClick={() => openPicker(name, label)}>
        <CalendarDays size={17} aria-hidden="true" />
      </Button>
    </div>;
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const read = (key: string) => String(data.get(key) ?? "");
    let next: AnalysisPeriod;
    if (kind === "custom") {
      next = { kind, start: parseReportDateInput(read("start")) ?? "", end: parseReportDateInput(read("end")) ?? "" };
    } else if (kind === "month") {
      next = { kind, anchor: parseReportDateInput("01/" + read("month")) ?? "" };
    } else {
      next = { kind, anchor: parseReportDateInput(read("week")) ?? "" };
    }
    const problem = inputError(next);
    setDraft({ periodKey, kind, error: problem, dirty: Boolean(problem) });
    if (problem) {
      form.querySelector("input")?.focus();
      return;
    }
    onApply(next);
  }

  return (
    <Card aria-busy={pending} className={cn(styles.periodPanel, pending && styles.pending)}>
      <CardContent className={styles.filters}>
        <div className={styles.period}>
          <span className={styles.periodIcon}><CalendarDays size={19} aria-hidden="true" /></span>
          <div>
            <h2 className="text-sm font-semibold text-muted">Período aplicado · {periodLabels[applied.kind]}</h2>
            <p className={styles.periodValue}>{periodLabel}</p>
            <p className="mt-1 text-xs text-muted" role="status">
              {pending ? "Atualizando período…" : dirty ? "Alterações pendentes. Aplique para atualizar os resultados." : ""}
            </p>
          </div>
        </div>
        <div className={styles.weekButtons}>
          {period.kind === "week" ? <>
            <Button variant="secondary" disabled={pending || navigation.previousDate < "2000-01-01" || unavailable(navigation.previousDate)}
              aria-label="Semana anterior"
              onClick={() => onApply({ kind: "week", anchor: navigation.previousDate })}>
              <ChevronLeft className="size-4 shrink-0" aria-hidden="true" /><span className={styles.navLong}>Semana anterior</span><span className={styles.navShort}>Anterior</span>
            </Button>
            <Button variant="secondary" disabled={pending || navigation.nextDate > "2100-12-31" || unavailable(navigation.nextDate)}
              aria-label="Próxima semana"
              onClick={() => onApply({ kind: "week", anchor: navigation.nextDate })}>
              <span className={styles.navLong}>Próxima semana</span><span className={styles.navShort}>Próxima</span><ChevronRight className="size-4 shrink-0" aria-hidden="true" />
            </Button>
          </> : null}
          {period.kind === "month" ? <>
            <Button variant="secondary" disabled={pending || previousMonth < "2000-01-01" || unavailable(previousMonth)}
              aria-label="Mês anterior"
              onClick={() => onApply({ kind: "month", anchor: previousMonth })}>
              <ChevronLeft className="size-4 shrink-0" aria-hidden="true" /><span className={styles.navLong}>Mês anterior</span><span className={styles.navShort}>Anterior</span>
            </Button>
            <Button variant="secondary" disabled={pending || nextMonth > "2100-12-31" || unavailable(nextMonth)}
              aria-label="Próximo mês"
              onClick={() => onApply({ kind: "month", anchor: nextMonth })}>
              <span className={styles.navLong}>Próximo mês</span><span className={styles.navShort}>Próximo</span><ChevronRight className="size-4 shrink-0" aria-hidden="true" />
            </Button>
          </> : null}
          <Button variant="ghost" disabled={pending || (period.kind === "week" && period.anchor === demoReferenceDate)}
            aria-label={weekResetLabel}
            onClick={() => onApply({ kind: "week", anchor: demoReferenceDate })}><span className={styles.navLong}>{weekResetLabel}</span><span className={styles.navShort}>Demo</span></Button>
        </div>
        <form ref={formRef} onSubmit={submit} noValidate className={styles.dateForm}>
          <label className={styles.controlLabel}>Tipo de período
            <select value={kind} disabled={pending} className={field}
              onChange={(event) => {
                const kind = event.target.value as AnalysisPeriod["kind"];
                setDraft({ periodKey, kind, error: null, dirty: kind === "custom" });
                if (kind !== "custom") {
                  const next: AnalysisPeriod = kind === "week" ? { kind, anchor: date } : { kind, anchor: date.slice(0, 7) + "-01" };
                  const problem = inputError(next);
                  if (problem) setDraft({ periodKey, kind, error: problem, dirty: true });
                  else onApply(next);
                }
              }}>
              {Object.entries(periodLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <details className={styles.dateEditor} key={`${periodKey}-${kind}`} open={kind === "custom" || dirty || Boolean(error)}>
          <summary>Escolher datas <ChevronDown size={15} aria-hidden="true" /></summary>
          <div className={styles.dateControls}
            onChange={() => setDraft({ periodKey, kind, error: null, dirty: true })}>
            {kind === "week" ? dateControl("week", "Data da semana", date)
              : kind === "month" ? dateControl("month", "Mês de referência", date)
              : <>
                {dateControl("start", "Data inicial", period.kind === "custom" ? period.start : date, "analysis-range-hint")}
                {dateControl("end", "Data final", period.kind === "custom" ? period.end : date, "analysis-range-hint")}
              </>}
            <Button type="submit" variant="secondary" disabled={pending} className="self-end">
              {kind === "week" ? "Abrir semana" : "Aplicar período"}
            </Button>
          </div>
          {kind === "custom" ? <p id="analysis-range-hint" className="text-xs text-muted">As duas datas são inclusivas e devem pertencer ao mesmo ano letivo.</p> : null}
          {error ? <p id="analysis-period-error" role="alert" className="text-sm text-red-800">{error}</p> : null}
          </details>
        </form>
      </CardContent>
      {picker ? <AttendanceCalendar selected={picker.date} years={supportedYears}
        title={`Selecionar ${picker.label.toLocaleLowerCase("pt-BR")}`} mode={picker.name === "month" ? "month" : "day"}
        onClose={() => setPicker(null)} onSelect={selectDate} /> : null}
    </Card>
  );
}

