import { LoaderCircle } from "lucide-react";

export default function Loading() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-50 px-4 text-zinc-950">
      <div role="status" aria-live="polite" className="flex items-center gap-3 rounded-md border border-zinc-200 bg-white p-6 text-sm font-semibold">
        <LoaderCircle className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" />
        Carregando página…
      </div>
    </main>
  );
}
