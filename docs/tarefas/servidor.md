# Tarefa: servidor da mesa (perfil logica-jrpg)

Repo: E:\Documentos\GitHub\virtualJRPG (Windows, Git Bash, Node 24, tsx, ws 8). Leia AGENTS.md, .devin/agents/logica-jrpg.md (seu
papel), docs/DESIGN.md (inclusive "Fluxo de uma ação em rede"), shared/protocolo.ts (é a sua especificação de mensagens),
shared/tipos.ts (MotorRegras, EstadoBatalha, Telegrafo, RespostaTiming, ZonaDef, InimigoMundo, Ficha), shared/exemplos.ts,
shared/zonas/index.ts, servidor/index.ts (placeholder). Dica: comando de shell com mais de ~8 mil caracteres é truncado; grave
arquivos com a ferramenta de escrita.

Você FAZ mudanças. Sua pasta: `servidor/` (e `iniciar.bat`/`iniciar.sh` na raiz). Substitua o placeholder. `npm start` =
`tsx servidor/index.ts`.

1. **HTTP**: serve `dist/` (build do Vite) e `public/`; porta `PORT` ou PORTA_PADRAO; `GET /saude` → ok. Sem dependências novas
   (http nativo + ws).
2. **Sessão** (uma mesa por processo), persistida em `data/v2/sessao.json` com gravação atômica e debounce (nunca toque em outros
   arquivos de `data/`): fichas, zona atual, inimigos derrotados, posições. Mesa nova nasce com `fichasExemplo(grafo)` (donos:
   shinkai → 'kurashi', mikhail → 'flex', thomas → 'kizuya') na zona 'vila'.
3. **Entrada**: `entrar {login, chaveMestre?, ficha?}`. Mestre: `chaveMestre` igual ao conteúdo de `data/gm-key.txt` (ou env `GM_KEY`;
   se nenhum existir, sorteie, grave em `data/v2/chave-mestre.txt` e mostre no console). Jogador: assume a ficha cujo `dono` é o
   login, ou a `ficha` pedida se estiver livre (e vira dono). Responde `bemVindo` com a Sessao; os demais recebem `sessao`.
4. **Mundo vivo**: `mover` atualiza a posição da ficha do jogador (valide com `andavel` de shared/zonas se existir; limite de
   velocidade); laço de 10 Hz move inimigos pelas patrulhas, persegue jogador dentro do cone de visão e transmite `pos` (só quando
   há mudança). `interagir`: placa/NPC → `dialogo`; portal → troca a zona de TODOS (`sessao` novo; `zonaPorId` resolve
   'gerar:masmorra:<semente>'). `encontro {inimigo, vantagem}`: valida a proximidade e inicia a batalha com o `grupo` do inimigo.
5. **Batalha** (`servidor/batalha.ts`), com o motor INJETADO (parâmetro do tipo MotorRegras; padrão `motor` de ../regras, que outro
   agente está implementando agora): `criarBatalha` → transmite `batalha` com estado, fila e eventos de abertura. Laço da vez:
   - ator de jogador: espera `comando` do dono (ou do mestre); ator IA: `decidirIA` após ~700 ms; ator assumido pelo mestre
     (`mestre.assumir`): espera `comando` do mestre. Tempo limite de 90 s para humano → 'defender'.
   - comando → `telegrafar` (erro → `erro` só para quem enviou) → transmite `telegrafo` com `seq` crescente e
     `prazoMs = 5000 + 1500 × golpes` (+ 6000 se `anim.cutscene`, + 1500 se `anim.cutin`).
   - coleta `timing` dos combatentes em `esperaDe` (só de quem controla aquele combatente; o mestre responde pelos que assumiu);
     quando todos responderam ou o prazo venceu → `resolver` → transmite `eventos` (com estado e fila). Se `esperaDe` estiver vazio
     (IA contra IA), espere mesmo assim uma duração de encenação estimada (`2000 + 600 × golpes` ms) antes de resolver, para os
     clientes assistirem.
   - fim: aplica XP às fichas, HP/Aura/Sanidade finais (caídos voltam com 1 HP), marca os inimigos do mapa como derrotados,
     transmite `batalha` com estado null e `fichas`.
   `mestre.batalha {inimigos}` força um encontro; `mestre.encerrar` termina sem XP.
6. **Grafo**: `aprender {ficha, no}`: só o dono ou o mestre; usa `motor.podeAprender` com o grupo; desconta XP; transmite `fichas`.
   `mestre.xp`, `mestre.despertar`, `mestre.zona`.
7. **Robustez**: mensagens inválidas viram `erro` sem derrubar o servidor; reconexão do mesmo login reassume a ficha e recebe o
   estado atual (inclusive batalha em curso e telegrafo pendente); limite de tamanho de mensagem; log curto no console.
8. **Testes** vitest em `servidor/*.test.ts`: sobem o servidor numa porta livre no mesmo processo com um motor de mentira injetado
   (determinístico, mínimo) e clientes `ws`: entrada de jogador e mestre, chave errada recusada, movimento transmitido, portal troca
   a zona, encontro → telegrafo → timing → eventos, prazo vencido resolve sozinho, mestre assume inimigo, reconexão no meio da
   batalha, aprender nó, persistência grava e recarrega. Use um diretório temporário de dados nos testes (env `VJ_DADOS`).
9. `iniciar.bat` / `iniciar.sh`: instala dependências se faltarem, `npm run build`, sobe o servidor e mostra o endereço local, o da
   rede e onde está a chave do mestre.

Verificação: `npx vitest run servidor` passa; `npx tsc --noEmit 2>&1 | grep -E "^servidor/"` limpo; `npm start` sobe e `/saude`
responde. Não edite fora de `servidor/` e dos dois scripts de início. Não use git. Não instale dependências.
Relate: arquivos, resultado dos testes, o que faltou nos contratos para o integrador do cliente.
