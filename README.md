# Frequência Escolar — Demo

Projeto demonstrativo de portfólio para registrar a frequência por turma, acompanhar a cobertura dos lançamentos e consultar resultados por período. Todo o cenário é fictício, incluindo turmas, matrículas, frequências e perfis.

## O que a demo mostra

- **Visão geral** com indicadores e filtros por período, etapa, série, turno e turma.
- **Registro de presença** com busca e filtros no modo rápido ou preenchimento de uma turma por vez no modo guiado. Os dois modos compartilham os rascunhos e exibem uma revisão antes de gravar. Zero presentes é um lançamento válido.
- **Turmas e calendário** com histórico de matrículas por data e exceções de dias letivos. O papel Administrador pode editar turmas, matrículas, calendário e perfis fictícios.
- **Relatórios** por semana, mês ou intervalo personalizado, com exportação CSV gerada no navegador.
- **Ajuda** com instruções para explorar a demo e restaurar o cenário.

## Capturas

![Registro Rápido com seletor de modos, calendário e filtros de turmas](docs/capturas/registro-rapido.png)

![Registro Guiado em viewport móvel, com a etapa de turnos e a opção Noite indisponível](docs/capturas/registro-guiado.png)

## Executar localmente

Use Node.js 24 e npm. A execução local dispensa credenciais, variáveis de ambiente e configuração de serviços.

```sh
npm ci --ignore-scripts
npm run dev
```

Abra `http://localhost:3000` e escolha **Administrador** ou **Gestão**. Essa escolha simula os papéis da interface, sem cadastro ou autenticação. Na primeira abertura, a aplicação carrega o histórico fictício e abre na semana de 2 a 6 de março de 2026.

Para recomeçar, abra **Ajuda → Gerenciar dados da demonstração**. Você pode restaurar o histórico completo ou começar com a estrutura fictícia sem lançamentos. Ambas as opções pedem confirmação e substituem o cenário local, incluindo os rascunhos das abas abertas.

```sh
npm test
npm run lint
npm run typecheck
npm run build
npm start
```

## Tecnologia e limites

A aplicação usa Next.js App Router, React, TypeScript, Tailwind CSS, CSS Modules e ícones Lucide. A geração de produção usa Webpack. As regras de frequência, calendário e relatórios rodam no cliente. O cenário é salvo em um documento versionado em `localStorage`. A suíte usa o executor de testes do Node.js.

- Gravações e restaurações exigem armazenamento local e Web Locks em um contexto seguro, como HTTPS ou localhost. A aplicação verifica as revisões sob um lock antes de gravar. Um navegador sem Web Locks pode consultar um cenário válido já salvo naquela origem.
- Abas com o mesmo perfil de navegador e origem compartilham o cenário. Outros navegadores, endereços e dispositivos têm cenários independentes. Limpar os dados do site apaga o cenário local.
- Os perfis são simulações locais. Use apenas dados de exemplo.
- A homologação em aparelhos físicos e em um Preview HTTPS da Vercel está pendente. Os resultados da validação local e o estado da publicação estão na [auditoria da versão candidata](docs/release-candidate-1-auditoria.md).

## Direitos e licenças

Todos os direitos reservados sobre o código do projeto. Os componentes de terceiros seguem suas respectivas licenças.
