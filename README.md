# Frequência Escolar — Demo

Aplicação web para registrar presença por turma, acompanhar a frequência e consultar resultados por período. O projeto é uma demonstração de portfólio com um cenário inteiramente fictício.

**[Abrir demonstração HTTPS](https://frequencia-escolar-demo.vercel.app/)** · [Repositório no GitHub](https://github.com/SaunKiziN/frequencia-escolar-demo)

![Visão geral da Frequência Escolar com indicadores, frequência por dia e comparação por etapa de ensino](docs/capturas/visao-geral-desktop.png)

## Funcionalidades

- **Painel de acompanhamento.** Veja os indicadores de frequência e cobertura de lançamentos. Filtre por período, etapa, série, turno e turma.
- **Registro Rápido.** Encontre turmas por busca ou filtros e preencha a lista de presença. Zero presentes é um lançamento válido.
- **Registro Guiado.** Escolha a data, os turnos e as turmas, depois preencha uma turma por vez. Os dois modos compartilham rascunhos e permitem revisar as alterações antes de confirmar.
- **Turmas e calendário.** Consulte a matrícula vigente na data e as exceções do calendário letivo. O papel Administrador pode gerenciar turmas, matrículas, calendário e perfis fictícios.
- **Relatórios e CSV.** Consulte resultados por semana, mês ou intervalo personalizado. Exporte o recorte filtrado em um CSV gerado no navegador.

## Conheça a interface

### Registro Rápido

O seletor de modos, o calendário e os cartões de presença ficam na mesma página. A busca permite localizar uma turma sem perder os rascunhos.

![Registro Rápido no desktop com seletor de modos, calendário e cartões de presença da 1ª série](docs/capturas/registro-rapido-desktop.png)

### Registro Guiado no celular

A etapa de preenchimento mostra o progresso, o campo de presença e os controles para avançar ou voltar na sequência.

<img src="docs/capturas/registro-guiado-mobile.png" width="320" alt="Registro Guiado no celular com uma turma em edição, campo Presentes e botões Anterior e Próxima">

<details>
<summary><strong>Relatórios e exportação CSV</strong></summary>

O exemplo mostra o recorte de março de 2026 para o 7º ano, com tabela, indicadores e gráficos.

![Relatórios no desktop com período mensal, filtro do 7º ano, tabela por turma, indicadores e gráficos](docs/capturas/relatorios-desktop.png)

</details>

## Tecnologias

- **Interface.** Next.js com App Router, React, TypeScript, Tailwind CSS, CSS Modules e ícones Lucide.
- **Dados locais.** Documento versionado em `localStorage` e Web Locks para coordenar gravações entre abas da mesma origem.
- **Qualidade e build.** Testes com o executor do Node.js, ESLint e build de produção com Webpack.

## Execução local

Use **Node.js 24** e npm. A execução local dispensa credenciais e variáveis de ambiente.

```sh
git clone https://github.com/SaunKiziN/frequencia-escolar-demo.git
cd frequencia-escolar-demo
npm ci --ignore-scripts
npm run dev
```

Abra [localhost:3000](http://localhost:3000) e escolha **Administrador** ou **Gestão**. A primeira abertura carrega o histórico fictício na semana de 2 a 6 de março de 2026.

Em **Ajuda → Gerenciar dados da demonstração**, você pode restaurar o histórico completo ou começar com a estrutura fictícia sem lançamentos. Ambas as opções pedem confirmação e substituem o cenário local, incluindo os rascunhos das abas abertas.

### Testes e build de produção

```sh
npm test
npm run lint
npm run typecheck
npm run build
npm start
```

## Qualidade

A última auditoria registrou **122 testes aprovados**, além de ESLint, verificação do TypeScript e build Webpack de produção. O autor também informou a realização de validação manual em um **Samsung Galaxy S23 Ultra**. [Auditoria da versão candidata](docs/release-candidate-1-auditoria.md)

## Limitações

- O cenário usa apenas dados fictícios. Os papéis Administrador e Gestão são simulados, sem cadastro ou autenticação.
- A demo funciona sem backend de dados. O cenário é salvo neste perfil do navegador e nesta origem. Abas da mesma origem podem compartilhar o cenário local. A demonstração não sincroniza dados entre navegadores ou dispositivos. Limpar os dados do site apaga o cenário.
- Gravações e restaurações exigem armazenamento local e Web Locks em contexto seguro, como HTTPS ou localhost. A aplicação verifica as revisões sob lock antes de gravar. Um navegador sem Web Locks pode consultar um cenário válido já salvo naquela origem.

## Autoria e direitos

Projeto de [SaunKiziN](https://github.com/SaunKiziN). Todos os direitos reservados sobre o código próprio. Os componentes de terceiros seguem suas respectivas licenças.
