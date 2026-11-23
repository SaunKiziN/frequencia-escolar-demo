"use client";

import { createContext, Fragment, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { AuthPage } from "@/components/auth/auth-page";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { getRoleLabel, toAppShellUser, type AppRole, type AuthProfile } from "@/lib/auth/types";
import { createBrowserDemo, demoStorageKey, type DemoStorageError } from "@/lib/demo-local-storage";
import type { DemoScenario } from "@/lib/demo-seed";

type BrowserDemo = ReturnType<typeof createBrowserDemo>;
type DemoContextValue = {
  demo: BrowserDemo;
  commands: ReturnType<BrowserDemo["commandsFor"]>;
  role: AppRole;
  revision: number;
  readOnly: boolean;
  refresh: () => void;
  openRestore: (scenario: DemoScenario) => void;
};

const DemoContext = createContext<DemoContextValue | null>(null);
const roles: AppRole[] = ["admin", "gestao"];
const roleDescriptions: Record<AppRole, string> = {
  admin: "Registra presença e gerencia turmas, matrículas, calendário e perfis fictícios.",
  gestao: "Registra presença e consulta turmas, calendário e relatórios.",
};
const writeRequirements = "Para gravar, use um navegador com armazenamento local e Web Locks em HTTPS ou localhost.";

function browserCanCoordinateWrites() {
  try {
    return typeof navigator.locks?.request === "function";
  } catch {
    return false;
  }
}

type Initialization =
  | { status: "loading" }
  | { status: "error"; demo: BrowserDemo; problem: DemoStorageError }
  | { status: "ready"; demo: BrowserDemo; readOnly: boolean };

export function DemoLoading({ children = "Carregando cenário demonstrativo…" }: { children?: ReactNode }) {
  return <p role="status" className="rounded-md border border-zinc-200 bg-white p-5 text-sm">{children}</p>;
}

export const scenarioLabels = {
  historical: "Restaurar demonstração completa",
  empty: "Iniciar cenário sem lançamentos",
} satisfies Record<DemoScenario, string>;

function RestoreDialog({ action, close, busy, problem, confirm, scenario }: {
  action: ReturnType<BrowserDemo["prepareRestore"]> | null;
  close: () => void;
  busy: boolean;
  problem: string | null;
  confirm: () => void;
  scenario: DemoScenario;
}) {
  const empty = scenario === "empty";
  return (
    <Dialog open={action !== null} onOpenChange={(open) => { if (!open && !busy) close(); }}
      title={scenarioLabels[scenario]}
      description={empty
        ? "Todos os lançamentos de frequência locais serão descartados. Turmas, matrículas, calendário e perfis voltarão à configuração fictícia de referência."
        : "Os lançamentos e as alterações locais em turmas, matrículas, calendário e perfis serão substituídos pelos dados fictícios da demonstração completa."}
      footer={<>
        <Button data-autofocus variant="secondary" onClick={close} disabled={busy}>Cancelar</Button>
        <Button onClick={confirm} disabled={busy || Boolean(problem)}>{busy ? "Substituindo cenário…" : empty ? "Confirmar cenário sem lançamentos" : "Confirmar restauração"}</Button>
      </>}
    >
      {problem ? <p role="alert" className="text-sm text-red-700">{problem}</p> :
        <p className="text-sm text-zinc-700">Os rascunhos das abas abertas serão descartados. Outros dados do navegador e o papel escolhido nesta aba serão mantidos.</p>}
    </Dialog>
  );
}

export function useDemo() {
  const context = useContext(DemoContext);
  if (!context) throw new Error("O cenário demonstrativo precisa ser inicializado antes da consulta.");
  return context;
}

export function useDemoQueryState<T extends { status: string }>(query: (demo: BrowserDemo) => Promise<T>) {
  const { demo, revision } = useDemo();
  const [response, setResponse] = useState<{
    query: typeof query;
    revision: number;
    result: T | { status: "error"; message: string };
  } | null>(null);

  useEffect(() => {
    let current = true;
    void query(demo).then(
      (result) => { if (current) setResponse({ query, revision, result }); },
      () => {
        if (current) setResponse({
          query, revision, result: { status: "error", message: "Não foi possível consultar o cenário local." },
        });
      },
    );
    return () => { current = false; };
  }, [demo, query, revision]);

  return {
    result: response?.query === query ? response.result : null,
    previous: response?.result ?? null,
    pending: response?.query !== query || response?.revision !== revision,
  };
}

export function useDemoQuery<T extends { status: string }>(query: (demo: BrowserDemo) => Promise<T>) {
  return useDemoQueryState(query).result;
}

function RoleOptions({ choose, busy, error }: {
  choose: (role: AppRole) => void;
  busy: boolean;
  error: string | null;
}) {
  return (
    <div className="space-y-3">
      <ul className="grid gap-3 sm:grid-cols-2">
        {roles.map((role) => (
          <li key={role} className="flex min-w-0 flex-col justify-between gap-3 rounded-md border border-zinc-200 bg-zinc-50 p-3">
            <p id={`demo-role-${role}`} className="text-sm leading-5 text-zinc-700">{roleDescriptions[role]}</p>
            <Button aria-describedby={`demo-role-${role}`} className="min-h-11 w-full"
              variant="secondary" disabled={busy} onClick={() => choose(role)}>
              {getRoleLabel(role)}
            </Button>
          </li>
        ))}
      </ul>
      {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}
    </div>
  );
}

export function DemoProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const replacing = useRef(false);
  const analytics = pathname === "/" || pathname === "/relatorios";
  const [initial, setInitial] = useState<Initialization>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [profile, setProfile] = useState<AuthProfile | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [restoreAction, setRestoreAction] = useState<ReturnType<BrowserDemo["prepareRestore"]> | null>(null);
  const [scenarioChoice, setScenarioChoice] = useState<DemoScenario>("historical");
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [restored, setRestored] = useState<string | null>(null);
  const [scenario, setScenario] = useState<{ generation: string | null; replacedElsewhere: boolean }>({
    generation: null, replacedElsewhere: false,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((current) => current + 1), []);

  useEffect(() => {
    const demo = createBrowserDemo();
    let current = true;
    void demo.initialize().then((result) => {
      if (!current) return;
      setScenario({ generation: demo.getGeneration(), replacedElsewhere: false });
      setInitial(result.status === "success"
        ? { status: "ready", demo, readOnly: !browserCanCoordinateWrites() }
        : { status: "error", demo, problem: result });
    });
    function onStorage(event: StorageEvent) {
      if (event.key !== demoStorageKey && event.key !== null) return;
      const latest = demo.getGeneration();
      setScenario((previous) => latest === previous.generation ? previous : {
        generation: latest,
        replacedElsewhere: Boolean(previous.generation && latest),
      });
      setRestored(null);
      setInitial((value) => value.status === "error" && latest
        ? { status: "ready", demo, readOnly: !browserCanCoordinateWrites() }
        : value);
      refresh();
    }
    window.addEventListener("storage", onStorage);
    return () => {
      current = false;
      window.removeEventListener("storage", onStorage);
    };
  }, [attempt, refresh]);

  function retry() {
    setInitial({ status: "loading" });
    setError(null);
    setAttempt((current) => current + 1);
  }

  function openRestore(choice: DemoScenario) {
    if (initial.status === "loading" || busy) return;
    setScenarioChoice(choice);
    setRestoreError(null);
    setRestored(null);
    setRestoreAction(() => initial.demo.prepareRestore(scenario.generation ?? undefined, choice));
  }

  function closeRestore() {
    setRestoreAction(null);
    setRestoreError(null);
  }

  async function restore() {
    if (initial.status === "loading" || !restoreAction || replacing.current || busy || restoreError) return;
    replacing.current = true;
    setBusy(true);
    const result = await restoreAction().finally(() => {
      replacing.current = false;
      setBusy(false);
    });
    if (result.status === "error") {
      setRestoreError(result.message);
      return;
    }
    closeRestore();
    setRestored(result.message);
    setScenario({ generation: initial.demo.getGeneration(), replacedElsewhere: false });
    if (initial.status === "error") {
      setInitial({ status: "ready", demo: initial.demo, readOnly: !browserCanCoordinateWrites() });
    }
    refresh();
    if (pathname !== "/") router.replace("/");
  }

  async function choose(role: AppRole) {
    if (initial.status !== "ready" || busy) return;
    setBusy(true);
    setError(null);
    const result = await initial.demo.selectRole(role);
    const selected = result.status === "success" ? await initial.demo.getCurrentProfile() : null;
    setBusy(false);
    if (!selected) {
      setError(result.status === "error" ? result.message : "Não foi possível selecionar o papel.");
      return;
    }
    setProfile(selected);
    setPickerOpen(false);
    refresh();
  }

  const restoreDialog = <RestoreDialog action={restoreAction} busy={busy} problem={restoreError}
    close={closeRestore} confirm={restore} scenario={scenarioChoice} />;
  const scenarioMessage = restored ?? (scenario.replacedElsewhere
    ? "Outra aba substituiu o cenário. Os rascunhos anteriores foram descartados." : null);
  const restoreStatus = scenarioMessage
    ? <p role="status" className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900">{scenarioMessage}</p> : null;

  if (initial.status === "loading") {
    return (
      <AuthPage title="Abrir demonstração" description="Preparando os dados fictícios no navegador.">
        <DemoLoading />
      </AuthPage>
    );
  }
  if (initial.status === "error") {
    const canRestore = initial.problem.code === "corrupt-document" || initial.problem.code === "unsupported-version";
    return (
      <AuthPage title="Cenário indisponível" description="Confira o armazenamento do navegador para abrir a demonstração.">
        <div className="space-y-4">
          <p role="alert" className="text-sm text-red-700">{error ?? initial.problem.message}</p>
          {initial.problem.code === "lock-unavailable" || initial.problem.code === "storage-unavailable"
            ? <p className="text-sm leading-6 text-zinc-700">{writeRequirements} Sem esses recursos, não é possível iniciar um novo cenário.</p> : null}
          <div className="flex flex-wrap gap-3">
            <Button onClick={retry} disabled={busy}>Tentar novamente</Button>
            {canRestore ? <Button variant="secondary" onClick={() => openRestore("historical")}>{scenarioLabels.historical}</Button> : null}
          </div>
        </div>
        {restoreDialog}
      </AuthPage>
    );
  }
  if (!profile) {
    return (
      <AuthPage
        title="Escolha um papel"
        description="Modo demonstração com dados fictícios. Escolha um papel para explorar sem conta ou senha."
      >
        <div className="space-y-4">
          <div className="space-y-1 text-sm leading-6 text-zinc-700">
            <p className="font-semibold text-zinc-950">Semana de referência: 2 a 6 de março de 2026</p>
            <p>As alterações ficam neste perfil do navegador e podem ser apagadas ao limpar os dados do site.</p>
          </div>
          {initial.readOnly ? <p role="status" className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">
            Somente consulta. {writeRequirements}
          </p> : null}
          {restoreStatus}
          <RoleOptions choose={choose} busy={busy} error={error} />
        </div>
      </AuthPage>
    );
  }

  return (
    <DemoContext.Provider value={{
      demo: initial.demo,
      commands: initial.demo.commandsFor(scenario.generation),
      role: profile.role,
      revision,
      readOnly: initial.readOnly,
      refresh,
      openRestore,
    }}>
      <AppShell user={toAppShellUser(profile)} onSwitchProfile={() => { setError(null); setPickerOpen(true); }}>
        {initial.readOnly ? (
          <p role="status" className="mb-5 rounded-md bg-amber-50 px-4 py-3 text-sm text-amber-900">
            Somente consulta: não é possível gravar ou restaurar neste navegador. {writeRequirements}
          </p>
        ) : null}
        {restoreStatus}
        <Fragment key={`${analytics ? "analise" : scenario.generation ?? "indisponível"}/${profile.role}`}>{children}</Fragment>
        {restoreDialog}
        <Dialog
          open={pickerOpen}
          onOpenChange={setPickerOpen}
          title="Trocar papel demonstrativo"
          description="Os papéis são simulados. O cenário permanece no navegador."
        >
          <RoleOptions choose={choose} busy={busy} error={error} />
        </Dialog>
      </AppShell>
    </DemoContext.Provider>
  );
}
