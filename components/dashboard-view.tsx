import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  ChevronDown,
  CircleAlert,
  ClipboardCheck,
  GraduationCap,
  Info,
  Percent,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import Link from "next/link";
import { AttendanceComparison, AttendanceTimeline } from "@/components/dashboard-charts";
import { formatPercent, getActiveClasses, getTotalActiveStudents } from "@/lib/attendance";
import { analysisHref, type AnalysisPeriod } from "@/lib/analysis-period";
import type { AttendanceAnalysisResult } from "@/lib/attendance-analysis";
import { demoReferenceDate } from "@/lib/demo-seed";
import type { WeeklyClassSummary } from "@/lib/types";
import styles from "./dashboard.module.css";

interface DashboardViewProps {
  filterKey?: string;
  result: AttendanceAnalysisResult | null;
  period: AnalysisPeriod;
  periodLabel: string;
  controls: ReactNode;
  readOnly: boolean;
  onRetry: () => void;
}

function DashboardHeader({ period, academicYear, registerHref, reportHref = "/relatorios" }: {
  period: string;
  academicYear?: number;
  registerHref?: string;
  reportHref?: string;
}) {
  return (
    <header className={styles.heading}>
      <div>
        <h1>Visão geral</h1>
        <p className={styles.period}>
          <CalendarDays size={17} aria-hidden="true" />
          <span>{period}</span>
          {academicYear ? <span className={styles.year}>Ano letivo {academicYear}</span> : null}
        </p>
      </div>
      {academicYear ? <div className={styles.actions}>
        {registerHref ? <Link href={registerHref} className={styles.primaryAction}>
          <ClipboardCheck size={17} aria-hidden="true" />
          Registrar presença
        </Link> : null}
        <Link href={reportHref} className={styles.secondaryAction}>
          Ver relatórios
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div> : null}
    </header>
  );
}

function DashboardLoading() {
  return (
    <div className={styles.dashboard}>
      <div role="status" className="sr-only">Carregando painel…</div>
      <div className={styles.metrics} aria-hidden="true">
        {["blue", "cyan", "indigo", "green"].map((tone) => (
          <div key={tone} className={styles.metric}>
            <span className={styles.metricIcon} data-tone={tone} />
            <span className={styles.placeholderLabel} />
            <span className={styles.placeholderValue} />
            <span className={styles.placeholderDetail} />
          </div>
        ))}
      </div>
      <div className={styles.charts} aria-hidden="true">
        <div className={styles.chartPlaceholder} />
        <div className={styles.chartPlaceholder} />
      </div>
    </div>
  );
}

function DashboardMetric({ label, value, detail, icon: Icon, tone }: {
  label: string;
  value: string | number | null;
  detail: string;
  icon: LucideIcon;
  tone: "blue" | "cyan" | "indigo" | "green";
}) {
  return (
    <div className={styles.metric}>
      <dt>
        <span className={styles.metricIcon} data-tone={tone}><Icon size={19} aria-hidden="true" /></span>
        {label}
      </dt>
      <dd>
        {value === null ? <span className={styles.metricEmpty}>Sem dados</span> : <strong key={value}>{value}</strong>}
        <small>{detail}</small>
      </dd>
    </div>
  );
}

function Highlight({ title, summary, direction, periodLabel, schoolDays }: {
  title: string;
  summary: WeeklyClassSummary | null;
  direction: "up" | "down";
  periodLabel: string;
  schoolDays: number;
}) {
  const Icon = direction === "up" ? ArrowUpRight : ArrowDownRight;
  return (
    <div className={styles.highlight}>
      <span className={styles.highlightIcon} data-direction={direction}><Icon size={20} aria-hidden="true" /></span>
      <div className={styles.highlightText}>
        <h3>{title}</h3>
        {summary ? <>
          <p><strong>{summary.turma.nome}</strong>{!summary.turma.ativa ? " · Arquivada" : ""}</p>
          <small>{summary.registros} {summary.registros === 1 ? "lançamento" : "lançamentos"} · {schoolDays} {schoolDays === 1 ? "dia letivo no período" : "dias letivos no período"}</small>
          <small className={styles.highlightPeriod}>{periodLabel}</small>
        </> : <p>Sem dados neste período.</p>}
      </div>
      {summary ? <span className={styles.highlightValue}>
        {formatPercent(summary.frequencia)}
      </span> : null}
    </div>
  );
}

