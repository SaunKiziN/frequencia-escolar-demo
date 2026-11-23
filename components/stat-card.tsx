import type { ReactNode } from "react";
import { Card, CardContent } from "@/components/ui/card";

interface StatCardProps {
  label: string;
  value: string | number;
  detail?: string;
  icon?: ReactNode;
}

export function StatCard({ label, value, detail, icon }: StatCardProps) {
  return (
    <Card>
      <CardContent className="flex min-h-36 flex-col justify-between gap-3 p-4 sm:p-5">
        <div className="grid justify-items-start gap-2">
          {icon ? <div className="grid size-9 place-items-center rounded-lg bg-blue-100 text-blue-800">{icon}</div> : null}
          <p className="text-sm font-semibold text-muted">{label}</p>
        </div>
        <div>
          <p className="text-3xl font-[740] tracking-tight text-foreground tabular-nums">{value}</p>
          {detail ? <p className="mt-1 text-xs leading-5 text-muted">{detail}</p> : null}
        </div>
      </CardContent>
    </Card>
  );
}
