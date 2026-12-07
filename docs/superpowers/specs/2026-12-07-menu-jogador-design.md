# Menu do jogador (JRPG) — design

Data: 2026-12-07 · Estado: aprovado e implementado

## Intenção
Hoje o jogador só tem a mandala (G) como "ficha". O gancho `'menu'` do Esc existe (`cliente/nucleo/entrada.ts:24`,
`contratos.ts:30`) mas ninguém escuta. Queremos um menu próprio do jogador, inspirado em JRPGs, que mostre quem o
herói é (status, técnicas, build na mandala, grupo) e que, parado, pareça um quadro de anime dark shounen.

## Objetivos
- Menu em tela cheia, aberto com Esc fora de combate, com 4 abas: **Status, Técnicas, Mandala, Grupo + Config**.
- Só leitura do que já existe na `Ficha`, mais o resumo da mandala com acesso à mandala cheia (onde já se aprende).
- Corrigir junto os bugs que tocam o menu (ver "Correções").

## Não objetivos (desta versão)
- Inventário, itens, equipamento em slots, loadout de técnicas, nível, diário, ofícios. Não existem nos contratos;
  ficam para depois. Não há abas "seladas" para eles.
- Abrir na batalha. Celular/toque.
- Redesenhar a mandala cheia (`cliente/ui/mandala.ts`): ela continua como está, só ganha a entrada pelo menu.

## Anti-objetivos (falhou mesmo funcionando se…)
- A captura parecer um painel de ferramenta/protótipo, e não um quadro de anime (skill `arte-anime`).
- Emoji, fundo branco, cor alegre chapada, borda grossa, canto arredondado, Persona saturado na tela toda.
- Animar propriedades de layout; ignorar `prefers-reduced-motion`.
- Duas telas cheias empilhadas (menu + resultado, cartaz + resultado etc.).

## Restrições
- DOM + CSS sem framework, sobre o canvas Three.js, tokens `--vj-*` de `cliente/ui/ui.css` (skill `ui-clair-obscur`).
- Paleta, tipografia e texto das skills `atmosfera-dark-shounen` e `ui-clair-obscur`: tinta `#0b0d12`, papel `#e9e2d0`,
  ouro velho `#c8a45a`/`#f0d48a`, carmesim, índigo para Aura, cinza de cinzas para desativado; caixa alta com
  `letter-spacing: .18em`; pt-BR curto, sem exclamação.
- Legível em 1280×720 e 1920×1080; teclado e mouse completos; contraste ≥ 4,5:1; cor nunca é o único sinal.
- Outras sessões editam `cliente/ui/` e `cliente/app.ts` ao mesmo tempo: mexer só no necessário, sem git add/commit.
- Verificação: capturas 1600×900 (Edge headless por CDP) em `docs/capturas/`, console limpo.

## Abordagens consideradas
- **A — método `menu` no contrato `UI` (escolhida).** O menu é uma peça da UI como `grafo` e `resultado`; o `app.ts`
  só liga o Esc e entrega os dados. Limpo e testável. Exige mudar `cliente/nucleo/contratos.ts`; o usuário, como líder,
  autorizou.
- B — `app.ts` importa `cliente/ui/menu.ts` direto, sem contrato. Mais rápido, mas fura a fronteira dos módulos.
- Para a mandala na aba: embutir o canvas atual (barato, mas pesado e ilegível: ~800 nós redesenhados por quadro e
  ~530 trancados para quem tem 1 Vínculo) e redesenhá-la inteira (caro, fora do escopo) foram descartados em favor de
  **resumo + botão para a mandala cheia**.

## Decisões do usuário
| tema | decisão |
|---|---|
| Escopo | só leitura + mandala |
| Estilo | do zero, pelas skills (o antigo "Pincelada" não vale) |
| Tela | cheia, mundo atrás borrado/escurecido, herói em pose no centro |
| Herói | PNG 2D do jogador, enquadramento muda por aba: corpo inteiro (Status), busto (Técnicas), silhueta (Mandala) |
| Abrir/fechar | Esc abre e fecha; G continua indo direto à mandala cheia |
| Batalha | nunca abre; batalha que começa fecha o menu |
| Mundo online | sem proteção: o mundo segue; yokai pode iniciar batalha com o menu aberto |
| Abas | Status, Técnicas, Mandala, Grupo + Config |
| Navegação | arco em volta do herói, A/D giram |
| Kanji | grande no arco, nome pt-BR pequeno embaixo |
| Atributos | radar octogonal pintado |
| Mandala na aba | resumo "minha build" + botão para a mandala cheia |
| Som | crossfade para a trilha `menu`; volta para a música do mundo ao fechar |
| Abertura | corte diagonal (clip-path, faixa inclinada a −6°) |
| Fontes | Cormorant Garamond, Cinzel, Inter (OFL) em `public/fontes/` com crédito |
| Bugs ligados | corrigir junto |
| Processo | direto em `demos/menu.html`, avaliação por capturas |

