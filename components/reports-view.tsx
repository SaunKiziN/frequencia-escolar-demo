"use client";

import { ChevronDown, Download, ListChecks, Percent, Users } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { AnalysisPeriodControls } from "@/components/analysis-period-controls";
import { AttendanceComparison, AttendanceTimeline } from "@/components/dashboard-charts";
import { ReportClassList } from "@/components/report-class-list";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { formatDecimal, formatPercent } from "@/lib/attendance";
import { formatAnalysisDate, formatAnalysisRange, type AnalysisPeriod } from "@/lib/analysis-period";
import type { AttendanceAnalysisResult } from "@/lib/attendance-analysis";
import { buildAttendanceCsv, makeAttendanceCsvFilename } from "@/lib/csv";
import styles from "./reports.module.css";

export function ReportsView({ result, period, applied = period, pending, onApply, onRetry, years, filters, scopeLabel = "Todas as turmas correspondentes" }: {
  result: AttendanceAnalysisResult | null;
  period: AnalysisPeriod;
  applied?: AnalysisPeriod;
  pending: boolean;
  onApply: (period: AnalysisPeriod) => void;
  onRetry: () => void;
  years?: number[];
  filters?: ReactNode;
  scopeLabel?: string;
}) {
  const data = result?.status === "ok" ? result.data : null;
  const summary = data?.summary;
  const periodLabel = summary ? formatAnalysisRange(summary.inicio, summary.fim) : "Selecione as datas";

  function exportCsv() {
    if (!summary || pending) return;
    const blob = new Blob([`\uFEFF${buildAttendanceCsv(summary, applied.kind)}`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = makeAttendanceCsvFilename(summary.inicio, summary.fim, applied.kind);
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  return (
    <div className={styles.reports}>
      <PageHeader title="Relatórios"
        description={data ? `Ano letivo ${data.academicYear.ano} · Encontre turmas, confira os valores e exporte o recorte.` :
          "Consulte a frequência e os resultados por turma."}
        actions={<Button className="whitespace-nowrap" onClick={exportCsv} disabled={!summary || pending} aria-describedby={summary ? "report-export-scope" : undefined}>
          <Download className="size-4 shrink-0" aria-hidden="true" /> Exportar CSV
        </Button>}
      />

      {data && summary ? <div id="report-export-scope" className={styles.exportContext} aria-label="Recorte da exportação">
        <strong>CSV · {summary.porTurma.length} {summary.porTurma.length === 1 ? "turma" : "turmas"} · {periodLabel}</strong>
        <span>{scopeLabel}</span>
        <small>Inclui todas as turmas deste recorte. Busca, ordenação e páginas da lista não limitam o CSV.</small>
      </div> : null}

      <AnalysisPeriodControls period={period} applied={applied}
        periodLabel={periodLabel} pending={pending || !result} onApply={onApply} years={years} />
      {filters}

      {!result ? <p role="status" className={styles.loading}>Carregando relatório…</p> :
        !data ? <Card className={styles.state}><CardContent>
          <h2 className="font-semibold">{result.status === "error" ? "Não foi possível carregar o relatório." : "Ano letivo indisponível"}</h2>
          <p role={result.status === "error" ? "alert" : undefined} className="mt-2 text-sm text-muted">
            {result.status === "error" ? result.message : "Escolha uma data de um ano letivo cadastrado."}
          </p>
          {result.status === "error" ? <Button variant="secondary" onClick={onRetry} className="mt-3">Tentar novamente</Button> : null}
        </CardContent></Card> : null}

      {data && summary ? <>
        {summary.registros === 0 ? <Card className={styles.state}><CardContent>
          <h2 className="font-semibold">{data.classes.length ? "Período sem lançamentos" : "Nenhuma turma para os filtros selecionados"}</h2>
          <p className="mt-2 text-sm text-muted">{data.classes.length ? "Escolha outro período para consultar a frequência registrada." : "Os filtros selecionados foram mantidos. Use Filtrar dados ou remova os filtros para consultar outras turmas."}</p>
          {data.academicYear.ativo && data.classes.some(({ ativa }) => ativa) ? <Link href="/registrar" className="mt-2 inline-flex min-h-11 items-center rounded-md text-sm font-semibold text-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2">Registrar presença</Link> : null}
        </CardContent></Card> : null}

        <Card>
          <CardHeader>
            <h2 className="text-xl font-bold text-foreground">Resultados por turma</h2>
            <p className="mt-1 text-sm text-muted">Matrículas e médias usam as quantidades salvas em cada lançamento.</p>
            {data.calendarExceptions.length ? <details className="mt-2 text-sm text-muted">
              <summary className="flex min-h-11 cursor-pointer items-center rounded-md font-semibold text-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2">Exceções do calendário</summary>
              <ul className="flex flex-wrap gap-2">
                {data.calendarExceptions.map((day) => <li key={day.id}>
                  <Badge tone={day.tipo === "extra_school_day" ? "info" : "neutral"}>
                    {formatAnalysisDate(day.data)} · {day.tipo === "no_school" ? "Sem aula" : "Reposição"}
                  </Badge>
                </li>)}
              </ul>
            </details> : null}
          </CardHeader>
          <CardContent>{summary.porTurma.length ? <ReportClassList summaries={summary.porTurma} /> :
            <p className="text-sm text-muted">Nenhuma turma para exibir neste período.</p>}</CardContent>
        </Card>

        <details className={styles.chartDetails}>
          <summary>Consultar resumo e gráficos <ChevronDown size={17} aria-hidden="true" /></summary>
          <div>
        <section className={styles.metrics} aria-label="Resumo do período">
          <StatCard label="Frequência geral" value={formatPercent(summary.frequencia)}
            detail="Presenças sobre as matrículas dos lançamentos" icon={<Percent size={18} aria-hidden="true" />} />
          <StatCard label="Média de presentes" value={formatDecimal(summary.mediaPresentes)}
            detail="Por turma e dia com lançamento" icon={<Users size={18} aria-hidden="true" />} />
          <StatCard label="Registros considerados" value={summary.registros}
            detail={`${data.coverage.recordedDays} de ${data.coverage.schoolDays} dias letivos com ao menos um lançamento`}
            icon={<ListChecks size={18} aria-hidden="true" />} />
        </section>
        <p className="my-3 text-sm text-muted"><strong>Dias com algum lançamento: {data.coverage.recordedDays} de {data.coverage.schoolDays} dias letivos.</strong> Conta os dias letivos em que pelo menos uma turma do recorte possui lançamento. Não representa a cobertura completa de todas as turmas.</p>
        {summary.registros > 0 ? <div className={styles.charts}>
          <AttendanceTimeline id="report-daily-title" data={data} />
          <AttendanceComparison id="report-comparison-title" summaries={summary.porTurma} />
        </div> : <p className="text-sm text-muted">Sem lançamentos para desenhar os gráficos neste recorte.</p>}
          </div>
        </details>
      </> : null}
    </div>
  );
}

