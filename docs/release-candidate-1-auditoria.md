# Frequência Escolar — Demo | Auditoria da candidata 1.0

23 de novembro de 2026

**Primeira publicação pública sujeita à aprovação explícita do desenvolvedor.** Na auditoria inicial, a situação de autoria e distribuição ainda precisava de confirmação. Para a publicação inicial, o desenvolvedor declarou ter criado o sistema original por iniciativa própria, gratuitamente, sem contrato ou cessão de direitos. Declarou também que comunicou à escola, desde o início, a finalidade de portfólio. O registro dessa declaração não substitui uma análise jurídica independente.

## 1. Estado inicial

- A revisão ocorreu no diretório exclusivo da candidata. O diretório estava sem `.git`, com fontes, testes, documentação de fases anteriores, dependências instaladas e build local. Sem índice ou histórico Git, a comparação de alterações foi feita pelos hashes do checkpoint. A auditoria abrange o conteúdo atual, sem uma base de commits anteriores para inspecionar.
- Foram consultadas as notas de análise, refinamento, painel e Registro Guiado. Elas registravam cinco etapas do guiado, editor compartilhado entre modos e confirmação por lote. O inventário de arquivos anterior estava desatualizado.
- A linha de base executou 121 testes com sucesso, ESLint, TypeScript e o build Webpack 16.3.4. O primeiro acesso por HTTP no IPv4 da própria máquina, em perfil novo do Chrome, exibiu `Cenário indisponível` com Web Locks ausente. O carregamento infinito relatado ficou sem reprodução nesse ambiente.

## 2. Checkpoint e integridade

O checkpoint persistente está em uma pasta local privada do perfil Windows, fora da candidata e dos demais projetos. O arquivo `checkpoint.tar.gz` contém 101 arquivos iniciais, com `.next` e `node_modules` fora do arquivo por serem regeneráveis. Cada entrada foi comparada com a fonte por SHA-256, o inventário está em `sha256.json` ao lado do arquivo e o SHA-256 do pacote foi calculado novamente pelo PowerShell.

```text
b35d29272d9510e51a078de6ea991ff70ba42d966887d6992e2f1b18bacbb46f
```

Os três documentos internos e a imagem de marca anterior movidos para fora do pacote também foram comparados com o checkpoint depois da transferência. Os ícones anteriores continuam recuperáveis pelo arquivo do checkpoint.

## 3. Arquivos modificados

| Área | Arquivos |
| --- | --- |
| Registro | `components/register-attendance-view.tsx`, `components/guided-attendance.tsx`, `components/guided-attendance.module.css` |
| Identidade, Ajuda e perfis | `app/layout.tsx`, `app/icon.png`, `app/apple-icon.png`, `app/(protected)/ajuda/page.tsx`, `components/app-shell.tsx`, `components/app-shell.module.css`, `components/auth/auth-page.tsx`, `components/brand-mark.tsx`, `components/demo-users.tsx`, `lib/demo-brand.ts`, `lib/csv.ts`, `lib/demo-engine.ts`, `lib/demo-local-storage.ts` (comentário de compatibilidade) |
| Distribuição | `.gitignore`, `.vercelignore`, `package.json`, `package-lock.json`, `README.md`, `docs/release-files.txt`, `docs/fase-2b-analitica.md`, `docs/capturas/registro-rapido.png`, `docs/capturas/registro-guiado.png`, este relatório |
| Regressão | `tests/attendance-analysis.test.mjs`, `tests/attendance-view.test.mjs`, `tests/demo-interface.test.mjs`, `tests/demo-local-storage.test.mjs` |
| Retirados e preservados em área privada | `docs/fase-2b5-a1-refinamento.md`, `docs/fase-2b5-a2-registro-guiado.md`, `docs/fase-2b5-etapa-a.md`, `public/school-logo.png` |

## 4. Ajustes de UX

