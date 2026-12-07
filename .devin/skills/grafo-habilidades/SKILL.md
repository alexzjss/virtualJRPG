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
- **infusao**: técnica + outro elemento. `infusao` diz qual. Muda o elemento ou soma uma condição típica.
  Sistema aberto (aura, oculto, frio, fis) é livre: frio → congelado/lento; oculto → maldição/medo, custa Sanidade;
  aura → perfurar/escudo; fis → quebra/atordoado.
  Elemento de OUTRO Vínculo abre uma **linha trancada** (ver abaixo): exige `requerLiberacao`.
- **fusao**: `requer` dois nós de ramos diferentes; o resultado mistura os dois de forma visível no texto e nos efeitos.
- **dupla**: precisa de um aliado. `dupla.parceiro` aponta o nó do outro setor; escreva o espelho combinando com quem cuida do outro setor
  (ids previsíveis: `<setorA>-dupla-<setorB>-<slug>` nos dois lados, mesmo slug).
- **tripla**: precisa de dois aliados. Três espelhos (um por setor do trio) com o mesmo nome, poder e custo, grau 5,
  `dupla.parceiro` e `dupla.parceiro2` apontando os outros dois, `requer` um nó de grau 3–4 do próprio setor. A `desc` conta a
  parte de cada um. Trios e ids fixos (`<setor>-tripla-<slug>`): indra/fuhaku/hiruko `juramento-dos-tres` ("Juramento dos Três") ·
  kagutsuchi/susanoo/atlas `nascimento-da-ilha` ("Nascimento da Ilha") · amaterasu/tsukuyomi/shukketsu `eclipse-de-sangue`
  ("Eclipse de Sangue") · marcial/aura/oculto `formacao-do-triangulo` ("Formação do Triângulo").
- **maestria**: passiva que amplia um nó (`passiva.amplia`) ou um ramo (`passiva.mods` + `escopo`).

## Lógica de linha (o que mais importa)
Cada ramo é uma **linha** com começo, meio e fim: 5 a 14 nós, raiz grau 1, bifurca no grau 2 ou 3, fecha num grau 5 ou 6.
O setor tem 60 a 70 nós (meta 62–68). Ramos se cruzam por fusões.
- Exporte `export const RAMOS_<SETOR>: RamoInfo[]` com um item por ramo usado: `tema` (do que a linha trata, 1 frase) e
  `progressao` (como ela evolui do primeiro ao último nó, 1 a 2 frases). Ramo sem `RamoInfo` é erro; `RamoInfo` sobrando também.
- Cada nó herda o gesto ou a ideia do pai e acrescenta UMA coisa: golpes, alcance, efeito, elemento ou função.
  A `desc` do filho deixa ver o pai ("a mesma lâmina, agora...").
- Nada de nó solto (sem pais e sem filhos), nada de dois nós que fazem o mesmo.
- Releia cada cadeia do primeiro ao último nó em voz alta: se um elo não decorre do anterior, reescreva.
- Graus sobem no máximo 1 por elo (só a tripla pode saltar do 3 ao 5). `requer` nunca aponta para grau maior que o do nó.
- Não mude `nome`/`id` de nó `atual`, nem id citado por outro setor, por `shared/exemplos.ts` ou por `regras/` (grep antes).

## Peças obrigatórias de um setor de Vínculo
1. **Formas numeradas**: 7 a 10 técnicas com `numero` 1..N (o "Estilo" do Vínculo), sem buraco nem repetição. O grau não
   diminui com o número; a última é ápice (grau 5 ou 6). Todas com `anim.kanji`. Não vale em passiva nem em Voto.
2. **Escala de magia**: uma linha de 3 graus do mesmo feitiço (Brasa → Chama → Inferno) + a versão em área, derivada do 2º grau.
3. **Transformação em estágios**: 3 formas em cadeia de `evolucao` com `forma.estagio` 1, 2, 3, `dreno` de Sanidade e `fim`
   com sequela; 1 a 2 técnicas `naForma`.
4. **Voto**: 1 nó `tipo: 'voto'` com `voto: { mods, restricao }`, sem `poder` e sem alvo (omita `alvo` ou use `'self'`), com `anim`.
   **Reação**: 1 a 2 passivas com gatilho `aparoPerfeito`/`esquivaPerfeita` e efeito `golpe` (contra-ataque automático).
   O efeito `golpe` só existe em `passiva.gatilho.efeitos`.
5. **Choque**: 1 feixe/onda com `choque: true`. Só `tipo: 'ataque'`, `alvo: 'inimigo'`, grau ≥ 3.
6. **Linhas de infusão trancadas**: pelo menos 3 linhas, a partir de 2 técnicas-molde, cada uma com um Vínculo vizinho de tema. Primeiro nó: `rel: 'infusao'`, `infusao: X`,
   `requerLiberacao: X` (X ≠ setor do nó), `requer: [molde]`, nome "<Molde> <qualidade>" (Trovejante, de Brasa, Abissal, Titânico,
   Solar, Lunar, Rubro, Pestilento, de Vendaval), efeito típico de X; depois pelo menos 1 evolução que continua a linha.
   Os descendentes herdam a tranca pelo `requer`: não precisam repetir `requerLiberacao`. A linha normal do molde segue ao lado.
   Infusão com `frio` é livre.
7. **Tripla** do trio do setor (acima), além das duplas que já existem, do Domínio e do ápice de Limite.

Setores abertos não têm Formas numeradas nem estágios de Sanidade. Aura: matriz do Canhão (9 linhas trancadas, uma por Vínculo),
ramo Frio livre, transformação em 3 estágios com dreno de Aura, Canhões com `choque`, 1–2 técnicas `uniao`, 1 Voto.
Marcial: Portões em 5 estágios (dreno de HP), Liberação da arma, Reações, 2 Votos, infusões trancadas de Golpe Pesado e Fio Afiado.
Oculto: ramo de Votos e Restrições (5 a 6 Votos, um por tipo de `Restricao`), escala de maldições, Contrato de Azazel.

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
- Antes de entregar: `npx vitest run grafo` precisa passar e `npx tsx grafo/relatorio.ts` (ou `--curto`) não pode listar erro do
  seu setor. Erros: ids únicos, pais existem, sem ciclos, graus e XP coerentes, duplas e triplas espelhadas, Voto, tranca,
  numeração, estágios, choque, `golpe` fora de gatilho, `RamoInfo`, setor de 60 a 70 nós, ramo de 5 a 14, nó órfão.
  Avisos: proporções e peças obrigatórias que faltam; leia e resolva os do seu setor. O relatório imprime cada linha
  (ramo → tema → cadeias completas): use-o para reler as cadeias.
