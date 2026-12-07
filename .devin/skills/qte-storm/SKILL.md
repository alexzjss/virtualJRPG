---
name: qte-storm
description: Design dos quick time events do virtualJRPG no estilo Naruto Ultimate Ninja Storm (botões, sequências, martelar, estrelas, final secreto)
---
# QTE estilo Naruto Storm

Contrato: `UI.qte`, `UI.martelar`, `UI.cancelarQTE`, `PassoQTE`, `TeclaQTE` em `cliente/nucleo/contratos.ts`;
`Telegrafo.grau/apice/choque/golpes[].defesa` e `RespostaTiming` em `shared/tipos.ts`. O QTE substitui o anel de timing em tudo.
Teclas: **W A S D** (direções) + **J K L** (ações). O motor só recebe `Qualidade` por golpe e `forca` 0..1.

## Linguagem visual (Storm)
- Ícone de botão **grande** (96–120 px), disco escuro com aro dourado e a letra em serifada branca; direções mostram também a
  seta. Um aro externo fecha sobre o disco: o instante certo é quando os dois se tocam.
- Acerto: o disco estoura em respingo de tinta + carimbo **PERFEITO** (ouro) / **BOM** (papel) inclinado; erro: racha e cai, cinza,
  carimbo **FALHA** carmesim. Som próprio para cada um (`fx/qte-perfeito`, `fx/qte-bom`, `fx/qte-falha`).
- Sequência (ápice): os botões entram em fila horizontal no terço inferior, o atual no centro e maior; barra de tempo fina
  embaixo; **medidor de estrelas** no canto (até 5): cada perfeito enche uma, bom meia.
- Martelar (Choque): um botão pulsando no centro com "MARTELE!", barra de disputa horizontal entre os dois retratos que se desloca
  com a força; faíscas no ponto de encontro; a tela treme com a cadência.
- Câmera lenta da cena durante a janela (0,35×) e volta seca no acerto.

## Tamanho por grau (ataque do jogador)
| técnica | QTE | efeito |
|---|---|---|
| Atacar, grau 1–2 | 1 botão no impacto (J; direção se for investida/chute) | qualidade do golpe |
| grau 3–4 | 2 a 3 botões em sequência curta terminando no impacto | cada passo vale para um golpe; menos passos que golpes: repete a última |
| grau 5–6, Limite, `apice` | sequência de 5 a 7 botões + (se `choque`) martelar; estrelas | qualidade = média; 5 estrelas = **final secreto** (plano extra na cutscene, e todos os golpes 'perfeito') |
Passos gerados de forma determinística a partir de `tel.seq` e do id da técnica (mesma técnica, mesmo "ritmo"), nunca a mesma tecla
3 vezes seguidas. Espaçamento entre passos: 420–520 ms nas sequências; o último coincide com o instante T do impacto.

## Defesa (turno inimigo)
- Golpe comum: **botão indicado**. `golpes[i].defesa` diz qual: J (aparar) ou K (esquivar). Tecla errada ou fora do tempo = leva.
  `aparavel:false` nunca pede J; `esquivavel:false` nunca pede K.
- Ápice inimigo (`tel.apice`): sequência de 4 a 6 botões para **sobreviver**; cada passo vale para um golpe (os que sobrarem repetem a
  média). Tudo perfeito = aparo perfeito em todos (dispara contra-ataques automáticos das passivas).
- Janelas: aparar perfeito ±80 ms / bom ±170; esquivar perfeito ±130 / bom ±260 (use `perfeitoMs`/`bomMs`).

## Choque
- `tel.choque` presente: o ator sempre martela **L** durante o feixe (`forca` na resposta). Se `certo` (IA vai chocar) ou o alvo
  humano escolher chocar (aparece "CHOQUE — L" por 900 ms com as `opcoes`), a cena mostra os dois feixes se empurrando.
- `forcado` (chefe): o alvo martela mesmo sem técnica; a força só reduz o dano.
- Duração do martelar: 2,2 a 3 s. Força = toques por segundo normalizados (8/s = 1,0), com piso 0.

## Regras de sensação
- Aviso ≥ 450 ms antes do primeiro botão; nunca um QTE sem antecipação visual do golpe.
- Entrada lida no `keydown` com `performance.now()`; nada de esperar o quadro.
- Errar nunca trava a cena: a técnica sai mais fraca e o jogo segue. Sem repetição do mesmo QTE duas vezes na mesma ação.
- Quem não participa (outros jogadores) vê os mesmos ícones, sem interação, acesos com o resultado de quem jogou quando chegar.
