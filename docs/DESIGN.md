# virtualJRPG v2: design do protótipo

Reescrita do zero. O código antigo (até o commit `b72674e`) é só referência de conceitos: `git show b72674e:<arquivo>`.
Idioma: português em nomes de domínio, comentários e textos. Decisões abaixo foram tomadas pelo usuário em questionário.

## Decisões do usuário
- **Formato:** mesa online com mestre. Jogadores controlam seus personagens; o mestre dirige.
- **Mundo:** exploração 3D com câmera **diorama HD-2D** (lateral inclinada, profundidade de campo). Teclado + mouse.
  Zonas feitas à mão + gerador procedural (+ editor do mestre no futuro). Inimigos visíveis no mapa; o mestre também força encontros.
- **Combate:** CTB (fila por velocidade) + **comandos de ação** (timing no ataque e na defesa). Referência de apresentação:
  **Clair Obscur: Expedition 33** (câmera próxima e cinematográfica, aparo/esquiva em tempo real).
  Seleção de comandos: **leque de tinta** ancorado ao personagem. Animações: câmera por técnica, cut-in anime, cutscene de ápice
  pulável, VFX por elemento.
- **Regras:** redesenhadas. **d100 visível**. Recursos: HP, Aura, Sanidade, Limite; inimigos têm barra de **Quebra**.
  IA controla os inimigos; o mestre pode assumir qualquer um.
- **Grafo:** **mandala única**, ~450 nós, 12 setores (9 Vínculos + Marcial + Aura + Oculto). Reconstruído a partir das técnicas
  atuais dos personagens (`docs/conceitos/kit-atual.json`). Progressões: evolução em cadeia, derivadas, infusões, fusões e duplas.
  **Vínculo alheio é trancado**: só técnicas em dupla ligam personagens de Vínculos diferentes.
- **Arte:** cel shading anime. **Texto:** shounen sombrio (Jujutsu Kaisen / Hunter x Hunter).
- **Personagens em 3D:** três estilos demonstrados e trocáveis ao vivo (tecla V) + vitrine lado a lado:
  billboard HD-2D (PNGs atuais), 3D procedural cel-shaded, VRM/glTF.
- **Entrega:** direto na `main`. `data/` (campanha antiga), `public/audio`, `public/characters`, `public/personagens` e
  `public/enemies` ficam intocados.

## Arquitetura
Vite + TypeScript + three.js no cliente; Node (tsx) + ws no servidor; vitest nos testes. Um único `package.json`.

| Pasta | Dono | Conteúdo |
|---|---|---|
| `shared/tipos.ts`, `shared/protocolo.ts`, `cliente/nucleo/contratos.ts` | líder | contratos. Ninguém mais edita. |
| `regras/` | agente lógica | motor de combate puro (`motor: MotorRegras`), bestiário, testes |
| `grafo/` | agentes narrativa | `setores/<setor>.ts` (dados), `montar.ts` (índice, validação, layout da mandala), testes |
| `shared/zonas/` | agente mundo | zonas à mão e gerador (usado por cliente e servidor) |
| `servidor/` | agente rede | sessão, contas simples, mundo vivo, orquestração da batalha, persistência em `data/v2/` |
| `cliente/nucleo/` | integrador | bootstrap, laço, entrada, rede, som, materiais cel compartilhados (`cel.ts`) |
| `cliente/personagens/` | agente 3D anime | os três rigs atrás de `criarRig` + vitrine |
| `cliente/mundo/` | agente mundo | cena de exploração |
| `cliente/batalha/` | agente animação | cena de batalha, câmera, coreografia, VFX, cut-in, cutscene, timing |
| `cliente/ui/` | agente UI | HUD, leque de tinta, dado, mandala, painel do mestre (DOM + CSS) |
| `demos/*.html` | cada agente | página offline de cada módulo, com dados de exemplo |

