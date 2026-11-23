"use client";

import { useSearchParams } from "next/navigation";
import { useCallback } from "react";
import { useDemoQueryState } from "@/components/demo-provider";
import { analysisHref, resolveAnalysisPeriod, type AnalysisPeriod } from "@/lib/analysis-period";
import { academicSearch, readAcademicFilters, type AcademicFilters } from "@/lib/academic-filters";
import { demoReferenceDate } from "@/lib/demo-seed";
import type { createBrowserDemo } from "@/lib/demo-local-storage";

export function useAttendanceAnalysis(path: "/" | "/relatorios") {
  const params = useSearchParams();
  const filters = readAcademicFilters(new URLSearchParams(params.toString()));
  const filterKey = academicSearch(filters);
  const period = resolveAnalysisPeriod(Object.fromEntries([...params.keys()].map((key) => [key, params.get(key) ?? undefined])), demoReferenceDate);
  const { kind } = period;
  const anchor = kind === "custom" ? undefined : period.anchor;
  const start = kind === "custom" ? period.start : undefined;
  const end = kind === "custom" ? period.end : undefined;
  const read = useCallback(async (demo: ReturnType<typeof createBrowserDemo>) => {
    const requested: AnalysisPeriod = kind === "custom"
      ? { kind, start: start ?? "", end: end ?? "" } : { kind, anchor: anchor ?? "" };
    const snapshot = await demo.getAttendanceAnalysisView(requested, readAcademicFilters(new URLSearchParams(filterKey)));
    return { ...snapshot, period: requested, filterKey };
  }, [kind, anchor, start, end, filterKey]);
  const { result: response, previous, pending } = useDemoQueryState(read);
  const visible = response ?? previous;
  const result = visible && ("result" in visible ? visible.result : visible);
  const applied = visible && "period" in visible ? visible.period : period;
  const years = visible && "years" in visible ? visible.years : undefined;
  const options = visible && "options" in visible ? visible.options : [];

  function apply(next: AnalysisPeriod) {
    const href = analysisHref(path, next, filterKey);
    if (href !== analysisHref(path, period, filterKey)) window.history.pushState(null, "", href);
  }

  function applyFilters(next: AcademicFilters) {
    const search = academicSearch(next);
    if (search !== filterKey) window.history.pushState(null, "", analysisHref(path, period, search));
  }

  const appliedFilterKey = visible && "filterKey" in visible ? visible.filterKey : filterKey;
  return { result, pending, apply, period, applied, years, options, filters, applyFilters, filterKey: appliedFilterKey };
}

