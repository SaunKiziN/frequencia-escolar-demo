"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRef, useState, type KeyboardEvent } from "react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { civilStamp, shiftCivilDate } from "@/lib/analysis-period";
import type { CivilDate } from "@/lib/types";
import styles from "./register-attendance.module.css";

const monthLabel = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
const dateLabel = new Intl.DateTimeFormat("pt-BR", { dateStyle: "full", timeZone: "UTC" });
const weekdays = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const months = new Intl.DateTimeFormat("pt-BR", { month: "long", timeZone: "UTC" });

function sunday(date: CivilDate) {
  return shiftCivilDate(date, -new Date(civilStamp(date)).getUTCDay());
}

function shiftMonth(date: CivilDate, amount: number) {
  const target = new Date(civilStamp(date.slice(0, 7) + "-01"));
  target.setUTCMonth(target.getUTCMonth() + amount);
  const month = target.toISOString().slice(0, 7);
  target.setUTCMonth(target.getUTCMonth() + 1, 0);
  return month + "-" + String(Math.min(Number(date.slice(8)), target.getUTCDate())).padStart(2, "0");
}

export function AttendanceCalendar({ selected, year, years = year ? [year] : [], mode = "day",
  title = "Selecionar data do lançamento", onSelect, onClose }: {
  selected: CivilDate;
  year?: number;
  years?: number[];
  mode?: "day" | "month";
  title?: string;
  onSelect: (date: CivilDate) => void;
  onClose: () => void;
}) {
  const [cursor, setCursor] = useState(selected);
  const buttons = useRef(new Map<CivilDate, HTMLButtonElement>());
  const month = cursor.slice(0, 7);
  const cursorYear = Number(cursor.slice(0, 4));
  const start = sunday(month + "-01");
  const isInYear = (date: CivilDate) => years.includes(Number(date.slice(0, 4)));

  function moveFocus(event: KeyboardEvent<HTMLButtonElement>, date: CivilDate) {
    let target: CivilDate;
    switch (event.key) {
      case "ArrowLeft": target = shiftCivilDate(date, -1); break;
      case "ArrowRight": target = shiftCivilDate(date, 1); break;
      case "ArrowUp": target = shiftCivilDate(date, -7); break;
      case "ArrowDown": target = shiftCivilDate(date, 7); break;
      case "Home": target = sunday(date); break;
      case "End": target = shiftCivilDate(sunday(date), 6); break;
      case "PageUp": target = shiftMonth(date, event.shiftKey ? -12 : -1); break;
      case "PageDown": target = shiftMonth(date, event.shiftKey ? 12 : 1); break;
      default: return;
    }
    event.preventDefault();
    if (!isInYear(target)) return;
    setCursor(target);
    requestAnimationFrame(() => buttons.current.get(target)?.focus());
  }

  return (
    <Dialog open title={title} description={mode === "month" ? "Escolha um mês para aplicar o período."
      : "Use as setas para navegar e Enter ou Espaço para escolher um dia."}
      onOpenChange={(open) => { if (!open) onClose(); }}>
      {years.length > 1 ? <label className={styles.calendarYear}>Ano letivo
        <select value={cursorYear} onChange={(event) =>
          setCursor(shiftMonth(cursor, (Number(event.target.value) - cursorYear) * 12))}>
          {years.map((value) => <option key={value} value={value}>{value}</option>)}
        </select>
      </label> : null}
      {mode === "month" ? <div className={styles.calendarMonths} role="group" aria-label="Meses do ano">
        {Array.from({ length: 12 }, (_, index) => {
          const date = `${cursorYear}-${String(index + 1).padStart(2, "0")}-01`;
          return <Button key={date} variant="secondary" data-autofocus={date.slice(0, 7) === month ? "" : undefined}
            aria-current={date.slice(0, 7) === selected.slice(0, 7) ? "date" : undefined}
            onClick={() => onSelect(date)}>{months.format(civilStamp(date))}</Button>;
        })}
      </div> : <>
      <div className={styles.calendarMonth}>
        <Button variant="secondary" aria-label="Mês anterior" disabled={!isInYear(shiftMonth(cursor, -1))}
          onClick={() => setCursor(shiftMonth(cursor, -1))}><ChevronLeft size={16} aria-hidden="true" /></Button>
        <p role="status">{monthLabel.format(civilStamp(month + "-01"))}</p>
        <Button variant="secondary" aria-label="Próximo mês" disabled={!isInYear(shiftMonth(cursor, 1))}
          onClick={() => setCursor(shiftMonth(cursor, 1))}><ChevronRight size={16} aria-hidden="true" /></Button>
      </div>
      <div className={styles.calendarGrid} role="group" aria-label="Dias do mês">
        {weekdays.map((day) => <span key={day} aria-hidden="true">{day}</span>)}
        {Array.from({ length: 42 }, (_, index) => {
          const date = shiftCivilDate(start, index);
          return date.startsWith(month) ? <button key={date} type="button"
            ref={(button) => { if (button) buttons.current.set(date, button); else buttons.current.delete(date); }}
            aria-label={dateLabel.format(civilStamp(date))} aria-current={date === selected ? "date" : undefined}
            tabIndex={date === cursor ? 0 : -1} data-autofocus={date === cursor ? "" : undefined}
            onFocus={() => setCursor(date)} onKeyDown={(event) => moveFocus(event, date)}
            onClick={() => onSelect(date)}>{Number(date.slice(8))}</button> : <span key={date} aria-hidden="true" />;
        })}
      </div>
      </>}
    </Dialog>
  );
}
