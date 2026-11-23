"use client";

import { useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { useDemo, useDemoQueryState } from "@/components/demo-provider";
import { RegisterAttendanceLoading, RegisterAttendanceView } from "@/components/register-attendance-view";
import type { DemoAcademicOperations } from "@/lib/demo-operations";
import { demoReferenceDate } from "@/lib/demo-seed";
import { isValidCivilDate } from "@/lib/school-calendar";
import type { CivilDate } from "@/lib/types";

export function DemoRegister({ date }: { date: CivilDate }) {
  const urlDate = useSearchParams().get("data");
  const selectedDate = isValidCivilDate(urlDate) ? urlDate : date;
  const { commands, readOnly, refresh } = useDemo();
  const readRegister = useCallback((ops: DemoAcademicOperations) => ops.getRegister(selectedDate), [selectedDate]);
  const { result, previous, pending } = useDemoQueryState(readRegister);
  const display = result ?? previous;
  if (!display) return <RegisterAttendanceLoading />;

  return (
    <RegisterAttendanceView
      result={display}
      loadingDate={pending && !result}
      referenceDate={demoReferenceDate}
      onRefresh={refresh}
      readOnly={readOnly}
      commands={{
        saveCalendarException: commands.saveCalendarException,
        deactivateCalendarException: ({ exceptionId, expectedReason }) =>
          commands.deactivateCalendarException(exceptionId, expectedReason),
        async saveAttendance(input) {
          const result = await commands.saveAttendance(input);
          if (result.status !== "conflict") return result;
          return {
            ...result,
            conflicts: result.conflicts.map(({ turmaId, current }) => ({
              turmaId,
              id: current?.id ?? null,
              revision: current?.revision ?? null,
              presentes: current?.presentes ?? null,
              matriculadosNaData: current?.matriculadosNaData ?? null,
            })),
          };
        },
      }}
    />
  );
}
