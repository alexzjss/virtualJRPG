# Tarefa: batalha 3D, câmera, coreografia e VFX (perfil animacao-jrpg)

Repo: E:\Documentos\GitHub\virtualJRPG (Windows, Git Bash, Node 24, three 0.187). Leia AGENTS.md, .devin/agents/animacao-jrpg.md (seu
papel), docs/DESIGN.md (inclusive "Fluxo de uma ação em rede"), cliente/nucleo/contratos.ts (Contexto, Cena, CenaBatalha, UI, Entrada,
Rig), shared/tipos.ts (EstadoBatalha, Combatente, Telegrafo, RespostaTiming, EventoBatalha, AnimSpec, FamiliaAnim, CameraAnim,
Elemento, MotorRegras), cliente/nucleo/cel.ts, cliente/nucleo/demo.ts, shared/exemplos.ts, .devin/skills/coreografia-combate/SKILL.md
e .devin/skills/cel-anime-3d/SKILL.md (as duas skills são a sua especificação de estilo e de janelas de timing). Dica: comando de
shell com mais de ~8 mil caracteres é truncado; grave arquivos com a ferramenta de escrita.

Você FAZ mudanças. Suas pastas: `cliente/batalha/`, `demos/batalha.html` + `demos/batalha.ts`. Mantenha
`export async function criarCenaBatalha(ctx: Contexto, estado: EstadoBatalha): Promise<CenaBatalha>` em cliente/batalha/index.ts.
Referência: Clair Obscur: Expedition 33 (câmera próxima, baixa e cinematográfica; aparo e esquiva em tempo real), com cortes e
cut-ins de anime.

1. **Arena**: cenário cel-shaded por `estado.cenario` (vila, floresta, masmorra, caverna, santuario, ruinas; padrão floresta): chão,
   horizonte, adereços em volta, céu em gradiente, luz e névoa por tema. Heróis de um lado, inimigos em arco do outro; formação
   automática por quantidade e escala. Combatentes como Rig via `ctx.criarRig(c.visual, ctx.estilo())` em 'guarda'. Marcador do ator
   da vez no chão; anel de alvo. `trocarEstilo()` recria os rigs.
2. **Diretor de câmera** (`camera.ts`): deriva lenta constante; planos: geral, comando (por cima do ombro do ator; `focarAtor` devolve
   função com a posição de tela de um ponto ao lado do ator, para o leque), alvo, e os 7 `CameraAnim` (ombro, lateral, orbita,
   aproximacao, aerea, corte-seco, travelling) como trilhos parametrizados por ator/alvo; cortes secos nos impactos; tremor; nunca
   atravessa chão nem personagens; turno inimigo visto por cima do ombro do herói alvo.
3. **`escolherAlvos`**: destaca válidos; A/D ou setas trocam; clique escolhe; confirmar aceita; cancelar devolve null; `todos`
   seleciona o grupo inteiro.
4. **`encenar(tel, meus)`**: fases da skill coreografia-combate. Faixa (`ctx.ui.faixa`); cut-in anime quando `tel.anim.cutin` (retrato
   de `visual.sprites.retrato` ou silhueta na cor do personagem, kanji de `anim.kanji`, linhas de velocidade, barras de tinta; overlay
   próprio em DOM/canvas dentro de cliente/batalha); cutscene de ápice quando `anim.cutscene` (3 a 5 planos, fundo que escurece, aura
   crescendo, título da técnica; pulável com confirmar); preparo; e os golpes de `tel.golpes` com coreografia por `FamiliaAnim` (as 18
   famílias: corte, soco, chute, agarrao, investida, projetil, rajada, raio, onda, area, selo, buff, forma, cura, ritual, dominio,
   invocacao, tiro), cada uma com movimento do Rig (vai até o alvo e volta nas de contato; conjura nas de distância) e instante de
   impacto T. Por golpe: se `tel.comando.ator` está em `meus`, anel de ATAQUE (`ctx.ui.anelTiming`) e leitura de 'confirmar'; se o
   alvo do golpe está em `meus` e o ator é do outro lado, telegrafo de brilho/som e leitura de 'aparar' (F) e 'esquivar' (Espaço) com
   as janelas da skill; feedback imediato ("PERFEITO"/"BOM" por `ctx.ui.numero` tipo 'timing', faísca de aparo com `tocar('aparar')`,
   rastro de esquiva com `tocar('esquivar')`). Devolve um RespostaTiming por combatente de `meus` que participou (ataque: uma
   Qualidade por golpe; defesa: um item por golpe que o atinge). Quem não participa recebe []. Depois dos golpes segura a pose
   (câmera lenta leve) até `resultado()` ser chamado, com teto de 1,5 s.
