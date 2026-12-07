# regras/ — motor de combate

`motor: MotorRegras` em `index.ts`. Puro: estado + comando + respostas de timing + Rng → eventos (só o estado recebido muda).
Números: **só** em `numeros.ts`. Mudou algo: `npx vitest run regras` e `npx tsx regras/sim.ts [n] [--kit]`.

| arquivo | conteúdo |
|---|---|
| `numeros.ts` | constantes (`N`), condições (`COND`, `NC`), ajuste do bestiário por patente (`AJUSTE_PATENTE`) |
| `base.ts` | registro de técnicas, mods agregados (passivas/forma/Domínio), derivados, fila |
| `motor.ts` | opções, telégrafo, resolução, efeitos, gatilhos, fim de turno, fim de batalha |
| `ia.ts`, `aprender.ts`, `bestiario.ts`, `rng.ts` | IA, `podeAprender`, inimigos + invocações, Rng semeado |
| `sim.ts`, `kitTeste.ts` | simulação de balanceamento e kit de reserva |

## Fórmulas
- **Derivados:** HP = 30 + CON×1,5 · Aura = 10 + (INT+SAB)/4 · Sanidade = 10 + (SAB+CAR)/4 (inimigos: ×0,6/1/1,6/3 por patente).
- **Fila:** ação soma `ct × 100 / velocidade` à espera; velocidade = AGI + mods (mín. 10) × condições (lento ×0,7, agiUp ×1,3,
  paralisia ×0,85). Espera inicial = turno × (0,4 + 0,6×rng); lado com vantagem ×0,5. Defender ct 80, Passar 60, concentrar 50.
  `empurrar`/`acelerar` v = % de um turno do alvo (elite ×0,75, chefe ×0,5 no empurrão).
- **d100:** chance = 70 + (atributo − AGI do alvo)/2 + acerto (mods e condições), entre 5 e 95. Mental defende com SAB.
  Crítico: d100 ≤ chance/10 + SOR/10 + crit (×1,5). 96–100: desastre (erra, +20 de espera). `certeiro` sempre acerta.
- **Dano:** `poder × (0,5 + atributo/100) × (1 + atk%) × (1 + danoAura% se não físico) × Doença × condições × crítico × timing ×
  executar/contra/fúria − CON/10 × (1 − perfurar)`, mínimo 1; depois × (1 − def%) × fraqueza 1,5 / resistência 0,5 × Quebrado 1,5 ×
  Defender 0,5 × condições × defesa em tempo real. Multi-golpe divide poder **e defesa** pelos golpes. Ataque básico: poder 2 + arma,
  FOR (corte/impacto/desarmado) ou DES (perfuração/distância).
- **Mental:** `bruto × 0,3 − SAB × 0,04` na Sanidade; em quem já está aflito, dano normal no HP.
- **Timing:** perfeito ×1,25 (+6 de Quebra), bom ×1,0, falha ×0,8 (sem resposta = falha; IA também). Aparar perfeito: 0 de dano,
  +15 Limite, contra-ataque (arma ×1,5) se todos os golpes da ação forem aparados assim; bom ×0,5. Esquivar perfeito: 0, +8 Limite,
  adianta 10% de um turno; bom ×0,7. Cada golpe pede uma defesa (`golpes[].defesa`): não aparável → esquivar, não esquivável →
  aparar, ambos impossíveis → sem defesa; contato (corte/soco/chute/agarrao/investida/tiro) → aparar, demais → esquivar. Resposta
  de tipo diferente do pedido vale 'nenhuma'.
- **Quebra:** por golpe, fraqueza 10 + crítico 10 + perfeito 6 + efeito `quebra` (uma vez por alvo); com fraqueza, tudo ×2. Em 0:
  perde o próximo turno, leva ×1,5, volta cheia.
