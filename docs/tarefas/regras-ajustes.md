# Ajustes do motor depois do grafo (decisões do líder)

Os escritores do grafo (488 nós, 0 erros no validador) usaram estas convenções. O motor em `regras/` deve segui-las, com teste para cada uma.

1. **Unidades de `Mods`:** `atk`, `danoAura`, `cura`, `quebra`, `limiteGanho` = pontos percentuais (atk 25 = +25% de dano; negativos reduzem;
   `cura` negativa reduz a cura recebida). `acerto` e `crit` = pontos somados à chance do d100. `def` = percentual de redução do dano recebido (teto ±75, como o motor já faz); `agi` = pontos fixos (
   soma à velocidade e à AGI usada na defesa). `hpMax`/`auraMax`/`sanMax` = pontos fixos. `attrs` = pontos no atributo.
2. **`dominio` em nó que não é `tipo: 'dominio'`** (Dente-de-leão, Mundo do Tsukuyomi e evoluções): é um domínio MENOR. Usa o mesmo
   mecanismo de campo, mas perde automaticamente a disputa para um Domínio verdadeiro e é substituído por qualquer campo novo.
3. **Alvo de efeitos sem `em`:** em técnica = alvo da técnica. Em `forma.fim` = o usuário. Em `passiva.gatilho`: gatilhos defensivos
   (`ferido`, `aparoPerfeito`, `esquivaPerfeita`) = quem atacou; `golpeFatal`, `inicio`, `turno`, `hpBaixo`, `aliadoCai` = o usuário;
   gatilhos ofensivos (`critico`, `fraqueza`, `abate`, `quebrar`) = o alvo atingido. Em `dominio.pulso` = cada inimigo do dono.
   `perder` sem contexto de alvo inimigo (fim de forma, gatilho próprio) tira do usuário.
4. **`purificar`** remove todas as condições negativas, inclusive `doenca` (é assim que Hiruko gasta a própria Doença).
5. **`passiva.amplia`:** `poder`, `golpes` e `aura` SOMAM ao nó ampliado (`aura` negativa = desconto, mínimo 0); `efeitos` são acrescentados.
6. **`guardar`** com alvo `aliados` cobre todos os aliados; **`reviver`** com alvo `aliados` ergue todos os caídos.
7. **Gatilho `golpeFatal`:** uma vez por batalha o usuário sobrevive com 1 HP e então os efeitos do gatilho se aplicam.
8. **`naForma`:** vale se a forma ativa é o nó indicado OU uma evolução dele (descendente por `rel: 'evolucao'`).
9. **Multi-golpe:** `poder` é o total, dividido igualmente pelos golpes.
10. **`invocar`:** cria um combatente aliado controlado por IA por 3 turnos do invocador, a partir de uma tabela de invocações no bestiário
    (`kappa-de-poca`, `serpente-do-mar`, `umibozu`, `tripulacao-afogada`, `ryujin`, `cao-de-caca-de-azazel`; lacaios/comuns simples com 1 ou 2
    técnicas). Uma invocação por invocador. Id desconhecido: o efeito é ignorado sem erro. Como o contrato não tem evento de invocação,
    emita `{ t: 'inicio', estado }` NÃO; em vez disso inclua o novo combatente no estado e emita `fila` (o cliente cria o boneco ao ver
    um id novo no estado).
11. **`esperaDe` e controle:** sempre derivados de `Combatente.controle` no momento do telegrafo (o servidor troca `controle` para
    'mestre' quando o mestre assume um inimigo). Inimigo com controle 'mestre' também faz timing de ataque.
12. **`fim.xp`** é o XP POR herói.
13. Técnicas atuais abaixo da faixa de poder do grau são intencionais (mantêm os números do kit).

Depois de aplicar: rode a simulação com as fichas reais (`fichasExemplo(grafo)` agora vem com os nós do kit) e reajuste `numeros.ts`
para os alvos da skill regras-combate. Acrescente um teste que percorre TODOS os nós do grafo: cada nó ativo é telegrafado e resolvido
num estado de teste sem lançar erro, e cada passiva é aplicada sem erro.
