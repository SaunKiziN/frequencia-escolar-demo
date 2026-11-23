import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { createRequire, registerHooks } from "node:module";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import ts from "typescript";

const root = fileURLToPath(new URL("../", import.meta.url));
const aliases = registerHooks({
  resolve(specifier, context, nextResolve) {
    return nextResolve(specifier.startsWith("@/lib/")
      ? new URL(`../${specifier.slice(2)}.ts`, import.meta.url).href
      : specifier, context);
  },
});
const { createBrowserDemo, demoStorageKey } = await import("../lib/demo-local-storage.ts");
const roleTypes = await import("../lib/auth/types.ts");
const reportNavigation = await import("../lib/report-navigation.ts");
const csv = await import("../lib/csv.ts");
const attendance = await import("../lib/attendance.ts");
const { getDailyFrequency } = await import("../lib/dashboard-series.ts");
const academicFilters = await import("../lib/academic-filters.ts");
const analysisPeriod = await import("../lib/analysis-period.ts");
const schoolCalendar = await import("../lib/school-calendar.ts");
const { cn } = await import("../lib/utils.ts");
const { synchronizeAttendanceEditor } = await import("../lib/attendance-editor.ts");
const { createDemoSeed, demoReferenceDate } = await import("../lib/demo-seed.ts");
const { createDemoDocument } = await import("../lib/demo-document.ts");
aliases.deregister();

function load(relative, overrides = {}, globals = {}) {
  const filename = path.join(root, relative);
  const { outputText } = ts.transpileModule(readFileSync(filename, "utf8"), {
    fileName: filename,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  });
  const loaded = { exports: {} };
  const require = createRequire(filename);
  vm.runInNewContext(outputText, {
    exports: loaded.exports,
    require: (name) => Object.hasOwn(overrides, name) ? overrides[name] : require(name),
    ...globals,
  }, { filename });
  return loaded.exports;
}

const nodes = (node) => Array.isArray(node) ? node.flatMap(nodes)
  : node?.props ? [node, ...nodes(node.props.children)] : [];
const text = (node) => Array.isArray(node) ? node.map(text).join("")
  : node?.props ? text(node.props.children) : node ?? "";

test("análise pendente conserva período e filtros do snapshot nos links até a nova consulta terminar", async () => {
  const applied = { kind: "week", anchor: "2026-03-06" };
  const previous = { result: { status: "ok", data: {} }, period: applied, filterKey: "etapa=medio", options: [], years: [2026] };
  let read;
  const destinations = [];
  const params = new URLSearchParams("periodo=month&mes=2026-04-01&etapa=fundamental");
  const { useAttendanceAnalysis } = load("components/use-attendance-analysis.ts", {
    react: { useCallback: (fn) => fn },
    "next/navigation": { useSearchParams: () => params },
    "@/components/demo-provider": { useDemoQueryState: (fn) => { read = fn; return { result: null, previous, pending: true }; } },
    "@/lib/analysis-period": analysisPeriod,
    "@/lib/academic-filters": academicFilters,
    "@/lib/demo-seed": { demoReferenceDate },
  }, { URLSearchParams, window: { history: { pushState: (_, __, href) => destinations.push(href) } } });
  const view = useAttendanceAnalysis("/");
  assert.equal(view.pending, true);
  assert.equal(view.applied, applied);
  assert.equal(view.filterKey, "etapa=medio");
  assert.equal(analysisPeriod.analysisHref("/relatorios", view.applied, view.filterKey), "/relatorios?semana=2026-03-06&etapa=medio");
  view.apply({ kind: "month", anchor: "2026-05-01" });
  assert.equal(destinations[0], "/?periodo=month&mes=2026-05-01&etapa=fundamental");
  let request;
  const next = await read({ getAttendanceAnalysisView: async (period, filters) => { request = { period, filters }; return { result: { status: "ok" } }; } });
  assert.equal(request.period.anchor, "2026-04-01");
  assert.equal(request.filters.stage, "fundamental");
  assert.equal(next.filterKey, "etapa=fundamental");
});

function browserDemo({ blocked = false, fresh = false } = {}) {
  const documents = new Map();
  if (!fresh) documents.set(demoStorageKey, JSON.stringify(createDemoDocument(createDemoSeed())));
  let pending = Promise.resolve();
  return () => createBrowserDemo({
    getStorage: () => ({
      getItem(key) {
        if (blocked) throw new Error("Storage blocked");
        return documents.get(key) ?? null;
      },
      setItem: (key, value) => documents.set(key, value),
    }),
    getLocks: () => ({
      request(_, run) {
        const result = pending.then(run);
        pending = result.then(() => undefined, () => undefined);
        return result;
      },
    }),
  });
}

function classesScreen(demo, result, refresh = () => {}) {
  const { DemoClasses } = load("components/demo-classes.tsx", {
    "@/components/demo-provider": { useDemo: () => ({ commands: demo, refresh }), useDemoQuery: () => result, DemoLoading: "loading" },
    "@/components/classes-view": { ClassesView: "classes" },
    "@/lib/demo-seed": { demoReferenceDate },
  });
  return DemoClasses();
}

