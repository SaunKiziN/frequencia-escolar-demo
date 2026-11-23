// Controlled hook scheduler: runs effects/cleanup/dependencies and models the parent key.
// This is not a browser or the React reconciler; layout and real focus behavior need separate checks.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";
const require = createRequire(import.meta.url);
function load(file, overrides) {
  const filename = path.resolve(file);
  const code = ts.transpileModule(fs.readFileSync(filename,"utf8"), {fileName:filename,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  const loaded = {exports:{}};
  vm.runInThisContext(`(function(require,module,exports,document){${code}\n})`,{filename})(name => {
    if (Object.hasOwn(overrides,name)) return overrides[name];
    if (name.startsWith("@/")) return load(`${name.slice(2)}${fs.existsSync(`${name.slice(2)}.ts`) ? ".ts" : ".tsx"}`,overrides);
    return require(name);
  },loaded,loaded.exports,overrides.__document ?? {addEventListener(){},removeEventListener(){}});
  return loaded.exports;
}
function nodes(tree) {
  if (Array.isArray(tree)) return tree.flatMap(nodes);
  if (!tree || typeof tree !== "object") return [];
  if (typeof tree.type === "function" && ["GuidedAttendance", "GuidedProgress"].includes(tree.type.name)) return nodes(tree.type(tree.props));
  return [tree,...nodes(tree.props?.children),...nodes(tree.props?.footer)];
}
const a="10000000-0000-4000-8000-000000000001", b="10000000-0000-4000-8000-000000000002";
function fixture() {
  const state=[], calls=[], toasts=[], pending=[], focusEvents=[];
  const element=id=>({focus:options=>focusEvents.push({id,kind:"focus",options}),scrollIntoView:options=>focusEvents.push({id,kind:"scroll",options})});
  let dirty=false, key, mounts=0, readError=false;
  const router={refresh:()=>calls.push("refresh")};
  let cursor=0, response={status:"success",savedCount:1,message:"OK"};
  const slot=initial => {
    const i=cursor++;
    if (!(i in state)) state[i]=typeof initial === "function" ? initial() : initial;
    return [state[i],value => {const next=typeof value === "function" ? value(state[i]) : value; if(!Object.is(next,state[i])){state[i]=next;dirty=true;}}];
  };
  const effect=(fn,deps)=>{
    const i=cursor++;
    const previous=state[i];
    if(!previous || deps.some((dep,index)=>!Object.is(dep,previous.deps[index]))) {
      state[i]={deps,cleanup:previous?.cleanup};
      pending.push(()=>{state[i].cleanup?.();state[i].cleanup=fn();});
    }
  };
  const data={selectedDate:"2026-03-02",weekStart:"2026-03-02",weekEnd:"2026-03-06",academicYear:{id:"year",ano:2026,ativo:true},canManageCalendar:false,
    calendarExceptions:[],schoolDays:[],
    classes:[a,b].map((id,i)=>({id,nome:`Turma ${i}`,turno:"morning",ativa:true,quantidadeAtualMatriculados:40,matriculadosNaData:40})),
    records:[{id:"record",turmaId:a,data:"2026-03-02",presentes:36,matriculadosNaData:40,revision:1}]};
  const {RegisterAttendanceView}=load("components/register-attendance-view.tsx",{
    __document:{addEventListener(){},removeEventListener(){},getElementById:element},
    react:{useState:slot,useRef:initial=>slot(()=>({current:initial}))[0],useMemo:fn=>fn(),useEffect:effect,useLayoutEffect:effect,useTransition:()=>[false,fn=>fn()]},
    "next/navigation":{useRouter:()=>router,usePathname:()=>"/registrar"},
    "@/components/ui/toast":{useToast:()=>({toast:value=>toasts.push(value)})},
    "@/components/page-header":{PageHeader:"header"},"@/components/ui/card":{Card:"section",CardContent:"div"},"@/components/ui/badge":{Badge:"span"},
    "@/components/ui/dialog":{Dialog:"dialog"},"@/components/ui/button":{Button:"button"},
    "./register-attendance.module.css":{__esModule:true,default:{}},
    "./guided-attendance.module.css":{__esModule:true,default:{}},
    "@/components/attendance-calendar":{AttendanceCalendar:"attendance-calendar"},
  });
  function render(){
    let tree;
    for(let attempt=0;attempt<20;attempt++){
      cursor=0;dirty=false;
      const outer=RegisterAttendanceView({
        result:readError ? {status:"error",message:"read failed"} : {status:"ok",data},
        commands:{saveAttendance:async input=>{calls.push(input);if(response instanceof Error)throw response;return response;}},
      });
      const root=nodes(outer).find(node=>typeof node.type==="function" && node.props.data);
      if(key!==root.key){state.forEach(slot=>slot?.cleanup?.());state.splice(2);pending.length=0;key=root.key;mounts++;}
      tree=root.type(root.props);
      nodes(tree).filter(node=>node.props?.ref&&node.props?.id).forEach(node=>{node.props.ref.current=element(node.props.id);});
      pending.splice(0).forEach(fn=>fn());
      if(!dirty)return tree;
    }
    throw new Error("Effect scheduler did not settle");
  }
  const field=id=>nodes(render()).find(n=>n.type==="input"&&n.props.id===`presentes-${id}`);
  const change=(id,value)=>field(id).props.onChange({target:{value}});
  const review=()=>nodes(render()).find(n=>n.type==="form").props.onSubmit({preventDefault(){}});
  const reviewDialog=()=>nodes(render()).find(n=>n.type==="dialog"&&/^Revisar /.test(n.props.title));
  const confirm=async()=>{review();const dialog=reviewDialog();if(dialog.props.open) await nodes(dialog).find(n=>n.props?.onClick&&n.props["data-autofocus"]).props.onClick();};
  const button=label=>nodes(render()).find(n=>n.type==="button"&&(n.props["aria-label"]===label || n.props.children===label));
  return {setReadError:value=>{readError=value;},mounts:()=>mounts,calls,toasts,focusEvents,render,change,review,reviewDialog,confirm,field,button,setResponse:value=>{response=value;},data};
}
function selectEntryFilter(f, label, value) {
  const control = nodes(f.render()).find(node => node.type === "label" && textContent(node).startsWith(label));
  nodes(control).find(node => node.type === "select").props.onChange({ target: { value } });
}
function searchEntries(f, value) {
  nodes(f.render()).find(node => node.type === "input" && node.props.type === "search").props.onChange({ target: { value } });
}

function guidedButton(f, label) {
  const tree = f.render();
  const flow = nodes(tree).find(node => node.type === "section" && node.props["aria-labelledby"] === "guided-step-title");
  return nodes(flow ?? tree).find(node => node.type === "button" && textContent(node).trim() === label);
}
function clickGuided(f, label) {
  const button = guidedButton(f, label);
  assert.ok(button, `Button exists: ${label}`);
  assert.ok(!button.props.disabled, `Button enabled: ${label}`);
  return button.props.onClick();
}
function guidedChoiceInput(f, text) {
  const label = nodes(f.render()).find(node => node.type === "label" && textContent(node).startsWith(text));
  assert.ok(label, `Choice exists: ${text}`);
  return nodes(label).find(node => node.type === "input");
}
function guidedChoice(f, text, checked = true) {
  const input = guidedChoiceInput(f, text);
  assert.ok(!input.props.disabled, `Choice enabled: ${text}`);
  input.props.onChange({ target: { checked } });
}
function beginGuided(f, shifts = ["Manhã"]) {
  f.button("Registro Guiado").props.onClick();
  clickGuided(f, "Continuar para turnos");
  for (const shift of shifts) guidedChoice(f, shift);
  clickGuided(f, "Continuar para turmas");
}

test("guiado: percorre 35 turmas uma única vez, prepara cinco e envia um único lote", async () => {
  const f = fixture();
  f.data.classes = Array.from({length:35}, (_,i) => ({...f.data.classes[0],id:i === 0 ? a : i === 1 ? b : `class-${i}`,
    nome:`Turma ${String(i).padStart(2,"0")}`,turno:i<18 ? "morning" : "afternoon"}));
  beginGuided(f,["Manhã","Tarde"]); clickGuided(f,"Começar preenchimento");
  const seen=[];
  for(let i=0;i<35;i++) {
    const input=nodes(f.render()).find(node=>node.type === "input" && node.props.id?.startsWith("presentes-"));
    assert.ok(input); seen.push(input.props.id);
    if(i<3 || i===18 || i===19) input.props.onChange({target:{value:i===0 ? "0" : "12"}});
    clickGuided(f,i===34 ? "Próxima: revisar" : "Próxima");
  }
  assert.equal(new Set(seen).size,35);
  assert.match(textContent(f.render()),/5 alterações efetivas no total/); assert.equal(f.calls.length,0);
  await clickGuided(f,"Confirmar lançamentos");
  assert.equal(f.calls.filter(call=>typeof call === "object").length,1);
  assert.equal(f.calls[0].entries.length,5); assert.equal(new Set(f.calls[0].entries.map(row=>row.turmaId)).size,5);
});

test("guiado: turno sem turmas fica indisponível e seleção em lote mantém apenas turnos elegíveis", () => {
  const f = fixture(); f.data.classes[1].turno = "afternoon";
  f.button("Registro Guiado").props.onClick(); clickGuided(f, "Continuar para turnos");
  assert.equal(guidedButton(f, "Continuar para turmas").props.disabled, true);
  assert.equal(guidedChoiceInput(f, "Noite").props.disabled, true);
  assert.match(textContent(f.render()), /NoiteNenhuma turma elegível nesta data/);
  guidedChoice(f, "Manhã");
  clickGuided(f, "Selecionar todos os turnos disponíveis");
  assert.equal(guidedChoiceInput(f, "Manhã").props.checked, true);
  assert.equal(guidedChoiceInput(f, "Tarde").props.checked, true);
  assert.equal(guidedChoiceInput(f, "Noite").props.checked, false);
  clickGuided(f, "Continuar para turmas");
  assert.match(textContent(f.render()), /Os turnos escolhidos são Manhã e Tarde/);
  assert.match(textContent(f.render()), /2 turmas escolhidas/);
  clickGuided(f, "Voltar aos turnos");
  assert.equal(guidedChoiceInput(f, "Manhã").props.checked, true);
  assert.equal(guidedChoiceInput(f, "Tarde").props.checked, true);
  clickGuided(f, "Continuar para turmas");
  assert.match(textContent(f.render()), /2 turmas escolhidas/);
  clickGuided(f, "Começar preenchimento");
  assert.ok(f.field(a)); assert.equal(f.field(b), undefined);
  assert.match(textContent(f.render()), /Turma 1 de 2/);
  clickGuided(f, "Próxima"); assert.ok(f.field(b)); assert.equal(f.field(a), undefined);
  assert.match(textContent(f.render()), /Turma 2 de 2/); assert.equal(f.calls.length, 0);
});

test("guiado: quando nenhum turno é elegível, orienta voltar à data", () => {
  const f = fixture();
  f.data.classes = [];
  f.button("Registro Guiado").props.onClick();
  clickGuided(f, "Continuar para turnos");
  assert.match(textContent(f.render()), /Volte à etapa Data e escolha outro dia letivo/);
  assert.equal(guidedButton(f, "Selecionar todos os turnos disponíveis").props.disabled, true);
  assert.equal(guidedButton(f, "Continuar para turmas").props.disabled, true);
  clickGuided(f, "Voltar à data");
  assert.ok(guidedButton(f, "Continuar para turnos"));
});

test("guiado: uma turma específica permite um único lançamento sem incluir as demais", async () => {
  const f=fixture(); beginGuided(f); guidedChoice(f,"Escolher turmas específicas"); guidedChoice(f,"Turma 1");
  clickGuided(f,"Começar preenchimento"); assert.ok(f.field(b)); assert.equal(f.field(a),undefined);
  f.change(b,"0"); clickGuided(f,"Próxima: revisar");
  assert.match(textContent(f.render()), /1 turma na sequência/);
  await clickGuided(f,"Confirmar lançamentos");
  assert.deepEqual(f.calls[0].entries.map(row=>[row.turmaId,row.presentes]),[[b,0]]);
});

test("guiado: somente sem lançamento exclui presença zero e lida com nenhuma pendência", () => {
  const f = fixture(); f.data.records[0].presentes = 0;
  beginGuided(f); guidedChoice(f, "Somente turmas sem lançamento");
  assert.match(textContent(f.render()), /1 turma escolhida/);
  clickGuided(f, "Começar preenchimento"); assert.ok(f.field(b)); assert.equal(f.field(a), undefined);
  clickGuided(f, "Ajustar seleção");
  f.data.records.push({ id: "second", turmaId: b, data: f.data.selectedDate, presentes: 0, matriculadosNaData: 40, revision: 1 });
  assert.equal(guidedButton(f, "Começar preenchimento").props.disabled, true);
  assert.match(textContent(f.render()), /Todas as turmas elegíveis desses turnos já têm lançamento/);
  assert.equal(f.calls.length, 0);
});

test("guiado: seleção específica é pesquisável e marcar/limpar não apaga rascunho", () => {
  const f = fixture(); f.change(a, "30");
  beginGuided(f); guidedChoice(f, "Escolher turmas específicas");
  guidedChoice(f, "Turma 1");
  const search = nodes(f.render()).find(node => node.type === "input" && node.props.type === "search");
  search.props.onChange({ target: { value: "não existe" } });
  assert.match(textContent(f.render()), /Nenhuma turma corresponde à busca neste turno/);
  assert.match(textContent(f.render()), /1 turma escolhida/);
  search.props.onChange({ target: { value: "" } });
  clickGuided(f, "Limpar seleção de turmas");
  assert.equal(guidedButton(f, "Começar preenchimento").props.disabled, true);
  clickGuided(f, "Selecionar todas as elegíveis");
  clickGuided(f, "Começar preenchimento"); assert.equal(f.field(a).props.value, "30");
  f.button("Registro Rápido").props.onClick(); assert.equal(f.field(a).props.value, "30");
});

test("guiado: revisão envia um lote global incluindo edições do rápido e fora dos turnos atuais", async () => {
  const f = fixture(); f.data.classes[1].turno = "afternoon"; f.change(a, "30");
  beginGuided(f, ["Tarde"]); clickGuided(f, "Começar preenchimento"); f.change(b, "0");
  clickGuided(f, "Próxima: revisar");
  assert.match(textContent(f.render()), /1 alteração fora da seleção atual também entra na revisão/);
  assert.equal(f.calls.length, 0);
  await clickGuided(f, "Confirmar lançamentos");
  assert.deepEqual(f.calls[0].entries.map(row => [row.turmaId, row.presentes, row.expectedRevision]), [[a,30,1],[b,0,null]]);
  assert.match(textContent(f.render()), /Frequência confirmada/);
});

test("guiado: próxima e anterior preservam valores sem anunciar salvamento", () => {
  const f = fixture(); beginGuided(f); clickGuided(f, "Começar preenchimento");
  f.change(a, "32"); clickGuided(f, "Próxima"); f.change(b, "12");
  clickGuided(f, "Anterior"); assert.equal(f.field(a).props.value, "32");
  clickGuided(f, "Próxima"); assert.equal(f.field(b).props.value, "12");
  assert.match(textContent(f.render()), /2 alterações preparadas/);
  assert.equal(f.calls.length, 0); assert.equal(f.toasts.length, 0);
});

test("guiado: pular rascunho pede confirmação; cancelar preserva e confirmar mantém registro anterior", () => {
  const f = fixture(); beginGuided(f); clickGuided(f, "Começar preenchimento"); f.change(a, "30");
  clickGuided(f, "Pular turma");
  assert.equal(nodes(f.render()).find(node => node.type === "dialog" && node.props.title === "Pular turma com alteração?").props.open, true);
  f.button("Continuar preenchendo").props.onClick(); assert.equal(f.field(a).props.value, "30");
  clickGuided(f, "Pular turma"); f.button("Pular e descartar esta edição").props.onClick();
  assert.ok(f.field(b)); clickGuided(f, "Anterior"); assert.equal(f.field(a).props.value, "36");
  assert.match(textContent(f.render()), /Pulada · sem alteração/); assert.equal(f.calls.length, 0);
});

test("guiado: vazio, equivalente e pular sem edição não geram lançamentos; zero permanece alteração válida", () => {
  for (const value of ["", "036"]) {
    const f = fixture(); beginGuided(f); clickGuided(f, "Começar preenchimento"); f.change(a, value);
    clickGuided(f, "Próxima"); clickGuided(f, "Pular turma");
    assert.equal(guidedButton(f, "Confirmar lançamentos").props.disabled, true);
    assert.equal(f.calls.length, 0);
  }
  const f = fixture(); beginGuided(f); clickGuided(f, "Começar preenchimento"); f.change(a, "0");
  clickGuided(f, "Próxima"); clickGuided(f, "Pular turma");
  assert.equal(guidedButton(f, "Confirmar lançamentos").props.disabled, false);
});

test("guiado: validação impede avançar e confirmar; revisão permite voltar diretamente à turma inválida", () => {
  const f = fixture(); beginGuided(f); clickGuided(f, "Começar preenchimento"); f.change(a, "41");
  clickGuided(f, "Próxima"); assert.ok(f.field(a)); assert.match(textContent(f.render()), /Confira a quantidade de presentes/);
  clickGuided(f, "Revisar sequência (0)");
  assert.equal(guidedButton(f, "Confirmar lançamentos").props.disabled, true);
  clickGuided(f, "Corrigir: Turma 0"); assert.equal(f.field(a).props["aria-invalid"], true);
  f.change(a, "35"); clickGuided(f, "Próxima"); clickGuided(f, "Próxima: revisar");
  assert.equal(guidedButton(f, "Confirmar lançamentos").props.disabled, false); assert.equal(f.calls.length, 0);
});

test("guiado: ajuste de turnos e retorno de modo retêm rascunhos; sair não salva", () => {
  const f = fixture(); f.data.classes[1].turno = "afternoon";
  beginGuided(f); clickGuided(f, "Começar preenchimento"); f.change(a, "31");
  clickGuided(f, "Ajustar seleção"); clickGuided(f, "Voltar aos turnos");
  guidedChoice(f, "Manhã", false); guidedChoice(f, "Tarde"); clickGuided(f, "Continuar para turmas");
  clickGuided(f, "Começar preenchimento"); f.change(b, "11");
  f.button("Sair do guiado mantendo rascunhos").props.onClick();
  assert.equal(f.field(a).props.value, "31"); assert.equal(f.field(b).props.value, "11");
  f.button("Registro Guiado").props.onClick(); assert.equal(f.field(b).props.value, "11");
  clickGuided(f, "Próxima: revisar"); assert.match(textContent(f.render()), /2 alterações efetivas no total/);
  assert.equal(f.calls.length, 0);
});

test("guiado: conflito preserva lote e exige escolha explícita e nova confirmação", async () => {
  const f = fixture(); beginGuided(f); clickGuided(f, "Começar preenchimento");
  f.change(a, "30"); clickGuided(f, "Próxima"); f.change(b, "10"); clickGuided(f, "Próxima: revisar");
  f.setResponse({ status: "conflict", message: "Conflito", conflicts: [{turmaId:a,id:"record",revision:2,presentes:38,matriculadosNaData:40}] });
  await clickGuided(f, "Confirmar lançamentos");
  assert.equal(guidedButton(f, "Confirmar lançamentos").props.disabled, true);
  assert.equal(f.toasts.some(toast => toast.variant === "success"), false);
  f.button("Manter meu valor para revisão").props.onClick();
  assert.equal(f.calls.length, 1); f.setResponse({status:"success",savedCount:2,message:"OK"});
  await clickGuided(f, "Confirmar lançamentos");
  assert.deepEqual(f.calls[1].entries.map(row => [row.turmaId,row.presentes,row.expectedRevision]), [[a,30,2],[b,10,null]]);
  assert.match(textContent(f.render()), /Frequência confirmada/);
});

test("guiado: falha de armazenamento ou resposta perdida não conclui a sequência e preserva edições", async () => {
  for (const response of [{status:"error",code:"quota",message:"Sem espaço"}, new Error("lost response")]) {
    const f = fixture(); beginGuided(f); clickGuided(f, "Começar preenchimento"); f.change(a, "30");
    clickGuided(f, "Próxima"); clickGuided(f, "Próxima: revisar"); f.setResponse(response);
    await clickGuided(f, "Confirmar lançamentos");
    assert.doesNotMatch(textContent(f.render()), /Frequência confirmada/);
    clickGuided(f, "Corrigir: Turma 0"); assert.equal(f.field(a).props.value, "30");
    assert.equal(f.toasts.some(toast => toast.variant === "success"), false);
  }
});

test("guiado: conclusão só aparece depois do retorno confirmado da gravação", async () => {
  const f = fixture(); beginGuided(f); clickGuided(f, "Começar preenchimento"); f.change(a, "30");
  clickGuided(f, "Próxima"); clickGuided(f, "Próxima: revisar");
  let resolve; f.setResponse(new Promise(done => {resolve=done;}));
  const saving = clickGuided(f, "Confirmar lançamentos");
  assert.ok(guidedButton(f, "Salvando…").props.disabled); assert.doesNotMatch(textContent(f.render()), /Frequência confirmada/);
  resolve({status:"success",savedCount:1,message:"OK"}); await saving;
  assert.match(textContent(f.render()), /Frequência confirmada/);
});

test("guiado: matrícula ausente e turma inativa não entram na seleção; nenhuma elegível explica o vazio", () => {
  const f = fixture(); f.data.records=[];
  f.data.classes[0].matriculadosNaData=null; f.data.classes[1].ativa=false;
  f.button("Registro Guiado").props.onClick(); clickGuided(f, "Continuar para turnos");
  assert.equal(guidedChoiceInput(f, "Manhã").props.disabled, true);
  assert.equal(guidedButton(f,"Continuar para turmas").props.disabled,true);
  assert.match(textContent(f.render()), /Nenhuma turma está disponível para lançamento nesta data/); assert.equal(f.calls.length,0);
});

test("guiado: dia sem aula bloqueia; sábado excepcional é permitido; trocar data reinicia apenas a sequência", () => {
  const f=fixture();f.data.records=[]; f.data.selectedDate="2026-03-07";
  f.button("Registro Guiado").props.onClick();
  assert.equal(guidedButton(f,"Continuar para turnos").props.disabled,true);
  f.data.calendarExceptions=[{id:"extra",academicYearId:"year",data:"2026-03-07",tipo:"extra_school_day",motivo:"Reposição",ativa:true}];
  clickGuided(f,"Continuar para turnos");guidedChoice(f,"Manhã");clickGuided(f,"Continuar para turmas");clickGuided(f,"Começar preenchimento"); f.change(a,"0");
  f.data.selectedDate="2026-03-09";
  assert.equal(f.button("Registro Guiado").props["aria-pressed"],true);
  assert.ok(guidedButton(f,"Continuar para turnos")); assert.equal(f.calls.length,0);
});

test("35 turmas: busca e turnos preservam cinco alterações, inclusive zero, e revisam um único lote completo", async () => {
  const f = fixture();
  f.data.classes = Array.from({ length: 35 }, (_, i) => ({ ...f.data.classes[0],
    id: i === 0 ? a : i === 1 ? b : `class-${i}`, nome: `Turma ${String(i).padStart(2, "0")}`, turno: i < 20 ? "morning" : "afternoon" }));
  selectEntryFilter(f, "Turno das turmas", "morning");
  f.change(a, "0"); f.change(b, "12"); f.change("class-2", "15");
  searchEntries(f, "Turma 02");
  assert.equal(f.field("class-2").props.value, "15");
  assert.match(textContent(f.render()), /3 alterações para revisar.*2 fora da lista visível/);
  searchEntries(f, "");
  selectEntryFilter(f, "Turno das turmas", "afternoon");
  f.change("class-20", "10"); f.change("class-21", "11");
  assert.match(textContent(f.render()), /5 alterações para revisar.*3 fora da lista visível/);
  f.review();
  const dialog = f.reviewDialog();
  assert.equal(definitions(dialog)["Alterações a salvar"], "5");
  assert.match(textContent(dialog), /Turma 00/); assert.match(textContent(dialog), /Turma 21/);
  await nodes(dialog).find(node => node.props?.onClick && node.props["data-autofocus"]).props.onClick();
  const writes = f.calls.filter(call => typeof call === "object");
  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0].entries.map(row => [row.turmaId, row.presentes, row.expectedRevision]),
    [[a,0,1],[b,12,null],["class-2",15,null],["class-20",10,null],["class-21",11,null]]);
});

