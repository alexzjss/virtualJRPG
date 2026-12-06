# Tarefa: motor de regras (perfil logica-jrpg)

Repo: E:\Documentos\GitHub\virtualJRPG (Windows, Git Bash, Node 24). Leia AGENTS.md, .devin/agents/logica-jrpg.md (seu papel), docs/DESIGN.md
(a seção "Regras de combate (redesenho)" é a sua especificação), shared/tipos.ts (interface MotorRegras e todos os tipos de batalha),
.devin/skills/regras-combate/SKILL.md. Dica: um comando de shell com mais de ~8 mil caracteres é truncado; grave arquivos grandes
com a ferramenta de escrita.

Você FAZ mudanças. Implemente o motor de combate em `regras/` (sua única pasta). Substitua o stub de `regras/index.ts` mantendo
`export const motor: MotorRegras`.

## Entregas
1. `regras/numeros.ts` (todas as constantes de balanceamento), `regras/motor.ts` (ou vários arquivos), `regras/index.ts`.
   Implemente tudo da especificação: derivados, fila CTB, d100 visível rolar-baixo com crítico e desastre, dano, fraqueza/resistência,
   timing de ataque, defesa por golpe (aparar/esquivar, contra-ataque em aparo perfeito total), Quebra, Limite, Sanidade/Aflição,
   formas (dreno, fim), domínio (disputa), selos e detonar, Doença acumulável, condições com tiques e duração, TODOS os tipos de
   `Efeito` e `Gatilho` de shared/tipos.ts, passivas (mods, escopo, gatilho, amplia), `naForma`, `carga`, `limite`, comandos básicos
   (atacar, defender, passar, fugir), fim de batalha com XP.
   - `motor.tecnica(id)` procura primeiro no grafo (`import { grafo } from '../grafo'`, que outros agentes estão preenchendo agora)
     e depois nas técnicas próprias do bestiário.
   - `motor.opcoes` lista Atacar/Defender/Passar/Fugir + cada nó ativo conhecido (não passivas), com `usavel`/`motivo`/`alvosValidos`.
   - `motor.telegrafar` não altera estado; `golpes` na ordem; `esperaDe` = ator se controle jogador/mestre + alvos com controle
     jogador/mestre quando o ator é do lado oposto. `anim` vem do nó (padrão por tipo se faltar; ataque básico usa a categoria da arma:
     corte→'corte', impacto/desarmado→'soco', perfuracao→'investida', distancia→'tiro').
   - `motor.resolver` emite os eventos na ordem descrita na skill regras-combate, avança a fila e emite 'fila' e 'turno' do próximo
     (ou 'fim').
   - `motor.podeAprender`: XP livre suficiente, pais (`requer` todos, `requerUm` um), setor acessível (marcial/aura/oculto abertos;
     Vínculo só se `ficha.vinculos` inclui), `attrReq`, `despertar`, e para rel 'dupla' alguém do grupo com `dupla.parceiro` aprendido
     ou com o Vínculo do setor do parceiro. Raiz sem pais é aprendível.
   - `motor.decidirIA`: escolhe técnica utilizável com peso por dano esperado, foca alvo de menor HP com alguma aleatoriedade,
     cura aliado abaixo de 35%, usa buff se não tem.
2. `regras/bestiario.ts`: exatamente estes ids (o agente do mundo os usa): `onryo` (espectro, lacaio, tsukuyomi), `larva-de-hiruko`
   (besta, lacaio, hiruko), `carnical` (besta, comum, fis), `acolito` (humanoide, comum, oculto), `golem-de-selo` (colosso, comum,
   atlas), `oni-menor` (colosso, elite, kagutsuchi), `kitsune-sombria` (besta, elite, tsukuyomi), `satan-renascido` (colosso, chefe,
   oculto; visual.sprites frente '/enemies/satan-renascido-frente.png', costas '/enemies/satan-renascido-costas.png').
   Cada um com fraquezas/resistências coerentes, 2 a 4 técnicas próprias (NoGrafo com ids `inimigo-<slug>`, com `anim`), visual
   (cor, forma, escala). Tom dos nomes: shounen sombrio.
3. Testes vitest em `regras/*.test.ts` cobrindo cada mecânica (Rng determinístico injetado; utilitário de Rng semeado em
   `regras/rng.ts`). Os testes usam técnicas definidas no teste/bestiário: não dependa de ids do grafo.
4. `regras/sim.ts` (`npx tsx regras/sim.ts`): simula centenas de batalhas dos 3 heróis de `fichasExemplo(grafo)` (shared/exemplos.ts;
   se `nos` vier vazio, dê a eles um kit de teste) contra encontros do bestiário, com perfis de timing (nenhum, bom médio, perfeito),
   e imprime taxa de vitória e turnos. Ajuste `numeros.ts` para os alvos da skill regras-combate.
5. `regras/README.md`: fórmulas finais e números, curto.

## Verificação obrigatória
`npx vitest run regras` passa; `npx tsc --noEmit 2>&1 | grep -E "^regras/"` sem erros; saída da simulação no relatório.
Não edite nada fora de `regras/`. Não use git. Relate: arquivos, resultado dos testes, tabela da simulação, campos que faltaram
nos contratos.