function registerScreen(demo, date, result, refresh = () => {}) {
  const { DemoRegister } = load("components/demo-register.tsx", {
    react: { useCallback: (fn) => fn },
    "next/navigation": { useSearchParams: () => new URLSearchParams() },
    "@/components/demo-provider": { useDemo: () => ({ commands: demo, refresh }), useDemoQueryState: () => ({ result }) },
    "@/lib/school-calendar": schoolCalendar,
    "@/components/register-attendance-view": { RegisterAttendanceView: "register" },
    "@/lib/demo-seed": { demoReferenceDate },
  });
  return DemoRegister({ date });
}

function providerFixture(options) {
  const slots = [];
  const effects = [];
  const listeners = new Map();
  const destinations = [];
  let position = 0;
  let adapterCreations = 0;
  const createDemo = browserDemo(options);
  const same = (a, b) => a?.length === b.length && b.every((value, i) => Object.is(value, a[i]));
  const react = {
    Fragment: "scenario",
    createContext: () => ({ Provider: "demo-context" }),
    useState(initial) {
      const index = position++;
      if (!(index in slots)) slots[index] = initial;
      return [slots[index], (next) => { slots[index] = typeof next === "function" ? next(slots[index]) : next; }];
    },
    useRef(initial) { return react.useState({ current: initial })[0]; },
    useCallback(fn, deps) {
      const index = position++;
      if (!same(slots[index]?.deps, deps)) slots[index] = { fn, deps };
      return slots[index].fn;
    },
    useEffect(fn, deps) {
      const index = position++;
      if (same(slots[index]?.deps, deps)) return;
      effects.push(() => {
        slots[index]?.cleanup?.();
        slots[index] = { deps, cleanup: fn() };
      });
    },
  };
  const { DemoProvider } = load("components/demo-provider.tsx", {
    react,
    "next/navigation": { usePathname: () => options?.pathname ?? "/", useRouter: () => ({ replace: (href) => destinations.push(href) }) },
    "@/lib/auth/types": roleTypes,
    "@/lib/demo-local-storage": {
      demoStorageKey,
      createBrowserDemo() { adapterCreations++; return createDemo(); },
    },
    "@/components/app-shell": { AppShell: "shell" },
    "@/components/auth/auth-page": { AuthPage: "entry" },
    "@/components/ui/button": { Button: "button" },
    "@/components/ui/dialog": { Dialog: "dialog" },
  }, {
    window: { addEventListener: (name, listener) => listeners.set(name, listener), removeEventListener: (name) => listeners.delete(name) },
    navigator: { locks: { request() {} } },
  });
  return {
    render() { position = 0; return DemoProvider({ children: "Conteúdo local" }); },
    async hydrate() {
      effects.splice(0).forEach((run) => run());
      await new Promise((resolve) => setImmediate(resolve));
    },
    adapterCreations: () => adapterCreations,
    onStorage: (key) => listeners.get("storage")({ key }),
    destinations,
  };
}

function chooseRole(tree, label) {
  const options = nodes(tree).find(({ type }) => type?.name === "RoleOptions");
  const button = nodes(options.type(options.props)).find((node) => node.type === "button" && node.props.children === label);
  return button.props.onClick();
}

test("a renderização inicial não abre armazenamento, e a entrada oferece apenas papéis fictícios", async () => {
  const fixture = providerFixture();
  const server = fixture.render();
  assert.equal(fixture.adapterCreations(), 0);
  assert.equal(server.props.title, "Abrir demonstração");
  await fixture.hydrate();
  const entry = fixture.render();
  assert.equal(entry.props.title, "Escolha um papel");
  assert.match(entry.props.description, /dados fictícios/);
  assert.match(text(entry), /2 a 6 de março de 2026/);
  assert.match(text(entry), /neste perfil do navegador/);
  const roles = nodes(entry).find(({ type }) => type?.name === "RoleOptions");
  const options = roles.type(roles.props);
  for (const button of nodes(options).filter(({ type }) => type === "button")) {
    assert.ok(nodes(options).some(({ props }) => props.id === button.props["aria-describedby"]));
  }
  assert.ok(nodes(entry).every(({ type }) => type !== "input" && type !== "form"));
  await chooseRole(entry, "Gestão");
  const main = fixture.render();
  assert.equal(main.type, "demo-context");
  assert.equal(main.props.children.props.user.role, "gestao");
});

test("troca de papel preserva o adaptador e eventos storage invalidam somente a consulta local", async () => {
  const fixture = providerFixture();
  fixture.render();
  await fixture.hydrate();
  await chooseRole(fixture.render(), "Gestão");
  const initial = fixture.render();
  initial.props.children.props.onSwitchProfile();
  const picker = nodes(fixture.render()).find(({ type }) => type === "dialog");
  assert.equal(picker.props.open, true);
  await chooseRole(picker, "Administrador");
  const switched = fixture.render();
  assert.equal(switched.props.children.props.user.role, "admin");
  assert.equal(switched.props.value.demo, initial.props.value.demo);
  const revision = switched.props.value.revision;
  fixture.onStorage("outra-chave");
  assert.equal(fixture.render().props.value.revision, revision);
  fixture.onStorage(demoStorageKey);
  assert.equal(fixture.render().props.value.revision, revision + 1);
});