test("busca sem resultado e paginação preservam rascunhos e não limitam a revisão", () => {
  const f = fixture();
  f.data.classes.push(...Array.from({ length: 10 }, (_, i) => ({ ...f.data.classes[0], id: `class-${i}`, nome: `Turma adicional ${i}` })));
  f.change(a, "32");
  nodes(f.render()).find(node => node.type === "button" && textContent(node) === "Próximas turmas").props.onClick();
  assert.equal(f.field(a), undefined);
  searchEntries(f, "não existe");
  assert.match(textContent(f.render()), /rascunhos continuam preservados/);
  f.review(); assert.equal(definitions(f.reviewDialog())["Alterações a salvar"], "1");
  searchEntries(f, ""); assert.equal(f.field(a).props.value, "32");
});

test("rótulos e descrições da presença incluem turma, matrícula, estado, valor salvo e limites", () => {
  const f = fixture();
  const input = f.field(a).props;
  const tree = f.render();
  const labels = input["aria-labelledby"].split(" ").map(id => nodes(tree).find(node => node.props?.id === id));
  assert.deepEqual(labels.map(textContent), ["Presentes", "Turma 0"]);
  const descriptions = input["aria-describedby"].split(" ").map(id => nodes(tree).find(node => node.props?.id === id));
  assert.ok(descriptions.every(Boolean));
  const description = descriptions.map(textContent).join(" ");
  assert.match(description, /40 matriculados/); assert.match(description, /Com registro/);
  assert.match(description, /Registrado: 36/); assert.match(description, /zero é válido/);
  f.change(a, "41");
  assert.equal(f.field(a).props["aria-invalid"], true);
  assert.ok(f.field(a).props["aria-describedby"].includes(`error-${a}`));
});

