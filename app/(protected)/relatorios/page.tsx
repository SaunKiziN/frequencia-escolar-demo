import { DemoReports } from "@/components/demo-reports";
import { Suspense } from "react";

export default function ReportsPage() {
  return <Suspense fallback={<p role="status">Carregando relatório…</p>}><DemoReports /></Suspense>;
}

