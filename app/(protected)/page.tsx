import { DemoDashboard } from "@/components/demo-dashboard";
import { Suspense } from "react";

export default function DashboardPage() {
  return <Suspense fallback={<p role="status">Carregando painel…</p>}><DemoDashboard /></Suspense>;
}

