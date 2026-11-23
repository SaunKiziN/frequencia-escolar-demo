import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

// Node strips the TypeScript types. Resolve the same local alias used by Next.
const aliases = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/lib/")) {
      return nextResolve(new URL(`../${specifier.slice(2)}.ts`, import.meta.url).href, context);
    }
    return nextResolve(specifier, context);
  },
});
const { createDemoMemory } = await import("../lib/demo-memory.ts");
const { createDemoSeed } = await import("../lib/demo-seed.ts");
const { getSchoolWeekStart, getTodayCivilDate, isValidCivilDate } = await import("../lib/school-calendar.ts");
aliases.deregister();

const monday = "2026-03-02";
const tuesday = "2026-03-03";
const wednesday = "2026-03-04";
const thursday = "2026-03-05";
const friday = "2026-03-06";
const saturday = "2026-03-07";

test("a leitura sinaliza a primeira vigência antes de existir matrícula para um lançamento", async () => {
  const demo = await openDemo();
  const before = await demo.getRegister("2026-01-09");
  const row = { turmaId: "aurora", expectedId: null, expectedRevision: null, presentes: 0 };
  assert.equal(before.data.classes.find(({ id }) => id === "aurora").matriculadosNaData, null);
  assert.equal(before.data.classes.find(({ id }) => id === "aurora").primeiraMatriculaEm, "2026-01-12");
  assert.match((await demo.saveAttendance({ date: "2026-01-09", entries: [row] })).message, /histórico de matrículas/);
  assert.equal((await demo.saveAttendance({ date: "2026-01-12", entries: [row] })).status, "success");
  assert.equal((await demo.getAttendanceRecord("aurora", "2026-01-12")).record.matriculadosNaData, 30);
});

async function openDemo(role = "gestao-demo", options) {
  const demo = createDemoMemory(options);
  assert.equal((await demo.selectProfile(role)).status, "success");
  return demo;
}

function entry(turmaId, presentes, previous = null) {
  return {
    turmaId,
    presentes,
    expectedId: previous?.id ?? null,
    expectedRevision: previous?.revision ?? null,
  };
}

async function record(demo, classId, date) {
  const result = await demo.getAttendanceRecord(classId, date);
  assert.equal(result.status, "ok");
  return result.record;
}

async function read(resultPromise) {
  const result = await resultPromise;
  assert.equal(result.status, "ok");
  return result.data;
}

test("cria presença com o total vigente e preserva zero como lançamento explícito", async () => {
  const demo = await openDemo();
  assert.equal(await record(demo, "aurora", tuesday), null);
  assert.equal(await record(demo, "brisa", tuesday), null);

  const result = await demo.saveAttendance({
    date: tuesday, entries: [entry("aurora", 26), entry("brisa", 0)],
  });
  assert.equal(result.status, "success");
  assert.equal(result.savedCount, 2);
  const aurora = await record(demo, "aurora", tuesday);
  assert.equal(aurora.presentes, 26);
  assert.equal(aurora.matriculadosNaData, 30);
  assert.equal(aurora.revision, 1);
  assert.equal((await record(demo, "brisa", tuesday)).presentes, 0);

  const { summary } = await read(demo.getDashboard(monday));
  const brisa = summary.porTurma.find(({ turma }) => turma.id === "brisa");
  assert.equal(brisa.registros, 1);
  assert.equal(brisa.frequencia, 0);
  assert.equal(summary.frequencia, (70 / 102) * 100);
  assert.equal(await record(demo, "brisa", thursday), null);
});

test("rejeita presença negativa, fracionária, não numérica ou acima de matriculados", async () => {
  const demo = await openDemo();
  for (const value of [-1, 0.5, NaN, "20", 31, Infinity]) {
    assert.equal((await demo.saveAttendance({ date: tuesday, entries: [entry("aurora", value)] })).status, "error");
  }
  assert.equal(await record(demo, "aurora", tuesday), null);
  assert.equal((await demo.saveAttendance({ date: tuesday, entries: [entry("aurora", 30)] })).status, "success");
});

