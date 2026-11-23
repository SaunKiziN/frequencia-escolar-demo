import type { WheelEvent } from "react";

export function normalizeClassName(value: string): string {
  return value
    .trim()
    .replace(/\s+/g, " ")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleUpperCase("pt-BR");
}

export function validatePositiveInteger(value: string, emptyMessage: string): string | null {
  const trimmed = value.trim();

  if (trimmed === "") {
    return emptyMessage;
  }

  if (!/^\d+$/.test(trimmed) || Number(trimmed) <= 0) {
    return "Informe um número inteiro maior que zero.";
  }

  return null;
}

export function blurNumberInputOnWheel(event: WheelEvent<HTMLInputElement>) {
  event.currentTarget.blur();
}
