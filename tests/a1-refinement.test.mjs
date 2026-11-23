import assert from "node:assert/strict";
import test from "node:test";
import { registerHooks, createRequire } from "node:module";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
registerHooks({ resolve(name, context, next) {
  return next(name.startsWith("@/lib/") ? new URL(`../${name.slice(2)}.ts`, import.meta.url).href : name, context);
}});
const academic = await import("../lib/academic-filters.ts");
const view = await import("../lib/academic-filter-view.ts");
const list = await import("../lib/class-list-view.ts");
const { createHistoricalDemoSeed } = await import("../lib/demo-seed.ts");
const { analyzeAttendance } = await import("../lib/attendance-analysis.ts");
const { buildAttendanceCsv } = await import("../lib/csv.ts");
const require = createRequire(import.meta.url);
const nodes = tree => Array.isArray(tree) ? tree.flatMap(nodes) : tree?.props ? [tree,...nodes(tree.props.children),...nodes(tree.props.footer)] : [];
function controls(options, filters, onApply) {
  const code = ts.transpileModule(readFileSync(new URL("../components/academic-filter-controls.tsx", import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const loaded = {exports:{}};
  const overrides = {react:{useState:value=>[value,()=>{}],useRef:()=>({current:null})},
    "@/components/ui/button":{Button:"button"},"@/components/ui/dialog":{Dialog:"dialog"},
    "@/lib/academic-filters":academic,"@/lib/academic-filter-view":view,"@/lib/class-list-view":list,
    "./reports.module.css":{__esModule:true,default:{}}};
  vm.runInNewContext(code,{exports:loaded.exports,require:name=>Object.hasOwn(overrides,name)?overrides[name]:require(name)});
  return loaded.exports.AcademicFilterControls({options,filters,onApply,pending:false});
}

test("2026 para 2025: cada seleção indisponível continua representada por uma opção e pela URL", () => {
  const state=createHistoricalDemoSeed();
  const filters={stage:"medio",grade:"medio-2",shift:"afternoon",classes:["escola-2026-medio-2-b"]};
  const encoded=academic.academicSearch(filters);
  const {data}=analyzeAttendance(state,{kind:"month",anchor:"2025-12-01"},filters);
  const options=state.classes.filter(row=>row.academicYearId==="ano-2025");
  const tree=controls(options,filters,()=>{});
  const selects=nodes(tree).filter(node=>node.type==="select");
  for (const select of selects) {
    assert.ok(nodes(select).some(node=>node.type==="option"&&node.props.value===select.props.value));
    assert.match(nodes(select).find(node=>node.type==="option"&&node.props.value===select.props.value).props.children,/sem correspondência/);
  }
  assert.equal(data.classes.length,0); assert.equal(data.summary.registros,0);
  assert.doesNotMatch(buildAttendanceCsv(data.summary,"month"),/Demo Delta/);
  assert.equal(academic.academicSearch(filters),encoded);
  const recovered=analyzeAttendance(state,{kind:"month",anchor:"2025-12-01"},academic.emptyAcademicFilters).data;
  assert.equal(recovered.summary.registros,1); assert.match(buildAttendanceCsv(recovered.summary,"month"),/Demo Delta/);
  assert.equal(view.academicFilterChoices(options,filters).unavailable,true);
});

test("trocar etapa e remover um chip não descarta série, turno ou turmas silenciosamente", () => {
  const state=createHistoricalDemoSeed();
  const filters={stage:"fundamental",grade:"fundamental-2",shift:"morning",classes:["escola-2026-fundamental-2-a"]};
  let applied;
  const tree=controls(state.classes,filters,value=>{applied=value;});
  nodes(tree).find(node=>node.type==="select").props.onChange({target:{value:"medio"}});
  assert.deepEqual({...applied},{...filters,stage:"medio"});
  const removed=view.removeAcademicFilter(applied,"stage");
  assert.equal(removed.stage,undefined); assert.equal(removed.grade,filters.grade);
  assert.deepEqual(removed.classes,filters.classes); assert.equal(removed.shift,"morning");
  assert.equal(view.academicFilterChoices(state.classes,applied).unavailable,true);
});

test("turmas manuais e arquivadas permanecem localizáveis sem inferir classificação pelo nome", () => {
  const state=createHistoricalDemoSeed();
  const manual={id:"manual",nome:"Série Árvore",turno:"night",ativa:true,quantidadeAtualMatriculados:20};
  const rows=[...state.classes,manual]; const before=structuredClone(rows);
  assert.deepEqual(list.filterClassList(rows,"arvore","night"),[manual]);
  assert.equal(academic.academicClass(manual.id),undefined);
  const found=list.filterClassList(rows,"9º Ano C","");
  assert.equal(found.length,1); assert.equal(found[0].ativa,false);
  assert.deepEqual(rows,before);
});

test("paginar 35 turmas mantém todos os IDs uma única vez e limita cada página a seis", () => {
  const rows=Array.from({length:35},(_,id)=>({id}));
  const pages=Array.from({length:6},(_,index)=>list.classListPage(rows,index+1));
  assert.deepEqual(pages.map(page=>page.rows.length),[6,6,6,6,6,5]);
  assert.equal(new Set(pages.flatMap(page=>page.rows.map(row=>row.id))).size,35);
  assert.equal(list.classListPage(rows,99).page,6);
  assert.deepEqual(list.classListPage([],10),{page:1,pages:1,rows:[]});
});
