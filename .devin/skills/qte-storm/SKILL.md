---
name: qte-storm
description: Design dos quick time events do virtualJRPG no estilo Naruto Ultimate Ninja Storm (botões, sequências, martelar, variações segurar/simultâneo/traçar/ritmo, estrelas, final secreto)
---
# QTE estilo Naruto Storm

Contrato: `UI.qte`, `UI.martelar`, `UI.cancelarQTE`, `PassoQTE`, `TeclaQTE` em `cliente/nucleo/contratos.ts`;
`Telegrafo.grau/apice/choque/golpes[].defesa` e `RespostaTiming` em `shared/tipos.ts`. O QTE substitui o anel de timing em tudo.
Teclas: **W A S D** (direções) + **J K L** (ações). O motor só recebe `Qualidade` por golpe e `forca` 0..1.
Gerador determinístico e pontuação pura: `cliente/batalha/qte.ts`; apresentação DOM: `cliente/ui/qte.ts`.

## Posição: CENTRO DA TELA
Os botões aparecem **grandes no centro da tela**, como no Storm — não no terço inferior nem presos ao personagem.
Em sequência de ápice a fila fica centralizada na horizontal, o passo atual no meio e maior; a fila desliza.
Enquanto a janela está aberta: **corte/flash na entrada** (faixa diagonal de papel varrendo a tela), **fundo da cena
escurecido com linhas de velocidade** convergindo ao centro, câmera lenta 0,35× da cena e volta seca no acerto.

## Linguagem visual (Storm)
- Ícone de botão **grande** (104–120 px), disco escuro com aro dourado e a letra em serifada branca; direções mostram
  também a seta. Um aro externo fecha sobre o disco: o instante certo é quando os dois se tocam.
- Acerto: o disco estoura em respingo de tinta + carimbo **PERFEITO** (ouro) / **BOM** (papel) inclinado; erro: racha e
  cai, cinza, carimbo **FALHA** carmesim. Som próprio para cada um (`fx/qte-perfeito`, `fx/qte-bom`, `fx/qte-falha`).
- Sequência (ápice): fila central, barra de tempo fina embaixo; **medidor de estrelas** no canto (até 5): cada
  perfeito enche uma, bom meia. 5 estrelas = **final secreto**: kanji 極 gigante em ouro sobre flash de tinta + plano
  extra na cutscene (e todos os golpes 'perfeito').
- Martelar (Choque): botão pulsando com "MARTELE!" em itálico inclinado, **barra de disputa grossa entre dois retratos**
  (losangos eu/敵 com os nomes) que se desloca com a força, faíscas no ponto de encontro, a tela treme na cadência.

## Variações de passo (`PassoQTE.tipo`)
| tipo | gesto | uso |
|---|---|---|
| `toque` | aperta quando o aro toca o disco | padrão; defesa comum; único em grau 1–2 de contato |
| `segurar` | aperta no aviso (o disco enche de ouro), **solta na faixa dourada** em `emMs`; `segurarMs` = carga | carga/conjurar (ritual, selo, projétil, onda, invocação, domínio, forma, buff, cura, tiro) e Limite; aparo final do ápice inimigo |
| `simultaneo` | `tecla` + `tecla2` juntas, **±60 ms** valem pleno; até 250 ms ainda conta (máx. 'bom') | golpes combinados e área (fam `area`, vários alvos, `golpes[].simultaneo`) |
| `tracar` | arrasta o mouse pelo **traço desenhado** (`traco`, frações da tela) com rastro de tinta; no ápice o `kanji` do elemento aparece atrás; precisão (cobertura) + tempo → qualidade; a tecla do passo é a saída de teclado (máx. 'bom') | corte de grau ≥ 4 (traço na direção do golpe) e **sempre o último passo do ápice** |
| `ritmo` | toque no compasso: anel de tambor pulsando + `fx/qte-taiko` ao entrar na vez | sequências de taijutsu (soco/chute/investida/agarrão) com várias batidas |

Pontuação (`avaliarToque/Segurar/Simultaneo/Traco`, puras em `cliente/batalha/qte.ts`): segurar exige ≥55% da carga e
soltar na janela; traçar exige ≥68% de cobertura ('bom') ou ≥90% e folga no tempo ('perfeito').

## Tamanho por grau (ataque do jogador)
| técnica | QTE | efeito |
|---|---|---|
| Atacar, grau 1–2 | 1 botão no impacto (J; direção se for investida/chute; segurar se for carga) | qualidade do golpe |
| grau 3–4 | 2 a 3 botões em sequência curta terminando no impacto | cada passo vale para um golpe; menos passos que golpes: repete a última |
| grau 5–6, Limite, `apice` | sequência de 5 a 7 botões (mistura: simultâneo, segurar, ritmo e **traço final com kanji**) + (se `choque`) martelar; estrelas | qualidade = média; 5 estrelas = final secreto |

Passos gerados de forma determinística a partir de `tel.seq` e do id da técnica (mesma técnica, mesmo "ritmo"), nunca a
mesma tecla 3 vezes seguidas. Espaçamento entre passos: 420–520 ms nas sequências; o último coincide com o impacto.

## Defesa (turno inimigo)
- Golpe comum: **botão indicado** (toque). `golpes[i].defesa` diz qual: J (aparar) ou K (esquivar). Tecla errada ou fora
  do tempo = leva. `aparavel:false` nunca pede J; `esquivavel:false` nunca pede K.
- Ápice inimigo (`tel.apice`): sequência de 4 a 6 botões para **sobreviver** — mistura com um simultâneo e o **último
  segurado** (aparo de ápice). Tudo perfeito = aparo perfeito em todos (dispara contra-ataques automáticos).
- Janelas: aparar perfeito ±80 ms / bom ±170; esquivar perfeito ±130 / bom ±260 (use `perfeitoMs`/`bomMs`).

## Choque
- `tel.choque` presente: o ator sempre martela **L** durante o feixe (`forca` na resposta). Se `certo` (IA vai chocar) ou
  o alvo humano escolher chocar ("CHOQUE — L" por 900 ms com as `opcoes`), a cena mostra os dois feixes se empurrando.
- `forcado` (chefe): o alvo martela mesmo sem técnica; a força só reduz o dano.
- Duração do martelar: 2,2 a 3 s. Força = toques por segundo normalizados (8/s = 1,0), com piso 0.

## Regras de sensação
- Aviso ≥ 450 ms antes do primeiro botão; nunca um QTE sem antecipação visual do golpe.
- Entrada lida no `keydown`/`keyup` e em pointer events com `performance.now()`; nada de esperar o quadro.
- Errar nunca trava a cena: a técnica sai mais fraca e o jogo segue. Sem repetir o mesmo QTE duas vezes na mesma ação.
- Quem não participa (outros jogadores) vê os mesmos ícones (inclusive o traço e o martelar), sem interação — `assistir`.
- `prefers-reduced-motion`: sem corte, sem pulso, sem linhas animadas; o escurecido fica.
- Sons novos além dos clássicos: `fx/qte-corte`, `fx/qte-segurar`, `fx/qte-traco`, `fx/qte-taiko`, `fx/qte-secreto`.