5. **`resultado(eventos, estado)`**: percorre os eventos em ordem: `ctx.ui.dado` (no primeiro golpe e em crítico/desastre), números
   por golpe (`ctx.ui.numero` na posição de tela da âncora 'cabeca'), `tocar('atingido')`, piscar, hitstop e tremor proporcionais ao
   dano, crítico e fraqueza com flash, errou/aparado/esquivou, contra-ataque (golpe rápido de volta), cond (marca/cor sobre o
   personagem), quebra (estilhaço + inimigo cambaleia e fica em postura quebrada), queda (`tocar('caido')`), reviveu, forma (aura
   persistente na cor do elemento enquanto ativa), domínio (o cenário muda: céu e chão trocam de paleta, esfera fechando),
   limitePronto (aura dourada), fim. Ao final ajusta a cena a `estado` (vivos, formas, domínio). Chamar `ctx.ui.batalha` é papel do
   app, não seu.
6. **VFX por elemento** (`vfx/`): biblioteca de efeitos cel (formas-assinatura e cores da skill) para os 13 elementos (fis, aura,
   oculto, frio + 9 Vínculos) × famílias, composta por peças: rastro de lâmina, projétil, raio em zigue-zague, pilar, onda de choque
   em anel, explosão chapada, círculo ritual no chão, aura envolvente, selo/glifo no alvo, estilhaços, linhas de velocidade em tela.
   Shaders chapados de borda dura, poucos elementos grandes, tudo com tempo de vida e descarte.
7. `abrir(eventos)`: transição de entrada (corte de tinta/estilhaço, câmera varrendo os dois lados, nome dos inimigos).
   `fechar(vitoria)`: pose de vitória com câmera orbitando, ou queda em câmera lenta.
8. **Demo** `demos/batalha.html`: offline e jogável do começo ao fim. Um condutor local (`cliente/batalha/condutor-demo.ts`) faz o
   papel do servidor: tenta usar `ctx.motor` (criarBatalha com fichasExemplo(ctx.grafo) contra inimigos de `ctx.motor.inimigos()`,
   opcoes, telegrafar, resolver, decidirIA). Outro agente está implementando o motor AGORA: se `ctx.motor` lançar "não implementado"
   ou vier sem inimigos/técnicas, o condutor cai para um motor de mentira embutido na demo (3 heróis com 4 a 6 técnicas de exemplo
   cobrindo várias famílias/elementos, um ápice com cutscene e um domínio; 3 inimigos; regras simplificadas que geram Telegrafo e
   EventoBatalha válidos, com d100 e timing). Laço: turno do jogador → `focarAtor` + `ctx.ui.leque` → `escolherAlvos` → `encenar` →
   resolve → `resultado`; turno inimigo → `encenar` com defesa → `resultado`; `ctx.ui.batalha` a cada estado. Um painel de depuração
   lista famílias × elementos para tocar qualquer animação isolada num boneco de treino, e botões para cut-in e cutscene.
   (A UI definitiva está sendo feita por outro agente em cliente/ui: use só a interface `UI` do contrato.)

Verificação: `npx tsc --noEmit 2>&1 | grep -E "^(cliente/batalha|demos/batalha)"` limpo; `npx vite build` passa; abra `npm run dev` e
/demos/batalha.html num navegador se tiver como, jogue uma batalha e assista às animações; se não conseguir ver, diga claramente no
relatório que não foi verificado visualmente. Não use git; não edite fora das suas pastas; não instale dependências.
Relate: arquivos, o que verificou e como, famílias e elementos cobertos, limitações.
