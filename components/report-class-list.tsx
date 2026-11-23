"use client";

import { useState } from "react";
import { FrequencyTable } from "@/components/frequency-table";
import { Button } from "@/components/ui/button";
import { selectReportRows, type ReportOrder } from "@/lib/report-rows";
import type { WeeklyClassSummary } from "@/lib/types";
import styles from "./reports.module.css";

export function ReportClassList({ summaries }: { summaries: WeeklyClassSummary[] }) {
  const [search, setSearch] = useState("");
  const [order, setOrder] = useState<ReportOrder>("name");
  const [requestedPage, setPage] = useState(1);
  const { rows, total, page, pages } = selectReportRows(summaries, search, order, requestedPage);
  return <>
    <div className={styles.tableControls}>
      <label>Buscar turma<input type="search" value={search} className={styles.dateField} placeholder="Nome da turma ou arquivada"
        onChange={(event) => { setSearch(event.target.value); setPage(1); }} /></label>
      <label>Ordenar turmas<select value={order} className={styles.dateField}
        onChange={(event) => { setOrder(event.target.value as ReportOrder); setPage(1); }}>
        <option value="name">Nome da turma</option><option value="frequency-desc">Maior frequência</option>
        <option value="frequency-asc">Menor frequência</option><option value="records">Mais lançamentos</option>
      </select></label>
    </div>
    <p className="mb-3 text-xs text-muted">Busca, ordem e páginas organizam esta lista. O CSV inclui todas as turmas do período e dos filtros acadêmicos.</p>
    {rows.length ? <FrequencyTable summaries={rows} /> : <p role="status" className="text-sm text-muted">Nenhuma turma encontrada. Ajuste a busca ou os filtros acadêmicos.</p>}
    <nav className={styles.pagination} aria-label="Páginas das turmas">
      <p className="text-sm text-muted" role="status">{total} {total === 1 ? "turma" : "turmas"} · Página {page} de {pages} · Até 10 por página</p>
      <div className="flex gap-2"><Button variant="secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>Anterior</Button>
        <Button variant="secondary" disabled={page === pages} onClick={() => setPage(page + 1)}>Próxima</Button></div>
    </nav>
  </>;
}
