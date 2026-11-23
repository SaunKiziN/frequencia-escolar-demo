export function Progress({ value }: { value: number }) {
  const normalized = Math.max(0, Math.min(100, value));

  return (
    <div className="relative h-2 w-full overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
      <div className="h-full origin-left rounded-full bg-[var(--analytics-cyan)] transition-transform duration-200"
        style={{ transform: `scaleX(${normalized / 100})` }} />
      {normalized === 0 ? <span className="absolute inset-y-0 left-0 w-1 rounded-full bg-[var(--analytics-cyan)]" /> : null}
    </div>
  );
}