export function DashboardView({ result, period, periodLabel, controls, readOnly, onRetry, filterKey }: DashboardViewProps) {
  const data = result?.status === "ok" ? result.data : null;
  const firstSchoolDay = data?.daily.find(({ schoolDays }) => schoolDays > 0);
  const registerHref = data?.academicYear.ativo && !readOnly && getActiveClasses(data.classes).length && firstSchoolDay
    ? data.summary.registros && data.daily.some(({ start, schoolDays }) => schoolDays && start === demoReferenceDate)
      ? "/registrar"
      : `/registrar?data=${firstSchoolDay.start}`
    : undefined;
  const isError = result?.status === "error";

  return (
    <div className={styles.dashboard}>
      <DashboardHeader period={data ? periodLabel : "Análise de frequência"} academicYear={data?.academicYear.ano}
        registerHref={registerHref} reportHref={analysisHref("/relatorios", period, filterKey)} />
      {!result ? <>{controls}<DashboardLoading /></> : data ? <DashboardResults data={data} registerHref={registerHref}
        controls={controls} periodLabel={periodLabel} reportHref={analysisHref("/relatorios", period, filterKey)} /> :
        <>{controls}<section className={styles.statePanel} data-tone={isError ? "error" : "neutral"}>
          <div role={isError ? "alert" : "status"}>
            <h2>{isError ? <CircleAlert size={20} aria-hidden="true" /> : <CalendarDays size={20} aria-hidden="true" />}
              {isError ? "Não foi possível carregar os dados." : "Ano letivo indisponível"}
            </h2>
            <p>{isError ? result.message : "Escolha uma data de um ano letivo cadastrado."}</p>
          </div>
          <div className={styles.actions}>
            {isError ? <>
              <button type="button" className={styles.primaryAction} onClick={onRetry}>Tentar novamente</button>
              <Link href="/ajuda" className={styles.secondaryAction}>Ver opções na Ajuda</Link>
            </> : <Link href="/relatorios" className={styles.secondaryAction}>Ver relatórios</Link>}
          </div>
        </section></>
      }
    </div>
  );
}