test("corrige com a mesma identidade e incrementa a revisão só quando o valor muda", async () => {
  const demo = await openDemo();
  const original = await record(demo, "aurora", monday);
  assert.equal((await demo.saveAttendance({ date: monday, entries: [entry("aurora", original.presentes, original)] })).status, "unchanged");
  assert.deepEqual(await record(demo, "aurora", monday), original);

  await demo.saveAttendance({ date: monday, entries: [entry("aurora", 27, original)] });
  const edited = await record(demo, "aurora", monday);
  assert.equal(edited.id, original.id);
  assert.equal(edited.revision, original.revision + 1);
  await demo.saveAttendance({ date: monday, entries: [entry("aurora", original.presentes, edited)] });
  const restored = await record(demo, "aurora", monday);
  assert.equal(restored.revision, original.revision + 2);

  const stale = await demo.saveAttendance({ date: monday, entries: [entry("aurora", original.presentes, original)] });
  assert.equal(stale.status, "conflict");
  assert.deepEqual(stale.conflicts, [{ turmaId: "aurora", current: restored }]);
  stale.conflicts[0].current.presentes = 0;
  assert.deepEqual(await record(demo, "aurora", monday), restored);
});

test("valida a identidade, a ausência e a revisão antes do limite do denominador", async () => {
  const demo = await openDemo();
  const current = await record(demo, "aurora", monday);
  for (const staleEntry of [
    entry("aurora", 31),
    { ...entry("aurora", 31, current), expectedId: "outra-identidade" },
    { ...entry("brisa", 0, current) },
  ]) {
    assert.equal((await demo.saveAttendance({ date: monday, entries: [staleEntry] })).status, "conflict");
  }
  const malformed = { ...entry("aurora", 0), expectedRevision: 1 };
  assert.equal((await demo.saveAttendance({ date: tuesday, entries: [malformed] })).status, "error");
});

test("um erro ou conflito rejeita o lote inteiro, incluindo gravações já preparadas", async () => {
  const demo = await openDemo();
  const original = await record(demo, "aurora", monday);
  const validEdit = entry("aurora", 25, original);
  for (const invalidEntry of [entry("brisa", 25), entry("aurora", 0), entry("cais", 0)]) {
    assert.equal((await demo.saveAttendance({ date: monday, entries: [validEdit, invalidEntry] })).status, "error");
    assert.deepEqual(await record(demo, "aurora", monday), original);
    assert.equal(await record(demo, "brisa", monday), null);
  }
  const result = await demo.saveAttendance({ date: monday, entries: [entry("brisa", 0), entry("aurora", 25)] });
  assert.equal(result.status, "conflict");
  assert.equal(await record(demo, "brisa", monday), null);
  assert.deepEqual(await record(demo, "aurora", monday), original);
  assert.equal((await demo.saveAttendance({ date: monday, entries: [] })).savedCount, 0);
});

test("duas gravações sobre a mesma ausência resultam em um lançamento e um conflito", async () => {
  const demo = await openDemo();
  const results = await Promise.all([
    demo.saveAttendance({ date: tuesday, entries: [entry("aurora", 20)] }),
    demo.saveAttendance({ date: tuesday, entries: [entry("aurora", 21), entry("brisa", 0)] }),
  ]);
  assert.deepEqual(results.map(({ status }) => status), ["success", "conflict"]);
  assert.equal((await record(demo, "aurora", tuesday)).presentes, 20);
  assert.equal(await record(demo, "brisa", tuesday), null);
});

test("matrícula por data efetiva preserva os intervalos e o denominador histórico", async () => {
  const demo = await openDemo("admin-demo");
  const original = await record(demo, "aurora", monday);
  assert.equal((await demo.setClassEnrollment({ classId: "aurora", enrollment: 32, effectiveFrom: thursday })).status, "success");
  assert.equal((await demo.setClassEnrollment({ classId: "aurora", enrollment: 20, effectiveFrom: monday })).status, "success");
  assert.equal((await demo.setClassEnrollment({ classId: "aurora", enrollment: 22, effectiveFrom: monday })).status, "success");
  const { classes } = await read(demo.getClasses());
  assert.equal(classes.find(({ id }) => id === "aurora").quantidadeAtualMatriculados, 32);
  const register = await read(demo.getRegister(tuesday));
  assert.equal(register.classes.find(({ id }) => id === "aurora").matriculadosNaData, 22);
  assert.deepEqual(await record(demo, "aurora", monday), original);

  assert.equal((await demo.saveAttendance({ date: monday, entries: [entry("aurora", 29, original)] })).status, "success");
  assert.equal((await record(demo, "aurora", monday)).matriculadosNaData, 30);
  assert.equal((await demo.saveAttendance({ date: tuesday, entries: [entry("aurora", 23)] })).status, "error");
  assert.equal((await demo.saveAttendance({ date: tuesday, entries: [entry("aurora", 22)] })).status, "success");
  assert.equal((await record(demo, "aurora", tuesday)).matriculadosNaData, 22);
  assert.equal((await demo.saveAttendance({ date: thursday, entries: [entry("aurora", 32)] })).status, "success");
  assert.equal((await record(demo, "aurora", thursday)).matriculadosNaData, 32);
});

