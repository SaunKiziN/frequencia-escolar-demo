import type { CSSProperties } from "react";
import { BarChart3, CalendarDays, ChevronDown } from "lucide-react";
import { calculateFrequency, formatDecimal, formatPercent } from "@/lib/attendance";
import { academicClass, gradeKey, gradeLabel, stageLabels } from "@/lib/academic-filters";
import { formatAnalysisDate, formatAnalysisRange } from "@/lib/analysis-period";
import type { AnalysisPoint, AttendanceAnalysisData } from "@/lib/attendance-analysis";
import type { WeeklyClassSummary } from "@/lib/types";
import styles from "./dashboard.module.css";

const ticks = [100, 75, 50, 25, 0];
const groupNames = { day: "dia", week: "semana", month: "mês" };

function pointValue(point: AnalysisPoint) {
  return point.frequency !== null ? formatPercent(point.frequency) : point.schoolDays ? "Sem lançamento" : "Sem aula";
}

function pointDate({ start, end }: AnalysisPoint) {
  return start === end ? formatAnalysisDate(start) : formatAnalysisRange(start, end);
}

export function AttendanceTimeline({ data, id = "dashboard-daily-title" }: {
  data: AttendanceAnalysisData;
  id?: string;
}) {
  const { daily, series, grouping } = data;
  const dayDetails = new Map(data.dayDetails.map((day) => [day.date, day]));
  const isDaily = grouping === "day";
  const observed = series.filter((point) => point.frequency !== null);
  const first = observed[0];
  const last = observed.at(-1);
  const delta = first && last && first !== last ? (last.frequency ?? 0) - (first.frequency ?? 0) : null;
  return (
    <figure className={styles.panel} aria-labelledby={id}>
      <figcaption className={styles.sectionHeading}>
        <div>
          <h2 id={id}>Frequência por {groupNames[grouping]}</h2>
          <p>Presenças sobre as matrículas dos lançamentos do período.</p>
        </div>
        <CalendarDays size={19} className={styles.sectionIcon} aria-hidden="true" />
      </figcaption>
      {delta !== null && first && last ? <p className={styles.timelineTrend}>
        <strong>{delta > 0 ? "+" : delta < 0 ? "−" : ""}{formatDecimal(Math.abs(delta))} p.p.</strong>
        <span>Do primeiro ao último ponto com lançamento · {formatPercent(first.frequency)} → {formatPercent(last.frequency)}</span>
      </p> : null}

      <div className={styles.dailyPlot} data-grouping={grouping}>
        <div className={styles.axis} aria-hidden="true">{ticks.map((tick) => <span key={tick}>{tick}%</span>)}</div>
        <div className={styles.gridLines} aria-hidden="true">{ticks.map((tick) => <span key={tick} />)}</div>
        <ul className={styles.days} role="list" style={{ "--days": series.length } as CSSProperties}>
          {series.map((point, index) => {
            const { label, schoolDays, frequency, present, enrolled } = point;
            return <li key={index} className={styles.day}
              title={`${pointDate(point)} · ${pointValue(point)}${frequency === null ? "" : ` · ${present}/${enrolled} presentes`}`}
              data-state={frequency === 0 ? "zero" : frequency !== null ? "recorded" : schoolDays ? "missing" : "closed"}>
              <div className={styles.dayTrack} aria-hidden="true">
                <span className={styles.dayBar} style={{ "--frequency": (frequency ?? 0) / 100 } as CSSProperties} />
              </div>
              <span className={styles.dayLabel} aria-hidden="true">{label}</span>
              <span className={styles.dayValue} aria-hidden="true">
                {frequency === null && schoolDays ? "Sem reg." : pointValue(point)}
              </span>
              {isDaily && dayDetails.get(point.start)?.calendarState === "extra" ? <span className={styles.extraDay}>+ Letivo extra</span> : null}
              <span className="sr-only">{pointDate(point)}, {frequency !== null
                ? `${formatPercent(frequency)}, ${present} presentes de ${enrolled} matrículas`
                : pointValue(point).toLocaleLowerCase("pt-BR")}
                {!isDaily ? `, ${point.recordedDays} de ${schoolDays} dias letivos com lançamento` : ""}
              </span>
            </li>;
          })}
        </ul>
      </div>

      <p className={styles.chartNote}>0% é presença zero registrada. Sem reg. indica {isDaily ? "dia letivo" : "grupo com dias letivos"} sem lançamento. Sem aula não entra no cálculo.</p>
      <details className={styles.method}>
        <summary>Consultar dados por dia <ChevronDown size={15} aria-hidden="true" /></summary>
        <table className={styles.dailyTable}>
          <caption className="sr-only">Frequência registrada por data</caption>
          <thead><tr><th scope="col">Data / calendário</th><th scope="col">Presenças / matrículas</th><th scope="col">Frequência / registros</th></tr></thead>
          <tbody>{daily.map((point) => <tr key={point.start}>
            <th scope="row">{formatAnalysisDate(point.start)}<br />{dayDetails.get(point.start)?.calendarState === "extra" ? "+ Letivo excepcional"
              : point.schoolDays ? "Dia letivo" : "Sem aula"}{dayDetails.get(point.start)?.reason ? <small className={styles.highlightPeriod}>{dayDetails.get(point.start)?.reason}</small> : null}</th>
            <td>{point.frequency !== null ? `${point.present} / ${point.enrolled}` : "—"}</td>
            <td>{pointValue(point)}{point.schoolDays ? <>
              <br />{dayDetails.get(point.start)?.recordedClasses ?? 0} de {data.classes.length} turmas filtradas com registro
              {dayDetails.get(point.start)?.zeroRecords ? <><br />{dayDetails.get(point.start)?.zeroRecords} com presença zero</> : null}
            </> : null}</td>
          </tr>)}</tbody>
        </table>
      </details>
      <p className={styles.chartNote}>Cobertura por dia não comprova todos os lançamentos esperados. O histórico de atividade das turmas não está disponível; a contagem de turmas filtradas é apenas referência.</p>
    </figure>
  );
}

