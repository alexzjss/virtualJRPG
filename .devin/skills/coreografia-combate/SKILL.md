---
name: coreografia-combate
description: Como encenar ações de batalha no virtualJRPG (fases, câmera por técnica, cut-in, cutscene, janelas de timing, hitstop)
---
# Coreografia de combate

Entrada: `Telegrafo` (antes de resolver) e `EventoBatalha[]` (depois). Contratos em `cliente/nucleo/contratos.ts` (`CenaBatalha`).

## Fases de uma ação (alvo: 2 a 4 s; ápice até 8 s, pulável)
1. **Anúncio** (0,3 s): faixa com o nome (ui.faixa), câmera corta para o ator. `anim.cutin`: retrato + kanji + linhas de velocidade (0,6 s).
   `anim.cutscene`: sequência própria de 3 a 5 planos, pulável com confirmar.
2. **Preparo**: pose de antecipação; a câmera segue a `anim.camera` (ombro, lateral, órbita, aproximação, aérea, corte-seco, travelling).
3. **Golpes**: um por item de `tel.golpes`, com ritmo irregular (não metrônomo). Cada golpe tem um instante de impacto T.
   - Ator local: anel de timing de ATAQUE fechando em T (confirmar). perfeito ≤ 70 ms, bom ≤ 160 ms.
   - Alvo local: anel de DEFESA. Aparar (F): perfeito ≤ 80 ms, bom ≤ 170 ms. Esquivar (Espaço): perfeito ≤ 130 ms, bom ≤ 260 ms.
     Inimigos telegrafam com brilho e som ~0,5 s antes de T. Feedback imediato: "PERFEITO", faísca de aparo, rastro de esquiva.
   - No impacto: hitstop (60 a 120 ms), tremor de câmera, flash chapado na cor do elemento, VFX da família.
4. **Espera do resultado**: segure a pose final (câmera lenta leve) até `resultado()` chegar. Não trave: máx. 1,5 s.
5. **Resultado**: dado d100 (ui.dado) só no primeiro golpe ou em crítico/desastre; números por golpe em cascata (ui.numero);
   reações (atingido, queda, quebra com estilhaço); câmera volta ao plano geral.

## Câmera
Sempre em movimento lento (deriva). Cortes secos nos impactos, nunca fade. Estilo Expedition 33: perto, baixa, levemente inclinada
no ataque; por cima do ombro do defensor no turno inimigo. Nunca atravesse personagens nem o chão.

## VFX por elemento
Forma-assinatura, cor da skill cel-anime-3d: raio em zigue-zague com ramificação; vento em fitas e lâminas finas; fogo em gotas que sobem;
água em arcos e respingos; terra em lascas e pilares; luz em raios retos e anéis; lua/sombra em crescentes e véu; sangue em fios e espinhos;
mutação em bolhas e tentáculos; aura em chama fluida envolvendo o corpo; oculto em círculos de giz e glifos; frio em cristais.

## Regras
- Toda Promise resolve mesmo se a aba perder foco (use tempo do laço da cena, com teto).
- Quem não participa só assiste: nada de anel de timing para quem não controla ator nem alvo.
- Tudo que criar em cena sai em `descartar()`.