- **Limite:** dano sofrido (% do HP máx × 0,8), fraqueza +6, crítico +8, aparo +15, esquiva +8, Defender +10.
- **Sanidade 0:** Aflição até o fim (−20 de acerto; alvo único vira sorteio determinístico entre todos os vivos); volta com 25%.
- **Doença:** 0–20; a cada 5: +8% de dano, −5% de HP máx. `acumular` sem `em` cai no usuário.
- **Condições** (`COND`): queimadura 5%/turno e dano ×0,9 · sangramento 4% e recebe ×1,1 · veneno 6% · regen +6% · atordoado/
  congelado/derrubado/sono perdem a vez (sono acorda com dano; fogo descongela) · paralisia 35% de perder a vez · medo dano ×0,85 e
  −10 acerto · cego −25 · marcado +15 acerto e +10 crítico contra · exposto recebe ×1,25 · fraco ×0,75 · atkUp ×1,25 · defUp ×0,75 ·
  foco +15/+10 · evasão −20 · silêncio bloqueia técnicas com custo · provocar força o alvo · furtivo esconde · refletir devolve 30% ·
  molhado: raio e frio ×1,3, fogo ×0,75 · maldição: cura ×0,5 e −2 Sanidade/turno · exausto: Aura ×1,5 e sem Limite.
  Tiques contra elite ×0,5 e chefe ×0,25; controle contra elite ×0,7 e chefe ×0,4 (Quebrado ignora).
  Duração conta no fim do turno do portador; aplicada no próprio turno, não gasta nesse turno.
- **Fuga:** 50 + (velocidade média do grupo − dos inimigos), 10–90; impossível com chefe.
- **XP:** `fim.xp` = soma do `xp` dos inimigos caídos; é o que **cada** herói recebe.

## Convenções de dados (o que o motor entende)
- `Mods`: `atk`, `danoAura`, `cura`, `quebra`, `limiteGanho` e **`def`** em % (def 20 = −20% de dano recebido, teto ±75);
  `agi`, `acerto`, `crit`, `hpMax`, `auraMax`, `sanMax`, `attrs` em pontos.
- `passiva.escopo`: elemento/setor/ramo da técnica em jogo, `forma`, `forma:<id>`, `arma:<cat>`, `ramo:<nome>`, `tipo:<tipo>`, `no:<id>`.
- Efeito sem `em`: em técnica, cai no alvo da técnica — em técnica ofensiva, os efeitos próprios
  (`ganhar`/`escudo`/`purificar`/`acelerar`/bônus/`acumular`) continuam no usuário. Em `forma.fim`, no usuário.
  `perder` sem contexto de alvo inimigo (fim de forma, gatilho próprio) tira do usuário.
  Gatilhos defensivos (`ferido`, `aparoPerfeito`, `esquivaPerfeita`) → quem atacou; ofensivos (`critico`, `fraqueza`,
  `abate`, `quebrar`) → o alvo atingido; próprios (`golpeFatal`, `inicio`, `turno`, `hpBaixo`, `aliadoCai`) → o usuário.
  Em `dominio.pulso` → cada inimigo do dono (efeitos próprios caem nos aliados do dono).
- `purificar` remove todas as condições negativas, inclusive `doenca` (Aflição não é condição).
- `naForma` vale para a forma indicada ou uma evolução dela (descendente por `rel: 'evolucao'`).
- Campo `dominio` em nó de outro tipo = **domínio menor**: mesmo mecanismo de campo; contra um Domínio verdadeiro
  disputa com −30 no dado (vencer encerra o verdadeiro); contra outro campo menor, disputa normal.
- **Votos** (`voto` em nó suporte): `mods` por `voto.turnos` turnos (2 turnos, CT 30, máx. 2 ativos, Atacar/Passar livres) e
  `restricao` viva enquanto durar: semDefender/semCura/semFugir, soElemento/soTipo/semTipo, alvoJurado (primeiro inimigo
  atacado trava a mira até cair), hpAbaixo (mods só sob o % de HP), preco (recurso cobrado no fim de cada turno seu).
- `efeito { t:'golpe' }`: acerto direto, sem rolagem nem timing (contra-ataques do mestre usam isso); `{ t:'uniao' }`: Aura
  paga por cada aliado vivo que puder; o golpe ganha +pct% por aliado que pagou. `rel:'tripla'` = `dupla.parceiro` +
  `dupla.parceiro2`: exige os dois parceiros vivos, em qualquer ordem.
