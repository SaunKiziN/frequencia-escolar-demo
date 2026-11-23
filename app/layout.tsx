import type { Metadata } from "next";
import { demoName } from "@/lib/demo-brand";
import "./globals.css";

export const metadata: Metadata = {
  title: demoName,
  description: "Demonstração de registro de presença, gestão de turmas e relatórios de frequência.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className="h-full">
      <body className="min-h-full antialiased">{children}</body>
    </html>
  );
}
