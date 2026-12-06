---
name: grafo-habilidades
description: Como escrever nós do grafo de habilidades do virtualJRPG (formato, cadeias de progressão, tom shounen sombrio, balanceamento por grau)
---
# Escrever nós do grafo

Formato: `NoGrafo` em `shared/tipos.ts`. Regras de design: seção "Grafo de habilidades" e tabela de XP/poder em `docs/DESIGN.md`.
Kit atual dos personagens (nomes que DEVEM existir, com `atual: true`): `docs/conceitos/kit-atual.json`.

## Cadeias
Toda técnica entra no grafo por uma relação explícita com os pais (`rel` + `requer`):
- **evolucao**: a mesma ideia, um grau acima. O nome carrega a linhagem (Faísca → Faísca Dupla → Enxame de Faíscas → Céu de Mil Faíscas).
  Ganha UMA coisa por elo: golpes, alcance (alvo → área), um efeito, ou poder bruto. Nunca tudo de uma vez.
- **derivada**: muda a função mantendo o gesto. De um ataque nasce uma defesa, um controle, uma mobilidade ou uma passiva.
  (Lâmina de Vento → Parede de Lâminas [reação] → Passo Entre Lâminas [esquiva + contra-golpe])
- **infusao**: técnica + sistema aberto (aura, oculto, frio, fis). `infusao` diz qual. Muda o elemento ou soma uma condição típica:
  frio → congelado/lento; oculto → maldição/medo, custa Sanidade; aura → perfurar/escudo; fis → quebra/atordoado.
- **fusao**: `requer` dois nós de ramos diferentes; o resultado mistura os dois de forma visível no texto e nos efeitos.
- **dupla**: precisa de um aliado. `dupla.parceiro` aponta o nó do outro setor; escreva o espelho combinando com quem cuida do outro setor
  (ids previsíveis: `<setorA>-dupla-<setorB>-<slug>` nos dois lados, mesmo slug).
- **maestria**: passiva que amplia um nó (`passiva.amplia`) ou um ramo (`passiva.mods` + `escopo`).

Um ramo é uma árvore com 8 a 10 nós: raiz grau 1, bifurca no grau 2 ou 3, fecha num grau 5 ou 6. Ramos se cruzam por fusões.
Graus sobem no máximo 1 por elo. `requer` nunca aponta para grau maior que o do próprio nó.

## Tom
Shounen sombrio, português do Brasil. Nome curto e forte (1 a 4 palavras), japonês só onde a técnica atual já usa ou em ápices e domínios
(com sentido correto). Descrição de 1 a 2 frases: o gesto físico + o custo ou o risco. Concreto, sem adjetivo vazio.
- Bom: "O raio não sai da mão: sai do osso. Quem usa sente o braço queimar por dentro."
- Ruim: "Um poderoso ataque elétrico devastador que causa muito dano."
Poder tem preço: graus 4+ sempre cobram algo além de Aura (HP, Sanidade, exaustão, Doença, turno de carga, fim de forma).

## Mecânica
- Só use `Efeito`, `Condicao`, `Gatilho` e `Mods` que existem em `shared/tipos.ts`. O texto promete só o que os efeitos entregam.
- Todo nó de combate tem `anim` (família + câmera). Grau 4+: `cutin: true` e `kanji`. Grau 6 e técnicas `limite`: `cutscene: true`.
- Identidade por setor: cada Vínculo tem 2 ou 3 condições e 1 mecânica de fila/recurso que são dele. Não espalhe tudo em todos.
- Antes de entregar: `npx vitest run grafo` precisa passar (ids únicos, pais existem, sem ciclos, graus coerentes, duplas espelhadas).