- O seletor de modos ganhou dois cartões compactos com ícone, nome, descrição e indicação visual da opção ativa. Os botões nativos expõem nome, descrição e estado pressionado, acessíveis por teclado.
- O título ainda recebe foco ao avançar no guiado. O contorno anterior ocupava 850 px no teste inicial de desktop. Agora o foco acompanha a largura do título e tem contraste mais forte para navegação por teclado.
- Turnos sem turmas elegíveis continuam visíveis, com checkbox desativado e motivo. A seleção em lote marca somente turnos disponíveis. Se nenhum estiver disponível, a tela orienta escolher outro dia letivo. Seleções válidas e rascunhos permanecem ao voltar etapas.
- A marca genérica foi aplicada à navegação, à entrada, aos metadados, aos ícones, ao CSV, aos endereços de exemplo e ao pacote npm. A chave local e o nome do Web Lock mantêm compatibilidade com cenários e abas existentes.

## 5. Segurança e privacidade do pacote

Foram comparados os 101 arquivos fora das árvores geradas com os 100 arquivos do candidato obtido pelas regras de exclusão. O inventário final está em `docs/release-files.txt`. A inspeção cobriu arquivos ocultos, código, configurações, testes, documentação, metadados dos PNG e domínios presentes no conteúdo, além do registro e dos campos de integridade no lockfile. As regras de cada arquivo de exclusão foram exercitadas com 14 casos de arquivos locais e quatro arquivos necessários.

| Verificação | Resultado |
| --- | --- |
| Credenciais, tokens, configuração privada e URLs internas | Nenhum achado no conjunto candidato. A triagem combinou padrões de segredos, arquivos de ambiente, IPs privados e caminhos locais com revisão das ocorrências e dos domínios. |
| Dados pessoais e dados escolares reais | O cenário usa perfis de papéis, turmas de catálogo, matrículas geradas e frequências calculadas. Os endereços de exemplo usam `.example`. A aplicação não carrega listas de alunos, funcionários ou responsáveis. |
| Referências internas e imagem anterior | Os documentos de fase que expunham caminhos locais e referências internas, e a imagem pública anterior, eram bloqueadores na entrada e foram preservados fora do pacote. A chave histórica no adaptador local permanece visível no código e pode aparecer no JavaScript compilado. O teste de exclusão também referencia o nome antigo de uma pasta de backup ausente. |
| Artefatos, backups e temporários | `.next`, `node_modules`, `next-env.d.ts`, perfis e evidências de teste temporárias, variáveis de ambiente, chaves, logs e cópias de segurança ficam fora do inventário público. A fonte Geist e seu aviso OFL estão no pacote. |
| Integrações e legado | As rotas da aplicação usam a persistência do navegador. Não foram encontradas rotas de API, configuração de provedor externo, chamadas a banco, credenciais ou telemetria implementada pela aplicação. O `AppShell` conserva um ramo de saída sem chamador na demo e o adaptador em memória é exercitado pelos testes. |

O identificador legado `hfr-demo:scenario` nomeia a chave local e o Web Lock exclusivo entre abas. A revisão confirmou que o literal contém uma sigla histórica e um sufixo técnico, sem nome completo da escola, credencial ou dado confidencial. O identificador foi preservado para manter a leitura dos cenários existentes e a coordenação de gravações entre versões abertas na mesma origem.

## 6. Dependências e distribuição

