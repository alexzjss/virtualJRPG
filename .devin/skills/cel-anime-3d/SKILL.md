---
name: cel-anime-3d
description: Convenções de 3D estilo anime em three.js no virtualJRPG (cel shading, contorno, paleta, HD-2D, desempenho)
---
# 3D estilo anime (three.js)

- **Materiais:** use os de `cliente/nucleo/cel.ts` (`materialCel`, `contorno`). Sombra em 2 a 3 faixas duras (gradientMap NearestFilter
  ou shader próprio), sem especular realista; brilho só como mancha chapada. Sombra tingida de azul/roxo, nunca cinza ou preto.
- **Contorno:** casca invertida (BackSide, expandida pela normal) em tinta `#1c3038`; espessura constante na tela (~2 px).
  Em billboards, contorno já vem da arte ou de um halo escuro no shader.
- **Paleta:** poucas cores por objeto, saturação alta nos personagens e média no cenário para os personagens saltarem.
  Rim light na cor-tema do personagem. Cada elemento tem cor fixa: kagutsuchi #ff5a2a, susanoo #2a8cff, atlas #c9a04a, indra #f5c518,
  fuhaku #3ddc97, amaterasu #fff2b0, tsukuyomi #7a5cff, shukketsu #d1123f, hiruko #8fd400, aura #7fe3ff, oculto #9b2fd6, frio #bfe9ff, fis #e8e2d0.
- **HD-2D / diorama:** câmera de perspectiva com FOV baixo (25 a 35°), inclinada ~35°, olhando de lado; profundidade de campo
  (desfoque no fundo e no primeiríssimo plano), vinheta leve, bloom só em emissivos. Cenário em camadas com paralaxe.
  Billboards giram só no eixo Y, projetam sombra de mancha no chão e trocam frente/costas pelo lado para onde andam.
- **Personagem procedural:** proporção anime (cabeça grande, ~6 cabeças de altura; chibi não), olhos como decalque/textura de canvas,
  cabelo em mechas (cones/lâminas) com balanço secundário, roupa por blocos de cor. Esqueleto simples (quadril, coluna, cabeça,
  2×braço/antebraço, 2×coxa/perna) animado por curvas; poses-chave exageradas, com antecipação e ultrapassagem.
- **Animação:** poucas poses fortes > interpolação suave. Use easing com snap (ease-out-back, passos) e segure a pose de impacto 2 a 4 quadros.
- **VFX:** malhas e faixas com shader chapado (2 tons + núcleo branco), bordas duras, formas desenhadas (raio em zigue-zague, chama em gota,
  vento em fita). Partículas poucas e grandes. Sem fumaça realista.
- **Desempenho:** alvo 60 fps em notebook. Instancie repetidos, reutilize geometria e material, pixel ratio ≤ 1,5, descarte tudo em `descartar()`.
- **Escala:** 1 unidade = 1 m, +Y para cima, personagens com origem nos pés e frente em +Z.