function DashboardResults({ data, registerHref, controls, periodLabel, reportHref }: {
  data: Extract<AttendanceAnalysisResult, { status: "ok" }>["data"];
  registerHref?: string;
  controls: ReactNode;
  periodLabel: string;
  reportHref: string;
}) {
  const { academicYear, classes, daily, summary, coverage } = data;
  const activeClasses = getActiveClasses(classes);
  const recordsLabel = summary.registros === 1 ? "lançamento considerado" : "lançamentos considerados";
  const firstSchoolDay = daily.find(({ schoolDays }) => schoolDays > 0);

  return (
    <>

      <section aria-label="Indicadores">
        <dl className={styles.metrics}>
          <DashboardMetric label="Frequência do período" icon={Percent} tone="blue"
            value={summary.frequencia === null ? null : formatPercent(summary.frequencia)}
            detail={`${summary.registros} ${recordsLabel}`} />
          <DashboardMetric label="Dias com algum lançamento" icon={ClipboardCheck} tone="cyan"
            value={coverage.schoolDays ? `${coverage.recordedDays} de ${coverage.schoolDays} dias letivos` : "Sem dias letivos"}
            detail="Conta os dias letivos em que pelo menos uma turma do recorte possui lançamento. Não representa a cobertura completa de todas as turmas." />
          <DashboardMetric label="Turmas ativas atuais" icon={GraduationCap} tone="indigo"
            value={activeClasses.length} detail="Situação atual no ano e nos filtros selecionados" />
          <DashboardMetric label="Matriculados atuais" icon={Users} tone="green"
            value={getTotalActiveStudents(classes)} detail="Total atual nas turmas ativas filtradas" />
        </dl>
      </section>

      <div className={styles.analysisControls} aria-label="Explorar período e filtros">{controls}</div>

      {summary.registros === 0 ? (
        <section className={styles.statePanel} aria-labelledby="dashboard-empty-title">
          <h2 id="dashboard-empty-title"><ClipboardCheck size={20} aria-hidden="true" />
            {classes.length ? "Período sem lançamentos" : "Nenhuma turma para os filtros selecionados"}
          </h2>
          <p>{registerHref
            ? "Escolha um dia letivo e informe quantos alunos compareceram. Registre 0 se ninguém compareceu."
            : !classes.length ? "Limpe ou ajuste os filtros para consultar outras turmas."
            : !academicYear.ativo ? "Escolha outro período para consultar o histórico."
            : !activeClasses.length ? "O registro de presença precisa de uma turma ativa."
            : !firstSchoolDay ? "O calendário não tem dias letivos para este período."
            : "Neste navegador, a demonstração está disponível para consulta."}</p>
          <div className={styles.actions}>
            {registerHref ? <Link href={registerHref} className={styles.secondaryAction}>Abrir o primeiro dia letivo <ArrowRight size={16} aria-hidden="true" /></Link>
              : !activeClasses.length ? <Link href="/turmas" className={styles.secondaryAction}>Ver turmas</Link>
              : null}
          </div>
        </section>
      ) : <div className={styles.charts}>
        <AttendanceTimeline data={data} />
        <AttendanceComparison summaries={summary.porTurma} />
      </div>}

      {summary.registros > 0 ? <section aria-label="Destaques do período" className={styles.rankingSection}>
        <div className={styles.highlights}>
          <Highlight title="Maior frequência" summary={summary.maiorFrequencia} direction="up" periodLabel={periodLabel} schoolDays={coverage.schoolDays} />
          <Highlight title="Menor frequência" summary={summary.menorFrequencia} direction="down" periodLabel={periodLabel} schoolDays={coverage.schoolDays} />
        </div>
        <p className={styles.rankingNote}>Comparação provisória: {new Set(summary.porTurma.map((row) => row.registros)).size > 1
          ? "as turmas têm quantidades diferentes de lançamentos. " : "a cobertura histórica completa por turma não é verificável. "}
          Não representa avaliação pedagógica.{summary.porTurma.filter((row) => row.registros > 0).length === 1 ? " Apenas uma turma com dados; maior e menor coincidem." : " Empates podem ocorrer; consulte todas as turmas em Relatórios."}</p>
      </section> : null}

      <section className={styles.panel} aria-labelledby="dashboard-classes-title">
        <div className={styles.summaryHeading}>
          <div><h2 id="dashboard-classes-title">Resumo das turmas</h2>
            <p>{summary.porTurma.filter((row) => row.registros > 0).length} turmas com lançamentos · {summary.porTurma.filter((row) => row.registros === 0).length} sem lançamentos no resumo do período.</p></div>
          <Link href={reportHref} className={styles.secondaryAction}>Ver todas em Relatórios <ArrowRight size={16} aria-hidden="true" /></Link>
        </div>
          <details className={styles.method}>
            <summary><Info size={16} aria-hidden="true" /> Como a frequência é calculada <ChevronDown size={15} aria-hidden="true" /></summary>
            <p>A frequência divide o total de presentes pelo total de matrículas nas datas com lançamento. Turmas arquivadas entram no cálculo quando têm registros no período.</p>
          </details>
        <p className={styles.inlineEmpty}>A listagem completa, a busca, a ordenação e o CSV estão em Relatórios, com este período e os mesmos filtros.</p>
      </section>
    </>
  );
}