- A versão inicial do Next.js foi sinalizada por avisos críticos. Next.js e `eslint-config-next` passaram de 16.3.4 para 16.4.6. As correções compatíveis do npm atualizaram transitivas afetadas, incluindo `sharp`, `source-map-js`, `minimatch` e `brace-expansion`. O build e os fluxos foram revalidados com o lockfile corrigido. [Aviso do otimizador de imagens](https://github.com/advisories/GHSA-2464-fhr4-w9xw) · [Aviso de cache](https://github.com/advisories/GHSA-673q-mjm6-r5xr) · [Aviso de ImageResponse](https://github.com/advisories/GHSA-vcvr-r3jv-pc5j)
- A instalação limpa em pasta temporária com `npm ci --ignore-scripts` e a auditoria de produção terminaram com **zero vulnerabilidades conhecidas** no registro npm naquele momento. O acesso inicial ao registro falhou por DNS no sandbox e foi repetido com acesso autorizado. O lockfile aponta para o registro público e inclui variantes nativas de Linux. A execução verificada foi em Windows.
- Cada dependência direta tem uso em código, compilação ou validação. O `npm ls` no diretório de trabalho apontou dois pacotes nativos opcionais como `extraneous` na instalação local reaproveitada. A verificação de instalação limpa partiu somente dos manifestos, e `node_modules` fica fora da publicação. A instalação sinalizou fim de suporte do ESLint 9.39.5, ferramenta de desenvolvimento. A migração para a linha atual fica para manutenção, pois a árvore final não reportou aviso de segurança para esse pacote. [Ciclo de suporte do ESLint](https://eslint.org/version-support/)
- A fonte Geist vai junto do texto OFL. O lockfile lista licenças de terceiros, inclusive transitivas sob LGPL, MPL e CC-BY. Os direitos sobre o código do projeto ficam reservados até o desenvolvedor escolher uma licença de reutilização.

## 7. README

O [README](../README.md) descreve os fluxos existentes, a stack, a instalação local, os dados exclusivamente fictícios, as opções de restauração, a persistência e as limitações da homologação. As duas capturas são da build local executada com o cenário fictício. A configuração de produção usa Node.js 24 e Webpack.

## 8. Validação

| Verificação | Resultado local |
| --- | --- |
| `npm test` | **122 aprovados**, 0 falhas e 0 ignorados. Inclui os cenários de turno indisponível, seleção em lote, data sem turmas elegíveis e regressões de rascunhos, revisão e conflitos. |
| `npm run lint` | Passou. |
| `npm run typecheck` | Passou após gerar os tipos de rota. |
| `npm run build` | Passou com `next build --webpack`, Next.js 16.4.6 e Node.js 24.13.0. As seis rotas de produto foram pré-renderizadas. |
| `npm ci --ignore-scripts`, `npm audit --omit=dev` | Instalação limpa e auditoria de produção passaram. Zero vulnerabilidades conhecidas na árvore completa e na de produção. |
| Rotas e recursos | Respostas 200 nas seis rotas de produto, nos dois ícones e na fonte. A imagem anterior, a nota interna sondada, `.env` e uma rota inexistente retornaram 404. |
| Painel, filtros, turmas e usuários | Cenário inicial carregado, semana anterior e filtro por turno aplicados. O histórico de matrículas abriu e o papel Gestão recebeu acesso restrito à rota de usuários. |
| Relatórios e CSV | Relatório aberto e CSV baixado no navegador. Nome, cabeçalho e indicação de dados demonstrativos foram conferidos no arquivo. |
| Registro Rápido e Guiado | Testados dia sem aula, busca sem resultados, rascunho compartilhado, confirmação de zero, seleção de turnos e de turma específica, revisão e gravação conferida no armazenamento. O título recebeu foco com teclado e o contorno mediu 391 px dentro de um contêiner de 850 px. |
| Calendário escolar | Calendário aberto no navegador. Foi criada e desativada uma exceção de dia letivo em um sábado fictício. |
| Concorrência e restauração | Duas abas confirmaram o conflito sem sobrescrita. O rascunho só foi gravado após nova revisão. Ajuda confirmou o cenário vazio e a restauração completa, e a outra aba recebeu o aviso de substituição. |
| HTTP por IP da rede | Na build final, o perfil novo exibiu erro explícito com orientação para HTTPS ou localhost. Um perfil isolado pré-carregado com um cenário fictício pôde consultar, com gravação desativada. Em localhost, contexto seguro e Web Locks estavam presentes. |

### Revalidação para a primeira publicação

Em 23 de novembro de 2026, a suíte voltou a passar com **122 testes aprovados**, zero falhas e zero ignorados. ESLint e TypeScript retornaram código 0. A consulta completa ao registro npm retornou zero vulnerabilidades conhecidas.

Uma tentativa de build que reutilizava `.next` local retornou `EPERM` ao criar um diretório. O build Webpack de produção foi repetido a partir de uma cópia isolada do índice Git, com instalação limpa pelo lockfile. O Next.js 16.4.6 concluiu a compilação e a pré-renderização das seis rotas de produto com código 0. O aviso de múltiplos lockfiles ocorreu porque a cópia de validação estava dentro da candidata.

O Git foi inicializado em `main` na própria candidata, com histórico vazio. Os 100 arquivos preparados coincidem byte a byte com os arquivos locais do inventário, incluindo `.gitignore` e `.vercelignore`. O Gitleaks analisou o diff preparado sem encontrar segredos. A inspeção dos blobs confirmou que o índice exclui variáveis de ambiente, backups, dependências instaladas, caches de build, arquivos pessoais e os documentos internos retirados. As duas capturas do README e os demais links relativos têm destino no próprio índice. A conferência de espaços do Git sinalizou linhas em branco no fim de arquivos existentes e um espaço ao fim de uma linha no texto OFL, preservados nesta etapa de publicação.

## 9. Pendências por prioridade

| Prioridade | Situação |
| --- | --- |
| P0 | As referências internas retiradas e os avisos críticos do Next.js foram tratados na candidata. A declaração do desenvolvedor e a revisão do identificador legado estão registradas. A publicação depende da aprovação explícita do usuário para tornar público o conteúdo revisado. |
| P1 | O relato de loading infinito em HTTP por IP ficou sem reprodução na build de produção local. A homologação HTTPS no ambiente de Preview ainda é necessária. |
| P2 | Seletor de modos, foco de títulos e turnos vazios tratados. |
| P3 | Considerar ESLint 10 e remover o ramo sem uso do menu de conta em manutenção futura. Novas fases, funcionalidades, indicadores e mais histórico ficam fora da candidata. |

## 10. Homologação móvel

O Registro foi verificado no Chrome 157.0.8103.79 em 1440 × 900 e nos viewports de toque de 390 × 844 e 320 × 740. Os cartões ficaram empilhados nas larguras estreitas e o Registro Guiado ficou utilizável sem rolagem horizontal. No viewport de 390 px, a checagem geométrica também passou em Visão geral, Turmas, Relatórios, Usuários e Ajuda. A experiência em Android e iOS físicos, Safari, comportamento do teclado virtual e condições de rede reais dependem da homologação em Preview HTTPS.

## 11. Checklist para GitHub e Preview Vercel

### GitHub

- [x] Gerar e auditar o inventário explícito com nomes de marca pública genéricos.
- [x] Conferir a instalação limpa, os testes, o ESLint, o TypeScript, o build e as dependências.
- [x] Registrar a declaração do desenvolvedor e manter os direitos reservados sobre o código do projeto.
- [x] Verificar o identificador histórico de armazenamento e preservar a compatibilidade.
- [x] Conferir o conteúdo preparado para o primeiro commit, incluindo arquivos ocultos e links relativos, e repetir a busca por segredos.
- [ ] Aprovar o inventário, o diff e o destino da publicação inicial.
- [ ] Criar o repositório público, enviar `main` e confirmar o conteúdo no GitHub após a aprovação.

### Preview Vercel

- [ ] Após autorização, conectar o repositório autorizado, selecionar Node.js 24 e confirmar `npm run build` e a ausência de variáveis privadas no ambiente da demo.
- [ ] Abrir o Preview por HTTPS em perfil limpo e validar inicialização, duas formas de registro, exportação, restauração e conflito entre duas abas.
- [ ] Homologar Android e iOS físicos, com foco em toque, teclado, calendário e confirmação, antes de divulgar a URL.
