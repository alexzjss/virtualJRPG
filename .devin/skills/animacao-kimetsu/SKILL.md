---
name: animacao-kimetsu
description: Animação e efeitos de combate no estilo Demon Slayer (Kimetsu no Yaiba / ufotable) em three.js - rastros ukiyo-e, pose com título da forma, cortes e câmera lenta
---
# Animação estilo Demon Slayer

Complementa `coreografia-combate` (fases, janelas) e `cel-anime-3d` (materiais). Contrato da cena: `CenaBatalha`.

## 1. Efeito elemental como pintura (ukiyo-e)
O elemento não é partícula realista: é **desenho** que acompanha a lâmina ou o punho.
- Fita ao longo do arco do golpe (ribbon/trail com 16–32 segmentos, largura variável: grossa no meio, ponta fina), material
  chapado em 2–3 tons + **contorno de tinta** (linha escura na borda, irregular por ruído) + bordas em "espuma" recortada.
- Texturas geradas em canvas no carregamento (sem arquivos): ondas de Hokusai com garras de espuma (água/Susanoo), labaredas em
  línguas com miolo claro (fogo/Kagutsuchi), raio em zigue-zague anguloso amarelo com sombra preta (Indra), redemoinhos em
  espiral com linhas brancas (vento/Fuhaku), pétalas/raios de sol (Amaterasu), crescente e névoa roxa (Tsukuyomi), fitas de
  sangue em caligrafia (Shukketsu), rocha em blocos chapados (Atlas), veias e miasma esverdeado (Hiruko), cristais facetados (frio).
- UV rola ao longo da fita; alpha por limiar (cutout), nunca transparência suave; 12 fps aparentes no efeito (passo de tempo
  quantizado) enquanto a câmera roda a 60: dá o aspecto de animação desenhada.
- Rastro permanece 0,3–0,5 s após o golpe e se desfaz em respingos de tinta.

## 2. Direção de cena por técnica numerada
Técnica com `numero` (Forma numerada) ou `cutin`:
1. **Respiração** (0,4 s): o ator firma a pose, câmera fecha no rosto/arma, aura do elemento sobe do chão em traços, som abafa.
2. **Título** (0,6 s, pulável): faixa vertical de papel com o kanji grande e, em serifada, "Estilo de <Vínculo> · Terceira Forma"
   e o nome da técnica. Fundo escurece, linhas de velocidade.
3. **Avanço**: corte seco para plano lateral baixo; o ator cruza a tela com o rastro pintado; 2–3 cortes de câmera no máximo.
4. **Impacto**: hitstop 80–140 ms, quadro de impacto invertido (flash de 2 quadros preto/branco com o traço do corte), câmera
   lenta 0,25× por 0,3 s, depois o rastro "floresce" (onda, labareda, relâmpago ramificado).
5. **Zanshin**: o ator para de costas ou com a lâmina baixa; o dano aparece só agora; o efeito se desfaz.
Golpes comuns (grau 1–2) usam só 3–5 em versão curta (< 1,2 s no total).

## 3. Movimento
- Antecipação clara, ação em 2–4 quadros, recuperação longa (smear: o rastro faz o papel do borrão).
- Trajetórias em arco, nunca linha reta; o corpo inclina na direção do golpe; pés derrapam com poeira em traço.
- Multi-golpe: cada golpe muda o ângulo de câmera ou o lado do rastro; o último é sempre o maior.
- Transformações em estágios: marcas/padrões que sobem pelo corpo (tingir + decalques), cabelo/roupa agitam, chão racha em traço;
  cada estágio tem pose própria e o rastro muda de cor/tamanho.
- Choque de feixes: dois rastros pintados se encontram no meio, ponto de contato com anéis de choque em traço e respingos;
  a câmera orbita devagar e treme com a força.

## 4. Orçamento
- Sem texturas em arquivo; canvas ≤ 512². Fitas e planos: ≤ 60 draw calls de efeito por ação. Tudo descartado no fim (geometria,
  material, textura). Câmera lenta e hitstop pelo relógio da cena (`util.ts`), toda espera com teto em tempo real.