test("matrícula rejeita data futura, data de outro ano, total inválido e turma arquivada", async () => {
  const demo = await openDemo("admin-demo");
  for (const patch of [
    { effectiveFrom: saturday }, { effectiveFrom: "2025-12-31" }, { effectiveFrom: "2026-02-30" },
    { enrollment: 0 }, { enrollment: 2_147_483_648 }, { classId: "cais" }, { classId: "delta" },
  ]) {
    const result = await demo.setClassEnrollment({ classId: "aurora", enrollment: 25, effectiveFrom: monday, ...patch });
    assert.equal(result.status, "error");
  }
  assert.equal((await read(demo.getClasses())).classes.find(({ id }) => id === "aurora").quantidadeAtualMatriculados, 30);
});

test("cria turma com matrícula na data atual e normaliza nomes dentro do ano", async () => {
  const demo = await openDemo("admin-demo");
  for (const name of [" demo   Áurora ", "demo CAIS"]) {
    assert.equal((await demo.createClass({ name, shift: "morning", enrollment: 10 })).status, "error");
  }
  assert.equal((await demo.createClass({ name: "Demo Delta", shift: "invalid", enrollment: 10 })).status, "error");
  assert.equal((await demo.createClass({ name: "  Demo   Delta ", shift: "full_time", enrollment: 10 })).status, "success");
  const target = (await read(demo.getClasses())).classes.find(({ nome }) => nome === "Demo Delta");
  assert.equal(target.turno, "full_time");
  assert.equal((await demo.saveAttendance({ date: thursday, entries: [entry(target.id, 0)] })).status, "error");
  assert.equal((await demo.saveAttendance({ date: friday, entries: [entry(target.id, 0)] })).status, "success");
  assert.equal((await record(demo, target.id, friday)).matriculadosNaData, 10);
  assert.equal((await demo.renameClass({ classId: target.id, name: "demo   Délta" })).status, "error");
  assert.equal((await demo.renameClass({ classId: target.id, name: "Demo Brisa" })).status, "error");
  assert.equal((await demo.renameClass({ classId: target.id, name: "Demo Horizonte" })).status, "success");
  assert.equal((await read(demo.getClasses())).classes.find(({ id }) => id === target.id).turno, "full_time");
});

test("rejeita criar turma quando a data de referência está fora do ano ativo", async () => {
  const demo = await openDemo("admin-demo", { today: "2027-01-04" });
  assert.equal((await demo.createClass({ name: "Demo Horizonte", shift: "morning", enrollment: 10 })).status, "error");
});

test("arquiva e reativa sem perder histórico, com relatório e calendário considerando turmas arquivadas", async () => {
  const demo = await openDemo("admin-demo");
  const original = await record(demo, "aurora", monday);
  assert.equal((await demo.setClassStatus({ classId: "aurora", active: false })).status, "success");
  assert.equal((await demo.saveAttendance({ date: monday, entries: [entry("aurora", 0, original)] })).status, "error");
  assert.equal((await demo.saveAttendance({ date: tuesday, entries: [entry("aurora", 0)] })).status, "error");
  assert.equal((await demo.saveCalendarException({ date: monday, type: "no_school", reason: "Exemplo" })).status, "error");
  assert.equal((await read(demo.getRegister(monday))).classes.some(({ id }) => id === "aurora"), false);
  const report = await read(demo.getReport(monday));
  assert.equal(report.summary.porTurma.find(({ turma }) => turma.id === "aurora").registros, 1);
  assert.deepEqual(await record(demo, "aurora", monday), original);
  assert.equal((await demo.setClassStatus({ classId: "aurora", active: true })).status, "success");
  assert.equal((await demo.saveAttendance({ date: monday, entries: [entry("aurora", 27, original)] })).status, "success");
});

