import assert from "node:assert/strict";
import test from "node:test";
import { registerHooks } from "node:module";
import { execFileSync } from "node:child_process";

registerHooks({
  resolve(specifier, context, nextResolve) {
    return nextResolve(specifier.startsWith("@/lib/")
      ? new URL(`../${specifier.slice(2)}.ts`, import.meta.url).href : specifier, context);
  },
});

const { analyzeAttendance } = await import("../lib/attendance-analysis.ts");
const { createDemoSeed, createHistoricalDemoSeed } = await import("../lib/demo-seed.ts");
const { academicCatalog, academicSearch, readAcademicFilters } = await import("../lib/academic-filters.ts");
const { shiftAnalysisMonth } = await import("../lib/analysis-period.ts");
const { createBrowserDemo } = await import("../lib/demo-local-storage.ts");
const { buildAttendanceCsv, makeAttendanceCsvFilename } = await import("../lib/csv.ts");
const { selectReportRows } = await import("../lib/report-rows.ts");
const week = { kind: "week", anchor: "2026-03-06" };
const month = { kind: "month", anchor: "2026-03-06" };
const custom = (start, end) => ({ kind: "custom", start, end });

test("cobertura observável distingue zero, falta de registro, pausa e exceção sem inventar turmas esperadas", () => {
  const state = createDemoSeed();
  state.exceptions.push({ id: "extra", academicYearId: "ano-2026", ativa: true, data: "2026-03-07", tipo: "extra_school_day", motivo: "Reposição fictícia" });
  state.attendance.push({ id: "zero", turmaId: "aurora", data: "2026-03-07", presentes: 0, matriculadosNaData: 30, revision: 1 });
  const { data } = analyzeAttendance(state, week);
  assert.deepEqual(data.coverage, { schoolDays: 5, recordedDays: 2 });
  assert.deepEqual(data.dayDetails.find((day) => day.date === "2026-03-07"), {
    date: "2026-03-07", recordedClasses: 1, zeroRecords: 1, calendarState: "extra", reason: "Reposição fictícia",
  });
  assert.equal(data.daily.find((day) => day.start === "2026-03-07").frequency, 0);
  assert.equal(data.dayDetails.find((day) => day.date === "2026-03-02").recordedClasses, 2);
  assert.equal(data.dayDetails.find((day) => day.date === "2026-03-03").recordedClasses, 0);
  assert.equal(data.daily.find((day) => day.start === "2026-03-03").frequency, null);
  assert.equal(data.dayDetails.find((day) => day.date === "2026-03-04").calendarState, "closed");
  assert.equal(data.dayDetails.find((day) => day.date === "2026-03-04").reason, "Pausa do cenário demonstrativo");
  assert.equal(data.dayDetails.some((day) => "expectedClasses" in day || "complete" in day), false);
  const filtered = analyzeAttendance(state, week, { classes: ["brisa"] }).data;
  assert.equal(filtered.coverage.recordedDays, 0);
  assert.ok(filtered.dayDetails.every((day) => day.recordedClasses === 0 && day.zeroRecords === 0));
});

test("ranking usa denominadores históricos e acompanha período e filtro, mesmo com coberturas diferentes", () => {
  const state = createDemoSeed();
  state.attendance = [
    { id: "a1", turmaId: "aurora", data: "2026-03-02", presentes: 1, matriculadosNaData: 1, revision: 1 },
    { id: "a2", turmaId: "aurora", data: "2026-03-03", presentes: 0, matriculadosNaData: 99, revision: 1 },
    { id: "b1", turmaId: "brisa", data: "2026-03-02", presentes: 8, matriculadosNaData: 20, revision: 1 },
    { id: "b2", turmaId: "brisa", data: "2026-04-01", presentes: 20, matriculadosNaData: 20, revision: 1 },
  ];
  const weekly = analyzeAttendance(state, week).data.summary;
  assert.equal(weekly.maiorFrequencia.turma.id, "brisa");
  assert.equal(weekly.menorFrequencia.turma.id, "aurora");
  assert.equal(weekly.menorFrequencia.frequencia, 1); // média diária simples daria 50%
  assert.equal(weekly.maiorFrequencia.registros, 1);
  assert.equal(analyzeAttendance(state, { kind: "month", anchor: "2026-04-01" }).data.summary.maiorFrequencia.frequencia, 100);
  const selected = analyzeAttendance(state, week, { classes: ["aurora"] }).data.summary;
  assert.equal(selected.maiorFrequencia.turma.id, "aurora");
  assert.equal(selected.maiorFrequencia, selected.menorFrequencia);
  assert.match(buildAttendanceCsv(selected, "week"), /Demo Aurora/);
  assert.doesNotMatch(buildAttendanceCsv(selected, "week"), /Demo Brisa/);
});

