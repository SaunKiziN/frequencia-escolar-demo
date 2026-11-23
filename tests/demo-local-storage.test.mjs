import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

const aliases = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/lib/")) {
      return nextResolve(new URL(`../${specifier.slice(2)}.ts`, import.meta.url).href, context);
    }
    return nextResolve(specifier, context);
  },
});
const { createBrowserDemo, demoStorageKey } = await import("../lib/demo-local-storage.ts");
const { filterUsersByAccess } = await import("../lib/user-access.ts");
const { createDemoSeed, createHistoricalDemoSeed } = await import("../lib/demo-seed.ts");
const { createDemoDocument, parseDemoDocument } = await import("../lib/demo-document.ts");
aliases.deregister();

const monday = "2026-03-02";
const tuesday = "2026-03-03";
const thursday = "2026-03-05";
const saturday = "2026-03-07";
const newAurora = "escola-2026-fundamental-1-a";
const newBrisa = "escola-2026-fundamental-1-b";
const archived = "escola-2026-fundamental-9-c";

function browser({ existing = false } = {}) {
  const data = new Map();
  if (existing) data.set(demoStorageKey, JSON.stringify(createDemoDocument(createDemoSeed())));
  let queue = Promise.resolve();
  let held = false;
  let failReadback = false;
  const settings = { rejectWrites: false, dropWrites: false, rejectReadback: false, writes: 0 };
  const storage = {
    getItem(key) {
      if (failReadback) {
        failReadback = false;
        throw new Error("Synthetic storage read failure");
      }
      return data.get(key) ?? null;
    },
    setItem(key, value) {
      assert.equal(key, demoStorageKey);
      assert.equal(held, true, "every write, including initialization and reset, must hold the lock");
      settings.writes++;
      if (settings.rejectWrites) throw new DOMException("Synthetic quota error", "QuotaExceededError");
      if (!settings.dropWrites) data.set(key, value);
      failReadback = settings.rejectReadback;
    },
  };
  const locks = {
    request(key, callback) {
      assert.equal(key, demoStorageKey);
      const result = queue.then(async () => {
        assert.equal(held, false);
        held = true;
        try {
          return await callback();
        } finally {
          held = false;
        }
      });
      queue = result.then(() => undefined, () => undefined);
      return result;
    },
  };
  return {
    data,
    settings,
    open: (options = {}) => createBrowserDemo({ getStorage: () => storage, getLocks: () => locks, ...options }),
    raw: () => data.get(demoStorageKey),
    document: () => JSON.parse(data.get(demoStorageKey)),
  };
}

function entry(turmaId, presentes, previous = null) {
  return {
    turmaId,
    presentes,
    expectedId: previous?.id ?? null,
    expectedRevision: previous?.revision ?? null,
  };
}

test("trocas explícitas coordenam abas e permitem registrar na estrutura vazia antes de restaurar o histórico", async () => {
  const context = browser();
  const first = context.open();
  const second = context.open();
  await first.selectRole("admin");
  await second.selectRole("gestao");
  const initial = context.raw();
  const generation = first.getGeneration();
  const historicalState = context.document().state;
  context.data.set("preferencias", "preservar");
  const empty = first.prepareRestore(generation, "empty");
  const stale = second.prepareRestore(generation);
  assert.equal(context.raw(), initial);
  const results = await Promise.all([empty(), stale()]);
  assert.equal(results[0].status, "success");
  assert.equal(results[1].code, "scenario-replaced");
  assert.equal((await second.commandsFor(generation).saveAttendance({ date: monday, entries: [entry("aurora", 4)] })).code,
    "scenario-replaced");
  assert.deepEqual(context.document().state, { ...historicalState, attendance: [] });
  assert.equal(context.data.get("preferencias"), "preservar");
  const blank = context.raw();
  const reopened = context.open();
  await reopened.selectRole("gestao");
  assert.equal(context.raw(), blank);
  const snapshot = await reopened.getAttendanceAnalysisView({ kind: "week", anchor: monday });
  assert.deepEqual(snapshot.years, [2025, 2026]);
  assert.equal(snapshot.result.status, "ok");
  assert.equal(snapshot.result.data.summary.registros, 0);
  assert.equal((await reopened.saveAttendance({ date: monday, entries: [entry(newAurora, 0)] })).status, "success");
  assert.equal((await record(reopened, newAurora, monday)).presentes, 0);
  assert.equal((await second.prepareRestore(second.getGeneration())()).status, "success");
  const restored = context.document();
  assert.deepEqual(restored.state.attendance.map((row) => ({ ...row,
    id: row.id.replace(restored.generation, generation),
  })), historicalState.attendance);
  assert.equal(context.document().version, 1);
});

