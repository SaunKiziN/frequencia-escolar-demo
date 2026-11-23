import type { ReactNode } from "react";
import { BrandMark } from "@/components/brand-mark";
import { demoName } from "@/lib/demo-brand";

interface AuthPageProps {
  title: string;
  description: string;
  children: ReactNode;
}

export function AuthPage({ title, description, children }: AuthPageProps) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-50 px-4 py-8 text-zinc-950">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center gap-3">
          <BrandMark className="h-12 w-12" />
          <p className="min-w-0 text-lg font-bold">{demoName}</p>
        </div>

        <section className="rounded-lg border border-zinc-200 bg-white p-5 shadow-sm sm:p-6">
          <div>
            <h1 className="text-2xl font-bold text-zinc-950">{title}</h1>
            <p className="mt-2 text-sm leading-6 text-zinc-700">{description}</p>
          </div>
          <div className="mt-6">{children}</div>
        </section>
      </div>
    </main>
  );
}
