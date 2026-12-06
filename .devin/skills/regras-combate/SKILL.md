---
name: regras-combate
description: Regras de combate do virtualJRPG v2 (d100, CTB, timing, Quebra, Limite, Sanidade) e como alterá-las com segurança
---
# Regras de combate

Fonte: seção "Regras de combate (redesenho)" de `docs/DESIGN.md` e a interface `MotorRegras` em `shared/tipos.ts`.
Implementação em `regras/`; números em um só lugar (`regras/numeros.ts`), nunca espalhados.

- O motor é puro: recebe estado + comando + respostas de timing + Rng e devolve eventos, alterando só o estado recebido.
- A ordem dos `EventoBatalha` é a ordem em que a tela mostra: acao, depois por golpe (rolagem, dano ou errou, cond/quebra), efeitos
  de fim de ação, tiques e fim de turno, queda/fim, fila, turno do próximo.
- Mudou regra ou número: rode `npx vitest run regras` e a simulação (`npx tsx regras/sim.ts`). Alvos: o grupo dos 3 personagens atuais
  vence ~85% contra encontro comum com timing "bom" médio e ~55% sem timing nenhum; chefe ~50% com timing bom. Turnos por batalha: 8 a 16.
- Timing nunca decide sozinho: sem apertar nada o jogo continua jogável; com tudo perfeito a luta fica ~35% mais curta.