test("geração histórica determinística respeita calendário, vigências e o contrato persistido", async () => {
  const seed = createHistoricalDemoSeed();
  assert.deepEqual(seed, createHistoricalDemoSeed());
  const doc = createDemoDocument(seed);
  assert.equal(parseDemoDocument(JSON.stringify(doc)).status, "ok");
  const series = doc.state.attendance.filter(({ data }) => data.startsWith("2026"));
  assert.equal(series[0].data, "2026-01-12");
  assert.equal(series.at(-1).data, "2026-10-30");
  assert.ok(series.some(({ data }) => data === "2026-05-16"));
  assert.ok(series.filter(({ data }) => data === "2026-06-11").every(({ presentes }) => presentes === 0));
  assert.ok(series.some(({ data, presentes }) => data === "2026-06-11" && presentes === 0));
  assert.deepEqual(new Set(series.filter(({ turmaId }) => turmaId === newAurora).map(({ matriculadosNaData }) => matriculadosNaData)), new Set([22, 24]));
  assert.ok(series.some(({ turmaId }) => turmaId === archived));
  assert.equal(doc.state.classes.find(({ id }) => id === archived).ativa, false);
  assert.ok(!series.some(({ data }) => data === "2026-03-04" || data === "2026-07-15"));
  const context = browser();
  const demo = context.open();
  await demo.selectRole("gestao");
  await demo.prepareRestore(demo.getGeneration(), "historical")();
  const whole = await demo.getAttendanceAnalysis({ kind: "custom", start: "2026-01-01", end: "2026-10-31" });
  assert.equal(whole.data.grouping, "month");
  assert.equal(whole.data.series.length, 10);
  const [jan, , , , , , jul, , , oct] = whole.data.series;
  assert.ok(jan.frequency > jul.frequency && oct.frequency > jul.frequency);
  assert.ok(whole.data.daily.some(({ schoolDays, frequency }) => schoolDays === 1 && frequency === null));
  const may = await demo.getAttendanceAnalysis({ kind: "month", anchor: "2026-05-01" });
  assert.equal(may.data.grouping, "week");
  assert.ok(may.data.calendarExceptions.some(({ data, tipo }) => data === "2026-05-16" && tipo === "extra_school_day"));
  doc.state.attendance.find(({ data }) => data === "2026-01-12").data = "2026-01-09";
  assert.equal(parseDemoDocument(JSON.stringify(doc)).code, "corrupt-document");
});

test("consultas de relatório nunca recriam nem regravam a chave do cenário", async () => {
  const context = browser();
  const demo = context.open();
  assert.equal((await demo.getReport(monday)).code, "scenario-missing");
  assert.equal(context.settings.writes, 0);

  await demo.selectProfile("gestao-demo");
  const before = context.raw();
  assert.equal((await demo.getReport(monday)).status, "ok");
  assert.equal(context.raw(), before);
  assert.equal(context.settings.writes, 1);

  context.data.set(demoStorageKey, "{incompleto");
  assert.equal((await demo.getReport(monday)).code, "corrupt-document");
  assert.equal(context.raw(), "{incompleto");
  context.data.delete(demoStorageKey);
  assert.equal((await demo.getReport(monday)).code, "scenario-missing");
  assert.equal(context.settings.writes, 1);
  assert.equal(context.raw(), undefined);
});

async function openDemo(context, profile = "gestao-demo") {
  const demo = context.open();
  assert.equal((await demo.selectProfile(profile)).status, "success");
  return demo;
}

