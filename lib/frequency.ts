export type FrequencyTone = "neutral" | "danger" | "warning" | "success";

// Classify the original percentage, before display rounding.
export function getFrequencyTone(value: number | null): FrequencyTone {
  if (value === null || !Number.isFinite(value)) return "neutral";
  if (value < 85) return "danger";
  if (value <= 90) return "warning";
  return "success";
}