test("lista de relatórios busca sem acentos e pagina todas as turmas sem modificar resumo nem CSV", () => {
  const { summary } = analyzeAttendance(createHistoricalDemoSeed(), week).data;
  const before = structuredClone(summary);
  const csv = buildAttendanceCsv(summary, "week");
  const pages = [1, 2, 3, 4].map((page) => selectReportRows(summary.porTurma, "", "name", page));
  assert.deepEqual(pages.map((page) => page.rows.length), [10, 10, 10, 6]);
  assert.equal(new Set(pages.flatMap((page) => page.rows.map((row) => row.turma.id))).size, 36);
  const found = selectReportRows(summary.porTurma, "serie", "frequency-desc", 1);
  assert.equal(found.total, 9);
  assert.ok(found.rows.every((row, index, rows) => index === 0 || row.frequencia <= rows[index - 1].frequencia));
  assert.equal(selectReportRows(summary.porTurma, "arquivada", "name", 99).page, 1);
  assert.equal(selectReportRows(summary.porTurma, "inexistente", "name", 1).total, 0);
  assert.deepEqual(summary, before);
  assert.equal(buildAttendanceCsv(summary, "week"), csv);
});

test("ordenação distingue 0% de ausência de dados e mantém sem dados no fim em ambas as direções", () => {
  const { summary } = analyzeAttendance(createDemoSeed(), week).data;
  const rows = [
    { ...summary.porTurma[0], frequencia: null },
    { ...summary.porTurma[1], frequencia: 0 },
    { ...summary.porTurma[2], frequencia: 80 },
  ];
  assert.deepEqual(selectReportRows(rows, "", "frequency-asc", 1).rows.map((row) => row.frequencia), [0, 80, null]);
  assert.deepEqual(selectReportRows(rows, "", "frequency-desc", 1).rows.map((row) => row.frequencia), [80, 0, null]);
});

test("catálogo acadêmico e filtros combinam etapa, série, turno e múltiplas turmas com ponderação histórica", () => {
  const state = createHistoricalDemoSeed();
  assert.equal(academicCatalog.filter(({ stage }) => stage === "fundamental").length, 27);
  assert.equal(academicCatalog.filter(({ stage }) => stage === "medio").length, 9);
  assert.equal(new Set(academicCatalog.map(({ id }) => id)).size, 36);
  const filtered = (options) => analyzeAttendance(state, week, { classes: [], ...options }).data;
  assert.equal(filtered({ stage: "fundamental" }).classes.length, 27);
  assert.equal(filtered({ stage: "medio" }).classes.length, 9);
  assert.equal(filtered({ grade: "fundamental-2" }).classes.length, 3);
  assert.ok(filtered({ shift: "morning" }).classes.every(({ turno }) => turno === "morning"));
  assert.equal(filtered({ stage: "medio", shift: "afternoon" }).classes.length, 4);
  const selected = ["escola-2026-fundamental-1-a", "escola-2026-fundamental-2-a"];
  const query = { stage: "fundamental", shift: "morning", classes: selected };
  const { classes, summary } = filtered(query);
  assert.deepEqual(classes.map(({ id }) => id).sort(), selected);
  const records = state.attendance.filter(({ turmaId, data }) => selected.includes(turmaId) && data >= summary.inicio && data <= summary.fim);
  const total = records.reduce((acc, row) => ({ present: acc.present + row.presentes, enrolled: acc.enrolled + row.matriculadosNaData }), { present: 0, enrolled: 0 });
  assert.equal(summary.frequencia, total.present / total.enrolled * 100);
  const csv = buildAttendanceCsv(summary, "week");
  assert.match(csv, /1º Ano A — Fundamental/);
  assert.match(csv, /2º Ano A — Fundamental/);
  assert.doesNotMatch(csv, /Série/);
  assert.equal(filtered({ stage: "medio", classes: selected }).summary.frequencia, null);
  assert.equal(filtered({ classes: [selected[0]] }).classes.length, 1);
  assert.deepEqual(readAcademicFilters(new URLSearchParams(academicSearch(query))), { ...query, grade: undefined });
  assert.equal(state.classes.find(({ id }) => id === "escola-2026-fundamental-9-c").ativa, false);
});