test("erro oculto pela busca é revelado antes de revisar, sem enviar um lote parcial", async () => {
  const f = fixture(); f.change(a, "41"); searchEntries(f, "Turma 1"); f.change(b, "12");
  f.review();
  assert.equal(f.reviewDialog().props.open, false);
  assert.equal(f.calls.length, 0);
  assert.equal(f.field(a).props.value, "41");
  assert.match(textContent(f.render()), /lista foi ajustada/);
  assert.equal(f.focusEvents.at(-1).id, `presentes-${a}`);
});

test("only real changes are sent; empty untouched classes stay omitted; zero is explicit",async()=>{
  const f=fixture();f.change(b,"0");await f.confirm();
  assert.deepEqual(f.calls[0],{date:"2026-03-02",entries:[{turmaId:b,presentes:0,expectedId:null,expectedRevision:null}]});
});

test("conflito de turma oculta retorna ao acesso de revisão e preserva o lote até nova confirmação", async () => {
  const f = fixture(); f.change(a, "32"); f.change(b, "12"); searchEntries(f, "Turma 1");
  f.setResponse({status:"conflict",message:"Conflito",conflicts:[{turmaId:a,id:"record",revision:2,presentes:31,matriculadosNaData:40}]});
  await f.confirm();
  assert.equal(f.field(a), undefined); assert.equal(f.field(b).props.value, "12");
  f.button("Manter meu valor para revisão").props.onClick(); f.render();
  assert.equal(f.focusEvents.at(-1).id, "review-all");
  assert.equal(f.calls.filter(call=>typeof call === "object").length,1);
  f.setResponse({status:"success",savedCount:2,message:"OK"}); await f.confirm();
  assert.deepEqual(f.calls.filter(call=>typeof call === "object")[1].entries.map(row=>[row.turmaId,row.presentes,row.expectedRevision]),[[a,32,2],[b,12,null]]);
});

