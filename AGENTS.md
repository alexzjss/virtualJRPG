# virtualJRPG — instruções para agentes

RPG de mesa online (mestre + jogadores) em 3D estilo anime. TypeScript estrito, Three.js, Vite, ws. Código, comentários e textos em
português do Brasil.

## Regra-base de arte (vale para tudo que aparece na tela)
**O jogo tem que parecer um anime shounen de TV: Demon Slayer, Naruto Shippuden, Bleach.** Uma captura parada deve poder passar por
um quadro de episódio: linha de tinta, cor chapada em 2 tons com sombra fria, efeitos desenhados (não partículas realistas),
câmera e cortes de anime, fundo pintado, kanji em cena. Tom: dark shounen trágico e solene. Antes de qualquer trabalho visual leia
as skills `arte-anime` (obrigatória) e `atmosfera-dark-shounen`, e a específica da área:

| área | skill (`.devin/skills/<nome>/SKILL.md`) |
|---|---|
| arte geral (obrigatória) | `arte-anime` |
| tom, paleta, texto, yokai | `atmosfera-dark-shounen` |
| materiais e 3D | `cel-anime-3d` |
| animação e VFX de combate | `animacao-kimetsu`, `coreografia-combate` |
| interface | `ui-clair-obscur` |
| quick time events | `qte-storm` |
| som e música | `audio-jogo` |
| técnicas do grafo | `grafo-habilidades` |
| regras de combate | `regras-combate` |
| billboards por IA, sprites e criador de inimigos/chefes | `billboard-ia` |

## Mapa
- `shared/tipos.ts`, `shared/protocolo.ts`, `cliente/nucleo/contratos.ts`: **contratos**. Só o líder altera; se faltar campo, relate.
- `grafo/` técnicas (mandala) · `regras/` motor puro e determinístico · `servidor/` mesa HTTP+WebSocket ·
  `cliente/{mundo,batalha,personagens,ui,nucleo}` · `demos/` páginas de teste por módulo · `docs/DESIGN.md` · `docs/tarefas/` briefs.

## Comandos
- `iniciar.bat` / `iniciar.sh`: instala, gera o build, sobe a mesa e abre o navegador (porta 3000; se ocupada, tenta as seguintes).
- `npm run dev` (Vite, demos em `/demos/`), `npm start` (servidor), `npx tsc --noEmit`, `npx vitest run`, `npx vite build`.
- Simulação de balanceamento: `npx tsx regras/sim.ts 300`. Relatório do grafo: `npx tsx grafo/relatorio.ts`.
- Jogar sem servidor: `/?offline=1`.
- Sprites por IA: `npx tsx ferramentas/sprites/gerar.ts --todos` (precisa de `OPENAI_API_KEY` ou `GEMINI_API_KEY`; `--provedor falso` testa sem custo). Inimigo/chefe por arquivo: `npx tsx ferramentas/inimigos/criar.ts <arquivo.json>`.

## Convenções
- Toda mecânica nova ganha teste; mecânica de combate ganha também simulação.
- Vários agentes trabalham ao mesmo tempo: edite só as pastas da sua tarefa; não use git add/commit/checkout/stash; não instale dependências sem pedir.
- Verificação visual: captura de tela em 1600×900 (Edge headless por CDP) salva em `docs/capturas/`, console sem erros.
- `public/characters/*.png` são arte do usuário fora do git: não apagar.
- `data/` é a campanha real: testes de servidor e e2e rodam SEMPRE com `VJ_DADOS` apontando para um diretório temporário (ex.: `data-dev/e2e-dados`), nunca contra `data/`.
