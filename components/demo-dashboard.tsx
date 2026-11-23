"use client";

import { AnalysisPeriodControls } from "@/components/analysis-period-controls";
import { AcademicFilterControls } from "@/components/academic-filter-controls";
import { DashboardView } from "@/components/dashboard-view";
import { useDemo } from "@/components/demo-provider";
import { useAttendanceAnalysis } from "@/components/use-attendance-analysis";
import { formatAnalysisRange } from "@/lib/analysis-period";

export function DemoDashboard() {
  const { readOnly, refresh } = useDemo();
  const { result, pending, apply, period: requested, applied, years, options, filters, applyFilters, filterKey } = useAttendanceAnalysis("/");
  const periodLabel = result?.status === "ok"
    ? formatAnalysisRange(result.data.summary.inicio, result.data.summary.fim) : "Selecione as datas";
  const controls = <><AnalysisPeriodControls period={requested} applied={applied} periodLabel={periodLabel}
    pending={pending} onApply={apply} years={years} />
    <AcademicFilterControls options={options} filters={filters} pending={pending} onApply={applyFilters} /></>;

  return <DashboardView result={result} period={applied} periodLabel={periodLabel} controls={controls}
    readOnly={readOnly} onRetry={refresh} filterKey={filterKey} />;
}