## Desenho

```
 ┌───────────────────────────────────────────────────────────┐
 │ (mundo borrado e escurecido · vinheta)                    │
 │        技                                     XP livre 35 │
 │      Técnicas      ╭──────────────╮                       │
 │  身               │   PNG do herói │          [ painel   │
 │ STATUS ◆          │  (corpo/busto/ │            da aba    │
 │                   │   silhueta)    │            ativa ]   │
 │      曼荼羅         ╰──────────────╯                       │
 │      Mandala         仲間 Grupo · Config      A ◂ ▸ D    │
 └───────────────────────────────────────────────────────────┘
```

### Contrato (`cliente/nucleo/contratos.ts`, interface `UI`)
```ts
/** menu do jogador (Esc, fora de combate); null fecha. `aoMandala` abre a mandala cheia (o menu fecha antes). */
menu(d: { ficha: Ficha; grupo: Ficha[]; grafo: Grafo; aoMandala: () => void; aoFechar: () => void } | null): void;
```
Também autorizado pelo líder (2026-12-07):
```ts
// CenaMundo
/** segura só o herói local (sem andar, correr, interagir, zoom); inimigos, rede e contato seguem rodando */
travarJogador?(sim: boolean): void;
// Entrada
/** enquanto capturada por `dono`, eixo()/pressionada()/mouse devolvem neutro para os outros leitores;
 *  aoPressionar só dispara para quem capturou (e para inscrições marcadas como globais, se precisar) */
capturar(dono: string | null): void;
```
O mundo (`cliente/mundo/`) passa a respeitar `travarJogador` sem sair do laço de `atualizar` (a checagem de contato
com inimigos continua). Menu e mandala usam os dois: abrir → `travarJogador(true)` + `capturar('menu'|'grafo')`.

Valores derivados (máximos) vêm de `motor.derivar` / `derivarFicha` (`regras/base.ts:263`); se a UI não tiver o motor
à mão, o `app.ts` passa os máximos junto (escolha do construtor, ver "Fica com o construtor").

### Abertura e fechamento
- Esc no mundo, sem diálogo/submenu aberto → abre. Precedência do Esc: fecha diálogo → fecha submenu/cartão dentro do
  menu → fecha o menu → (fechado) abre o menu.
- Abrir: `travarJogador(true)` + `capturar` da entrada; o mundo, a rede e os inimigos seguem e o contato inicia batalha.
  O render do mundo pode congelar num quadro borrado para poupar a mandala/efeitos (escolha do construtor).
- Corte diagonal de entrada ~250–350 ms, só `transform`/`opacity`/`clip-path`; com `prefers-reduced-motion`, aparece
  seco. Som `fx/ui-ok` ao abrir, `fx/ui-voltar` ao fechar, `fx/ui-foco` ao girar o arco.
- Música: `ctx.musica('menu')` ao abrir; ao fechar, volta para a trilha do mundo (`musicaDoMundo`).
- `VistaJogador.tela = 'menu'` enquanto aberto, para o mestre ver no cockpit (o tipo já aceita).
- Batalha começa → o menu fecha antes de a transição aparecer.

### Arco de abas
- 4 abas num arco à esquerda/abaixo do herói; a ativa fica no ponto de destaque, com filete dourado e o nome por extenso;
  as outras a 60% de opacidade. A/D (e setas ←/→, roda, clique) giram. Atalho de tecla em losango em cada aba.
- Kanji (1–2 caracteres, sentido correto): 身 Status, 技 Técnicas, 曼荼羅 Mandala (já usado na mandala), 仲間 Grupo.
  Config não tem kanji próprio: vive dentro de Grupo como seção.
- Trocar de aba muda o enquadramento do PNG (corpo/busto/silhueta) com uma transição "em dois" (poses seguradas).

### Herói
- Imagem: `visual.sprites.frente` (ou o quadro de frente/parado do `manifesto`); `sprites.retrato` para o busto se
  existir. Sem PNG: silhueta na cor-tema `visual.cor`.
- Tratamento de tinta: linha escura em volta (filtro drop-shadow empilhado), sombra fria em corte, luz de borda na cor
  do Vínculo principal.

### Aba Status
- Nome em caixa alta, Vínculos e Despertares (kanji/cor do Vínculo), arma (`nome`, categoria, poder).
- HP, Aura e Sanidade: filete de 3–4 px com ponta em losango, `atual / máximo`.
- XP livre e XP gasto.
- Radar octogonal dos 8 atributos (FOR CON DES AGI INT SAB CAR SOR), pintado a pincel (SVG), número em cada ponta;
  escala fixa (definida pelo construtor a partir da faixa real dos atributos), para comparar heróis.

