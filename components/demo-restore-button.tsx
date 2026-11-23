"use client";

import { scenarioLabels, useDemo } from "@/components/demo-provider";
import { Button } from "@/components/ui/button";

export function DemoRestoreButton() {
  const { openRestore, readOnly } = useDemo();
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col items-start gap-3 rounded-lg border border-blue-200 bg-white p-4">
          <p id="scenario-historical-description" className="grow text-sm leading-6 text-zinc-700">
            Reponha os dados fictícios, incluindo o histórico de frequência de janeiro a outubro de 2026.
          </p>
          <Button className="h-auto min-h-11 max-w-full whitespace-normal text-left" onClick={() => openRestore("historical")}
            disabled={readOnly} aria-describedby="scenario-historical-description">{scenarioLabels.historical}</Button>
        </div>
        <div className="flex flex-col items-start gap-3 rounded-lg border border-blue-200 bg-white p-4">
          <p id="scenario-empty-description" className="grow text-sm leading-6 text-zinc-700">
            Comece sem registros de frequência, com as turmas, matrículas, calendário e perfis fictícios de referência.
          </p>
          <Button className="h-auto min-h-11 max-w-full whitespace-normal text-left" variant="secondary"
            onClick={() => openRestore("empty")} disabled={readOnly} aria-describedby="scenario-empty-description">{scenarioLabels.empty}</Button>
        </div>
      </div>
      {readOnly ? <p className="text-sm text-zinc-700">Para trocar de cenário, use um navegador que consiga coordenar gravações entre abas.</p> : null}
    </>
  );
}