test("dias sem aula apresentam turmas como indisponíveis, sem confundir com lançamentos pendentes", () => {
  const f = fixture();
  f.data.selectedDate = "2026-03-04";
  f.data.calendarExceptions = [{id:"closed",academicYearId:"year",data:"2026-03-04",tipo:"no_school",motivo:"Pausa",ativa:true}];
  selectEntryFilter(f,"Mostrar turmas","unavailable");
  assert.ok(f.field(a)); assert.equal(f.field(a).props.disabled,true);
  assert.match(textContent(f.render()),/2 de 2 turmas no recorte.*2 indisponíveis/);
  selectEntryFilter(f,"Mostrar turmas","missing");
  assert.equal(f.field(a),undefined); assert.match(textContent(f.render()),/Nenhuma turma corresponde/);
  assert.equal(f.calls.length,0);
});
test("unchanged, numerically equal and cleared fields never call save",async()=>{
  for(const value of ["36","036",""]){const f=fixture();f.change(a,value);await f.confirm();assert.equal(f.calls.length,0);}
});
test("conflict preserves every draft and requires explicit resolution and a new confirmation",async()=>{
  const f=fixture();f.change(a,"35");f.change(b,"12");
  f.setResponse({status:"conflict",message:"Nenhuma alteração salva",conflicts:[{turmaId:a,id:"record",revision:2,presentes:37,matriculadosNaData:40}]});
  await f.confirm();assert.equal(f.field(a).props.value,"35");assert.equal(f.field(b).props.value,"12");assert.equal(f.calls.length,1);
  f.button("Manter meu valor para revisão").props.onClick();assert.equal(f.calls.length,1);
  f.setResponse({status:"conflict",message:"Novo conflito",conflicts:[{turmaId:a,id:"record",revision:3,presentes:38,matriculadosNaData:40}]});
  await f.confirm();assert.equal(f.calls[1].entries[0].expectedRevision,2);assert.equal(f.field(a).props.value,"35");
  f.button("Usar valor salvo").props.onClick();f.setResponse({status:"success",savedCount:1,message:"OK"});await f.confirm();
  assert.deepEqual(f.calls[2].entries.map(e=>e.turmaId),[b]);
});
test("lost response preserves draft, releases save state and makes no rollback claim",async()=>{
  const f=fixture();f.change(a,"35");f.setResponse(new Error("network"));await f.confirm();
  assert.equal(f.field(a).props.value,"35");assert.equal(f.field(a).props.disabled,false);
  assert.equal(f.calls.length,1);assert.match(f.toasts.at(-1).description,/verificar/);
});
test("incoming records cannot remount or silently replace unsaved drafts",()=>{
  const f=fixture();f.change(a,"35");f.data.records=[{...f.data.records[0],presentes:37,revision:2}];
  assert.equal(f.field(a).props.value,"35");
});

