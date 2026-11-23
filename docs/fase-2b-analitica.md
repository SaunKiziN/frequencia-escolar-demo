# Frequência Escolar — Demo | Análise de frequência por período

## Consulta e consistência

Painel e Relatórios usam `getAttendanceAnalysisView(period)`. O adaptador abre e valida o documento local uma vez e devolve a análise junto aos anos letivos cadastrados. A operação do motor verifica o papel pelo mesmo caminho das leituras existentes e chama a função pura `analyzeAttendance`. A função deriva indicadores, séries, cobertura e resultados por turma do mesmo conjunto de registros. O CSV usa o resumo já exibido em Relatórios. A consulta funciona sem Web Locks e retorna erro se o cenário estiver indisponível ou ausente.

Antes, resumo e série diária eram reconstruídos por várias consultas locais. Comparar geração e totais detectava algumas divergências, mas mudanças com o mesmo total podiam passar despercebidas. A consulta atual elimina essa combinação de versões. A invalidação já existente ao gravar, receber evento de armazenamento ou restaurar reexecuta a leitura do período selecionado. Os filtros vivem na URL e sobrevivem à restauração e ao histórico de navegação.

## Datas e métricas

- **Semana** usa segunda a sexta e inclui a reposição de fim de semana, quando houver. Na virada, a data escolhida identifica o ano consultado. O rótulo e o CSV preservam a extensão da semana, enquanto a cobertura usa apenas os dias desse ano.
- **Mês** inclui o primeiro e o último dia civil. **Intervalo personalizado** inclui as duas datas, admite um único dia e exige início e fim no mesmo ano cadastrado. O limite segue os anos suportados pelo documento local, de 2000 a 2100.
- **Frequência** é `100 × soma(presentes) / soma(matriculadosNaData)` sobre lançamentos válidos. Zero inclui o denominador. Dia sem lançamento não fornece denominador. Dia sem aula segue o calendário. Uma turma arquivada aparece quando possui histórico no período.
- **Cobertura de dias** conta dias letivos com ao menos um lançamento. Pode haver turmas sem registro mesmo em um dia coberto. O número de lançamentos aparece junto ao indicador.
- **Série** mostra dias em até sete pontos, semanas em períodos de até 62 dias e meses em intervalos maiores. Cada grupo usa os totais originais. A tabela de detalhe fornece os valores e estados por dia.
- **CSV** preserva colunas, BOM, separadores e neutralização de fórmulas. O título e o nome do arquivo distinguem semana, mês e intervalo.
- **Seletor de datas** usa domingo na primeira coluna visual. O cálculo acadêmico da semana continua começando na segunda. Semana e Mês aplicam após a escolha no calendário. O intervalo conserva as duas datas em edição até aplicar. Os anos disponíveis vêm da mesma leitura local da análise.
- **Variação no gráfico** é a diferença, em pontos percentuais, entre o último e o primeiro ponto com lançamento no período, na granularidade exibida. As barras usam transições CSS e respeitam movimento reduzido. Rótulos e detalhe diário mostram os resultados exatos.

## Cenário demonstrativo completo

O cenário completo é o padrão para navegadores sem documento salvo. A inicialização preserva documentos válidos existentes e exige recuperação explícita de documentos inválidos. Em **Ajuda → Gerenciar dados da demonstração**, é possível restaurar o cenário completo ou iniciar uma cópia da mesma estrutura acadêmica sem lançamentos. As duas opções confirmam a substituição e usam o mesmo Web Lock, chave e versão do documento. A confirmação fica vinculada à geração lida ao abrir o diálogo. Cada substituição recebe uma nova geração e invalida edições abertas nas outras abas.

O catálogo de 2026 tem 27 turmas de Ensino Fundamental e nove de Ensino Médio em dois turnos. IDs fixos associam as turmas a etapa, ano ou série e letra, inclusive após renomear. Documentos anteriores e turmas criadas manualmente continuam disponíveis por nome e turno, com etapa e série indefinidas.

O gerador cria 1.283 lançamentos de 12/01 a 30/10/2026 com curvas mensais por turma e rodízio de datas. A primeira semana exibida tem cobertura integral dos quatro dias letivos. Os registros usam a vigência do dia, começam com revisão 1 e seguem o calendário demonstrativo. Há reposição em 16/05, zero registrado em 11/06, dias letivos sem lançamento, pausas e histórico do 9º Ano C, arquivado. O registro original de 2025 permanece disponível. A data de referência das operações da demo continua sendo 06/03/2026.

## Filtros acadêmicos

Etapa, série, turno e seleção de turmas são combinados por interseção. Uma seleção de várias turmas inclui a união dos IDs escolhidos dentro desse recorte. A seleção fica na URL e acompanha as setas mensais e os links entre Painel e Relatórios. O CSV é construído do resumo filtrado já exibido. Acima de oito turmas, as barras de comparação agrupam os totais por etapa ou série. Os resultados individuais continuam disponíveis na tabela.

Cada leitura consulta a chave local. O adaptador reutiliza o documento validado quando a sequência serializada é idêntica. A escrita continua relendo sob Web Lock e aplica mutações a uma cópia, inclusive para preservar a leitura anterior em caso de falha.

## Limitações e próximas decisões

O documento atual guarda o estado atual das turmas e os lançamentos históricos. A cobertura exata por turma e dia exige histórico de ativação e arquivamento.

Bimestres exigem limites acadêmicos verificáveis. Comparações formais entre períodos e alertas exigem critérios de cobertura e referências aprovadas.