async function record(demo, turmaId, date) {
  const result = await demo.getAttendanceRecord(turmaId, date);
  assert.equal(result.status, "ok");
  return result.record;
}

test("perfis de exemplo são filtráveis e um perfil novo usa somente dados gerados", async () => {
  const context = browser();
  const admin = await openDemo(context, "admin-demo");
  const before = context.raw();
  const initial = (await admin.listUsers()).users;
  assert.equal(filterUsersByAccess(initial, "active").length, 2);
  assert.deepEqual(filterUsersByAccess(initial, "inactive").map(({ id }) => id), ["inativo-demo"]);
  assert.equal(filterUsersByAccess(initial, "all").length, 3);
  assert.ok(initial.every(({ email }) => email.endsWith("@frequencia-escolar-demo.example")));
  assert.equal(context.raw(), before);
  assert.equal((await admin.createUser({ identifier: "042", role: "admin" })).status, "error");
  assert.equal((await admin.createUser({ identifier: "42", role: "gestao" })).status, "success");
  assert.equal((await admin.createUser({ identifier: "42", role: "admin" })).status, "error");
  const reloaded = await openDemo(context, "admin-demo");
  assert.deepEqual((await reloaded.listUsers()).users.find(({ id }) => id === "perfil-demo-42"), {
    id: "perfil-demo-42", fullName: "Perfil Demo 42", email: "perfil-demo-42@frequencia-escolar-demo.example",
    role: "gestao", active: true,
  });
  assert.equal(context.document().version, 1);
});

test("mudanças de papel e de acesso respeitam permissões, último administrador e conflitos", async () => {
  const context = browser();
  const admin = context.open();
  await admin.selectRole("admin");
  const management = await openDemo(context);
  const adminRow = { userId: "admin-demo", expected: { role: "admin", active: true } };
  const user = { userId: "gestao-demo", expected: { role: "gestao", active: true } };
  assert.equal((await management.listUsers()).status, "error");
  assert.equal((await management.createUser({ identifier: "3", role: "admin" })).status, "error");
  assert.equal((await management.updateUser({ ...user, role: "admin", active: true })).status, "error");
  assert.equal((await admin.updateUser({ ...adminRow, role: "gestao", active: true })).status, "error");
  assert.equal((await admin.updateUser({ ...adminRow, role: "admin", active: false })).status, "error");
  assert.equal((await admin.updateUser({ ...user, role: "admin", active: true })).status, "success");
  assert.equal((await admin.updateUser({ ...user, role: "gestao", active: false })).code, "stale-administration");
  assert.equal((await admin.updateUser({ ...adminRow, role: "admin", active: false })).status, "success");
  assert.equal((await admin.getCurrentProfile()).role, "admin", "o papel da interface é independente da lista");
  const byId = (users, id) => users.find((item) => item.id === id);
  assert.equal(byId((await admin.listUsers()).users, "admin-demo").active, false);
  assert.equal((await admin.updateUser({
    ...adminRow, expected: { role: "admin", active: false }, role: "gestao", active: true,
  })).status, "success");
  assert.deepEqual(byId((await admin.listUsers()).users, "admin-demo"), {
    id: "admin-demo", fullName: "Administração Demo", email: "admin-demo@frequencia-escolar-demo.example", role: "gestao", active: true,
  });
});

