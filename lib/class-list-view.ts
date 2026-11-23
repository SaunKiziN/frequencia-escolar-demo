import type { SchoolClass } from "@/lib/types";

// Presentation only: callers retain drafts and operations on the complete dataset.
export const classPageSize = 6;
export const normalizeClassSearch = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").trim();
export function filterClassList<T extends Pick<SchoolClass, "nome" | "turno">>(rows: T[], search: string, shift: string) {
  const query = normalizeClassSearch(search);
  return rows.filter((row) => (!shift || row.turno === shift) && normalizeClassSearch(row.nome).includes(query));
}
export function classListPage<T>(rows: T[], requested: number) {
  const pages = Math.max(1, Math.ceil(rows.length / classPageSize));
  const page = Math.max(1, Math.min(requested, pages));
  return { page, pages, rows: rows.slice((page - 1) * classPageSize, page * classPageSize) };
}