Regras de convivência (vários agentes escrevem ao mesmo tempo):
- Edite **só** as pastas que são suas. Não rode `git add/commit/checkout/stash`. Não instale dependências: se faltar uma, reporte.
- `npx tsc --noEmit` mostra erros de outros módulos em construção: corrija só os seus (`npx tsc --noEmit 2>&1 | grep <sua-pasta>`).
- Cada módulo de cliente entrega uma demo em `demos/` que roda sozinha com `npm run dev` (Vite), sem servidor.
- Imports entre módulos só pelos pontos de entrada (`index.ts`) e pelos contratos.

## Regras de combate (redesenho)
Números são ponto de partida; o agente de lógica ajusta com simulação e documenta em `regras/README.md`.

- **Atributos** 0–100 (fichas atuais ficam entre 40 e 65): FOR, CON, DES, AGI, INT, SAB, CAR, SOR.
- **Derivados:** HP máx = 30 + CON×1,5; Aura máx = 10 + (INT+SAB)/4; Sanidade máx = 10 + (SAB+CAR)/4; Limite 0–100.
- **Fila CTB:** cada ação soma `ct × 100 / velocidade` à espera do ator (velocidade = AGI + mods); age quem tem menor espera.
  `empurrar`/`acelerar` mexem na espera. A fila prevista é sempre visível.
- **d100 visível, rolar baixo:** chance = 70 + (atributo da técnica − AGI do alvo)/2 + mods, entre 5 e 95.
  d100 ≤ chance acerta; d100 ≤ chance/10 (+SOR/10) é crítico (×1,5); 96–100 é desastre (erra e perde 20 de espera).
- **Dano:** (poder + arma no ataque básico) × (0,5 + atributo/100) × multiplicadores − defesa (CON/10 + mods), mínimo 1.
  Multi-golpe divide o poder entre os golpes e rola cada um.
- **Fraqueza** ×1,5 e tira Quebra em dobro; **resistência** ×0,5.
- **Timing de ataque** (ator jogador): perfeito ×1,25 e +Quebra; bom ×1,1; falha ×1. IA usa sempre ×1.
- **Defesa em tempo real** (alvo jogador), por golpe:
  aparar perfeito = dano 0, +15 Limite, e se TODOS os golpes da ação forem aparados com perfeição, **contra-ataque** grátis;
  aparar bom = −50%; esquivar perfeito = dano 0 e +10% de adiantamento; esquivar bom = −30%; falha/nenhuma = dano cheio.
  Aparo tem janela curta; esquiva, janela larga. `certeiro` não pode ser esquivado. Ataques mentais não podem ser aparados.
- **Quebra** (inimigos): fraquezas, críticos, timing perfeito e efeitos `quebra` gastam a barra. Em 0: **Quebrado** por 1 turno
  (perde a vez, leva +50%), depois a barra volta cheia.
- **Limite:** enche ao sofrer dano, aparar/esquivar com perfeição, acertar fraquezas e críticos. Cheio, libera técnicas `limite`
  (ápice com cutscene), que o consomem inteiro.
- **Sanidade:** paga rituais (Oculto) e sofre ataques `mental`. Em 0: **Aflição** (ataca aleatório, −acerto) até o fim da luta; volta com 25%.
- **Formas:** uma por vez; `dreno` por turno; ao acabar aplica `fim`. **Domínio:** um por campo; novo Domínio disputa (INT+SAB+Aura) com o atual.
- **Doença (Hiruko):** acumulável 0–20 no usuário; cada 5 pontos = 1 estágio: +8% de dano e −5% de HP máx por estágio.
- **Comandos básicos de todos:** Atacar (arma), Defender (+def e +Limite até o próximo turno), Passar, Fugir.
- **XP dos nós por grau:** 1 → 10–15, 2 → 20–30, 3 → 35–50, 4 → 60–80, 5 → 100–130, 6 → 160–220.
  Poder por grau (golpe único, um alvo): 8–12, 13–18, 19–26, 27–36, 38–50, 55+. Área: −30%. Custos de Aura: 3–5, 5–8, 8–12, 12–16, 16–22.