test("restauração sob lock rejeita todos os rascunhos da geração anterior, mesmo em datas sem lançamento", async () => {
  const context = browser();
  const first = await openDemo(context, "admin-demo");
  const second = await openDemo(context, "admin-demo");
  const previousGeneration = second.getGeneration();
  const commands = second.commandsFor(previousGeneration);
  context.data.set("outra-chave", "manter");
  const restore = first.prepareRestore(undefined, "empty");
  const simultaneousRestore = second.prepareRestore();
  assert.equal((await commands.createUser({ identifier: "51", role: "gestao" })).status, "success");
  const [reset, ...stale] = await Promise.all([
    restore(),
    commands.saveAttendance({ date: tuesday, entries: [entry("brisa", 0)] }),
    commands.createClass({ name: "Demo de teste", shift: "morning", enrollment: 20 }),
    commands.renameClass({ classId: "aurora", name: "Rascunho", expectedName: "Demo Aurora" }),
    commands.setClassEnrollment({ classId: "aurora", enrollment: 32, effectiveFrom: tuesday, expectedCount: null }),
    commands.setClassStatus({ classId: "aurora", active: false, expectedActive: true }),
    commands.saveCalendarException({ date: saturday, type: "extra_school_day", reason: "Reposição fictícia", expected: null }),
    commands.deactivateCalendarException("calendario-1", "Pausa do cenário demonstrativo"),
    commands.createUser({ identifier: "52", role: "gestao" }),
    commands.updateUser({ userId: "gestao-demo", role: "admin", active: true, expected: { role: "gestao", active: true } }),
    simultaneousRestore(),
  ]);
  assert.equal(reset.status, "success");
  assert.ok(stale.every(({ code }) => code === "scenario-replaced"));
  assert.equal(context.settings.writes, 3);
  assert.equal(context.data.get("outra-chave"), "manter");
  assert.equal((await second.prepareRestore(previousGeneration)()).code, "scenario-replaced");
  const reopened = await openDemo(context, "admin-demo");
  assert.equal((await reopened.listUsers()).users.length, 3);
  assert.equal(await record(reopened, newBrisa, tuesday), null);
  assert.equal((await second.commandsFor(second.getGeneration()).saveAttendance({
    date: tuesday, entries: [entry(newBrisa, 0)],
  })).status, "success");
});

test("falha ao gravar restauração confirmada mantém os dados anteriores em ambas as abas", async () => {
  const context = browser({ existing: true });
  const first = await openDemo(context, "admin-demo");
  const other = await openDemo(context);
  await first.saveAttendance({ date: tuesday, entries: [entry("brisa", 0)] });
  const prior = context.raw();
  const restore = first.prepareRestore();
  context.settings.rejectWrites = true;
  assert.equal((await restore()).code, "write-failed");
  assert.equal(context.raw(), prior);
  assert.equal((await record(other, "brisa", tuesday)).presentes, 0);
});

test("duas abas inicializam uma única vez com a carga sintética versionada", async () => {
  const context = browser();
  const a = context.open();
  const b = context.open();
  const results = await Promise.all([a.initialize(), b.initialize()]);
  assert.ok(results.every(({ status }) => status === "success"));
  assert.equal(context.settings.writes, 1);
  const document = context.document();
  assert.equal(document.version, 1);
  assert.equal(document.today, "2026-03-06");
  assert.equal(document.state.classes.find(({ id }) => id === newAurora).nome, "1º Ano A — Fundamental");
  assert.equal(document.state.profiles[0].id, "admin-demo");
  assert.equal(document.state.classes.filter(({ academicYearId }) => academicYearId === "ano-2026").length, 36);
  assert.ok(document.state.attendance.length > 1000);
  assert.ok(document.state.attendance.every(({ id }) => id.startsWith(`${document.generation}/`)));
  assert.equal(await b.getCurrentProfile(), null);
});

test("reabertura conserva alterações e presença zero no mesmo perfil de navegador", async () => {
  const context = browser({ existing: true });
  const before = context.raw();
  const first = await openDemo(context, "admin-demo");
  assert.equal(context.raw(), before);
  assert.equal(context.settings.writes, 0);
  assert.equal((await first.renameClass({ classId: "aurora", name: "Demo Horizonte" })).status, "success");
  const written = await first.saveAttendance({ date: tuesday, entries: [entry("aurora", 0)] });
  assert.equal(written.status, "success");
  assert.equal(written.savedCount, 1);
  assert.match(written.message, /salvas neste navegador/);

  const changed = context.raw();
  const reopened = await openDemo(context);
  assert.equal(context.raw(), changed);
  const stored = await record(reopened, "aurora", tuesday);
  assert.equal(stored.presentes, 0);
  assert.equal(stored.revision, 1);
  assert.equal(stored.matriculadosNaData, 30);
  assert.equal(await record(reopened, "brisa", tuesday), null);
  const classes = await reopened.getClasses();
  assert.equal(classes.status, "ok");
  assert.equal(classes.data.classes.find(({ id }) => id === "aurora").nome, "Demo Horizonte");
  assert.equal((await first.getCurrentProfile()).role, "admin");
  assert.equal((await reopened.getCurrentProfile()).role, "gestao");
});