test("navegação mensal cruza o ano sem deslocamento e usa o primeiro dia civil", () => {
  assert.equal(shiftAnalysisMonth("2026-01-31", -1), "2025-12-01");
  assert.equal(shiftAnalysisMonth("2026-12-31", 1), "2027-01-01");
});

test("consulta semanal preserva o calendário, históricos de arquivadas e ausência de lançamento", () => {
  const state = createDemoSeed();
  state.classes.find(({ id }) => id === "aurora").quantidadeAtualMatriculados = 35;
  const before = structuredClone(state);
  const { data } = analyzeAttendance(state, week);
  assert.equal(data.summary.frequencia, 44 / 48 * 100);
  assert.equal(data.summary.porTurma.find(({ turma }) => turma.id === "aurora").mediaMatriculados, 30);
  assert.ok(data.summary.porTurma.some(({ turma }) => turma.id === "cais" && !turma.ativa));
  assert.equal(data.daily.find(({ start }) => start === "2026-03-04").schoolDays, 0);
  assert.equal(data.daily.find(({ start }) => start === "2026-03-03").frequency, null);
  assert.deepEqual(data.coverage, { schoolDays: 4, recordedDays: 1 });
  assert.deepEqual(state, before);
  data.summary.porTurma[0].turma.nome = "Alterada";
  assert.deepEqual(state, before);
});

test("mês e intervalo inclusivo ponderam zero, reposição e denominadores históricos", () => {
  const state = createDemoSeed();
  state.exceptions.push({ id: "reposicao", academicYearId: "ano-2026", ativa: true, data: "2026-03-07", tipo: "extra_school_day", motivo: "Reposição" });
  state.attendance.push(
    { id: "zero", turmaId: "brisa", data: "2026-03-07", presentes: 0, matriculadosNaData: 24, revision: 1 },
    { id: "corrigido", turmaId: "aurora", data: "2026-03-31", presentes: 32, matriculadosNaData: 35, revision: 1 },
  );
  const monthly = analyzeAttendance(state, month).data;
  assert.equal(monthly.summary.inicio, "2026-03-01");
  assert.equal(monthly.summary.fim, "2026-03-31");
  assert.equal(monthly.summary.registros, 4);
  assert.equal(monthly.summary.frequencia, 76 / 107 * 100);
  assert.equal(monthly.grouping, "week");
  assert.equal(monthly.series.find(({ start }) => start === "2026-03-02").frequency, 44 / 72 * 100);
  assert.equal(monthly.daily.find(({ start }) => start === "2026-03-07").frequency, 0);
  assert.equal(analyzeAttendance(state, week).data.summary.fim, "2026-03-07");
  const range = analyzeAttendance(state, custom("2026-03-07", "2026-03-31")).data;
  assert.equal(range.summary.registros, 2);
  assert.equal(range.summary.frequencia, 32 / 59 * 100);
  assert.equal(range.series.reduce((sum, item) => sum + item.enrolled, 0), range.summary.matriculados);
  const file = buildAttendanceCsv(range.summary, "custom");
  assert.match(file, /Relatório por intervalo/);
  assert.match(file, /07\/03\/2026 a 31\/03\/2026/);
  assert.match(file, /Demo Brisa;24,0;0,0;0,0%;1;0;24;Ativa/);
  assert.equal(makeAttendanceCsvFilename(range.summary.inicio, range.summary.fim, "custom"),
    "frequencia-escolar-demo-intervalo-07-03-2026-a-31-03-2026.csv");
});

