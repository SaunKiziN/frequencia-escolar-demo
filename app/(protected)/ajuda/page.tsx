import { BookOpen, ChevronDown, RotateCcw } from "lucide-react";
import { DemoRestoreButton } from "@/components/demo-restore-button";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { focusVisibleRing } from "@/lib/interaction-styles";
import styles from "./help.module.css";

const guides = [
  {
    title: "Escolher um papel",
    steps: [
      "Na entrada ou no menu, use Trocar papel para experimentar Administrador ou Gestão. Não é preciso ter conta ou senha.",
      "Os dois papéis podem registrar frequência e consultar turmas, calendário e relatórios. Administrador também pode gerenciar turmas, matrículas, calendário e perfis fictícios.",
      "A lista de Usuários serve para praticar a administração. Ela não muda os papéis que você pode escolher para explorar a demo.",
    ],
  },
  {
    title: "Registrar ou corrigir presença",
    steps: [
      "Abra Registrar presença, escolha a data e use Aplicar data ao digitar outra data. Datas não letivas não aceitam lançamentos.",
      "Escolha o turno ou busque a turma pelo nome. A lista mostra até seis turmas por página. Use Mostrar turmas para encontrar as que ainda não têm lançamento.",
      "Preencha Presentes com um inteiro entre zero e a quantidade de matriculados na data. Deixe em branco para preservar o registro; digite 0 se ninguém compareceu.",
      "Trocar turno, buscar ou mudar de página preserva os rascunhos. O total de alterações inclui as turmas que não estão visíveis.",
      "Para corrigir um lançamento, informe o novo valor no campo Presentes. Use Revisar lançamentos ou Revisar alterações, confira e confirme.",
      "Se outra aba gravar primeiro e houver conflito, confira o valor salvo e revise seu rascunho antes de confirmar novamente.",
    ],
  },
  {
    title: "Usar o Registro Guiado",
    steps: [
      "Em Registrar presença, escolha Registro Guiado. Confira a data e selecione um ou mais turnos disponíveis. Turnos sem turmas elegíveis ficam desativados.",
      "Escolha todas as turmas, somente as que não têm lançamento ou marque turmas específicas. Presença zero já conta como lançamento existente.",
      "Preencha uma turma por vez. Anterior e Próxima mantêm o rascunho; Pular mantém o registro anterior. Se você já digitou, será preciso confirmar o descarte daquela edição ao pular.",
      "Revise o conjunto e confirme uma única vez. Avançar pelas turmas não salva presença. A revisão inclui alterações fora da seleção atual e rascunhos preparados no Registro Rápido.",
      "Você pode sair para o Registro Rápido ou voltar às etapas sem perder os valores. Trocar a data com edição pendente exige confirmar o descarte. A restauração do cenário descarta rascunhos nas abas abertas.",
    ],
  },
  {
    title: "Consultar turmas, matrículas e calendário",
    steps: [
      "Em Turmas, busque pelo nome e escolha turno e situação. Selecione Arquivadas para acessar o histórico ou reativar uma turma. A busca não altera os dados.",
      "Administrador pode criar, renomear, arquivar ou reativar uma turma. Turmas fora do catálogo fictício aparecem como Sem classificação acadêmica; o sistema não deduz etapa ou série pelo nome.",
      "Em Matrícula, indique a quantidade e a data em que passou a valer. Lançamentos antigos mantêm a quantidade de matriculados que tinham quando foram gravados.",
      "Em Registrar presença, Administrador pode marcar reposições ou dias sem aula conforme o calendário e os lançamentos existentes.",
    ],
  },
  {
    title: "Consultar relatórios e exportar CSV",
    steps: [
      "Escolha Semana ou Mês e use as setas para navegar. Em Intervalo personalizado, informe as duas datas e aplique. Semana da demo volta ao período inicial.",
      "Use Filtrar dados para escolher etapa, série, turno ou turmas. O contador indica quantas categorias estão filtradas. Remova um filtro pelo botão ao lado de seu nome ou ajuste a seleção na janela de filtros.",
      "Filtros sem correspondência em outro ano permanecem identificados até você removê-los. Nenhum filtro é descartado silenciosamente.",
      "Confira o resumo e os resultados por turma. Dias sem lançamento não entram no cálculo; um lançamento com zero presentes entra.",
      "Dias com algum lançamento conta datas letivas com registro em pelo menos uma turma do recorte. Esse número não comprova que todas as turmas foram registradas.",
      "Em Relatórios, busque e ordene a lista. O resumo e os gráficos podem ser abertos abaixo da tabela.",
      "Antes de usar Exportar CSV, confira o período e o recorte informados. O arquivo inclui todas as turmas dos filtros acadêmicos, independentemente da busca e da página da lista.",
    ],
  },
  {
    title: "Entender onde os dados ficam",
    steps: [
      "Os dados da demonstração são fictícios. Use apenas dados de exemplo ao preencher as telas.",
      "As alterações ficam no armazenamento local deste navegador. Abas no mesmo perfil e endereço compartilham o cenário; outros perfis, dispositivos e visitantes têm cenários separados.",
      "Limpar os dados do site remove o cenário. Se o navegador não puder coordenar gravações entre abas, um cenário existente pode ser consultado, mas não alterado.",
    ],
  },
];

export default function HelpPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Central de Ajuda" description="Aprenda a registrar presença e consultar os dados fictícios da demonstração." />
      <section aria-label="Como usar a demonstração" className="space-y-3">
        {guides.map(({ title, steps }) => (
          <Card key={title}>
            <details className={styles.topic}>
              <summary className={`${styles.summary} ${focusVisibleRing}`}>
                <BookOpen size={18} aria-hidden="true" />
                <span>{title}</span>
                <ChevronDown size={17} className={styles.chevron} aria-hidden="true" />
              </summary>
              <CardContent className="border-t border-border bg-white">
                <ol className="list-decimal space-y-3 pl-5 text-sm leading-6 text-zinc-700">
                  {steps.map((step) => <li key={step}>{step}</li>)}
                </ol>
              </CardContent>
            </details>
          </Card>
        ))}
      </section>
      <section aria-labelledby="restore-title">
        <Card className="border-blue-200 bg-blue-50/55"><CardContent className="space-y-3">
          <h2 id="restore-title" className="flex items-center gap-2 text-lg font-bold">
            <RotateCcw size={18} className="shrink-0 text-blue-700" aria-hidden="true" />
            Gerenciar dados da demonstração
          </h2>
          <p className="text-sm leading-6 text-zinc-700">
            As duas opções substituem o cenário local deste navegador. Ao confirmar a troca, as alterações e os rascunhos serão descartados nas abas que usam o cenário.
          </p>
          <DemoRestoreButton />
        </CardContent></Card>
      </section>
    </div>
  );
}