test("P1: edit during success refresh preserves both draft and original revision",async()=>{
  const f=fixture();f.change(b,"12");await f.confirm();
  f.change(a,"35");
  const mounts=f.mounts();
  f.data.records=[{...f.data.records[0],presentes:37,revision:2},
    {id:"new-record",turmaId:b,data:"2026-03-02",presentes:12,matriculadosNaData:40,revision:1}];
  assert.equal(f.field(a).props.value,"35");assert.equal(f.mounts(),mounts);
  await f.confirm();
  assert.deepEqual(f.calls.filter(call=>typeof call==="object").at(-1).entries,
    [{turmaId:a,presentes:35,expectedId:"record",expectedRevision:1}]);
});

test("an edit returning to the pre-save value is still sent with a conservative token",async()=>{
  const f=fixture();f.change(a,"35");await f.confirm();f.change(a,"36");
  f.data.records=[{...f.data.records[0],presentes:35,revision:2}];
  assert.equal(f.field(a).props.value,"36");await f.confirm();
  assert.deepEqual(f.calls.filter(call=>typeof call==="object").at(-1).entries,
    [{turmaId:a,presentes:36,expectedId:"record",expectedRevision:1}]);
});

test("clean fields refresh while dirty fields retain their original precondition",async()=>{
  const f=fixture();f.change(b,"10");
  f.data.records=[{...f.data.records[0],presentes:37,revision:2},
    {id:"other",turmaId:b,data:"2026-03-02",presentes:11,matriculadosNaData:30,revision:1}];
  assert.equal(f.field(a).props.value,"37");assert.equal(f.field(b).props.value,"10");
  await f.confirm();
  assert.deepEqual(f.calls[0].entries,[{turmaId:b,presentes:10,expectedId:null,expectedRevision:null}]);
});