test("perfis de navegador independentes mantêm cargas e alterações separadas", async () => {
  const a = browser();
  const b = browser();
  const first = await openDemo(a);
  const second = await openDemo(b);
  assert.notEqual(a.document().generation, b.document().generation);
  const prior = await record(first, newBrisa, tuesday);
  assert.equal((await first.saveAttendance({ date: tuesday, entries: [entry(newBrisa, 18, prior)] })).status, "success");
  assert.equal((await record(second, newBrisa, tuesday)).presentes, prior.presentes);
});

test("restaurar substitui somente a chave da demo e invalida revisões anteriores ao reset", async () => {
  const context = browser();
  context.data.set("preferencias", "preservar");
  const first = await openDemo(context, "admin-demo");
  const otherTab = await openDemo(context);
  const beforeReset = await record(otherTab, newAurora, monday);
  await first.renameClass({ classId: newAurora, name: "Demo Horizonte" });
  const beforeEdit = await record(first, newAurora, tuesday);
  assert.equal((await first.saveAttendance({ date: tuesday, entries: [entry(newAurora, 0, beforeEdit)] })).status, "success");
  const result = await first.restoreDemo();
  assert.equal(result.status, "success");
  assert.equal(context.data.get("preferencias"), "preservar");
  assert.equal(context.document().state.classes.find(({ id }) => id === newAurora).nome, "1º Ano A — Fundamental");
  assert.equal((await record(otherTab, newAurora, tuesday)).presentes, beforeEdit.presentes);
  const current = await record(otherTab, newAurora, monday);
  assert.equal(current.revision, beforeReset.revision);
  assert.notEqual(current.id, beforeReset.id);
  const rejected = await otherTab.saveAttendance({ date: monday, entries: [entry(newAurora, 12, beforeReset)] });
  assert.equal(rejected.status, "conflict");
  assert.equal((await record(otherTab, newAurora, monday)).presentes, beforeReset.presentes);
});

test("uma revisão obsoleta e um envio sem mudanças mantêm o documento anterior", async () => {
  const context = browser({ existing: true });
  const demo = await openDemo(context);
  const initial = await record(demo, "aurora", monday);
  assert.equal((await demo.saveAttendance({ date: monday, entries: [entry("aurora", 29, initial)] })).status, "success");
  const raw = context.raw();
  const writes = context.settings.writes;
  const stale = await demo.saveAttendance({ date: monday, entries: [entry("aurora", 29, initial)] });
  assert.equal(stale.status, "conflict");
  const latest = stale.conflicts[0].current;
  assert.equal(latest.revision, initial.revision + 1);
  const unchanged = await demo.saveAttendance({ date: monday, entries: [entry("aurora", 29, latest)] });
  assert.equal(unchanged.status, "unchanged");
  assert.equal(context.settings.writes, writes);
  assert.equal(context.raw(), raw);
});

test("lote inválido é rejeitado sem escrever nenhuma parte", async () => {
  const context = browser({ existing: true });
  const demo = await openDemo(context);
  const raw = context.raw();
  const result = await demo.saveAttendance({ date: tuesday, entries: [entry("aurora", 0), entry("brisa", 25)] });
  assert.equal(result.status, "error");
  assert.equal(context.raw(), raw);
  assert.equal(context.settings.writes, 0);
  assert.equal(await record(demo, "aurora", tuesday), null);
});

test("duas abas partindo da mesma revisão serializam o lote e só uma pode vencer", async () => {
  const context = browser({ existing: true });
  const a = await openDemo(context);
  const b = await openDemo(context);
  const [first, second] = await Promise.all([record(a, "aurora", monday), record(b, "aurora", monday)]);
  const [winner, rejected] = await Promise.all([
    a.saveAttendance({ date: monday, entries: [entry("aurora", 27, first)] }),
    b.saveAttendance({ date: monday, entries: [entry("brisa", 0), entry("aurora", 25, second)] }),
  ]);
  assert.equal(winner.status, "success");
  assert.equal(rejected.status, "conflict");
  assert.equal(rejected.conflicts[0].current.presentes, 27);
  assert.equal((await record(b, "aurora", monday)).revision, first.revision + 1);
  assert.equal(await record(a, "brisa", monday), null);
  assert.equal(context.settings.writes, 1);
});