test("sábado exige reposição e o calendário protege a exceção após lançamento, inclusive zero", async () => {
  const demo = await openDemo("admin-demo");
  const batch = { date: saturday, entries: [entry("aurora", 0)] };
  assert.equal((await demo.saveAttendance(batch)).status, "error");
  assert.equal((await demo.saveCalendarException({ date: saturday, type: "extra_school_day", reason: "  Reposição   Demo " })).status, "success");
  const register = await read(demo.getRegister(saturday));
  assert.equal(register.weekEnd, saturday);
  const exception = register.calendarExceptions.find(({ data }) => data === saturday);
  assert.equal(exception.motivo, "Reposição Demo");
  assert.equal((await demo.saveCalendarException({ date: saturday, type: "no_school", reason: "Troca de tipo" })).status, "error");
  assert.equal((await demo.saveAttendance(batch)).status, "success");
  assert.equal((await demo.setClassStatus({ classId: "aurora", active: false })).status, "success");
  assert.equal((await demo.deactivateCalendarException(exception.id)).status, "error");
  assert.equal((await demo.saveCalendarException({ date: saturday, type: "extra_school_day", reason: "Motivo corrigido" })).status, "success");
  const report = await read(demo.getReport(saturday));
  assert.equal(report.calendarExceptions.find(({ id }) => id === exception.id).motivo, "Motivo corrigido");
  assert.equal(report.summary.fim, saturday);
  assert.equal(report.summary.registros, 3);
});

test("dia sem aula bloqueia a frequência até desativar a exceção e dia extra vazio pode ser desfeito", async () => {
  const demo = await openDemo("admin-demo");
  const batch = { date: wednesday, entries: [entry("brisa", 20)] };
  assert.equal((await demo.saveAttendance(batch)).status, "error");
  assert.equal((await demo.deactivateCalendarException("calendario-1")).status, "success");
  assert.equal((await demo.deactivateCalendarException("calendario-1")).status, "error");
  assert.equal((await demo.saveAttendance(batch)).status, "success");
  assert.equal((await demo.saveCalendarException({ date: wednesday, type: "no_school", reason: "Exemplo" })).status, "error");

  const extra = { date: saturday, type: "extra_school_day", reason: "Reposição Demo" };
  assert.equal((await demo.saveCalendarException({ ...extra, reason: " " })).status, "error");
  assert.equal((await demo.saveCalendarException({ ...extra, reason: "a".repeat(241) })).status, "error");
  assert.equal((await demo.saveCalendarException({ ...extra, date: "2027-01-02" })).status, "error");
  assert.equal((await demo.saveCalendarException(extra)).status, "success");
  const exception = (await read(demo.getRegister(saturday))).calendarExceptions.find(({ data }) => data === saturday);
  assert.equal((await demo.deactivateCalendarException(exception.id)).status, "success");
  assert.equal((await demo.saveAttendance({ date: saturday, entries: [entry("brisa", 0)] })).status, "error");
});

test("relatórios resolvem o ano pela data escolhida antes de calcular a semana", async () => {
  const demo = await openDemo();
  const previous = await read(demo.getReport("2025-12-30"));
  const current = await read(demo.getReport("2026-01-01"));
  assert.equal(previous.summary.inicio, current.summary.inicio);
  assert.equal(previous.academicYear.ano, 2025);
  assert.equal(previous.summary.registros, 1);
  assert.equal(current.academicYear.ano, 2026);
  assert.equal(current.summary.registros, 0);
  assert.equal((await demo.getRegister("2025-12-30")).status, "date-outside-active-year");
  assert.equal((await demo.getReport("2024-01-02")).status, "academic-year-not-found");
  assert.equal((await demo.saveAttendance({ date: "2025-12-30", entries: [entry("delta", 0)] })).status, "error");
});

test("a falta de ano ativo impede gravações e preserva a consulta de relatórios históricos", async () => {
  const seed = createDemoSeed();
  seed.years.forEach((year) => { year.ativo = false; });
  const demo = await openDemo("admin-demo", { seed });
  assert.equal((await demo.getClasses()).status, "no-active-year");
  assert.equal((await demo.getDashboard(monday)).status, "no-active-year");
  assert.equal((await demo.getRegister(monday)).status, "no-active-year");
  assert.equal((await demo.saveAttendance({ date: tuesday, entries: [entry("aurora", 20)] })).status, "error");
  assert.equal((await read(demo.getReport("2025-12-30"))).summary.registros, 1);
});