test("clean props after calendar refresh allow a legitimate correction with the new token",async()=>{
  const f=fixture();f.render();const mounts=f.mounts();
  f.data.records=[{...f.data.records[0],presentes:37,revision:3}];
  f.data.calendarExceptions=[];
  assert.equal(f.field(a).props.value,"37");assert.equal(f.mounts(),mounts);
  f.change(a,"38");await f.confirm();assert.equal(f.calls[0].entries[0].expectedRevision,3);
});

test("failed refresh leaves the post-save draft and old precondition available",async()=>{
  const f=fixture();f.change(a,"35");await f.confirm();
  // No incoming props: simulate refresh failing after a committed save.
  f.change(a,"34");assert.equal(f.field(a).props.value,"34");
  await f.confirm();assert.equal(f.calls.filter(call=>typeof call==="object").at(-1).entries[0].expectedRevision,1);
});

test("a server read error retains the mounted form, draft and original token",async()=>{
  const f=fixture();f.change(a,"35");const mounts=f.mounts();f.setReadError(true);
  assert.equal(f.field(a).props.value,"35");assert.equal(f.mounts(),mounts);
  await f.confirm();assert.equal(f.calls[0].entries[0].expectedRevision,1);
});

function textContent(tree) {
  if (Array.isArray(tree)) return tree.map(textContent).join("");
  if (tree === null || tree === undefined || typeof tree === "boolean") return "";
  if (typeof tree?.type === "function" && ["GuidedAttendance", "GuidedProgress"].includes(tree.type.name)) return textContent(tree.type(tree.props));
  return typeof tree === "object" ? textContent(tree.props?.children) : String(tree);
}
function definitions(tree) {
  return Object.fromEntries(nodes(tree).filter(node=>node.type==="div").flatMap(node=>{
    const children=Array.isArray(node.props?.children) ? node.props.children : [];
    const term=children.find(child=>child?.type==="dt");
    const value=children.find(child=>child?.type==="dd");
    return term&&value ? [[textContent(term),textContent(value)]] : [];
  }));
}
const conflictFor=(id,presentes=31)=>({turmaId:id,id:`record-${id}`,revision:2,presentes,matriculadosNaData:40});
const banner=f=>nodes(f.render()).find(node=>node.props?.["aria-labelledby"]==="attendance-conflict-title");