test("alterações simultâneas em registros diferentes são preservadas no documento compartilhado", async () => {
  const context = browser({ existing: true });
  const a = await openDemo(context);
  const b = await openDemo(context);
  const results = await Promise.all([
    a.saveAttendance({ date: tuesday, entries: [entry("aurora", 27)] }),
    b.saveAttendance({ date: tuesday, entries: [entry("brisa", 0)] }),
  ]);
  assert.ok(results.every(({ status }) => status === "success"));
  assert.equal((await record(a, "brisa", tuesday)).presentes, 0);
  assert.equal((await record(b, "aurora", tuesday)).presentes, 27);
});

test("JSON corrompido permanece intacto até uma restauração explícita", async () => {
  const context = browser();
  const demo = await openDemo(context);
  context.data.set(demoStorageKey, "{incompleto");
  assert.equal((await demo.initialize()).code, "corrupt-document");
  assert.equal((await demo.getClasses()).code, "corrupt-document");
  assert.equal((await demo.saveAttendance({ date: tuesday, entries: [entry("aurora", 0)] })).code, "corrupt-document");
  assert.equal(context.raw(), "{incompleto");
  assert.equal(context.settings.writes, 1);
  assert.equal((await demo.restoreDemo()).status, "success");
  assert.equal(context.document().state.classes.length, 37);
});

test("rejeita campos inválidos, referências órfãs, duplicatas e totais incompatíveis", async () => {
  const context = browser();
  const demo = await openDemo(context);
  const original = context.raw();
  for (const mutate of [
    (doc) => { doc.state.attendance[0].revision = "1"; },
    (doc) => { doc.state.attendance[0].presentes = 31; },
    (doc) => { doc.state.attendance[0].data = "2026-03-04"; },
    (doc) => { doc.state.enrollment[0].classId = "turma-ausente"; },
    (doc) => { doc.state.classes[0].quantidadeAtualMatriculados++; },
    (doc) => { doc.state.classes[0].metadata = {}; },
    (doc) => { doc.state.attendance.push({ ...doc.state.attendance[0], id: `${doc.generation}/duplicado` }); },
  ]) {
    const tampered = JSON.parse(original);
    mutate(tampered);
    const raw = JSON.stringify(tampered);
    context.data.set(demoStorageKey, raw);
    assert.equal((await demo.initialize()).code, "corrupt-document");
    assert.equal(context.raw(), raw);
  }
  assert.equal(context.settings.writes, 1);
});

test("versão incompatível só pode ser substituída por restauração explícita", async () => {
  const context = browser();
  const demo = await openDemo(context);
  const raw = JSON.stringify({ version: 2, data: "Cenário sintético de versão futura" });
  context.data.set(demoStorageKey, raw);
  assert.equal((await demo.initialize()).code, "unsupported-version");
  assert.equal((await demo.saveAttendance({ date: tuesday, entries: [entry("aurora", 0)] })).code, "unsupported-version");
  assert.equal(context.raw(), raw);
  assert.equal((await demo.restoreDemo()).status, "success");
  assert.equal(context.document().version, 1);
});

test("armazenamento bloqueado é tratado e sem Web Locks a gravação fica desabilitada", async () => {
  const blocked = createBrowserDemo({ getStorage() { throw new DOMException("Blocked", "SecurityError"); } });
  assert.equal((await blocked.initialize()).code, "storage-unavailable");
  const context = browser();
  const readOnly = context.open({ getLocks: () => undefined });
  assert.equal((await readOnly.initialize()).code, "lock-unavailable");
  assert.equal(context.settings.writes, 0);

  await openDemo(context);
  assert.equal((await readOnly.initialize()).status, "success");
  assert.equal((await readOnly.selectProfile("gestao-demo")).status, "success");
  assert.equal((await record(readOnly, newAurora, tuesday)).revision, 1);
  assert.equal((await readOnly.saveAttendance({ date: tuesday, entries: [entry("aurora", 0)] })).code, "lock-unavailable");
  assert.equal((await readOnly.restoreDemo()).code, "lock-unavailable");
  const rejectedLock = context.open({ getLocks: () => ({ request: () => Promise.reject(new Error("Denied")) }) });
  assert.equal((await rejectedLock.restoreDemo()).code, "lock-unavailable");
  assert.equal(context.settings.writes, 1);
});

