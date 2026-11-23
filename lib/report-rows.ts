import type { WeeklyClassSummary } from "@/lib/types";

export type ReportOrder = "name" | "frequency-desc" | "frequency-asc" | "records";
const normalize = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");

export function selectReportRows(summaries: WeeklyClassSummary[], search: string, order: ReportOrder, requestedPage: number, pageSize = 10) {
  const query = normalize(search.trim());
  const rows = summaries.filter(({ turma }) => normalize(`${turma.nome} ${turma.ativa ? "ativa" : "arquivada"}`).includes(query));
  rows.sort((a, b) => {
    const byName = a.turma.nome.localeCompare(b.turma.nome, "pt-BR", { numeric: true });
    if (order === "name") return byName;
    if (order === "records") return b.registros - a.registros || byName;
    if (a.frequencia === null || b.frequencia === null) return Number(a.frequencia === null) - Number(b.frequencia === null) || byName;
    return (order === "frequency-asc" ? a.frequencia - b.frequencia : b.frequencia - a.frequencia) || byName;
  });
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const page = Math.min(Math.max(1, requestedPage), pages);
  return { rows: rows.slice((page - 1) * pageSize, page * pageSize), total: rows.length, page, pages };
}