test("entrada mostra falha de armazenamento e oferece nova tentativa sem pedir credenciais", async () => {
  const fixture = providerFixture({ blocked: true });
  fixture.render();
  await fixture.hydrate();
  const tree = fixture.render();
  assert.equal(tree.props.title, "Cenário indisponível");
  assert.match(text(nodes(tree).find(({ props }) => props.role === "alert")), /armazenamento local está indisponível/);
  assert.ok(nodes(tree).some(({ type, props }) => type === "button" && props.children === "Tentar novamente"));
  assert.ok(nodes(tree).every(({ type }) => type !== "input"));
});

test("ajuda explica os papéis, armazenamento e restauração sem links de suporte ou login", () => {
  const help = load("app/(protected)/ajuda/page.tsx", {
    "@/components/demo-restore-button": { DemoRestoreButton: "restore-button" },
    "@/components/page-header": { PageHeader: "header" },
    "@/components/ui/card": { Card: "section", CardContent: "div" },
    "@/lib/interaction-styles": { focusVisibleRing: "" },
    "./help.module.css": { default: { topic: "" } },
  }).default();
  assert.equal(nodes(help).find(({ type }) => type === "header").props.title, "Central de Ajuda");
  assert.match(text(help), /Administrador.*Gestão/);
  assert.match(text(help), /Exportar CSV/);
  assert.match(text(help), /Os dados da demonstração são fictícios/);
  assert.match(text(help), /perfis, dispositivos e visitantes têm cenários separados/);
  assert.ok(nodes(help).some(({ type }) => type === "restore-button"));
  assert.ok(nodes(help).every(({ props }) => !props.href && !props.action));
});

test("as duas trocas de cenário exigem confirmação, permitem cancelar e só anunciam após gravar", async () => {
  const fixture = providerFixture({ fresh: true, pathname: "/ajuda" });
  fixture.render();
  await fixture.hydrate();
  await chooseRole(fixture.render(), "Administrador");
  const entry = fixture.render();
  const { demo, openRestore } = entry.props.value;
  const oldGeneration = demo.getGeneration();
  await entry.props.value.commands.createUser({ identifier: "8", role: "gestao" });
  openRestore("historical");
  function restoreDialog(tree) {
    const wrapper = nodes(tree).find(({ type }) => type?.name === "RestoreDialog");
    return wrapper.type(wrapper.props);
  }
  let dialog = restoreDialog(fixture.render());
  assert.equal(dialog.props.open, true);
  assert.match(dialog.props.description, /alterações locais.*serão substituídos/);
  assert.equal(demo.getGeneration(), oldGeneration);
  assert.deepEqual(fixture.destinations, []);
  const cancel = nodes(dialog.props.footer).find(({ props }) => props.children === "Cancelar");
  assert.equal(cancel.props["data-autofocus"], true);
  cancel.props.onClick();
  assert.equal(restoreDialog(fixture.render()).props.open, false);
  assert.equal((await demo.listUsers()).users.length, 4);
  openRestore("historical");
  dialog = restoreDialog(fixture.render());
  await nodes(dialog.props.footer).find(({ props }) => props.children === "Confirmar restauração").props.onClick();
  const restored = fixture.render();
  assert.equal(restoreDialog(restored).props.open, false);
  assert.notEqual(demo.getGeneration(), oldGeneration);
  assert.match(text(restored), /Demonstração completa restaurada neste navegador/);
  assert.equal((await demo.listUsers()).users.length, 3);
  const restoredGeneration = demo.getGeneration();
  restored.props.value.openRestore("empty");
  dialog = restoreDialog(fixture.render());
  assert.match(dialog.props.description, /Todos os lançamentos de frequência locais serão descartados/);
  assert.equal(demo.getGeneration(), restoredGeneration);
  nodes(dialog.props.footer).find(({ props }) => props.children === "Cancelar").props.onClick();
  assert.equal(demo.getGeneration(), restoredGeneration);
  fixture.render().props.value.openRestore("empty");
  dialog = restoreDialog(fixture.render());
  await nodes(dialog.props.footer).find(({ props }) => props.children === "Confirmar cenário sem lançamentos").props.onClick();
  assert.notEqual(demo.getGeneration(), restoredGeneration);
  assert.match(text(fixture.render()), /Cenário sem lançamentos iniciado/);
  assert.deepEqual(fixture.destinations, ["/", "/"]);
});