test("conflict banner separates original, server and draft, without duplicate alerts or success",async()=>{
  const f=fixture();f.data.records[0].presentes=30;f.change(a,"32");
  f.setResponse({status:"conflict",message:"duplicate message",conflicts:[conflictFor(a)]});
  await f.confirm();
  assert.deepEqual(definitions(banner(f)),{
    "Valor ao iniciar a edição":"30","Valor salvo atualmente no servidor":"31","Seu rascunho":"32",
  });
  assert.match(textContent(banner(f)),/Nenhuma alteração deste envio foi salva/);
  assert.equal(nodes(f.render()).filter(node=>node.props?.role==="alert").length,1);
  assert.doesNotMatch(textContent(f.render()),/duplicate message|Registrado: 30/);
  assert.equal(f.toasts.length,0);
  assert.equal(f.reviewDialog().props.open,false);
  assert.equal(nodes(f.render()).some(node=>node.type==="button"&&textContent(node).trim()==="Revisar tudo"),false,
    "review access directs the user to pending conflicts");
  assert.ok(f.field(a).props["aria-describedby"].split(" ").includes(`conflict-context-${a}`));
  assert.equal(textContent(nodes(f.render()).find(node=>node.props?.htmlFor===`presentes-${a}`)),"Seu rascunho (presentes)");
  const heading=nodes(banner(f)).find(node=>node.type==="h2");
  assert.equal(heading.props.tabIndex,-1);
  assert.deepEqual(f.focusEvents.slice(-2),[
    {id:"attendance-conflict-title",kind:"focus",options:{preventScroll:true}},
    {id:"attendance-conflict-title",kind:"scroll",options:{block:"start",behavior:"instant"}},
  ]);
});

test("pending conflicts survive edits and refresh; review returns to banner without a save",async()=>{
  const f=fixture();f.change(a,"32");
  f.setResponse({status:"conflict",conflicts:[conflictFor(a)]});await f.confirm();f.render();
  const focusCount=f.focusEvents.length;
  f.change(a,"33");f.data.records=[{...f.data.records[0],presentes:34,revision:3}];
  assert.equal(definitions(banner(f))["Valor ao iniciar a edição"],"36");
  assert.equal(definitions(banner(f))["Valor salvo atualmente no servidor"],"31");
  assert.equal(definitions(banner(f))["Seu rascunho"],"33");
  assert.equal(f.focusEvents.length,focusCount,"typing does not repeatedly move focus");
  f.review();assert.equal(f.reviewDialog().props.open,false);assert.equal(f.calls.length,1);
  assert.equal(f.focusEvents.at(-1).id,"attendance-conflict-title");
});

test("multiple conflicts remain until each conscious choice; focus and labels identify the class",async()=>{
  const f=fixture();f.change(a,"32");f.change(b,"12");
  f.setResponse({status:"conflict",conflicts:[conflictFor(a),conflictFor(b,11)]});await f.confirm();
  const buttons=nodes(banner(f)).filter(node=>node.type==="button");
  assert.equal(new Set(buttons.map(node=>node.props["aria-label"])).size,4);
  f.button("Manter meu valor para revisão").props.onClick();
  assert.ok(banner(f));assert.equal(f.calls.length,1);assert.equal(f.field(a).props.value,"32");
  assert.equal(f.focusEvents.at(-1).id,"attendance-conflict-title");
  f.button("Usar valor salvo").props.onClick();assert.equal(banner(f),undefined);
  assert.equal(f.focusEvents.at(-1).id,`presentes-${b}`);
  assert.equal(f.field(b).props.value,"11");assert.equal(f.calls.length,1);
  assert.equal(f.toasts.length,0);assert.equal(f.reviewDialog().props.open,false);
  assert.equal(nodes(f.render()).some(node=>node.type==="button"&&textContent(node).trim()==="Revisar tudo"),true,
    "review access returns after the last conflict is resolved");
  f.setResponse({status:"success",savedCount:1,message:"OK"});await f.confirm();
  assert.deepEqual(f.calls[1].entries.map(entry=>[entry.turmaId,entry.presentes,entry.expectedRevision]),[[a,32,2]]);
});

