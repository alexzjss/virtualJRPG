# Tarefa: mundo 3D, exploração em diorama (perfil anime3d-jrpg)

Repo: E:\Documentos\GitHub\virtualJRPG (Windows, Git Bash, Node 24, three 0.187). Leia AGENTS.md, .devin/agents/anime3d-jrpg.md (seu
papel), docs/DESIGN.md, cliente/nucleo/contratos.ts (Contexto, Cena, CenaMundo, DadosMundo, Entrada, Rig), shared/tipos.ts (ZonaDef,
ObjetoZona, InimigoMundo, PosJogador, TemaZona), cliente/nucleo/cel.ts, cliente/nucleo/demo.ts, shared/exemplos.ts,
shared/zonas/index.ts (stub), .devin/skills/cel-anime-3d/SKILL.md. Dica: comando de shell com mais de ~8 mil caracteres é truncado;
grave arquivos com a ferramenta de escrita.

Você FAZ mudanças. Suas pastas: `cliente/mundo/`, `shared/zonas/`, `demos/mundo.html` + `demos/mundo.ts`. Mantenha as assinaturas:
`criarCenaMundo(ctx: Contexto, d: DadosMundo): Promise<CenaMundo>` em cliente/mundo/index.ts; em shared/zonas/index.ts `ZONAS`,
`gerarMasmorra(semente)`, `zonaPorId(id)` (puro, sem three/DOM: o servidor também importa).

1. **Zonas** (`shared/zonas/`): duas zonas à mão ligadas por portais:
   - `vila` ("Vila de Kurogane", tema vila, ~40×30): casas, praça com fogueira, placas, 3 NPCs com falas curtas em tom shounen
     sombrio, cerca, saída para a floresta.
   - `floresta` ("Bosque dos Enforcados", tema floresta, ~50×40): árvores densas, rio com ponte, clareira com estátua, baú, grupos de
     inimigos visíveis com patrulha usando SÓ estes ids do bestiário: onryo, larva-de-hiruko, carnical, acolito, golem-de-selo,
     oni-menor, kitsune-sombria (`grupo` lista os ids que entram na batalha junto); portal para a masmorra 'gerar:masmorra:7'.
   - `gerarMasmorra(semente)`: gerador determinístico (salas + corredores em grade, tema masmorra, tochas, pilares, baús, inimigos
     por sala, sala final com `satan-renascido`, portal de volta para a floresta).
   - Utilitários puros: `celula(zona,x,z)`, `andavel(zona,x,z)` (grade + objetos sólidos), `validarZona(zona): string[]`.
   - Testes vitest em shared/zonas/*.test.ts: zonas válidas, entrada andável, portais apontam para zonas existentes, gerador
     determinístico e conectado da entrada ao chefe.
2. **Cena** (`cliente/mundo/`): monta a zona em 3D cel-shaded a partir da grade e dos objetos: chão por tema com variação,
   paredes/rochas extrudadas, água animada chapada, grama alta instanciada que balança, pontes, degraus; objetos low-poly estilizados
   feitos por código com materialCel + contorno (árvores, pedras, casas, tochas com luz tremulante, baú, placa, portal com brilho,
   pilar, cristal, cerca, fogueira, estátua); NPCs e inimigos como Rig via `ctx.criarRig(visual, ctx.estilo())` (visual do inimigo:
   `ctx.motor.inimigo(def)?.visual`, com um visual padrão por id se o motor ainda não conhecer). Hora do dia muda luz, céu e névoa.
   - **Câmera diorama HD-2D**: perspectiva com FOV ~30°, inclinada ~35°, olhando de lado, seguindo o jogador com suavização e zona
     morta; roda do mouse = zoom em 3 níveis; arrastar com o botão direito gira em passos de 45°; profundidade de campo (desfoque de
     fundo e de primeiro plano), vinheta e bloom leve com three/examples/jsm (EffectComposer) ou shader próprio, com modo simples sem
     pós se o fps cair. Objetos entre a câmera e o jogador ficam translúcidos. O laço padrão chama
     `renderer.render(cena.cena, cena.camera)`: exponha o pós-processamento como método opcional `renderizar(renderer)` na sua cena
     (a sua demo usa um laço próprio que o chama) e documente no relatório para o integrador.
   - **Movimento**: WASD/setas relativos à câmera, Shift corre, aceleração e desaceleração curtas, colisão por círculo contra a grade
     e objetos sólidos (desliza na parede), degraus; o Rig toca parado/andar/correr e olha para onde anda; poeira ao correr; passos
     com `ctx.som('fx/passos')`. Os outros personagens do grupo seguem em fila quando `ctx.rede === null`; com rede, ficam nas
     posições de `sincronizar()` (interpoladas).
   - **Interação**: perto de placa/NPC/baú/portal aparece a dica (`ctx.ui.mundo({zona, grupo, dica})`); E chama `aoInteragir(objeto)`;
     sem rede, a própria cena mostra `ctx.ui.dialogo(texto)` e os portais ficam a cargo da demo.
   - **Inimigos visíveis**: patrulham (localmente sem rede; posições do servidor via `sincronizar` com rede); cone de visão: ao ver o
     jogador mostram "!" e perseguem; encostar chama `aoEncontro(id, false)`; golpear primeiro com confirmar (Espaço/clique) a curta
     distância chama `aoEncontro(id, true)` (vantagem), com animação de ataque. Inimigos `derrotado` somem. `pausar(true)` congela.
     `trocarEstilo()` recria os rigs. `descartar()` libera tudo.
3. **Demo** `demos/mundo.html`: offline; começa na vila com as 3 fichas de `fichasExemplo(ctx.grafo)` controlando Shinkai; portais
   trocam de zona (inclusive a masmorra gerada); V troca o estilo dos personagens; ao disparar um encontro mostra um aviso
   ("Encontro: <ids>, vantagem: sim/não") e marca o inimigo como derrotado; painel pequeno com fps e botões de hora do dia e de zona.

Verificação: `npx vitest run shared/zonas` passa; `npx tsc --noEmit 2>&1 | grep -E "^(cliente/mundo|shared/zonas|demos/mundo)"` limpo;
`npx vite build` passa; abra `npm run dev` e /demos/mundo.html num navegador se tiver como e confira visual, movimento, colisão,
câmera e encontro; se não conseguir ver, diga claramente no relatório que não foi verificado visualmente. Não use git; não edite
fora das suas pastas; não instale dependências. (Outro agente está reescrevendo cliente/personagens agora: use só `ctx.criarRig` e
a interface Rig.)
Relate: arquivos, o que verificou e como, como o integrador chama o pós-processamento, limitações.
