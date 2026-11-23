"use client";

import { Filter, X } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { emptyAcademicFilters, matchesAcademicFilters, type AcademicFilters } from "@/lib/academic-filters";
import { academicFilterChoices, academicFilterTags, removeAcademicFilter } from "@/lib/academic-filter-view";
import { normalizeClassSearch } from "@/lib/class-list-view";
import type { SchoolClass } from "@/lib/types";
import styles from "./reports.module.css";

export function AcademicFilterControls({ options, filters, onApply, pending }: {
  options: SchoolClass[];
  filters: AcademicFilters;
  onApply: (filters: AcademicFilters) => void;
  pending: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  const tags = academicFilterTags(filters, options);
  const count = Number(Boolean(filters.stage)) + Number(Boolean(filters.grade)) + Number(Boolean(filters.shift)) + Number(filters.classes.length > 0);
  const choices = academicFilterChoices(options, filters);
  const classes = options.filter((row) => matchesAcademicFilters(row, { ...filters, classes: [] }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR", { numeric: true }));
  const availableIds = new Set(classes.map((row) => row.id));
  const unavailableClasses = filters.classes.filter((id) => !availableIds.has(id));
  const visibleClasses = classes.filter((row) => normalizeClassSearch(row.nome).includes(normalizeClassSearch(search)));
  const unavailable = choices.unavailable || unavailableClasses.length > 0;
  const renderChoices = (rows: typeof choices.stages) => rows.map((row) => <option key={row.value} value={row.value}>{row.label}</option>);

  function remove(key: string) {
    onApply(removeAcademicFilter(filters, key));
    trigger.current?.focus({ preventScroll: true });
  }
  function classCheckbox(id: string, name: string, unavailable = false) {
    return <label key={id} className={styles.classChoice}>
      <input type="checkbox" className="size-4 shrink-0 accent-blue-700" checked={filters.classes.includes(id)}
        onChange={(event) => onApply({ ...filters, classes: event.target.checked ? [...filters.classes, id] : filters.classes.filter((value) => value !== id) })} />
      <span>{name}{unavailable ? <small>Não corresponde ao ano ou aos outros filtros. Desmarque para remover.</small> : null}</span>
    </label>;
  }
  return <section className={styles.academicPanel} aria-label="Filtros acadêmicos" aria-busy={pending}>
    <div className={styles.filterBar}>
      <Button ref={trigger} variant="secondary" className={styles.filterTrigger} onClick={() => setOpen(true)} aria-haspopup="dialog">
        <Filter size={17} aria-hidden="true" /> Filtrar dados ({count})
      </Button>
      <div className={styles.filterChips} aria-label="Filtros ativos">
        {tags.length ? <>
          {tags.slice(0, 2).map((tag, index) => <span key={tag.key} className={styles.filterChip} data-extra={index > 0}>
            <span title={tag.label}>{tag.label}</span>
            <button type="button" disabled={pending} aria-label={`Remover filtro: ${tag.label}`} onClick={() => remove(tag.key)}><X size={14} aria-hidden="true" /></button>
          </span>)}
          {tags.length > 1 ? <button type="button" onClick={() => setOpen(true)} className={styles.moreFilters} aria-label={`Ver todos os ${tags.length} valores selecionados`}>
            <span className={styles.moreMobile}>+{tags.length - 1}</span><span className={styles.moreDesktop}>{tags.length > 2 ? `+${tags.length - 2}` : "Ver filtros"}</span>
          </button> : null}
        </> : <p>Etapa, série, turno e turmas</p>}
      </div>
      <Button variant="ghost" disabled={pending || !count} onClick={() => onApply(emptyAcademicFilters)}>Limpar filtros</Button>
    </div>
    {pending ? <p className="sr-only" role="status">Atualizando resultados…</p> : null}
    {!pending && unavailable ? <p className={styles.unavailableFilter} role="status">Há filtros sem correspondência neste ano ou contexto. Eles foram mantidos. Abra Filtrar dados para ajustar ou remova os filtros.</p> : null}
    <Dialog open={open} onOpenChange={setOpen} title="Filtrar dados" description="As escolhas atualizam os resultados. Filtros incompatíveis são mantidos até você removê-los."
      footer={<><Button variant="secondary" disabled={pending || !count} onClick={() => onApply(emptyAcademicFilters)}>Limpar todos</Button>
        <Button onClick={() => setOpen(false)}>Ver resultados</Button></>}>
      <fieldset disabled={pending} className="grid min-w-0 gap-4">
        <legend className="sr-only">Filtros acadêmicos</legend>
        <label className={styles.controlLabel}>Etapa de ensino<select className={styles.dateField} value={filters.stage ?? ""}
          onChange={(event) => onApply({ ...filters, stage: (event.target.value || undefined) as AcademicFilters["stage"] })}>
          <option value="">Todas</option>{renderChoices(choices.stages)}</select></label>
        <label className={styles.controlLabel}>Ano ou série<select className={styles.dateField} value={filters.grade ?? ""}
          onChange={(event) => onApply({ ...filters, grade: event.target.value || undefined })}>
          <option value="">Todos</option>{renderChoices(choices.grades)}</select></label>
        <label className={styles.controlLabel}>Turno<select className={styles.dateField} value={filters.shift ?? ""}
          onChange={(event) => onApply({ ...filters, shift: (event.target.value || undefined) as AcademicFilters["shift"] })}>
          <option value="">Todos</option>{renderChoices(choices.shifts)}</select></label>
        <fieldset className="grid min-w-0 gap-2">
          <legend className="mb-2 text-sm font-semibold">Turmas · {filters.classes.length ? `${filters.classes.length} selecionadas` : `Todas as correspondentes (${classes.length})`}</legend>
          <label className={styles.controlLabel}>Buscar nas turmas do filtro<input type="search" value={search} className={styles.dateField} onChange={(event) => setSearch(event.target.value)} /></label>
          <div className={styles.classChoices}>
            {unavailableClasses.map((id) => classCheckbox(id, tags.find((tag) => tag.key === `class:${id}`)?.label ?? "Turma indisponível", true))}
            {visibleClasses.map((row) => classCheckbox(row.id, `${row.nome}${row.ativa ? "" : " · Arquivada"}`))}
            {!visibleClasses.length ? <p className="py-2 text-sm text-muted">Nenhuma turma corresponde à busca e aos filtros.</p> : null}
          </div>
        </fieldset>
      </fieldset>
      {!pending && unavailable ? <p className={styles.unavailableFilter}>A seleção não foi descartada. Remova ou ajuste os filtros sem correspondência.</p> : null}
    </Dialog>
  </section>;
}