export function AttendanceComparison({ summaries, id = "dashboard-comparison-title" }: { summaries: WeeklyClassSummary[]; id?: string }) {
  const grouped = summaries.length > 8;
  const stages = new Set(summaries.map(({ turma }) => academicClass(turma.id)?.stage).filter(Boolean));
  const byStage = stages.size > 1;
  const groups = new Map<string, { name: string; present: number; enrolled: number }>();
  if (grouped) for (const row of summaries) {
    const meta = academicClass(row.turma.id);
    const key = meta ? byStage ? meta.stage : gradeKey(meta.stage, meta.grade) : "outros";
    const name = meta ? byStage ? stageLabels[meta.stage] : gradeLabel(meta.stage, meta.grade) : "Turmas sem classificação";
    const group = groups.get(key) ?? { name, present: 0, enrolled: 0 };
    group.present += row.presentes;
    group.enrolled += row.matriculados;
    groups.set(key, group);
  }
  const rows = grouped ? [...groups].map(([id, group]) => ({ id, name: group.name, archived: false,
    frequency: calculateFrequency(group.present, group.enrolled) })) : summaries.map(({ turma, frequencia }) => ({
      id: turma.id, name: turma.nome, archived: !turma.ativa, frequency: frequencia,
    }));
  const ordered = rows.sort((left, right) => (right.frequency ?? -1) - (left.frequency ?? -1));

  return (
    <figure className={styles.panel} aria-labelledby={id}>
      <figcaption className={styles.sectionHeading}>
        <div>
          <h2 id={id}>{grouped ? byStage ? "Frequência por etapa" : "Frequência por ano ou série" : "Comparação entre turmas"}</h2>
          <p>{grouped ? `${summaries.length} turmas no recorte. Filtre até 8 para comparar individualmente.` : "Presenças sobre matrículas históricas no período; coberturas podem diferir."}</p>
        </div>
        <BarChart3 size={19} className={styles.sectionIcon} aria-hidden="true" />
      </figcaption>
      {ordered.length ? <ul className={styles.comparison} role="list">
        {ordered.map(({ id, name, archived, frequency }) => (
          <li key={id} className={styles.comparisonRow}>
            <div className={styles.comparisonLabel}>
              <span className={styles.className}>{name}</span>
              {archived ? <span className={styles.archiveLabel}>Arquivada</span> : null}
              <strong data-missing={frequency === null}>
                {frequency === null ? "Sem lançamento" : formatPercent(frequency)}
              </strong>
            </div>
            <div className={styles.comparisonTrack} aria-hidden="true">
              <span className={styles.comparisonBar} data-zero={frequency === 0}
                style={{ "--frequency": (frequency ?? 0) / 100 } as CSSProperties} />
            </div>
          </li>
        ))}
      </ul> : <p className={styles.chartEmpty}>Nenhuma turma para comparar neste período.</p>}
    </figure>
  );
}



