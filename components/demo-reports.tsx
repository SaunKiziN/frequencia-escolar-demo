"use client";

import { useDemo } from "@/components/demo-provider";
import { AcademicFilterControls } from "@/components/academic-filter-controls";
import { ReportsView } from "@/components/reports-view";
import { useAttendanceAnalysis } from "@/components/use-attendance-analysis";
import { academicScopeLabel } from "@/lib/academic-filter-view";
import { readAcademicFilters } from "@/lib/academic-filters";

export function DemoReports() {
  const { refresh } = useDemo();
  const { result, pending, apply, period, applied, years, options, filters, applyFilters, filterKey } = useAttendanceAnalysis("/relatorios");

  return <ReportsView result={result} period={period} applied={applied} pending={pending} onApply={apply} onRetry={refresh} years={years}
    scopeLabel={academicScopeLabel(readAcademicFilters(new URLSearchParams(filterKey)))}
    filters={<AcademicFilterControls options={options} filters={filters} pending={pending} onApply={applyFilters} />} />;
}