### Aba Técnicas
- Lista em coluna estreita, agrupada: ativas, passivas, Formas, Votos (e demais especiais do grafo, se houver);
  dentro do grupo, por Vínculo/elemento. Custo de uso à direita (Aura; passivas sem custo). *(minha decisão)*
- Item em foco cresce, ganha filete e abre o cartão de descrição para o lado oposto: nome, grau, kanji (`anim.kanji`
  quando houver), custo de uso inteiro de `NoGrafo.custo` (Aura, Sanidade, % de HP: é o "algo além de Aura" que a
  skill `grafo-habilidades` exige nos graus 4+; nenhuma regra nova), XP pago, descrição. *(minha decisão)*
- ↑/↓ e roda navegam; só leitura.

### Aba Mandala (resumo)
- "Minha build": ramos em que o herói tem nós, cada um com progresso (nós aprendidos / total do ramo) e `tema`.
- "Pode aprender agora": nós com `motor.podeAprender` ok e custo ≤ XP livre, com custo.
- Mini-mandala estática (desenho simplificado dos 12 setores com os setores acessíveis acesos), sem interação.
- Botão "Abrir a mandala" (e o G) → fecha o menu e abre `ui.grafo` como hoje.

### Aba Grupo + Config
- Grupo: os outros heróis da sessão em retratos losango, com Vínculo e HP/Aura/SAN; só leitura.
- Config: volume (geral/música/efeitos se o som já separar; senão geral) e mudo, gravados em `vj_volume`/`vj_mudo`;
  qualidade gráfica se já existir chave no cliente.

### Fontes
- `public/fontes/` com Cormorant Garamond, Cinzel e Inter (woff2, licença OFL) e um `CREDITOS.md`;
  `@font-face` em `ui.css`. As pilhas atuais continuam como reserva.
- *(minha decisão)* Fonte: repositório oficial do Google Fonts (github.com/google/fonts, pastas `ofl/`), arquivos
  variáveis: Cormorant Garamond regular + itálico, Cinzel, Inter. Antes de baixar, listo nomes, origem e tamanho para
  o usuário confirmar (são arquivos, não dependência npm).

### Correções incluídas
1. XP offline: `app.ts:482` testa `xp - xpGasto` e não desconta `xp`; passar a tratar `xp` como saldo livre igual ao
   servidor (`servidor/mesa.ts:803-824`, `regras/aprender.ts:54`): `xp -= custo; xpGasto += custo`.
2. Mandala sobre o mundo: abrir a mandala também usa `travarJogador` + `capturar`; batalha que começa fecha a mandala.
3. Uma tela cheia por vez: menu, mandala e resultado se excluem; o cartaz de zona não aparece por cima do resultado.

## Testes e verificação
- Vitest: precedência do Esc, abrir/fechar, menu não abre em batalha, batalha fecha o menu, troca de aba, resumo da
  mandala (aprendíveis agora), correção do XP offline.
- `demos/menu.html` com fichas de exemplo (`shared/exemplos.ts`) e uma ficha sem PNG.
- Capturas 1600×900 de cada aba + abertura + 1280×720, console limpo, e checagem por escrito da `arte-anime`.

## Fica com o construtor
- De onde a UI tira os máximos (motor injetado vs. `app.ts` passa pronto).
- Congelar ou não o render do mundo atrás do menu.
- Escala do radar, ícones SVG, curvas exatas da animação dentro das faixas da skill.
- Ordem interna dos grupos de técnicas além de ativas/passivas/Formas/Votos.

## Notas da construção (2026-12-07)
- `UI.menu` recebe também `motor` (máximos e "pode aprender agora"); `UI.menuAberto()` e `UI.dialogoAberto()` entraram no
  contrato. `Entrada.capturar(dono)` / `capturada()`: com a entrada capturada, a cena não vê teclas, eixo nem roda.
- Diálogo: menu e mandala não abrem com uma caixa de diálogo esperando, e um diálogo que chega fecha os dois. O Esc
  **não** fecha o diálogo (a caixa só avança com Enter/Espaço/E, como antes).
- Menu e mandala também não abrem enquanto a batalha monta (rigs) ou se encerra (animação final e resultado).
- Mensagens `sessao` e `fichas` atualizam o menu aberto sem animação e sem perder aba, foco e rolagem.
- Algarismos alinhados forçados no menu (o Cormorant usa algarismos de texto por padrão).
- Revisão em 3 lentes com verificação adversarial: 14 achados confirmados e corrigidos, 5 refutados.