test("intervalos inválidos e anos ausentes retornam estados explícitos; dia único é válido", () => {
  const state = createDemoSeed();
  for (const period of [
    custom("2026-02-30", "2026-03-06"), custom("2026-03-06", "2026-03-02"),
    custom("2025-12-31", "2026-01-01"), custom("1999-01-01", "1999-01-01"),
    { kind: "month", anchor: "2026-13-01" },
  ]) assert.equal(analyzeAttendance(state, period).status, "error");
  assert.equal(analyzeAttendance(state, { kind: "month", anchor: "2027-01-01" }).status, "academic-year-not-found");
  const empty = analyzeAttendance(state, custom("2026-03-04", "2026-03-04")).data;
  assert.equal(empty.summary.frequencia, null);
  assert.deepEqual(empty.coverage, { schoolDays: 0, recordedDays: 0 });
  assert.equal(analyzeAttendance(state, custom("2026-01-01", "2026-12-31")).data.series.length, 12);
});

test("o adaptador analítico lê uma vez, não escreve e reconstrói após alteração e restauração", async () => {
  let document = null;
  let reads = 0;
  let writes = 0;
  const open = () => createBrowserDemo({
    getStorage: () => ({
      getItem: () => { reads++; return document; },
      setItem: (_, value) => { writes++; document = value; },
    }),
    getLocks: () => ({ request: (_, run) => run() }),
  });
  const admin = open();
  const reader = open();
  await admin.selectRole("admin");
  await reader.selectRole("gestao");
  reads = 0;
  const initial = await reader.getAttendanceAnalysis(month);
  assert.equal(reads, 1);
  const initialWrites = writes;
  const turmaId = "escola-2026-fundamental-1-b";
  const previous = (await admin.getAttendanceRecord(turmaId, "2026-03-03")).record;
  assert.equal((await admin.saveAttendance({
    date: "2026-03-03", entries: [{ turmaId, presentes: 0, expectedId: previous.id, expectedRevision: previous.revision }],
  })).status, "success");
  const updated = await reader.getAttendanceAnalysis(month);
  assert.equal(updated.data.summary.presentes, initial.data.summary.presentes - previous.presentes);
  assert.deepEqual(updated.data.coverage, initial.data.coverage);
  assert.equal(writes, initialWrites + 1);
  assert.equal((await admin.restoreDemo()).status, "success");
  assert.deepEqual(await reader.getAttendanceAnalysis(month), initial);
  assert.equal(writes, initialWrites + 2);
  document = null;
  assert.equal((await reader.getAttendanceAnalysis(month)).code, "scenario-missing");
  assert.equal(writes, initialWrites + 2);
});

test("agregação e rótulos civis independem do fuso do host", () => {
  const script = `
    import { registerHooks } from 'node:module';
    registerHooks({ resolve(name, context, next) {
      return next(name.startsWith('@/lib/') ? new URL(name.slice(2) + '.ts', 'file:///' + process.cwd().replaceAll('\\\\','/') + '/').href : name, context);
    }});
    const { analyzeAttendance } = await import('./lib/attendance-analysis.ts');
    const { createDemoSeed } = await import('./lib/demo-seed.ts');
    const state = createDemoSeed();
    state.years.push({ id: 'historico-2011', ano: 2011, ativo: false });
    const result = analyzeAttendance(state, { kind: 'custom', start: '2011-12-30', end: '2011-12-31' });
    console.log(JSON.stringify(result.data.daily));
  `;
  const run = (TZ) => execFileSync(process.execPath, ["--input-type=module", "-e", script], {
    env: { ...process.env, TZ, NODE_NO_WARNINGS: "1" }, encoding: "utf8",
  });
  const utc = run("UTC");
  assert.equal(run("America/Sao_Paulo"), utc);
  assert.equal(run("Pacific/Apia"), utc);
  assert.equal(JSON.parse(utc)[0].start, "2011-12-30");
});

