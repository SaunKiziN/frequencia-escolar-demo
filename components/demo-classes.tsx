"use client";

import { ClassesView } from "@/components/classes-view";
import { DemoLoading, useDemo, useDemoQuery } from "@/components/demo-provider";
import type { DemoAcademicOperations } from "@/lib/demo-operations";
import { demoReferenceDate } from "@/lib/demo-seed";

const readClasses = (demo: DemoAcademicOperations) => demo.getClasses();

export function DemoClasses() {
  const { commands, readOnly, refresh } = useDemo();
  const result = useDemoQuery(readClasses);
  if (!result) return <DemoLoading>Carregando turmas…</DemoLoading>;
  return (
    <ClassesView
      result={result}
      commands={commands}
      referenceDate={demoReferenceDate}
      readOnly={readOnly}
      onRefresh={refresh}
    />
  );
}
