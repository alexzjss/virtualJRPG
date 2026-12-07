---
name: ui-clair-obscur
description: Direção de arte e regras de design da interface do virtualJRPG (base Clair Obscur Expedition 33, toques de Persona 5 e Metaphor ReFantazio), em DOM/CSS
---
# UI: Clair Obscur primeiro, Persona/Metaphor de leve

Paleta e tom: skill `atmosfera-dark-shounen`. Contrato: `UI` em `cliente/nucleo/contratos.ts`. Tudo em DOM + CSS (sem framework),
animações por `transform`/`opacity` (nunca layout), `prefers-reduced-motion` respeitado.

## Princípios (Clair Obscur: Expedition 33)
- **A cena manda.** A UI ocupa as bordas e fica perto dos personagens; o centro da tela é do combate. Muito vazio, pouca caixa.
- **Linha fina e ouro velho.** Molduras de 1 px, cantos com filete ornamental (art déco / Belle Époque), losangos como marcadores,
  divisores com um pequeno ornamento central. Nada de borda grossa, nada de cantos arredondados grandes.
- **Tipografia:** títulos e nomes em serifada de alto contraste, caixa alta com tracking largo (`letter-spacing: .18em`), números
  em serifada itálica grande. Corpo em sans humanista pequena. Fontes do sistema com fallback: `"Cormorant Garamond", "Cinzel",
  "Times New Roman", serif` e `"Inter", "Segoe UI", sans-serif`; se baixar fonte, só OFL em `public/fontes/` com crédito.
- **Barras discretas:** HP/Aura como filetes de 3–4 px com ponta em losango, valor em número pequeno ao lado; o dano recente fica
  em "fantasma" claro que esvazia depois. Retratos em moldura losango ou recorte vertical estreito.
- **Menu de comando em arco:** 4–5 entradas dispostas em arco ao lado do ator (ancoradas na tela pela função `ancoraTela`), cada uma
  com a tecla de atalho num losango (ex.: `J` Atacar · `K` Técnicas · `L` Defender · `I` Voto/Itens · `Esc`). A entrada em foco
  cresce, ganha filete dourado e o nome por extenso; as outras ficam em 60% de opacidade. Submenu de técnicas: lista vertical curta
  em coluna estreita, agrupada por elemento, com custo à direita e cartão de descrição que abre para o lado oposto ao arco.
  Mouse funciona em tudo (hover = foco, clique = confirmar, roda = rolar).
- **Fila de turnos:** coluna vertical de retratos pequenos na borda esquerda (ou faixa superior fina), o próximo maior, linha
  conectando; inimigos com filete carmesim.
- **Dano:** números serifados itálicos grandes que saem em arco e assentam; crítico em ouro com traço de tinta atrás; fraqueza
  com selo "FRAQUEZA" pequeno em caixa alta; Quebra com rachadura dourada.

## Toques de Persona 5 / Metaphor (leve, só em momentos)
- Transições e telas de impacto: cortes **diagonais** (clip-path), faixa inclinada que varre a tela, texto inclinado −6° em caixa
  alta no "all-out" (Quebra, ápice, vitória). Metaphor: textura de pincel/tinta e tipografia de cartaz na tela de resultado e nos
  títulos de capítulo/zona.
- Nunca o vermelho-preto-branco saturado de Persona na UI inteira: só o gesto (ângulo, ritmo, recorte), nas nossas cores.
- Tela de resultado: painel inclinado, XP contando, nomes em coluna, um verso curto no rodapé.

## Checklist de qualidade
1. Legível em 1280×720 e 1920×1080; nada sobre o ator da vez nem sobre o alvo.
2. Estado sempre claro sem ler: quem age, o que está selecionado, o que não pode ser usado (e por quê, em 1 linha).
3. Toda ação tem resposta em ≤100 ms (foco, som `fx/ui-*`, micro-movimento de 120–180 ms com easing `cubic-bezier(.2,.8,.2,1)`).
4. Teclado completo + mouse completo. Atalho visível em todo item.
5. Contraste texto/fundo ≥ 4.5:1. Cor nunca é o único sinal (ícone/forma junto).
6. Sem emoji. Ícones em SVG inline ou caracteres/kanji.
