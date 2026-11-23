import { formatDecimal, formatPercent } from "@/lib/attendance";
import type { WeeklyClassSummary } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";

const metrics = [
  { key: "enrollment", label: "Média de matriculados no período", read: (item: WeeklyClassSummary) => formatDecimal(item.mediaMatriculados) },
  { key: "present", label: "Média de presentes", read: (item: WeeklyClassSummary) => formatDecimal(item.mediaPresentes) },
  { key: "records", label: "Registros considerados", read: (item: WeeklyClassSummary) => item.registros },
] as const;

function ClassName({ turma }: Pick<WeeklyClassSummary, "turma">) {
  return <div className="flex min-w-0 flex-wrap items-center gap-2">
    <span className="min-w-0 font-semibold text-foreground [overflow-wrap:anywhere]">{turma.nome}</span>
    {!turma.ativa ? <Badge>Arquivada</Badge> : null}
  </div>;
}

function Frequency({ value }: { value: number | null }) {
  return <div className="flex items-center gap-2">
    {value !== null ? <Progress value={value} /> : null}
    <Badge tone={value === null ? "neutral" : "info"} className="shrink-0 whitespace-nowrap tabular-nums">
      {formatPercent(value)}
    </Badge>
  </div>;
}

export function FrequencyTable({ summaries, compact = false }: {
  summaries: WeeklyClassSummary[];
  compact?: boolean;
}) {
  return (
    <>
      <ul className="divide-y divide-slate-200 xl:hidden" aria-label="Resultados de frequência por turma">
        {summaries.map((item) => (
          <li key={item.turma.id} className={cn("space-y-3 first:pt-0 last:pb-0", compact ? "py-3" : "py-4")}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <ClassName turma={item.turma} />
              <Badge tone={item.frequencia === null ? "neutral" : "info"} className="tabular-nums">
                <span className="sr-only">Frequência: </span>{formatPercent(item.frequencia)}
              </Badge>
            </div>
            {item.frequencia !== null ? <Progress value={item.frequencia} /> : null}
            <dl className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
              {metrics.map(({ key, label, read }) => <div key={key}>
                <dt className="font-medium text-muted">{label}</dt>
                <dd className="mt-1 font-semibold text-foreground tabular-nums">{read(item)}</dd>
              </div>)}
            </dl>
          </li>
        ))}
      </ul>

      <table className="hidden w-full table-fixed border-collapse text-left text-sm xl:table">
        <caption className="sr-only">Resultados de frequência por turma</caption>
        <colgroup><col className="w-[25%]" /><col /><col /><col className="w-[23%]" /><col /></colgroup>
        <thead className="border-b border-slate-200 bg-slate-50 text-xs text-muted">
          <tr>
            <th scope="col" className="rounded-l-lg px-3 py-3 font-semibold">Turma</th>
            <th scope="col" className="px-3 py-3 text-right font-semibold">{metrics[0].label}</th>
            <th scope="col" className="px-3 py-3 text-right font-semibold">{metrics[1].label}</th>
            <th scope="col" className="px-3 py-3 font-semibold">Frequência</th>
            <th scope="col" className="rounded-r-lg px-3 py-3 text-right font-semibold">{metrics[2].label}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {summaries.map((item) => (
            <tr key={item.turma.id} className="transition-colors hover:bg-slate-50">
              <th scope="row" className="px-3 py-3"><ClassName turma={item.turma} /></th>
              <td className="px-3 py-3 text-right text-muted tabular-nums">{metrics[0].read(item)}</td>
              <td className="px-3 py-3 text-right text-muted tabular-nums">{metrics[1].read(item)}</td>
              <td className="px-3 py-3"><Frequency value={item.frequencia} /></td>
              <td className="px-3 py-3 text-right font-semibold tabular-nums">{metrics[2].read(item)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

