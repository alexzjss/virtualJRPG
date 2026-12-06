# Tarefa: grafo, montagem, validação e mandala (perfil logica-jrpg)

Repo: E:\Documentos\GitHub\virtualJRPG (Windows, Git Bash, Node 24). Leia AGENTS.md, .devin/agents/logica-jrpg.md (seu papel),
docs/DESIGN.md (seção "Grafo de habilidades"), shared/tipos.ts (NoGrafo, Grafo, PosNo), .devin/skills/grafo-habilidades/SKILL.md,
grafo/montar.ts e grafo/index.ts (stubs atuais).

Você FAZ mudanças: a infraestrutura do grafo. Quatro outros agentes estão escrevendo AGORA os dados em `grafo/setores/*.ts`
(não toque nesses arquivos). Seus arquivos: `grafo/montar.ts`, `grafo/validar.ts`, `grafo/index.ts`, `grafo/slug.ts`,
`grafo/*.test.ts`, `grafo/relatorio.ts`.

1. `grafo/slug.ts`: `slug(nome)` (minúsculas, sem acento, não alfanumérico vira '-', sem '-' nas pontas nem repetido) e
   `idAtual(setor, nome)` = `${setor}-${slug(nome)}`. Os escritores usam essa regra para ids.
2. `grafo/validar.ts`: `validarGrafo(nos): string[]` (erros legíveis "id: problema"). Regras:
   - ids únicos, começando pelo setor do próprio nó + '-'; nomes únicos;
   - todo id em `requer`/`requerUm`/`dupla.parceiro`/`naForma`/`passiva.amplia.no` existe; sem ciclos;
   - rel 'raiz' se e somente se `requer` e `requerUm` vazios;
   - grau do nó ≥ grau de cada pai e no máximo 1 acima do maior grau dos pais;
   - xp dentro da faixa do grau (tabela do DESIGN.md, tolerância de 20%);
   - rel 'infusao' tem `infusao`; rel 'dupla' tem `dupla.parceiro` e o parceiro aponta de volta (auto-referência permitida:
     os dois aliados usam o mesmo nó);
   - pais de outro setor só se o outro setor for marcial/aura/oculto (Vínculo alheio é trancado); `dupla.parceiro` é a exceção;
   - nó com tipo ≠ 'passiva' tem `alvo` e `anim`; 'forma' tem `forma`; 'dominio' tem `dominio`, grau 6 e `despertar`;
     'passiva' tem `passiva`; `limite` implica `anim.cutscene`; combate de grau ≥ 4 tem `anim.cutin` ou `anim.cutscene`;
   - toda técnica de docs/conceitos/kit-atual.json (campo `name`) existe com o mesmo `nome`, `atual: true` e grau ≤ 3.
     Essa regra só vale para técnicas cujo setor de destino já tem pelo menos 1 nó (destino: el indra/fuhaku/hiruko → setor igual;
     el aura → aura; el oculto e el tsukuyomi → oculto; el fis → marcial).
   Exporte também `avisos(nos): string[]` para o que não é fatal (setor vazio, setor fora de 30–50 nós, proporções de tipo muito
   fora do alvo do DESIGN.md, técnica atual sem filho).
3. `grafo/montar.ts`: `montarGrafo(nos): Grafo` com o layout DEFINITIVO da mandala, determinístico. Marcial no miolo (anel interno
   de 360°); em volta, 11 fatias: os 9 Vínculos na ordem kagutsuchi, amaterasu, atlas, susanoo, indra, fuhaku, hiruko, shukketsu,
   tsukuyomi, com Aura entre indra e fuhaku e Oculto entre shukketsu e tsukuyomi. Dentro da fatia: raio cresce com a profundidade
   (maior caminho até uma raiz) e o grau; cada `ramo` ocupa uma sub-fatia angular; filhos perto do ângulo dos pais (árvore radial);
   nós de dupla na borda da fatia voltada para o setor parceiro quando são vizinhos. Distância mínima entre dois nós quaisquer
   ≥ 60 unidades (resolva colisões empurrando no raio). `filhos` inclui `requer` e `requerUm`. Tolerante a setores vazios e a ids
   ausentes (ignora aresta quebrada; quem reclama é o validar).
4. `grafo/index.ts`: junta os 12 arrays, exporta `NOS`, `grafo`, e reexporta `validarGrafo`, `avisos`, `slug`, `idAtual`.
5. Testes: `grafo/montar.test.ts` e `grafo/validar.test.ts` com grafos sintéticos pequenos para cada regra; `grafo/dados.test.ts`
   roda `validarGrafo(NOS)` sobre os dados reais e falha listando os erros.
6. `grafo/relatorio.ts` (`npx tsx grafo/relatorio.ts`): por setor, contagem de nós por tipo, rel e grau, cadeias mais longas,
   erros e avisos.

Verificação: `npx vitest run grafo` (os sintéticos têm de passar; se `dados.test.ts` falhar por erro nos dados de outro agente,
liste os erros no relatório em vez de mexer nos dados); `npx tsc --noEmit 2>&1 | grep -E "^grafo/(montar|validar|index|slug|relatorio)"`
limpo. Ao final, rode o relatório de novo (outros agentes terão escrito mais dados) e cole o resumo. Não use git. Não edite fora
dos seus arquivos.
