import { Suspense, type ReactNode } from "react";
import { DemoProvider } from "@/components/demo-provider";
import { ToastProvider } from "@/components/ui/toast";

export default function ProtectedLayout({ children }: { children: ReactNode }) {
  return <ToastProvider><Suspense fallback={<p role="status">Carregando demonstração…</p>}>
    <DemoProvider>{children}</DemoProvider>
  </Suspense></ToastProvider>;
}
