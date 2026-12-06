# Tarefa: interface, leque de tinta, HUD, dado, mandala (perfil ui-jrpg)

Repo: E:\Documentos\GitHub\virtualJRPG (Windows, Git Bash, Node 24, Vite + TypeScript, sem frameworks). Leia AGENTS.md,
.devin/agents/ui-jrpg.md (seu papel), docs/DESIGN.md, cliente/nucleo/contratos.ts (interface UI inteira), shared/tipos.ts
(EstadoBatalha, Combatente, OpcaoComando, NoGrafo, Grafo, PosNo, Ficha, Condicao, Elemento, Efeito), shared/protocolo.ts (Sessao,
MsgCliente), cliente/ui/index.ts (implementação simples atual), cliente/nucleo/cel.ts (CORES_ELEMENTO), grafo/index.ts,
shared/exemplos.ts. Referência da identidade antiga "Pincelada" (tinta e ouro): `git show b72674e:public/pincel.css | head -200` e
`git show b72674e:public/js/leque.js | head -120`. Dica: comando de shell com mais de ~8 mil caracteres é truncado; grave arquivos
com a ferramenta de escrita.

Você FAZ mudanças. Suas pastas: `cliente/ui/`, `demos/ui.html` + `demos/ui.ts`, `demos/mandala.html` + `demos/mandala.ts`. Mantenha
`export function criarUI(raiz: HTMLElement): UI` em cliente/ui/index.ts implementando TODOS os métodos do contrato. Identidade:
tinta e ouro (pinceladas sumi-e, papel, dourado, vermelho de carimbo) com a energia gráfica de Persona 5 (placas anguladas,
tipografia forte); fontes do sistema ou @font-face local (sem CDN). Tudo por teclado e mouse; a UI não bloqueia cliques no canvas
fora dos seus painéis (pointer-events).

1. **Leque de tinta** (`leque`): comandos em leque ancorado em `ancoraTela()` (reposicione a cada quadro: a câmera se move). Primeiro
   nível: Atacar, Técnicas, Defender, Passar, Fugir (pinceladas em arco; W/S, setas ou roda giram; confirmar entra; cancelar
   volta/fecha; teclas 1–5 diretas). "Técnicas" abre o segundo leque com as opções `tipo: 'tecnica'` agrupadas por elemento, cada uma
   com nome, custo (Aura/San/HP%), ícone de alvo, cor do elemento; indisponíveis esmaecidas com `motivo`; ao focar, um cartão com a
   descrição e os números do nó (`grafo.porId[no]` importando `grafo` de ../../grafo; tolere nó ausente). Resolve com a
   `OpcaoComando` escolhida ou null. `fecharLeque()` fecha sem resolver duas vezes.
2. **HUD de batalha** (`batalha`): fila CTB no topo (retratos/letras na ordem de `fila`, o da vez em destaque, animação quando a
   ordem muda); cartões do grupo embaixo (nome, HP, Aura, Sanidade, Limite com brilho quando cheio, condições como selos pequenos com
   turnos, forma ativa); inimigos com barra de HP e barra de Quebra segmentada (estilhaça ao quebrar) e fraquezas; barras com rastro
   de dano; indicador de Domínio ativo. Atualização por diferença, sem recriar o DOM inteiro a cada chamada.
3. **Dado d100 visível** (`dado`): dois d10 (dezena e unidade) girando e parando no valor, com a chance alvo ("≤ 72"), carimbo do
   resultado (CRÍTICO, ACERTO, FALHA, DESASTRE), ~0,9 s, pulável com confirmar.
4. `numero` (peso por tipo: crítico maior e dourado, fraqueza com carimbo, cura verde, aparado/esquivou/errou como palavra, timing
   "PERFEITO"/"BOM"); `faixa` (pincelada atravessando a tela com o nome da técnica na cor do elemento); `anelTiming` (aro fechando
   sobre o ponto em `duracaoMs`, ataque dourado, defesa vermelho; null esconde; o aro encosta no círculo-alvo exatamente no fim da
   duração, animado por requestAnimationFrame/WAAPI, não por setTimeout); `aviso` (toast); `resultado` (vitória/derrota com XP;
   resolve ao confirmar); `dialogo` (caixa de papel com texto datilografado e nome de quem fala; confirmar avança; null fecha);
   `mundo` (nome da zona em pincelada ao entrar, mini-cartões do grupo, dica de interação "E  Falar").
5. **Mandala do grafo** (`grafo`): tela cheia sobre o jogo. Desenha `grafo.pos` em canvas 2D ou SVG com pan (arrastar) e zoom (roda);
   arestas por relação (evolução linha cheia, derivada tracejada, infusão na cor do elemento infundido, fusão linha dupla, dupla
   ligada ao parceiro por linha dourada pontilhada, maestria fina); nós com forma por tipo (ataque losango, suporte/cura círculo,
   forma hexágono, passiva quadrado pequeno, domínio selo grande, `limite` estrela) e cor do setor; estados: aprendido (cheio),
   aprendível agora (pulsando; use `motor.podeAprender` importando `motor` de ../../regras; se lançar erro, calcule localmente: pais
   aprendidos + XP suficiente + setor acessível), bloqueado (esmaecido), setor trancado (Vínculo que a ficha não tem: acinzentado com
   cadeado). Rótulos dos setores em volta, com kanji. Painel lateral do nó focado: nome, ramo, grau, tipo, descrição, custo, efeitos
   em texto legível (escreva `descreverEfeito(e: Efeito)` e `descreverNo(no)` em cliente/ui/texto.ts cobrindo TODOS os tipos de
   Efeito), pré-requisitos (clicáveis), "leva a" (filhos), botão Aprender (chama `aoAprender(no)`) com o XP. Busca por nome, filtros
   por tipo e relação, "o que posso aprender agora", "centralizar no meu Vínculo", destaque da cadeia inteira (ancestrais e
   descendentes) ao focar um nó. Navegação por teclado entre nós vizinhos. Esc chama `aoFechar`.
6. **Painel do mestre** (`mestre`): gaveta lateral recolhível: jogadores online, fichas (dar XP, conceder Despertar), trocar zona
   (vila, floresta, gerar masmorra com semente), forçar encontro escolhendo inimigos da lista `inimigos`, encerrar batalha e, na
   batalha, assumir/soltar o controle de cada inimigo. Cada ação chama `enviar` com a MsgCliente correspondente.
7. **Demos**: `demos/ui.html` exercita cada peça com dados de exemplo sobre um fundo que simula uma cena (leque com ~12 técnicas, HUD
   com estado de exemplo que muda, dado, números, faixa, anel de timing que mede e mostra o erro em ms ao apertar Espaço, diálogo,
   resultado, painel do mestre). `demos/mandala.html` abre a mandala com o grafo real (`grafo` de ../grafo; outros agentes estão
   preenchendo os setores AGORA: se vier com menos de 30 nós, gere um grafo sintético de ~120 nós só para a demo) e as fichas de
   `fichasExemplo(grafo)`, com seletor de personagem e aprender funcionando localmente (desconta XP e marca o nó).

Verificação: `npx tsc --noEmit 2>&1 | grep -E "^(cliente/ui|demos/ui|demos/mandala)"` limpo; `npx vite build` passa; abra
`npm run dev` e as duas demos num navegador se tiver como e confira; se não conseguir ver, diga claramente no relatório que não foi
verificado visualmente. Não use git; não edite fora das suas pastas; não instale dependências.
Relate: arquivos, o que verificou e como, limitações.