test("conflict distinguishes absent records, explicit zero and a cleared draft",async()=>{
  const f=fixture();f.data.records=[];f.change(a,"0");
  f.setResponse({status:"conflict",conflicts:[conflictFor(a,0)]});await f.confirm();
  assert.deepEqual(definitions(banner(f)),{
    "Valor ao iniciar a edição":"Sem lançamento","Valor salvo atualmente no servidor":"0","Seu rascunho":"0",
  });
  f.change(a,"");assert.equal(definitions(banner(f))["Seu rascunho"],"Campo vazio");
  const g=fixture();g.change(a,"0");g.setResponse({status:"conflict",conflicts:[{...conflictFor(a,null),id:null,revision:null,matriculadosNaData:null}]});await g.confirm();
  assert.equal(definitions(banner(g))["Valor salvo atualmente no servidor"],"Sem lançamento");
});

test("review counts twelve available classes, one actual write, one preserved and ten absent",async()=>{
  const f=fixture();
  f.data.classes.push(...Array.from({length:10},(_,i)=>({...f.data.classes[0],id:`empty-${i}`,nome:`Vazia ${i}`})));
  f.data.records.push({...f.data.records[0],id:"record-b",turmaId:b,presentes:29});
  f.change(a,"32");f.review();const dialog=f.reviewDialog();
  assert.match(textContent(dialog),/12 turmas disponíveis/);
  assert.deepEqual(definitions(dialog),{
    "Com lançamento existente ou preenchido":"2","Alterações a salvar":"1","Preservadas sem alteração":"1","Continuam sem lançamento":"10",
  });
  const writes=nodes(dialog).find(node=>node.props?.["aria-label"]==="Alterações que serão salvas");
  assert.match(textContent(writes),/Turma 0/);assert.doesNotMatch(textContent(writes),/Turma 1/);
  await f.confirm();assert.equal(f.calls[0].entries.length,Number(definitions(dialog)["Alterações a salvar"]));
});

test("cleared existing fields are preserved; new explicit zero is an actual write",async()=>{
  const f=fixture();f.change(a,"");f.change(b,"0");f.review();
  const dialog=f.reviewDialog();
  assert.deepEqual(definitions(dialog),{
    "Com lançamento existente ou preenchido":"2","Alterações a salvar":"1","Preservadas sem alteração":"1","Continuam sem lançamento":"0",
  });
  const preserved=nodes(dialog).find(node=>node.props?.["aria-label"]==="Preservadas sem alteração");
  assert.match(textContent(preserved),/Turma 0: 36 presentes/);
  await f.confirm();assert.deepEqual(f.calls[0].entries.map(entry=>[entry.turmaId,entry.presentes]),[[b,0]]);
});

test("equivalent numbers show no writes; cancel retains the draft and never persists",()=>{
  const f=fixture();f.change(a,"036");f.review();
  assert.equal(definitions(f.reviewDialog())["Alterações a salvar"],"0");
  assert.match(textContent(f.reviewDialog()),/Nenhuma alteração para salvar/);
  f.button("Voltar").props.onClick();assert.equal(f.reviewDialog().props.open,false);
  assert.equal(f.field(a).props.value,"036");assert.equal(f.calls.length,0);
});

test("forced post-save correction is counted even when equal to the original reference",async()=>{
  const f=fixture();f.change(a,"35");await f.confirm();f.change(a,"36");
  f.data.records=[{...f.data.records[0],presentes:35,revision:2}];f.review();
  assert.equal(definitions(f.reviewDialog())["Alterações a salvar"],"1");
  await f.confirm();assert.equal(f.calls.filter(call=>typeof call==="object").at(-1).entries.length,1);
});

test("review displays the previous value and the new zero without announcing persistence early", async () => {
  const f = fixture();
  f.change(a, "0");
  f.review();
  const writes = nodes(f.reviewDialog()).find(node => node.props?.["aria-label"] === "Alterações que serão salvas");
  assert.match(textContent(writes), /Antes 36/);
  assert.match(textContent(writes), /Após salvar 0/);
  assert.equal(f.toasts.length, 0);
  await f.confirm();
  assert.equal(f.toasts.at(-1).variant, "success");
  assert.equal(f.calls.find(call => typeof call === "object").entries[0].presentes, 0);
});

test("missing enrollment blocks review and preserves an existing draft with class-specific guidance", async () => {
  const f = fixture();
  f.change(b, "15");
  f.data.classes = f.data.classes.map((row) => row.id === b
    ? { ...row, matriculadosNaData: null, primeiraMatriculaEm: "2026-03-03" } : row);
  assert.equal(f.field(b).props.disabled, true);
  assert.equal(f.field(b).props.value, "15");
  assert.match(textContent(f.render()), /primeira matrícula de Turma 1 vale a partir de 03\/03\/2026/);
  await f.confirm();
  assert.equal(f.reviewDialog().props.open, false);
  assert.equal(f.calls.length, 0);
});

test("a data sem aula explica a exceção e bloqueia o lançamento", async () => {
  const f = fixture();
  f.data.records = [];
  f.data.calendarExceptions = [{ id: "pause", academicYearId: "year", data: f.data.selectedDate,
    tipo: "no_school", motivo: "Pausa demonstrativa", ativa: true }];
  const tree = f.render();
  const notice = nodes(tree).find((node) => node.type?.name === "AttendanceNotice" && node.props.title === "Dia não letivo");
  assert.match(textContent(notice), /Pausa demonstrativa.*Escolha um dia letivo/);
  assert.equal(f.field(a).props.disabled, true);
  await f.confirm();
  assert.equal(f.calls.length, 0);
});