- **Formas em estágio** (`forma.estagio`): na mesma cadeia `rel:'evolucao'`, um estágio maior substitui o atual sem
  rodar `fim`; pular direto para N>1 exige estar no N−1 ou pagar custo ×1,5. Cadeias distintas não se mesclam.
- **Choque** (`choque` em técnica de alvo único): `telegrafar` manda `choque { alvo, opcoes, forcado, certo }`; força IA por
  patente (lacaio .3 … chefe .75, ±.1), humano responde `forca` 0..1 e `choque` com a técnica (`''` = só resiste). Pontuação =
  poder × (0,5+força); vencedor acerta ×(1+min(0,5;margem)), perdedor anulado; `''`/forçado sem opção: dano ×(1−0,5·força);
  sem choque, `forca` do ator rende até +15%.
- `Combatente.def` guarda o id da `DefInimigo`; `falas` da ficha saem como evento `fala` na entrada (elite/chefe), no ápice
  e na queda. `entrou`/`saiu` marcam invocações entrando e saindo.
- `podeAprender` recusa nó com `requerLiberacao` sem Vínculo no setor ou `ficha.liberados` sem o elemento — o mestre libera
  pelo comando `mestre.liberar`.
- `guardar`/`reviver` com alvo `aliados` cobrem todos os aliados (guardar: todos os vivos; reviver: todos os caídos).
- `carga: N`: o uso paga e concentra (N−1 turnos seguintes são gastos sozinhos); no turno seguinte a técnica sai sem custo.
- `eco`: repete no fim da próxima ação do usuário. `turnoExtra`: uma vez por sequência. `invocar`: uma invocação viva por
  invocador, dura 3 turnos do invocador; some se ele cair; id desconhecido é ignorado sem erro; ao entrar emite `fila`
  para o cliente criar o boneco. Ids em `bestiario.ts` (`INVOCACOES`).
- `esperaDe` deriva de `controle`: o ator (se jogador/mestre) faz timing de ataque e os alvos controlados por
  jogador/mestre fazem timing de defesa — inclusive inimigos com `controle: 'mestre'`.
- Ordem dos eventos: `acao`, custos, por golpe (`rolagem`, `dano`/`errou`, `quebraDano`…), efeitos, contra-ataque, eco, tiques/selos/
  durações/forma/Domínio, `fila`, `turno` (ou `fim`). Turno perdido aparece como `turno` + `acao` tipo `passar` com o motivo no nome.
- `tique.v` negativo = cura. `cond` de Doença leva o total acumulado em `turnos`.

## Balanceamento (300 lutas por linha, grafo atual)
`AJUSTE_PATENTE` (× os valores-base de bestiario.ts + bestiario-yokai.ts): lacaio HP ×0,6 · comum HP ×0,5 e poder ×2,9 ·
elite HP ×0,6 e poder ×1,6 · chefe HP ×0,35 e poder ×1,3. Perfil "bom": ataque 15% perfeito / 45% bom; defesa 8% perfeito / 40% bom.
Alvos R2: comum ~55% sem QTE (tudo falha) e ~85% "bom"; chefe ~50% "bom". Encontros com várias elites ficam de propósito
mais duros (parede de patente).

| tipo / timing | vitória | turnos dos heróis | rodadas |
|---|---|---|---|
| comum / nenhum | 55% | 18,3 | 10,3 |
| comum / bom | 83% | 18,7 | 9,8 |
| comum / perfeito | 100% | 12,4 | 5,7 |
| elite / nenhum | 6% | 25,4 | 15,6 |
| elite / bom | 34% | 33,0 | 18,8 |
| elite / perfeito | 100% | 28,5 | 12,9 |
| chefe / nenhum | 5% | 31,0 | 17,1 |
| chefe / bom | 55% | 32,8 | 17,3 |
| chefe / perfeito | 100% | 20,8 | 9,5 |

"Turnos por batalha" foi lido como **rodadas** (8 a 16). Timing perfeito encurta a luta em ~40% (comum).
