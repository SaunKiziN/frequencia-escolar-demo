"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, CheckCircle2, ClipboardCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { schoolShiftLabels } from "@/lib/class-management";
import { normalizeClassSearch } from "@/lib/class-list-view";
import { guidedClassState, guidedSelection, type GuidedClass, type GuidedState, type GuidedStep } from "@/lib/guided-attendance";
import type { SchoolShift } from "@/lib/types";
import styles from "./guided-attendance.module.css";

function countLabel(count: number, singular: string, plural: string) {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function GuidedProgress({ step, onStep, disabled }: { step: GuidedStep; onStep: (step: GuidedStep) => void; disabled: boolean }) {
  return <nav aria-label="Etapas do Registro Guiado" className={styles.progress}>
    <ol>{["Data", "Turnos", "Turmas", "Preencher", "Revisar"].map((label, index) => <li key={label}>
      <button type="button" disabled={disabled || index + 1 > step} aria-current={index + 1 === step ? "step" : undefined}
        onClick={() => onStep((index + 1) as GuidedStep)}><span>{index + 1}</span>{label}</button>
    </li>)}</ol>
  </nav>;
}

type Props = {
  state: GuidedState;
  rows: GuidedClass[];
  change: (update: Partial<GuidedState>) => void;
  go: (step: GuidedStep, classId?: string) => void;
  search: string;
  onSearch: (text: string) => void;
  disabled: boolean;
  renderEntry: (row: GuidedClass["turma"]) => ReactNode;
  skip: () => void;
  next: () => void;
  review: ReactNode;
  confirm: () => void;
  canConfirm: boolean;
  saving: boolean;
  quick: () => void;
  restart: () => void;
  dateLabel: string;
  error: string | null;
  totalChanges: number;
};

export function GuidedAttendance({ state, rows, change, go, search, onSearch, disabled, renderEntry,
  skip, next, review, confirm, canConfirm, saving, quick, restart, dateLabel, error, totalChanges }: Props) {
  const shifts: SchoolShift[] = ["morning", "afternoon", "night", ...(rows.some(row => row.turma.turno === "full_time") ? ["full_time" as const] : [])];
  const eligibleRows = rows.filter(row => row.eligible);
  const shiftOptions = shifts.map(shift => ({ shift, count: eligibleRows.filter(row => row.turma.turno === shift).length }));
  const availableShifts = shiftOptions.filter(option => option.count > 0).map(option => option.shift);
  const selectedShifts = state.shifts.filter(shift => availableShifts.includes(shift));
  const eligible = eligibleRows.filter(row => selectedShifts.includes(row.turma.turno));
  const selection = guidedSelection(rows, state);
  const sequence = state.sequence.flatMap(id => { const row = rows.find(row => row.turma.id === id); return row ? [row] : []; });
  const current = sequence.find(row => row.turma.id === state.currentId) ?? sequence[0];
  const index = current ? sequence.indexOf(current) : -1;
  const visited = sequence.filter(row => state.visited.includes(row.turma.id)).length;
  const changed = sequence.filter(row => row.changed).length;
  const preserved = sequence.filter(row => state.visited.includes(row.turma.id) && !row.changed && !row.invalid).length;
  const outside = rows.filter(row => row.changed && !state.sequence.includes(row.turma.id)).length;
  const invalid = rows.filter(row => row.invalid);
  const setChosen = (ids: string[]) => change({ chosen: [...new Set(ids)] });
  const start = () => {
    const ids = selection.map(row => row.turma.id);
    if (!ids.length) return;
    onSearch("");
    change({ sequence: ids, currentId: ids.includes(state.currentId ?? "") ? state.currentId : ids[0], completed: false });
    go(4, ids.includes(state.currentId ?? "") ? state.currentId! : ids[0]);
  };

  if (state.step === 1) return null;
  if (state.completed) return <section className={styles.success} aria-labelledby="guided-step-title">
    <CheckCircle2 aria-hidden="true" size={32} />
    <h2 id="guided-step-title" className={styles.stepFocus} tabIndex={-1}>{state.savedCount ? "Frequência confirmada" : "Conferência concluída"}</h2>
    <p role="status">{state.savedCount ? `${countLabel(state.savedCount, "alteração salva", "alterações salvas")} neste navegador.` : "Nenhuma nova alteração foi necessária. Os registros existentes foram mantidos."}</p>
    <p>{dateLabel}</p>
    <div className={styles.actions}><Button type="button" onClick={restart}>Iniciar outra sequência</Button>
      <Button type="button" variant="secondary" onClick={quick}>Ir para Registro Rápido</Button>
      <Link href="/" className={styles.link}>Ver Visão Geral</Link></div>
  </section>;

  return <section className={styles.flow} aria-labelledby="guided-step-title">
    <div key={state.step} className={styles.title}><p>Etapa {state.step} de 5</p>
      <h2 id="guided-step-title" className={styles.stepFocus} tabIndex={-1}>{state.step === 2 ? "Quais turnos você vai registrar?" : state.step === 3 ? "Quais turmas deseja preencher?" : state.step === 4 ? "Preencher presença" : "Revisar e confirmar"}</h2>
      <p>{dateLabel}</p>
    </div>
    {error ? <p role="alert" className={styles.error}>{error}</p> : null}
    {state.step === 2 ? <>
      <fieldset className={styles.choices} disabled={disabled} aria-describedby="guided-shifts-hint">
        <legend>Turnos para esta sequência</legend>
        <p id="guided-shifts-hint">Marque um ou mais turnos. Você pode voltar e ajustar sem perder o que digitou.</p>
        {shiftOptions.map(({ shift, count }) => (
          <label key={shift} className={styles.choice}><input type="checkbox" disabled={count === 0} checked={selectedShifts.includes(shift)}
            onChange={event => change({ shifts: event.target.checked ? [...state.shifts, shift] : state.shifts.filter(value => value !== shift) })} />
            <span><strong>{schoolShiftLabels[shift]}</strong><small>{count ? countLabel(count, "turma elegível", "turmas elegíveis") : "Nenhuma turma elegível nesta data"}</small></span></label>
        ))}
      </fieldset>
      <div className={styles.tools}><Button type="button" variant="secondary" disabled={disabled || !availableShifts.length} onClick={() => change({ shifts: availableShifts })}>Selecionar todos os turnos disponíveis</Button>
        <p role="status">{countLabel(eligible.length, "turma elegível", "turmas elegíveis")} nos turnos selecionados.</p></div>
      {!availableShifts.length ? <p className={styles.empty}>Nenhuma turma está disponível para lançamento nesta data. Volte à etapa Data e escolha outro dia letivo.</p> : !selectedShifts.length ? <p className={styles.hint}>Selecione pelo menos um turno disponível para continuar.</p> : null}
      <div className={styles.actions}><Button type="button" variant="secondary" onClick={() => go(1)}><ArrowLeft size={16} aria-hidden="true" />Voltar à data</Button>
        <Button type="button" disabled={disabled || !eligible.length} onClick={() => go(3)}>Continuar para turmas<ArrowRight size={16} aria-hidden="true" /></Button></div>
    </> : null}

    {state.step === 3 ? <>
      <fieldset className={styles.choices} disabled={disabled} aria-describedby="guided-scope-hint">
        <legend>Escolha uma opção</legend><p id="guided-scope-hint">Os turnos escolhidos são {selectedShifts.map(shift => schoolShiftLabels[shift]).join(" e ") || "nenhum"}.</p>
        {([["all", "Todas as turmas dos turnos selecionados", "Preencha a sequência completa, incluindo correções."],
          ["missing", "Somente turmas sem lançamento", "Presença zero já é um lançamento e não entra nesta opção."],
          ["specific", "Escolher turmas específicas", "Localize e marque uma ou mais turmas."]] as const).map(([value, title, hint]) =>
          <label key={value} className={styles.choice}><input type="radio" name="guided-scope" checked={state.scope === value} onChange={() => change({ scope: value })} />
            <span><strong>{title}</strong><small>{hint}</small></span></label>)}
      </fieldset>
      {state.scope === "specific" ? <fieldset disabled={disabled} className={styles.specific}>
        <legend>Selecionar turmas</legend>
        <label className={styles.search}>Buscar turmas da sequência<input type="search" value={search} onChange={event => onSearch(event.target.value)} placeholder="Nome da turma" /></label>
        <div className={styles.tools}><Button type="button" variant="secondary" onClick={() => setChosen([...state.chosen, ...eligible.map(row => row.turma.id)])}>Selecionar todas as elegíveis</Button>
          <Button type="button" variant="ghost" onClick={() => setChosen([])} disabled={!state.chosen.length}>Limpar seleção de turmas</Button></div>
        {state.chosen.some(id => !eligible.some(row => row.turma.id === id)) ? <p className={styles.hint}>Há escolhas fora dos turnos atuais. Elas foram mantidas; só entram na sequência as turmas elegíveis dos turnos selecionados.</p> : null}
        <div className={styles.classChoices}>{selectedShifts.map(shift => {
          const matches = eligible.filter(row => row.turma.turno === shift && normalizeClassSearch(row.turma.nome).includes(normalizeClassSearch(search)));
          return <div key={shift}><h3>{schoolShiftLabels[shift]}</h3>{matches.length ? matches.map(({ turma, recorded }) =>
            <label className={styles.choice} key={turma.id}><input type="checkbox" checked={state.chosen.includes(turma.id)}
              onChange={event => setChosen(event.target.checked ? [...state.chosen, turma.id] : state.chosen.filter(id => id !== turma.id))} />
              <span><strong>{turma.nome}</strong><small>{recorded ? "Com lançamento existente" : "Sem lançamento"}</small></span></label>) : <p>Nenhuma turma corresponde à busca neste turno.</p>}</div>;
        })}</div>
      </fieldset> : null}
      <div className={styles.preview} role="status"><strong>{countLabel(selection.length, "turma escolhida", "turmas escolhidas")}</strong>
        <p>{selection.filter(row => row.recorded).length} com lançamento · {selection.filter(row => !row.recorded).length} sem lançamento</p>
        <p>{selectedShifts.map(shift => `${schoolShiftLabels[shift]}: ${selection.filter(row => row.turma.turno === shift).length}`).join(" · ")}</p></div>
      {!selection.length ? <p className={styles.empty}>{state.scope === "missing" ? "Todas as turmas elegíveis desses turnos já têm lançamento nesta data. Escolha outra opção ou data." : "Nenhuma turma elegível escolhida. Ajuste os turnos ou marque as turmas desejadas."}</p> : null}
      {rows.some(row => !row.eligible) ? <details className={styles.excluded}><summary>Turmas indisponíveis nesta data</summary><p>Turmas arquivadas não entram no registro. As turmas abaixo não estão disponíveis nesta data. Confira o calendário e a matrícula no Registro Rápido.</p>
        <ul>{rows.filter(row => !row.eligible).map(row => <li key={row.turma.id}>{row.turma.nome}</li>)}</ul></details> : <p className={styles.hint}>Somente turmas ativas com matrícula vigente entram na sequência.</p>}
      <div className={styles.actions}><Button type="button" variant="secondary" onClick={() => go(2)}><ArrowLeft size={16} aria-hidden="true" />Voltar aos turnos</Button>
        <Button type="button" disabled={disabled || !selection.length} onClick={start}>Começar preenchimento<ArrowRight size={16} aria-hidden="true" /></Button></div>
    </> : null}

    {state.step === 4 ? <>
      {current ? <>
        <div className={styles.workSummary}><p role="status">Turma {index + 1} de {sequence.length} · {schoolShiftLabels[current.turma.turno]}</p>
          <p>{visited} de {sequence.length} {sequence.length === 1 ? "turma percorrida" : "turmas percorridas"} · {countLabel(changed, "alteração preparada", "alterações preparadas")} · {countLabel(preserved, "preservada", "preservadas")}</p>
          <progress aria-label="Turmas percorridas, sem indicar gravação" value={visited} max={Math.max(sequence.length, 1)} />
          <p className={styles.hint}>Os valores ficam no rascunho até você revisar e confirmar.</p></div>
        <div className={styles.classState}><strong>{guidedClassState(current, state)}</strong>{current.recorded ? <span>Já registrada anteriormente</span> : null}</div>
        <div key={current.turma.id} className={styles.entry}>{renderEntry(current.turma)}</div>
        <div className={styles.entryActions}>
          <Button type="button" variant="secondary" disabled={disabled || index <= 0} onClick={() => go(4, sequence[index - 1].turma.id)}><ArrowLeft size={16} aria-hidden="true" />Anterior</Button>
          <Button type="button" variant="ghost" disabled={disabled} onClick={skip}>Pular turma</Button>
          <Button type="button" disabled={disabled || !current.eligible} onClick={next}>{index === sequence.length - 1 ? "Próxima: revisar" : "Próxima"}<ArrowRight size={16} aria-hidden="true" /></Button>
        </div>
        <details className={styles.locator}><summary>Localizar outra turma da sequência</summary>
          <label className={styles.search}>Buscar no conjunto<input type="search" value={search} onChange={event => onSearch(event.target.value)} placeholder="Nome da turma" /></label>
          <ul>{sequence.filter(row => normalizeClassSearch(row.turma.nome).includes(normalizeClassSearch(search))).map(row => <li key={row.turma.id}><button type="button" onClick={() => go(4, row.turma.id)} aria-current={row === current ? "true" : undefined}>
            <strong>{row.turma.nome}</strong><span>{schoolShiftLabels[row.turma.turno]} · {guidedClassState(row, state)}{row.recorded ? " · Já registrada" : ""}</span></button></li>)}</ul>
        </details>
      </> : <p className={styles.empty}>Nenhuma turma da sequência está disponível. Volte e escolha as turmas novamente. Os rascunhos foram mantidos.</p>}
      <div className={styles.tools}><Button type="button" variant="secondary" disabled={disabled} onClick={() => go(3)}>Ajustar seleção</Button>
        <Button id="review-all" type="button" variant="secondary" disabled={disabled} onClick={() => go(5)}><ClipboardCheck size={16} aria-hidden="true" />Revisar sequência ({totalChanges})</Button></div>
    </> : null}

    {state.step === 5 ? <>
      <div className={styles.preview}><strong>{selectedShifts.map(shift => schoolShiftLabels[shift]).join(" · ")}</strong>
        <p>{countLabel(sequence.length, "turma na sequência", "turmas na sequência")} · {countLabel(totalChanges, "alteração efetiva", "alterações efetivas")} no total</p>
        <p>{countLabel(sequence.filter(row => row.recorded && !row.changed && !row.invalid).length, "registro preservado", "registros preservados")} · {countLabel(sequence.filter(row => state.skipped.includes(row.turma.id)).length, "turma pulada", "turmas puladas")} · {countLabel(invalid.length, "validação pendente", "validações pendentes")}</p>
        {state.skipped.length ? <p>Puladas: {sequence.filter(row => state.skipped.includes(row.turma.id)).map(row => row.turma.nome).join(", ") || "nenhuma no conjunto atual"}.</p> : null}
        {outside ? <p className={styles.warning}>{countLabel(outside, "alteração fora da seleção atual também entra", "alterações fora da seleção atual também entram")} na revisão. Inclui rascunhos preparados no Registro Rápido ou em outra seleção.</p> : null}</div>
      {invalid.length ? <section className={styles.error} aria-label="Validações pendentes"><h3>Confira antes de confirmar</h3>{invalid.map(row => <Button key={row.turma.id} type="button" variant="secondary" onClick={() => go(4, row.turma.id)}>Corrigir: {row.turma.nome}</Button>)}</section> : null}
      {review}
      <div className={styles.actions}><Button type="button" variant="secondary" disabled={disabled} onClick={() => go(4)}>Voltar ao preenchimento</Button>
        <Button type="button" disabled={!canConfirm || !totalChanges} onClick={confirm}>{saving ? "Salvando…" : "Confirmar lançamentos"}</Button></div>
      {!totalChanges && !invalid.length ? <p className={styles.hint}>Nenhuma alteração efetiva para salvar. Você pode ajustar a seleção ou iniciar outra sequência.</p> : null}
      <Button type="button" variant="ghost" disabled={disabled} onClick={restart}>Iniciar outra sequência mantendo rascunhos</Button>
    </> : null}
  </section>;
}