## Grafo de habilidades
- Cada setor exporta `export const <SETOR>: NoGrafo[]` em `grafo/setores/<setor>.ts`. Ids `setor-slug`.
- Toda técnica de `docs/conceitos/kit-atual.json` existe no grafo com **o mesmo nome**, `atual: true` e grau 1–3 (são o começo
  da progressão, não o topo). O resto do setor nasce delas: cada técnica atual é raiz ou elo de uma **cadeia** com pelo menos
  uma evolução e uma derivada; as mais marcantes puxam cadeias de 4 a 6 elos até um ápice ou domínio.
- Vínculo sem técnica atual (Kagutsuchi, Susanoo, Atlas, Amaterasu, Shukketsu; Tsukuyomi próprio) nasce de 3 ou 4 raízes novas.
- Por setor de Vínculo: ~36–40 nós em 4 a 5 ramos; proporção alvo: 40% ataques, 15% suporte/cura, 12% formas, 20% passivas/maestrias,
  o resto mental/domínio. Um **Domínio** (grau 6, `despertar`) e um **ápice de Limite** por Vínculo.
- **Infusões** (rel `infusao`): técnica + sistema aberto (aura, oculto, frio, fis). Ex.: Canhão de Aura + frio = Canhão de Aura Gélido.
  Infusão com elemento de OUTRO Vínculo não existe sozinha: vira **dupla**.
- **Duplas** (rel `dupla`): nó no setor A com `dupla.parceiro` = id de um nó do setor B, e o espelho em B apontando para A.
  Cada Vínculo tem 2 a 3 duplas com vizinhos temáticos. Indra×Fuhaku×Hiruko (os três da campanha) têm duplas entre si.
- **Fusões** (rel `fusao`): `requer` com nós de dois ramos do mesmo setor, ou de um Vínculo + Marcial/Aura/Oculto.
- Casos especiais do kit atual: "Mundo do Tsukuyomi" e "Passo do Cão-de-Caça" (elemento tsukuyomi, concedidos pelo contrato de
  Azazel) moram no setor **Oculto**, ramo "Contrato de Azazel". "Cólera", "Kai", "Clareza", "Inconsciência", "Intuição", "Carregar",
  "Golpe Pesado", "Alvo na Mira", "Fio Afiado", "Soco da Dualidade", "Lâmina da Irmandade" moram no **Marcial**.
  Técnicas de elemento aura moram na **Aura** (Nen: Ten, Zetsu, Ren, e depois Gyo, En, Ko, Ken, Ryu; categorias Intensificação,
  Emissão, Transformação, Manipulação, Conjuração). "Aperfeiçoamento de Corte de Fuhaku" é uma `maestria` em Fuhaku.
- Temas: Kagutsuchi fogo/selos que detonam · Susanoo mar e tempestade/invocações · Atlas terra/provocar e proteger ·
  Indra raio/velocidade, reações e selos · Fuhaku vento/multi-golpe, empurrões na fila, cortes · Amaterasu luz/cura, reviver, purificar ·
  Tsukuyomi lua e sombra/ilusões, medo, Sanidade · Shukketsu sangue/votos, custo em HP, roubo de vida · Hiruko mutação/Doença, evolução forçada, corpo.

## Fluxo de uma ação em rede
1. Ator (jogador, mestre ou IA no servidor) envia `comando`. Servidor valida com `motor.telegrafar` e transmite `telegrafo` (com `prazoMs`).
2. Todos os clientes encenam (`CenaBatalha.encenar`). Quem controla o ator mede o timing de ataque; quem controla um alvo mede a defesa.
   Cada um envia `timing`.
3. Quando todos os esperados responderam ou o prazo venceu, o servidor chama `motor.resolver` e transmite `eventos` + estado novo.
4. Clientes mostram o resultado (`CenaBatalha.resultado`): dado, números, quebra, quedas.