test("calendário apresenta domingo na primeira coluna sem selecionar ao trocar o mês", () => {
  let cursor = "2026-03-06";
  const selected = [];
  const { AttendanceCalendar } = load("components/attendance-calendar.tsx", {
    react: { useState: () => [cursor, (value) => { cursor = value; }], useRef: () => ({ current: new Map() }) },
    "@/components/ui/dialog": { Dialog: "dialog" },
    "@/components/ui/button": { Button: "button" },
    "@/lib/analysis-period": analysisPeriod,
    "./register-attendance.module.css": { __esModule: true, default: {} },
  });
  const render = () => nodes(AttendanceCalendar({ selected: "2026-03-06", year: 2026,
    onSelect: (date) => selected.push(date), onClose() {} }));
  const grid = render().find(({ props }) => props["aria-label"] === "Dias do mês");
  assert.deepEqual(Array.from(grid.props.children[0], text), ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"]);
  assert.match(grid.props.children[1][0].props["aria-label"], /domingo, 1 de março/);
  render().find(({ props }) => props["aria-label"] === "Mês anterior").props.onClick();
  assert.deepEqual(selected, []);
  render().find(({ props }) => props["aria-label"] === "sexta-feira, 6 de fevereiro de 2026").props.onClick();
  assert.deepEqual(selected, ["2026-02-06"]);
});

test("as telas locais carregam turmas e recalculam o painel após um lote persistido com zero", async () => {
  const open = browserDemo();
  let demo = open();
  await demo.selectProfile("gestao-demo");
  const dashboard = (adapter) => adapter.getAttendanceAnalysis({ kind: "week", anchor: demoReferenceDate });
  const initial = await dashboard(demo);
  assert.equal(initial.status, "ok");
  assert.equal(initial.data.summary.registros, 2);
  const initialDays = initial.data.daily;
  assert.equal(initialDays[0].present, 44);
  assert.equal(initialDays[0].enrolled, 48);
  assert.equal(initialDays[1].frequency, null);

  const classes = classesScreen(demo, await demo.getClasses()).props.result.data.classes;
  assert.ok(classes.some(({ nome, ativa }) => nome === "Demo Aurora" && ativa));
  assert.ok(classes.some(({ nome, ativa }) => nome === "Demo Cais" && !ativa));

  const date = "2026-03-03";
  const read = await demo.getRegister(date);
  const refresh = () => {};
  const editor = registerScreen(demo, date, read, refresh);
  assert.equal(editor.props.result.status, "ok");
  assert.equal(editor.props.onRefresh, refresh);
  const save = editor.props.commands.saveAttendance;
  const row = { turmaId: "aurora", expectedId: null, expectedRevision: null, presentes: 0 };
  assert.equal((await save({ date, entries: [{ ...row, presentes: 31 }] })).status, "error");
  assert.equal((await save({ date, entries: [row] })).status, "success");
  const conflict = await save({ date, entries: [{ ...row, presentes: 20 }] });
  assert.equal(conflict.status, "conflict");
  assert.equal(conflict.conflicts[0].presentes, 0);
  assert.equal(conflict.conflicts[0].revision, 1);
  const updated = await dashboard(demo);
  assert.equal(updated.data.summary.registros, initial.data.summary.registros + 1);
  assert.ok(updated.data.summary.frequencia < initial.data.summary.frequencia);
  assert.equal(updated.data.daily[1].frequency, 0);
  demo = open();
  await demo.selectProfile("admin-demo");
  assert.equal((await demo.getAttendanceRecord("aurora", date)).record.presentes, 0);
  assert.equal((await dashboard(demo)).data.summary.frequencia, updated.data.summary.frequencia);
});

test("a série diária pondera as matrículas históricas e inclui reposição e presença zero", async () => {
  const demo = browserDemo()();
  await demo.selectRole("admin");
  const saturday = "2026-03-07";
  assert.equal((await demo.saveCalendarException({ date: saturday, type: "extra_school_day", reason: "Reposição" })).status, "success");
  assert.equal((await demo.saveAttendance({
    date: saturday,
    entries: [{ turmaId: "brisa", expectedId: null, expectedRevision: null, presentes: 0 }],
  })).status, "success");
  const monday = "2026-03-02";
  assert.equal((await demo.setClassEnrollment({ classId: "aurora", enrollment: 35, effectiveFrom: monday })).status, "success");

  const { data } = await demo.getDashboard(monday);
  const active = await demo.getRegister(monday);
  const archived = await demo.getAttendanceRecord("cais", monday);
  const series = getDailyFrequency(data.schoolDays, [...active.data.records, archived.record]);

  assert.equal(series[0].frequency, (44 / 48) * 100);
  assert.equal(series[1].frequency, null);
  assert.equal(series[2].letivo, false);
  assert.equal(series[2].frequency, null);
  assert.equal(series.at(-1).data, saturday);
  assert.equal(series.at(-1).frequency, 0);
  assert.equal(series.at(-1).enrolled, 24);
});

test("gestão de turmas persiste cadastro e vigência sem alterar os denominadores anteriores", async () => {
  const open = browserDemo();
  const admin = open();
  await admin.selectProfile("admin-demo");
  const view = classesScreen(admin, await admin.getClasses());
  const classes = view.props.commands;
  assert.equal(view.props.result.data.canManageClasses, true);
  assert.equal((await classes.createClass({ name: "Demo Ipê", shift: "morning", enrollment: 22 })).status, "success");
  assert.equal((await classes.createClass({ name: " demo  ipe ", shift: "afternoon", enrollment: 30 })).status, "error");
  assert.equal((await classes.renameClass({ classId: "aurora", name: "Demo Sol", expectedName: "Demo Aurora" })).status, "success");
  assert.equal((await classes.setClassEnrollment({
    classId: "aurora", effectiveFrom: "2026-03-02", enrollment: 35, expectedCount: null,
  })).status, "success");

  const reopened = open();
  await reopened.selectProfile("gestao-demo");
  const current = await reopened.getClasses();
  assert.equal(current.data.canManageClasses, false);
  const created = current.data.classes.find(({ nome }) => nome === "Demo Ipê");
  assert.equal(created.quantidadeAtualMatriculados, 22);
  assert.ok(current.data.enrollmentHistory.some(({ classId, effectiveFrom, count }) =>
    classId === created.id && effectiveFrom === demoReferenceDate && count === 22));
  assert.deepEqual(current.data.enrollmentHistory.filter(({ classId }) => classId === "aurora").map(({ count }) => count), [35, 30]);
  assert.equal((await reopened.getAttendanceRecord("aurora", "2026-03-02")).record.matriculadosNaData, 30);
  assert.equal((await reopened.getRegister("2026-03-06")).data.classes.find(({ id }) => id === "aurora").matriculadosNaData, 35);
  const summary = await reopened.getDashboard("2026-03-02");
  assert.equal(summary.data.summary.matriculados, 48);
  assert.ok(summary.data.classes.some(({ nome }) => nome === "Demo Sol"));
  assert.equal((await reopened.setClassStatus({ classId: "aurora", active: false })).status, "error");
});

test("abas administrativas rejeitam uma vigência desatualizada e o arquivamento preserva o histórico", async () => {
  const open = browserDemo();
  const a = open();
  const b = open();
  await Promise.all([a.selectProfile("admin-demo"), b.selectProfile("admin-demo")]);
  const input = { classId: "aurora", effectiveFrom: "2026-03-02", expectedCount: null };
  const outcomes = await Promise.all([
    a.setClassEnrollment({ ...input, enrollment: 33 }),
    b.setClassEnrollment({ ...input, enrollment: 35 }),
  ]);
  assert.equal(outcomes[0].status, "success");
  assert.equal(outcomes[1].code, "stale-administration");
  assert.equal((await b.getClasses()).data.enrollmentHistory.find(({ classId, effectiveFrom }) =>
    classId === "aurora" && effectiveFrom === input.effectiveFrom).count, 33);
  assert.equal((await a.setClassStatus({ classId: "aurora", active: false, expectedActive: true })).status, "success");
  assert.equal((await b.setClassStatus({ classId: "aurora", active: false, expectedActive: true })).code, "stale-administration");
  assert.ok(!(await b.getRegister("2026-03-06")).data.classes.some(({ id }) => id === "aurora"));
  const entries = [{ turmaId: "aurora", expectedId: null, expectedRevision: null, presentes: 0 }];
  assert.equal((await b.saveAttendance({ date: "2026-03-06", entries })).status, "error");
  assert.equal((await b.getDashboard("2026-03-02")).data.summary.registros, 2);
  assert.equal((await b.setClassStatus({ classId: "aurora", active: true, expectedActive: false })).status, "success");
  assert.equal((await a.saveAttendance({ date: "2026-03-06", entries })).status, "success");
});

test("comandos do calendário na tela persistem a reposição e protegem lançamentos e papéis", async () => {
  const open = browserDemo();
  const admin = open();
  const gestao = open();
  await admin.selectProfile("admin-demo");
  await gestao.selectProfile("gestao-demo");
  const date = "2026-03-07";
  const getScreen = async (demo) => registerScreen(demo, date, await demo.getRegister(date)).props;
  const input = { date, type: "extra_school_day", reason: "Reposição", expected: null };
  assert.equal((await getScreen(gestao)).result.data.canManageCalendar, false);
  assert.equal((await (await getScreen(gestao)).commands.saveCalendarException(input)).status, "error");
  const commands = (await getScreen(admin)).commands;
  assert.equal((await commands.saveCalendarException(input)).status, "success");
  assert.equal((await commands.saveCalendarException({ ...input, reason: "Outra reposição" })).code, "stale-administration");
  const exception = (await getScreen(gestao)).result.data.calendarExceptions.find(({ data }) => data === date);
  assert.equal(exception.motivo, "Reposição");
  assert.equal((await commands.saveCalendarException({
    ...input, reason: "Reposição Demo", expected: { id: exception.id, reason: exception.motivo },
  })).status, "success");
  assert.equal((await commands.deactivateCalendarException({ exceptionId: exception.id, expectedReason: "Reposição" })).code, "stale-administration");
  assert.equal((await (await getScreen(gestao)).commands.saveAttendance({
    date, entries: [{ turmaId: "brisa", presentes: 0, expectedId: null, expectedRevision: null }],
  })).status, "success");
  const blocked = await commands.deactivateCalendarException({ exceptionId: exception.id, expectedReason: "Reposição Demo" });
  assert.equal(blocked.status, "error");
  assert.match(blocked.message, /lançamentos/);
  const dashboard = (await admin.getDashboard("2026-03-02")).data;
  assert.equal(dashboard.summary.fim, date);
  assert.equal(dashboard.summary.registros, 3);

  const weekday = "2026-03-05";
  assert.equal((await commands.saveCalendarException({ date: weekday, type: "no_school", reason: "Recesso", expected: null })).status, "success");
  assert.equal((await gestao.saveAttendance({
    date: weekday, entries: [{ turmaId: "brisa", presentes: 0, expectedId: null, expectedRevision: null }],
  })).status, "error");
  const reopened = open();
  await reopened.selectProfile("gestao-demo");
  assert.equal((await reopened.getRegister(weekday)).data.calendarExceptions.find(({ data }) => data === weekday).tipo, "no_school");
});

test("arquivamento em outra aba preserva a revisão do rascunho e limpa campos sem edição", () => {
  const date = "2026-03-02";
  const record = { id: "presenca-a", turmaId: "a", data: date, presentes: 20, revision: 2, matriculadosNaData: 25 };
  const clean = { ...record, id: "presenca-b", turmaId: "b" };
  const editor = { records: [record, clean], values: { a: "18", b: "20" }, forced: [] };
  const archived = synchronizeAttendanceEditor(editor, [], [], date);
  assert.deepEqual(archived.values, { a: "18" });
  assert.deepEqual(archived.records, [record]);
  const updated = { ...record, presentes: 19, revision: 3 };
  const reopened = synchronizeAttendanceEditor(archived, [updated, clean], ["a", "b"], date);
  assert.equal(reopened.values.a, "18");
  assert.equal(reopened.records.find(({ turmaId }) => turmaId === "a").revision, 2);
  assert.equal(reopened.values.b, "20");
});

test("a rota de relatórios conserva a data da URL, inclusive na virada do ano", async () => {
  const render = (semana) => analysisPeriod.resolveAnalysisPeriod({ semana }, demoReferenceDate).anchor;
  assert.equal(await render(undefined), demoReferenceDate);
  assert.equal(await render("2026-02-31"), demoReferenceDate);
  assert.equal(await render(["2025-12-30", "2026-01-01"]), "2025-12-30");

  const demo = browserDemo()();
  await demo.selectProfile("gestao-demo");
  const oldYear = (await demo.getAttendanceAnalysis({ kind: "week", anchor: await render("2025-12-30") })).data;
  const currentYear = (await demo.getAttendanceAnalysis({ kind: "week", anchor: await render("2026-01-01") })).data;
  assert.equal(oldYear.academicYear.ano, 2025);
  assert.equal(currentYear.academicYear.ano, 2026);
  assert.equal(oldYear.summary.inicio, currentYear.summary.inicio);
  assert.equal(oldYear.summary.registros, 1);
  assert.equal(currentYear.summary.registros, 0);
});

test("consulta local reflete a outra aba e o CSV preserva zeros, calendário e denominadores", async () => {
  const open = browserDemo();
  const admin = open();
  const gestao = open();
  await admin.selectProfile("admin-demo");
  await gestao.selectProfile("gestao-demo");
  const selectedDate = "2026-03-06";
  const period = { kind: "week", anchor: selectedDate };
  const query = (demo) => demo.getAttendanceAnalysis(period);
  const initial = (await query(gestao)).data.summary;
  assert.equal(initial.registros, 2);
  assert.equal(initial.matriculados, 48);
  assert.ok(initial.porTurma.some(({ turma, registros }) => turma.id === "cais" && !turma.ativa && registros === 1));

  assert.equal((await admin.setClassEnrollment({
    classId: "aurora", effectiveFrom: "2026-03-02", enrollment: 35,
  })).status, "success");
  assert.deepEqual(
    (await query(gestao)).data.summary.porTurma.map(({ mediaMatriculados, frequencia }) => [mediaMatriculados, frequencia]),
    initial.porTurma.map(({ mediaMatriculados, frequencia }) => [mediaMatriculados, frequencia]),
  );
  const entries = [{ turmaId: "brisa", presentes: 0, expectedId: null, expectedRevision: null }];
  assert.equal((await gestao.saveAttendance({ date: "2026-03-04", entries })).status, "error");
  assert.equal((await admin.saveCalendarException({
    date: "2026-03-07", type: "extra_school_day", reason: "Reposição fictícia",
  })).status, "success");
  assert.equal((await admin.saveAttendance({ date: "2026-03-07", entries })).status, "success");

  const { summary, daily, calendarExceptions } = (await query(gestao)).data;
  assert.equal(summary.fim, "2026-03-07");
  assert.equal(summary.matriculados, 72);
  assert.equal(summary.presentes, 44);
  assert.equal(summary.registros, 3);
  assert.equal(summary.frequencia, 44 / 72 * 100);
  assert.ok(calendarExceptions.some(({ tipo }) => tipo === "no_school"));
  assert.ok(calendarExceptions.some(({ tipo }) => tipo === "extra_school_day"));
  assert.equal(daily.find(({ start }) => start === "2026-03-02").enrolled, 48);
  assert.equal(daily.find(({ start }) => start === "2026-03-07").frequency, 0);
  assert.equal(daily.find(({ start }) => start === "2026-03-04").frequency, null);

  const file = csv.buildWeeklyCsv(summary);
  assert.ok(file.includes("Período;02/03/2026 a 07/03/2026"));
  assert.ok(file.includes("Dados;Cenário demonstrativo"));
  assert.ok(file.includes("Frequência geral;61,1%"));
  assert.ok(file.includes("Total de matrículas nos lançamentos;72"));
  assert.ok(file.includes("Demo Aurora;30,0;28,0;93,3%;1;28;30;Ativa"));
  assert.ok(file.includes("Demo Brisa;24,0;0,0;0,0%;1;0;24;Ativa"));
  assert.ok(file.includes("Demo Cais;18,0;16,0;88,9%;1;16;18;Arquivada"));

  const empty = (await gestao.getReport("2026-03-13")).data.summary;
  assert.equal(empty.registros, 0);
  assert.equal(empty.frequencia, null);
  const emptyFile = csv.buildWeeklyCsv(empty);
  assert.ok(emptyFile.includes("Demo Brisa;Sem dados;Sem dados;Sem dados;0;;;Ativa"));
  assert.ok(!emptyFile.includes("Demo Cais"));

  const reopened = open();
  await reopened.selectProfile("gestao-demo");
  assert.equal(csv.buildWeeklyCsv((await query(reopened)).data.summary), file);
});

test("relatório navega pela data selecionada e exporta um Blob com BOM da semana exibida", async () => {
  const demo = browserDemo()();
  await demo.selectProfile("gestao-demo");
  const period = { kind: "week", anchor: "2025-12-30" };
  const result = await demo.getAttendanceAnalysis(period);
  const destinations = [];
  const link = { click() { this.clicked = true; }, remove() { this.removed = true; } };
  let blob;
  let revoked;
  let error;
  let focused = false;
  const { AnalysisPeriodControls } = load("components/analysis-period-controls.tsx", {
    react: { useState: (value) => [value, (next) => { error = next.error; }], useRef: () => ({ current: null }) },
    "@/components/attendance-calendar": { AttendanceCalendar: "attendance-calendar" },
    "@/components/ui/button": { Button: "button" },
    "@/components/ui/card": { Card: "section", CardContent: "div" },
    "@/lib/analysis-period": analysisPeriod,
    "@/lib/demo-seed": { demoReferenceDate },
    "@/lib/interaction-styles": { focusVisibleRing: "" },
    "@/lib/report-navigation": reportNavigation,
    "@/lib/utils": { cn },
    "./reports.module.css": { __esModule: true, default: {} },
  }, {
    FormData: class { constructor(form) { this.form = form; } get() { return this.form.date; } },
  });
  const onApply = (value) => destinations.push(analysisPeriod.analysisHref("/relatorios", value));
  const controls = AnalysisPeriodControls({ period, periodLabel: "Semana", pending: false, onApply });
  const buttons = nodes(controls).filter(({ type }) => type === "button");
  buttons.find((button) => text(button).includes("Próxima semana")).props.onClick();
  buttons.find((button) => text(button).includes("Semana anterior")).props.onClick();
  const picker = nodes(controls).find(({ type }) => type === "input");
  assert.equal(picker.props.defaultValue, "30/12/2025");
  assert.equal(picker.props["aria-hidden"], undefined);
  assert.ok(nodes(controls).some(({ type, props }) => type === "label" && nodes(props.children).includes(picker)));
  const form = nodes(controls).find(({ type }) => type === "form");
  const submit = (date) => form.props.onSubmit({ preventDefault() {}, currentTarget: {
    date, querySelector: () => ({ focus: () => { focused = true; } }),
  } });
  submit("31/02/2026");
  assert.match(error, /datas válidas/);
  assert.equal(focused, true);
  assert.equal(destinations.length, 2);
  submit("01/01/2026");
  assert.deepEqual(destinations, ["/relatorios?semana=2026-01-06", "/relatorios?semana=2025-12-23", "/relatorios?semana=2026-01-01"]);

  const { ReportsView } = load("components/reports-view.tsx", {
    "@/components/report-class-list": { ReportClassList: "report-class-list" },
    "@/components/analysis-period-controls": { AnalysisPeriodControls: "period-controls" },
    "@/components/frequency-table": { FrequencyTable: "table" },
    "@/components/dashboard-charts": { AttendanceTimeline: "timeline", AttendanceComparison: "comparison" },
    "@/components/page-header": { PageHeader: "header" },
    "@/components/stat-card": { StatCard: "stat" },
    "@/components/ui/button": { Button: "button" },
    "@/components/ui/badge": { Badge: "badge" },
    "@/components/ui/card": { Card: "section", CardContent: "div", CardHeader: "header" },
    "@/lib/attendance": attendance,
    "@/lib/analysis-period": analysisPeriod,
    "@/lib/csv": csv,
    "./reports.module.css": { __esModule: true, default: {} },
  }, {
    Blob,
    URL: { createObjectURL(value) { blob = value; return "blob:demo-csv"; }, revokeObjectURL(value) { revoked = value; } },
    document: { createElement: () => link, body: { appendChild() {} } },
    window: { setTimeout: (fn) => fn() },
  });
  const options = { period, pending: false, onApply, onRetry() {} };
  const header = (view) => nodes(view).find(({ props }) => props.title === "Relatórios");
  header(ReportsView({ result, ...options })).props.actions.props.onClick();
  assert.equal(link.download, "frequencia-escolar-demo-semana-29-12-2025-a-02-01-2026.csv");
  assert.equal(link.href, revoked);
  assert.equal(link.clicked && link.removed, true);
  assert.deepEqual([...new Uint8Array(await blob.arrayBuffer()).slice(0, 3)], [0xef, 0xbb, 0xbf]);
  assert.equal(await blob.text(), csv.buildWeeklyCsv(result.data.summary));
  const loading = ReportsView({ result: null, ...options });
  assert.equal(header(loading).props.actions.props.disabled, true);
  assert.match(text(loading), /Carregando relatório/);
});

test("a série histórica respeita o ano selecionado na virada e nunca reaproveita dados restaurados", async () => {
  const demo = browserDemo()();
  await demo.selectRole("gestao");
  const period = { kind: "week", anchor: "2025-12-30" };
  const report = await demo.getAttendanceAnalysis(period);
  assert.equal(report.data.summary.porTurma[0].turma.id, "delta");
  assert.equal(report.data.daily.find(({ start }) => start === "2025-12-30").frequency, 85);
  const current = await demo.getAttendanceAnalysis({ kind: "week", anchor: "2026-01-01" });
  assert.ok(current.data.daily.every(({ frequency }) => frequency === null));
  await demo.restoreDemo();
  const restored = await demo.getAttendanceAnalysis(period);
  assert.deepEqual(restored, report);
});

test("CSV delimita nomes com caracteres especiais e neutraliza prefixos de fórmula", async () => {
  const demo = browserDemo()();
  await demo.selectProfile("gestao-demo");
  const { summary } = (await demo.getReport(demoReferenceDate)).data;
  const [item] = summary.porTurma;
  const names = ['Turma Á; "Cais"\r\nNuvem\rLinha', "  =1+2", "+3", "-2", "@demo", "＝1", "\tTurma", '\u200b=1; "Aspas"'];
  const file = csv.buildWeeklyCsv({
    ...summary, porTurma: names.map((nome) => ({ ...item, turma: { ...item.turma, nome } })),
  });
  assert.ok(file.includes('"Turma Á; ""Cais""\r\nNuvem\rLinha";30,0;'));
  for (const prefix of names.slice(1)) {
    assert.ok(file.includes("\"'" + prefix.replaceAll('"', '""') + "\";30,0;"), prefix);
  }
});

test("entradas da demo resolvem dependências dentro do pacote e não chamam serviços remotos", () => {
  const seen = new Set();
  const { dependencies } = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
  function visit(filename) {
    if (seen.has(filename)) return;
    seen.add(filename);
    const relative = path.relative(root, filename).replaceAll("\\", "/");
    assert.doesNotMatch(relative, /(^|\/)(?:legacy-[^/]+|actions\.ts|supabase\/)|^lib\/(?:academic-data|auth\/server)\.ts$/);
    const content = readFileSync(filename, "utf8");
    assert.doesNotMatch(content, /mailto:|\b(?:fetch|XMLHttpRequest|WebSocket|sendBeacon)\s*\(|inviteUserByEmail|auth\.admin|["']https?:\/\//, relative);
    assert.doesNotMatch(content, /process\.env|["']use server["']/, relative);
    if (!/\.tsx?$/.test(filename)) return;
    const source = ts.createSourceFile(filename, content, ts.ScriptTarget.Latest);
    function checkImport(specifier) {
      assert.ok(specifier && ts.isStringLiteralLike(specifier), "Import não estático: " + relative);
      const spec = specifier.text;
      if (!spec.startsWith("@/") && !spec.startsWith(".")) {
        const parts = spec.split("/");
        const name = spec.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
        assert.ok(Object.hasOwn(dependencies, name), "Dependência não declarada: " + spec);
        return;
      }
      const base = spec.startsWith("@/") ? path.join(root, spec.slice(2)) : path.resolve(path.dirname(filename), spec);
      const target = [base, base + ".ts", base + ".tsx"].find((file) => /\.(?:tsx?|css)$/.test(file) && existsSync(file));
      assert.ok(target, "Import não resolvido: " + relative + " → " + spec);
      const targetRelative = path.relative(root, target);
      assert.ok(!path.isAbsolute(targetRelative) && !targetRelative.startsWith(".." + path.sep));
      visit(target);
    }
    function scan(node) {
      if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {
        checkImport(node.moduleSpecifier);
      } else if (ts.isCallExpression(node) &&
        (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
          (ts.isIdentifier(node.expression) && node.expression.text === "require"))) {
        checkImport(node.arguments[0]);
      }
      ts.forEachChild(node, scan);
    }
    scan(source);
  }
  const routes = readdirSync(path.join(root, "app"), { recursive: true })
    .filter((name) => /(^|[\\/])(?:page|layout|loading|route)\.tsx?$/.test(name));
  routes.forEach((name) => visit(path.join(root, "app", name)));
  visit(path.join(root, "next.config.ts"));
  assert.ok(seen.size > routes.length);
});

test("o pacote expõe somente as seis páginas demonstrativas", () => {
  const pages = readdirSync(path.join(root, "app"), { recursive: true })
    .map((name) => name.replaceAll("\\", "/"))
    .filter((name) => /(^|\/)(?:page|route)\.tsx?$/.test(name))
    .sort();
  assert.deepEqual(pages, [
    "(protected)/ajuda/page.tsx",
    "(protected)/page.tsx",
    "(protected)/registrar/page.tsx",
    "(protected)/relatorios/page.tsx",
    "(protected)/turmas/page.tsx",
    "(protected)/usuarios/page.tsx",
  ]);
  for (const name of ["proxy.ts", "middleware.ts", "supabase", ".hfr-private-backup"]) {
    assert.equal(existsSync(path.join(root, name)), false, name);
  }
  const config = JSON.parse(readFileSync(path.join(root, "vercel.json"), "utf8"));
  assert.equal(config.crons, undefined);
});