test("falhas de escrita e de confirmação não retornam sucesso", async () => {
  const context = browser({ existing: true });
  const demo = await openDemo(context);
  const original = context.raw();
  const batch = { date: tuesday, entries: [entry("aurora", 0)] };
  context.settings.rejectWrites = true;
  assert.equal((await demo.saveAttendance(batch)).code, "write-failed");
  assert.equal((await demo.restoreDemo()).code, "write-failed");
  assert.equal(context.raw(), original);
  context.settings.rejectWrites = false;
  context.settings.dropWrites = true;
  assert.equal((await demo.saveAttendance(batch)).code, "write-unconfirmed");
  assert.equal(context.raw(), original);

  context.settings.dropWrites = false;
  context.settings.rejectReadback = true;
  assert.equal((await demo.saveAttendance(batch)).code, "write-unconfirmed");
  assert.equal((await record(demo, "aurora", tuesday)).presentes, 0);
  assert.equal((await demo.saveAttendance(batch)).status, "conflict");
});

test("reabertura preserva vigências de matrícula e denominadores históricos", async () => {
  const context = browser({ existing: true });
  const first = await openDemo(context, "admin-demo");
  assert.equal((await first.setClassEnrollment({ classId: "aurora", enrollment: 32, effectiveFrom: thursday })).status, "success");
  assert.equal((await first.setClassEnrollment({ classId: "aurora", enrollment: 22, effectiveFrom: monday })).status, "success");
  const reopened = await openDemo(context);
  const historical = await record(reopened, "aurora", monday);
  assert.equal(historical.matriculadosNaData, 30);
  assert.equal((await reopened.saveAttendance({ date: monday, entries: [entry("aurora", 29, historical)] })).status, "success");
  assert.equal((await reopened.saveAttendance({ date: tuesday, entries: [entry("aurora", 22)] })).status, "success");
  assert.equal((await reopened.saveAttendance({ date: thursday, entries: [entry("aurora", 32)] })).status, "success");
  assert.equal((await record(reopened, "aurora", monday)).matriculadosNaData, 30);
  assert.equal((await record(reopened, "aurora", tuesday)).matriculadosNaData, 22);
  assert.equal((await record(reopened, "aurora", thursday)).matriculadosNaData, 32);
});

test("mutações de turmas e calendário também são persistidas pelo mesmo contrato", async () => {
  const context = browser({ existing: true });
  const admin = await openDemo(context, "admin-demo");
  assert.equal((await admin.createClass({ name: "Demo Horizonte", shift: "morning", enrollment: 12 })).status, "success");
  assert.equal((await admin.setClassStatus({ classId: "brisa", active: false })).status, "success");
  assert.equal((await admin.saveCalendarException({ date: saturday, type: "extra_school_day", reason: "Reposição Demo" })).status, "success");
  const reopened = await openDemo(context, "admin-demo");
  const classes = (await reopened.getClasses()).data.classes;
  assert.equal(classes.find(({ id }) => id === "brisa").ativa, false);
  assert.equal(classes.find(({ nome }) => nome === "Demo Horizonte").quantidadeAtualMatriculados, 12);
  const register = (await reopened.getRegister(saturday)).data;
  assert.equal(register.weekEnd, saturday);
  const exception = register.calendarExceptions.find(({ data }) => data === saturday);
  assert.equal((await reopened.deactivateCalendarException(exception.id)).status, "success");
  assert.equal((await admin.getRegister(saturday)).data.calendarExceptions.some(({ id }) => id === exception.id), false);
});
