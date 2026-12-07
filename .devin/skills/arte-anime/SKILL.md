---
name: arte-anime
description: REGRA-BASE de arte do virtualJRPG - tudo deve parecer um anime shounen de TV (Demon Slayer, Naruto Shippuden, Bleach). Leia antes de qualquer trabalho visual (3D, VFX, UI, câmera, personagens, cenários)
---
# Arte: tem que parecer anime

**Teste único de aprovação:** uma captura de tela do jogo, parada, deve poder ser confundida com um quadro de um episódio de
Demon Slayer, Naruto Shippuden ou Bleach. Se parece "jogo 3D low-poly", "protótipo" ou "render realista", está errado, mesmo que
funcione. Na dúvida entre correto e estilizado, escolha estilizado.

## Os 10 mandamentos
1. **Linha.** Todo personagem e objeto importante tem contorno de tinta escura (casca invertida ou borda por pós-processo),
   espessura ~2 px na tela, mais grossa na silhueta que nos detalhes internos. Sem linha, não é anime.
2. **Cor chapada em 2 tons (+1).** Luz e sombra com corte duro (rampa de 2 passos), sombra tingida de frio (azul/roxo), nunca
   cinza. Um terceiro tom só para brilho especular em faixa (cabelo, lâmina). Proibido: PBR, gradiente suave, oclusão realista.
3. **Rosto e cabelo de anime.** Olhos grandes com brilho, cabelo em mechas pontudas com faixa de brilho ("anel de anjo"),
   sombra de rosto simplificada (sem sombra no nariz; sombra de franja sobre os olhos em momentos dramáticos).
4. **Silhueta legível.** Cada personagem reconhecível só pelo contorno preto: cabelo, arma, capa/haori. Proporção shounen
   (6,5–7 cabeças), mãos e pés levemente maiores, poses com linha de ação em curva.
5. **Fundo pintado.** Cenário como pintura de fundo de anime: céu em degradê com nuvens de pincel, montanhas em camadas chapadas,
   árvores em massas de cor com poucos traços. Personagens têm linha; o fundo quase não tem. Profundidade por camadas e névoa.
6. **Efeitos desenhados.** Fogo, água, raio, vento, impacto e fumaça são **formas 2D desenhadas** (traço + cor chapada), animadas
   em passos (12 fps aparentes), não partículas realistas. Ver `animacao-kimetsu`.
7. **Linguagem de câmera de anime.** Planos fechados nos olhos, contra-plongée em golpes, corte seco, quadro de impacto
   (2 quadros invertidos/monocromáticos), linhas de velocidade, fundo que vira cor chapada com riscos no ápice, tela dividida em
   faixas diagonais com os rostos, câmera lenta antes do impacto e hitstop no impacto.
8. **Animação em "dois".** Poses-chave fortes seguradas, transições rápidas com smear/rastro; menos interpolação suave.
   Antecipação → ação (2–4 quadros) → recuperação longa. Parado também respira (cabelo e roupa ao vento).
9. **Tipografia e kanji em cena.** Nome da técnica em faixa vertical com kanji grande em pincel; onomatopeias/kanji de impacto
   pontuais. Cut-in com retrato e fundo de riscos.
10. **Paleta de episódio noturno.** Ver `atmosfera-dark-shounen`: tinta azul-noite, luz quente pequena, acento carmesim/ouro.
    Saturação alta só nos efeitos elementais e nos olhos.

## Referências por assunto
- **Demon Slayer (ufotable):** efeitos elementais em ukiyo-e, título da forma, composição 2D+3D, luz noturna.
- **Naruto Shippuden / Storm:** coreografia de taijutsu, choques de técnica, QTE cinematográfico, cut-ins, poeira e impacto em traço.
- **Bleach:** contraste preto/branco, tipografia e poses de liberação, silhuetas, quadros quase monocromáticos com uma cor.
- **Jujutsu Kaisen / HxH:** aura como chama desenhada, domínios como mudança total de cenário.

## Como aplicar em three.js
- Materiais: `MeshToonMaterial` com `gradientMap` de 2–3 passos (NearestFilter) ou shader próprio; `cliente/nucleo/cel.ts` e
  `cliente/personagens/comum.ts` já têm cel + contorno: use e melhore, não crie um terceiro.
- Pós: borda por profundidade/normal opcional para cenário, vinheta, leve bloom só em efeitos; nada de SSAO, DOF pesado ou tonemap filmico.
- Sombras: mancha chapada sob o personagem ou shadow map com borda dura; cor da sombra azulada.
- Céu/fundos: planos com textura gerada em canvas (pinceladas), camadas com parallax.
- Sprites HD-2D (billboard) são bem-vindos quando o desenho é melhor que o 3D: efeitos, retratos, multidões, fundos.

## Antes de entregar qualquer coisa visual
Tire uma captura e responda por escrito no relatório: tem linha? a sombra tem corte duro e cor fria? o efeito é desenho ou
partícula? a silhueta se lê em preto? parece um quadro de anime? Qualquer "não" volta para o trabalho.