test("mantém a regra das ações de calendário para exceções fora das opções exibidas na interface", async () => {
  const demo = await openDemo("admin-demo");
  assert.equal((await demo.saveCalendarException({ date: saturday, type: "no_school", reason: "Exemplo" })).status, "success");
  const exception = (await read(demo.getRegister(saturday))).calendarExceptions.find(({ data }) => data === saturday);
  assert.equal((await demo.deactivateCalendarException(exception.id)).status, "success");
  assert.equal((await demo.saveCalendarException({ date: saturday, type: "extra_school_day", reason: "Exemplo" })).status, "success");
  assert.equal((await demo.saveCalendarException({ date: friday, type: "extra_school_day", reason: "Exemplo" })).status, "success");
});

test("só um perfil ativo acessa a demo e gestão grava presença sem administrar", async () => {
  const demo = createDemoMemory();
  assert.equal(await demo.getCurrentProfile(), null);
  assert.equal((await demo.getClasses()).status, "error");
  assert.equal((await demo.selectProfile("inativo-demo")).status, "error");
  await demo.selectProfile("gestao-demo");
  assert.equal((await demo.selectProfile("desconhecido")).status, "error");
  assert.equal((await demo.getCurrentProfile()).role, "gestao");
  assert.equal((await read(demo.getClasses())).canManageClasses, false);
  assert.equal((await read(demo.getRegister(tuesday))).canManageCalendar, false);
  const blocked = await Promise.all([
    demo.createClass({ name: "Demo Lago", shift: "night", enrollment: 10 }),
    demo.renameClass({ classId: "aurora", name: "Demo Lago" }),
    demo.setClassStatus({ classId: "aurora", active: false }),
    demo.setClassEnrollment({ classId: "aurora", enrollment: 10, effectiveFrom: monday }),
    demo.saveCalendarException({ date: saturday, type: "extra_school_day", reason: "Reposição Demo" }),
    demo.deactivateCalendarException("calendario-1"),
    demo.listUsers(),
  ]);
  assert.ok(blocked.every(({ status }) => status === "error"));
  assert.equal((await demo.saveAttendance({ date: tuesday, entries: [entry("aurora", 20)] })).status, "success");
  await demo.selectProfile("admin-demo");
  assert.equal((await demo.listUsers()).status, "ok");
  assert.equal((await read(demo.getClasses())).canManageClasses, true);
  assert.equal((await read(demo.getRegister(tuesday))).canManageCalendar, true);
});

test("instâncias e resultados de leitura ficam isolados da carga e de outras instâncias", async () => {
  const seed = createDemoSeed();
  const a = await openDemo("admin-demo", { seed });
  const b = await openDemo("gestao-demo", { seed });
  seed.classes[0].nome = "Alteração externa";
  const result = await read(a.getDashboard(monday));
  result.classes[0].nome = "Alteração de leitura";
  result.calendarExceptions[0].ativa = false;
  assert.equal((await read(a.getDashboard(monday))).classes[0].nome, "Demo Aurora");
  assert.equal((await read(a.getDashboard(monday))).calendarExceptions[0].ativa, true);
  await a.renameClass({ classId: "aurora", name: "Demo Lago" });
  await a.saveAttendance({ date: tuesday, entries: [entry("aurora", 20)] });
  assert.equal(await record(b, "aurora", tuesday), null);
  assert.equal((await read(b.getClasses())).classes.find(({ id }) => id === "aurora").nome, "Demo Aurora");
  assert.equal((await b.getCurrentProfile()).role, "gestao");
});

test("data civil mantém semana de segunda-feira, valida dias e usa o fuso escolar", () => {
  assert.equal(getSchoolWeekStart("2026-01-01"), "2025-12-29");
  assert.equal(getSchoolWeekStart("2026-03-08"), "2026-03-02");
  assert.equal(getTodayCivilDate(new Date("2026-03-06T01:00:00Z")), "2026-03-05");
  assert.equal(isValidCivilDate("2028-02-29"), true);
  assert.equal(isValidCivilDate("2026-02-29"), false);
  assert.equal(isValidCivilDate("2026-00-01"), false);
});
