"use client";

import { useState, type FormEvent } from "react";
import { UserPlus } from "lucide-react";
import { DemoLoading, useDemo, useDemoQuery } from "@/components/demo-provider";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { getRoleLabel } from "@/lib/auth/types";
import type { DemoAccessOperations, DemoUser, MutationResult } from "@/lib/demo-operations";
import { focusVisibleRing } from "@/lib/interaction-styles";
import { filterUsersByAccess, isAppRole, type UserAccessFilter } from "@/lib/user-access";

const fieldClass = `mt-1 min-h-11 w-full min-w-0 rounded-lg border border-slate-400 bg-white px-3 py-2 text-sm hover:border-blue-500 ${focusVisibleRing}`;
const readUsers = (demo: DemoAccessOperations) => demo.listUsers();

export function DemoUsers() {
  const { role } = useDemo();
  if (role !== "admin") {
    return <PageHeader title="Acesso restrito" description="Selecione Administrador em Trocar papel para gerenciar perfis fictícios." />;
  }
  return <DemoUsersAdmin />;
}

type Editor = { kind: "create" } | { kind: "update"; user: DemoUser };

function DemoUsersAdmin() {
  const { commands, readOnly, refresh } = useDemo();
  const result = useDemoQuery(readUsers);
  const [filter, setFilter] = useState<UserAccessFilter>("active");
  const [editor, setEditor] = useState<Editor | null>(null);
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<MutationResult & { status: "error" } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const users = result?.status === "ok" ? result.users : [];
  const visible = filterUsersByAccess(users, filter);
  const editing = editor?.kind === "update" ? editor.user : null;
  const isLastAdmin = editing?.role === "admin" && editing.active &&
    users.filter((user) => user.role === "admin" && user.active).length === 1;

  function accessLabel(user: DemoUser) {
    return <Badge tone={user.active ? "success" : "neutral"}>
      {user.active ? "Ativo" : "Desativado"}
    </Badge>;
  }

  function manageButton(user: DemoUser, className?: string) {
    return <Button variant="secondary" className={className} disabled={readOnly || pending}
      onClick={() => changeEditor({ kind: "update", user })}
      aria-label={`Gerenciar acesso de ${user.fullName}`}>Gerenciar</Button>;
  }

  function changeEditor(next: Editor | null) {
    if (pending) return;
    setProblem(null);
    setEditor(next);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor || pending || readOnly || result?.status !== "ok") return;
    const data = new FormData(event.currentTarget);
    const role = data.get("role");
    if (!isAppRole(role)) return;
    setPending(true);
    setProblem(null);
    setNotice(null);
    const saved = editor.kind === "create"
      ? await commands.createUser({ identifier: String(data.get("identifier") ?? ""), role })
      : await commands.updateUser({
        userId: editor.user.id, role, active: data.get("active") === "true",
        expected: { role: editor.user.role, active: editor.user.active },
      });
    setPending(false);
    if (saved.status === "error") {
      setProblem(saved);
      refresh();
      return;
    }
    setEditor(null);
    setNotice(editor.kind === "create" ? "Perfil fictício criado neste navegador." : "Perfil fictício atualizado neste navegador.");
    refresh();
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Usuários" description="Gerencie perfis fictícios do cenário local. A lista não controla a opção Trocar papel." />
      <Card><CardContent className="flex flex-wrap items-end justify-between gap-3">
        <label className="block min-w-40 text-sm font-semibold text-muted">
          Filtrar por acesso
          <select value={filter} className={fieldClass} onChange={(event) => setFilter(event.target.value as UserAccessFilter)}>
            <option value="active">Ativos</option><option value="inactive">Desativados</option><option value="all">Todos</option>
          </select>
        </label>
        <Button disabled={readOnly || result?.status !== "ok"} onClick={() => changeEditor({ kind: "create" })}>
          <UserPlus className="h-4 w-4" aria-hidden="true" /> Criar perfil fictício
        </Button>
      </CardContent></Card>
      {notice ? <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900">{notice}</p> : null}
      {!result ? <DemoLoading>Carregando perfis fictícios…</DemoLoading> : (
        <Card><CardContent>
          {result.status === "error" ? (
            <>
              <p role="alert" className="text-sm text-red-700">{result.message}</p>
              <Button variant="secondary" className="mt-4" onClick={refresh}>Tentar novamente</Button>
            </>
          ) : visible.length === 0 ? (
            <p className="text-sm text-zinc-700">Nenhum perfil fictício corresponde ao filtro.</p>
          ) : (
            <>
              <ul aria-label="Perfis fictícios da demonstração" className="space-y-3 xl:hidden">
                {visible.map((user) => (
                  <li key={user.id} className="space-y-3 rounded-xl border border-border bg-background p-3">
                    <h2 className="font-semibold text-zinc-950">{user.fullName}</h2>
                    <p className="text-sm text-zinc-700 [overflow-wrap:anywhere]">{user.email}</p>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <Badge tone="info">{getRoleLabel(user.role)}</Badge>
                      {accessLabel(user)}
                    </div>
                    {manageButton(user, "min-h-11 w-full")}
                  </li>
                ))}
              </ul>
              <div className="hidden xl:block">
              <table className="w-full table-fixed text-left text-sm">
                <caption className="sr-only">Perfis fictícios da demonstração</caption>
                <thead className="border-b border-border bg-slate-50 text-muted">
                  <tr>{["Nome", "E-mail de exemplo", "Papel", "Acesso", "Ações"].map((label) => <th scope="col" className="px-3 py-3" key={label}>{label}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {visible.map((user) => (
                    <tr key={user.id}>
                      <th scope="row" className="px-3 py-4 font-semibold [overflow-wrap:anywhere]">{user.fullName}</th>
                      <td className="px-3 py-4 text-zinc-700 [overflow-wrap:anywhere]">{user.email}</td>
                      <td className="px-3 py-4"><Badge tone="info">{getRoleLabel(user.role)}</Badge></td>
                      <td className="px-3 py-4">{accessLabel(user)}</td>
                      <td className="px-3 py-4">{manageButton(user)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </>
          )}
        </CardContent></Card>
      )}
      <Dialog open={editor !== null} onOpenChange={(open) => { if (!open) changeEditor(null); }}
        title={editing ? "Gerenciar perfil fictício" : "Criar perfil fictício"}
        description={editing ? `${editing.fullName} · ${editing.email}` :
          "Escolha um identificador numérico. A demonstração gera o nome e o e-mail de exemplo sem enviar convites."}>
        {editor ? (
          <form onSubmit={submit} className="space-y-4">
            <fieldset disabled={pending} className="space-y-4">
              {!editing ? <label className="block text-sm font-semibold">
                Identificador fictício (1 a 999999)
                <input data-autofocus name="identifier" required inputMode="numeric" maxLength={6}
                  pattern="[1-9][0-9]{0,5}" placeholder="Ex.: 42" autoComplete="off" className={fieldClass} />
              </label> : null}
              <label className="block text-sm font-semibold">
                Papel
                <select name="role" defaultValue={editing?.role ?? "gestao"} disabled={isLastAdmin} className={fieldClass}>
                  <option value="gestao">Gestão</option><option value="admin">Administrador</option>
                </select>
              </label>
              {editing ? <label className="block text-sm font-semibold">
                Acesso
                <select name="active" defaultValue={String(editing.active)} disabled={isLastAdmin} className={fieldClass}>
                  <option value="true">Ativo</option><option value="false">Desativado</option>
                </select>
              </label> : null}
              {isLastAdmin ? <p className="text-sm text-zinc-700">Mantenha pelo menos um administrador ativo no cenário.</p> : null}
              {problem ? <p role="alert" className="text-sm text-red-700">{problem.message}{problem.code === "stale-administration" ? " Feche o formulário e abra o perfil novamente." : ""}</p> : null}
              <Button type="submit" disabled={isLastAdmin || readOnly || result?.status !== "ok" || problem?.code === "stale-administration"}>
                {pending ? "Salvando…" : editing ? "Salvar acesso" : "Criar perfil"}
              </Button>
            </fieldset>
          </form>
        ) : null}
      </Dialog>
    </div>
  );
}
