---
name: cel-anime-3d
description: Convenções de 3D estilo anime em three.js no virtualJRPG (cel shading, contorno, paleta, HD-2D, desempenho)
---
# 3D estilo anime (three.js)

- **Materiais:** use os de `cliente/nucleo/cel.ts` (`materialCel`, `contorno`). Sombra em 2 a 3 faixas duras (gradientMap NearestFilter
  ou shader próprio), sem especular realista; brilho só como mancha chapada. Sombra tingida de azul/roxo, nunca cinza ou preto.
- **Contorno:** casca invertida (BackSide, expandida pela normal) em tinta `#1c3038`; espessura constante na tela (~2 px).
  Em billboards, contorno por halo de alfa no shader (`billboard/material.ts`), mais grosso na silhueta; pixels de AA da borda
  puxam para a tinta (sem franja branca do PNG).
- **Paleta:** poucas cores por objeto, saturação alta nos personagens e média no cenário para os personagens saltarem.
  Rim light na cor-tema do personagem. Cada elemento tem cor fixa: kagutsuchi #ff5a2a, susanoo #2a8cff, atlas #c9a04a, indra #f5c518,
  fuhaku #3ddc97, amaterasu #fff2b0, tsukuyomi #7a5cff, shukketsu #d1123f, hiruko #8fd400, aura #7fe3ff, oculto #9b2fd6, frio #bfe9ff, fis #e8e2d0.
- **HD-2D / diorama:** câmera de perspectiva com FOV baixo (25 a 35°), inclinada ~35°, olhando de lado; profundidade de campo
  (desfoque no fundo e no primeiríssimo plano), vinheta leve, bloom só em emissivos. Cenário em camadas com paralaxe.
  Billboards giram só no eixo Y, projetam sombra de mancha no chão e trocam frente/costas pelo lado para onde andam.
- **Personagem (rig billboard, o único — `cliente/personagens/billboard/`):** ManifestoSprite em
  `public/personagens/<id>/manifesto.json` (4 direções × poses; `shared/sprites.ts` valida). 3 direções na arte
  (frente/perfil/costas — o outro perfil é espelhado no shader) com histerese na troca. Poses em "dois":
  quadros no `fps` da pose sem interpolação, impacto segurado 2–4 quadros, smear = fantasma de tinta na cor-tema,
  hitstop automático no quadro de `impacto` e chamável por `rig.raiz.userData.hitstop(ms)`.
  `pe`/`alturaPx`/`mao`/`peito` em px âncoram o corpo e os efeitos. `camadas` (cabelo/capa/arma) são planos filhos
  com mola amortecida + vento (Live2D leve). Pose ausente → 'parado' + animação procedural do plano
  (`billboard/animar.ts`). Sem arte nenhuma → silhueta de tinta gerada em canvas por FormaCorpo com olhos
  brilhantes (`billboard/reserva.ts`). Texturas: sRGB, mipmaps + anisotropia 8, sem premultiplyAlpha.
  `EstiloRig` é só `'billboard'`; `criarRig` nunca rejeita (reserva → boneco mínimo).
- **Animação:** poucas poses fortes > interpolação suave. Use easing com snap (ease-out-back, passos) e segure a pose de impacto 2 a 4 quadros.
- **VFX:** malhas e faixas com shader chapado (2 tons + núcleo branco), bordas duras, formas desenhadas (raio em zigue-zague, chama em gota,
  vento em fita). Partículas poucas e grandes. Sem fumaça realista.
- **Desempenho:** alvo 60 fps em notebook. Instancie repetidos, reutilize geometria e material, pixel ratio ≤ 1,5, descarte tudo em `descartar()`.
- **Escala:** 1 unidade = 1 m, +Y para cima, personagens com origem nos pés e frente em +Z.
