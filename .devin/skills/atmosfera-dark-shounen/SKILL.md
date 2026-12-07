---
name: atmosfera-dark-shounen
description: Direção de tom e arte do virtualJRPG (dark shounen trágico e solene, estilo Demon Slayer/Bleach): paleta, luz, texto, inimigos yokai
---
# Atmosfera dark shounen

Referência de tom: **Demon Slayer e Bleach**. Trágico e solene, não grotesco. A violência existe e pesa, mas é estilizada: o que
dói é a perda, o juramento e o preço, não a descrição de vísceras. Todo poder cobra algo de quem o usa.

## Texto (técnicas, bestiário, falas, avisos de UI)
- Português do Brasil. Frases curtas, concretas, no presente. O gesto físico + o custo ou a perda. Nada de adjetivo vazio
  ("poderoso", "devastador", "incrível") nem de exclamação.
- Imagens recorrentes: luto, promessa, cinza, lâmina, respiração, lua, sangue que seca, nome que se esquece, sino, incenso.
- Japonês só onde tem sentido correto: nomes de formas finais, ápices, domínios e yokai. Kanji de 1 a 2 caracteres nos cortes.
- Inimigos têm uma tristeza: um oni foi alguém. A fala de queda (`falas.queda`) é um resto de humanidade, não uma ameaça.
- UI fala pouco e com peso: "Jurar", "Romper", "Cair", "Resistir". Vitória não é festa: "O silêncio volta."

## Paleta
| papel | cor |
|---|---|
| tinta (fundo, contorno) | `#0b0d12` a `#14171f` (azul-noite quase preto) |
| papel (texto, molduras claras) | `#e9e2d0` (washi envelhecido) |
| ouro velho (molduras, seleção) | `#c8a45a` · brilho `#f0d48a` |
| carmesim (perigo, dano, inimigo) | `#a3122a` · vivo `#e0314a` |
| índigo (noite, Aura) | `#27345e` · claro `#6f8fd8` |
| cinza de cinzas (desativado) | `#6b6f7a` |
Elementos mantêm as cores próprias, mas dessaturadas ~15% e sempre sobre tinta. Nunca fundo branco, nunca cor chapada alegre.

## Luz e mundo
- Hora padrão: entardecer ou noite. Lua grande, névoa baixa (FogExp2 azulada), lanternas e tochas como únicas luzes quentes.
- Contraste alto: sombra fria e funda, luz quente e pequena. Vinheta sempre. Partículas lentas no ar (cinzas, pétalas, vaga-lumes).
- Vila: lanternas de papel, portões torii gastos, talismãs (ofuda) nas portas. Floresta: troncos negros, cordas shimenawa,
  estátuas jizo com panos vermelhos. Masmorra: santuário abandonado, ossos, selos rompidos.
- Arena de batalha: escurece nas bordas, chão com reflexo leve, céu em faixas de pintura.

## Yokai e onis (inimigos)
Folclore japonês sombrio: oni, gashadokuro, nure-onna, jorogumo, tengu caído, kappa, noppera-bo, hitodama, onryo, nue, tsuchigumo.
Silhueta primeiro: chifres, máscara, cabelo longo, muitos olhos, ossos (campo `visual.tracos`). Cor dominante dessaturada + um
acento carmesim ou esverdeado doente. Patente sobe com tamanho e com quanto de humano sobrou no rosto.
