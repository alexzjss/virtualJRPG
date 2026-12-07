---
name: billboard-ia
description: Como uma IA cria, gera e ajusta os billboards (sprites HD-2D) de personagens e inimigos do virtualJRPG - manifesto, proporções, prompts de estilo anime, CLI por provedor, correção de quadros e o criador de inimigos/chefes ponta a ponta
---
# Billboards por IA

Leia antes `arte-anime` (obrigatória), `atmosfera-dark-shounen` e `cel-anime-3d`. Referência oficial de estilo e proporção:
`public/characters/thomas-frente.png` (anime limpo, corpo inteiro, ~6,5–7 cabeças, cel shading). Alvo: o mesmo rosto e a mesma
proporção dos PNGs do usuário, com **linha de tinta mais grossa na silhueta** e **sombra de corte duro e fria** (ufotable/Kimetsu).

## Onde fica cada coisa
| peça | arquivo |
|---|---|
| contrato do manifesto | `shared/tipos.ts` (`ManifestoSprite`, `QUADROS_POSE`, `PedidoSprite`) · validação `shared/sprites.ts` (`validarManifesto`) |
| prompt-base de estilo (parte crítica) | `ferramentas/sprites/estilo.ts` |
| pipeline (ficha → quadros → pós-processo → manifesto) | `ferramentas/sprites/pipeline.ts` |
| provedores | `ferramentas/sprites/adaptadores/{openai,gemini,comfyui,falso}.ts` |
| CLI de sprites · catálogo dos 4 do repositório | `ferramentas/sprites/gerar.ts` · `ferramentas/sprites/personagens.json` |
| folha de contato para aprovação | `ferramentas/sprites/folha.ts` |
| inimigo/chefe: formato, limites por patente, validador | `shared/bestiario.ts` (o MESMO no CLI, no servidor e no editor) |
| CLI do inimigo · exemplo | `ferramentas/inimigos/criar.ts` · `ferramentas/inimigos/onryo-do-poco.json` |
| servidor | `servidor/bestiario.ts`, `servidor/sprites.ts`, `servidor/arquivos.ts` (upload e `/dados`) |
| editor no jogo | `cliente/ui/criador.ts` + `criador.css` (aba Bestiário do painel do mestre) |

## Especificação do quadro (não mude sem atualizar esta skill)
- Quadro quadrado de **768 px** (`QUADRO.lado`; `--lado` muda). Fundo transparente. Pés em **y = 741** (96,5% do lado), centro
  dos pés em **x = 384**. Altura de pé, do topo da cabeça à sola: **614 px** (80% do lado) = `alturaPx`. Margem mínima 6 px.
- `pe` = pivô no chão entre os pés; `alturaPx` dá a escala (metros/px = `altura / alturaPx`); `mao` (ponta mais avançada na
  faixa dos braços, para onde olha) e `peito` (70% da altura) ancoram efeitos. Com atlas (`--atlas`), `rect` recorta o quadro
  e `pe/mao/peito` ficam relativos ao recorte.
- Contorno de tinta extra de **2 px** por fora da silhueta (`#14171f`) aplicado no pós-processo: a linha externa fica sempre
  mais grossa que a interna, como manda a `arte-anime`.
- Direções: `frente`, `perfil` (SEMPRE voltado para a DIREITA da imagem; o lado esquerdo é o mesmo quadro espelhado no jogo),
  `costas`. Poses e quadros (`QUADROS_POSE`): parado 2 (respiração), andar 4 (contato, passagem, contato, passagem), ataque 3
  (antecipação, golpe = `impacto` 1, recuperação), conjurar 2 (`impacto` 1), atingido, aparar, esquivar, caído, vitória 1.
- fps: parado 3, andar 8, ataque 12 (anime "em dois"), conjurar 6, poses de 1 quadro 0 (segurada). Laço: parado, andar, caído.
- URLs levam `?v=<hash>` do PNG: regerar um quadro invalida o cache do navegador sem mudar o manifesto de lugar.
- Saída: personagens do repositório em `public/personagens/<id>/ia/` (`/personagens/<id>/ia/manifesto.json`); campanha em
  `<VJ_DADOS>/sprites/<id>/` servida em `/dados/sprites/<id>/`. Ligue com `VisualPersonagem.manifesto`.
  `public/characters/*.png` e `public/enemies/*.png` são do usuário: nunca sobrescreva; geração sai sempre em pasta nova.

## Como o pipeline mantém a consistência
1. **Ficha de modelo** (`bruto/ficha.png`, 1536×1024, qualidade alta): frente/perfil/costas lado a lado, condicionada às
   referências do usuário. É cortada em `ref/<dir>.png`.
2. **Cada quadro** (1024×1536) recebe: a vista da direção, o quadro anterior da mesma animação, a ficha inteira e as referências.
3. **Pós-processo** (sempre a partir de `bruto/`, sem custo): recorte de fundo (alfa nativo ou chroma verde `#00FF00`
   por inundação a partir da borda, com tira de vazamento verde), limpeza de ilhas, escala uniforme (a do `parado` da mesma
   direção; se a IA mudou o tamanho em mais de 12%, normaliza pela altura esperada da pose em `ALTURA_RELATIVA`), pés na linha,
   encolhe só para nada sair do quadro (arma, capa), contorno, âncoras, atlas, manifesto validado, `relatorio.json` com custo.
4. **Retomável**: o que já está em `bruto/` nunca é pedido de novo. `meta.json` guarda o hash do prompt; se o prompt mudou,
   o relatório lista os quadros "desatualizados" e você decide se regera.

## Direção de arte nos prompts (`estilo.ts`)
O prompt de cada quadro = direção de quadro de anime + "mantenha IDÊNTICO" + descrição do personagem + vista + pose/quadro +
ESTILO + ENQUADRAMENTO + fundo + "Avoid". Ao escrever `descricao` (em inglês, vai direto no prompt):
- **Silhueta primeiro**: cabelo, arma, capa/haori. Depois roupa por blocos de cor, depois detalhes (pingente, bandagens).
- Diga a cor de cada bloco e o que a pessoa segura. Nada de adjetivo vazio; nada de gore (tom trágico, não grotesco).
- Inimigo/yokai: o traço de folclore (chifres, máscara, cabelo longo, muitos olhos, ossos), cor dessaturada + UM acento
  carmesim ou verde doente, e o resto de humanidade no rosto.
- Bom: `"Female onryō ghost: very long wet black hair falling over the face (one pale eye visible), drenched white funeral
  kimono clinging to the body, torn hem dripping water drawn as flat ink drops, bare pale feet, long gray nails. Thin,
  hunched, tragic, not gory. Silhouette: hair curtain + long sleeves."`
- Ruim: `"scary powerful ghost woman, very detailed, epic"`.
Mudou `estilo.ts`: gere UM quadro de teste (`--so parado-frente-0`) e aprove antes de regerar o resto.

## Checklist de aprovação visual (compare lado a lado com thomas-frente.png)
Gere a folha: `npx tsx ferramentas/sprites/folha.ts <pasta> [--ref /characters/thomas-frente.png]` → `folha-contato.png`
(linha do chão em ouro, altura-padrão em índigo, referência à esquerda). Responda por escrito:
1. Rosto, cabelo, olhos e roupa iguais à referência em TODOS os quadros? (diferença de cor de olho/roupa = regerar)
2. Linha de tinta escura e mais grossa na silhueta? Sombra em 2 tons, corte duro, tingida de azul/roxo (não cinza)?
3. Proporção 6,5–7 cabeças, nada chibi, nada realista/3D? Silhueta reconhecível em preto?
4. Pés na linha dourada e cabeça na marca índigo nas poses de pé; tamanho igual entre quadros e direções?
5. Nada cortado (arma, capa, pontas do cabelo); fundo 100% transparente, sem halo verde/branco?
6. Perfil olhando para a DIREITA; costas sem rosto; animação legível (antecipação → golpe → recuperação)?
7. Efeitos (aura, faíscas) desenhados em formas chapadas, não partículas/brilho realista?
Qualquer "não" → corrija (abaixo) antes de ligar o manifesto no jogo.

## CLI
```
npx tsx ferramentas/sprites/gerar.ts --todos                    # Thomas, Mikhail, Shinkai, Satã Renascido (personagens.json)
npx tsx ferramentas/sprites/gerar.ts thomas --so parado-frente-0  # um quadro de teste
npx tsx ferramentas/sprites/gerar.ts thomas --estimar           # só a estimativa de custo
npx tsx ferramentas/sprites/gerar.ts meu-pedido.json --saida <pasta> --url </base>
```
Opções: `--provedor openai|gemini|comfyui|falso` · `--atlas` · `--camadas` · `--so`/`--regerar <chave,...>` · `--orcamento <US$>`
· `--paralelo <n>` · `--lado <px>`. Chaves de quadro: `ficha`, `retrato`, `<pose>`, `<pose>-<dir>`, `<pose>-<dir>-<i>`.
Sem chave no ambiente e sem `--provedor falso`, o CLI NÃO chama nada (só mostra a estimativa).

| provedor | ambiente | notas |
|---|---|---|
| `openai` | `OPENAI_API_KEY` · `VJ_OPENAI_MODELO` (padrão `gpt-image-2.5-sunburst`; `gpt-image-1.5` usa `input_fidelity: high`) | `/v1/images/edits` com até 16 referências e fundo transparente nativo. ≈ US$ 0,07/quadro (média), ficha em alta ≈ US$ 0,25. Custo real pelo `usage` da resposta. |
| `gemini` | `GEMINI_API_KEY` · `VJ_GEMINI_MODELO` (padrão `gemini-2.5-flash-image`) | até 3 referências; sem alfa: pede verde chapado e o pipeline recorta. ≈ US$ 0,04/imagem. Só PNG na saída. |
| `comfyui` | `COMFYUI_URL`, `COMFYUI_WORKFLOW` (JSON "API format" com `{{PROMPT}}`, `{{NEGATIVO}}`, `{{REFERENCIA}}`, `{{SEMENTE}}`, `{{LARGURA}}`, `{{ALTURA}}`) | local, custo zero; use SDXL anime + IP-Adapter/ControlNet de referência. |
| `falso` | nada | silhuetas placeholder já com linha e sombra fria, variando escala/posição de propósito: testa o pipeline inteiro. Saída do CLI em `data-dev/sprites-falso/<id>/`. |
Outras: `VJ_SPRITES_PROVEDOR` (padrão do servidor), `VJ_SPRITES_PARALELO` (cadeias simultâneas, padrão 3).
Conjunto completo = 1 ficha + 48 quadros + 1 retrato = 50 imagens por personagem (≈ US$ 3,7 OpenAI média; ≈ US$ 2 Gemini).
Nunca escreva chave em arquivo, log ou cliente; o servidor só diz ao editor quais provedores têm chave.

## Corrigir quadros ruins
- **Um quadro feio/errado**: `--regerar ataque-perfil-1` (pede só esse; os vizinhos ficam). Uma direção inteira: `--regerar ataque-perfil`.
- **Pé fora da linha / tamanho errado**: crie `<pasta>/ajustes.json` e rode de novo (custo zero, só pós-processo):
  `{ "ataque-perfil-1": { "escala": 0.95, "dx": -12, "dy": 4 }, "caido-frente": { "escala": 1.1 } }` (dx/dy em px de quadro 768).
  `relatorio.json → quadros[]` mostra a escala usada e o modo (`ref`, `proprio`, `ajuste`) e se encolheu para caber.
- **Fundo com resto de cor**: o recorte usa a cor mediana da borda; peça de novo com o fundo pedido (OpenAI transparente,
  outros verde chapado). Se a IA pôs cenário, regere o quadro: o recorte só remove fundo liso ligado à borda.
- **Personagem "derivou" (roupa/cara diferentes)**: regere a `ficha` primeiro (`--regerar ficha`) com referências melhores
  (frente e costas do usuário), depois os quadros desatualizados.
- **Separar camadas** (cabelo/capa que balançam, estilo Live2D leve): `--camadas` pede a capa e o cabelo do `parado` isolados
  no mesmo enquadramento e grava `camadas[]` com `ancora` (cabelo no topo da cabeça, capa nos ombros), `balanco` (0,35/0,6)
  e `atras` (capa atrás do corpo, exceto de costas). Arma separada: acrescente a parte em `pipeline.ts` (prompt já existe).

## Criar um inimigo/chefe ponta a ponta
1. **Ficha**: escreva `ferramentas/inimigos/<id>.json` (`ArquivoInimigo`: `{ versao: 1, def, tecnicas?, sprites? }`), a partir do
   exemplo `onryo-do-poco.json`, ou use o editor (painel do mestre → F2 → aba Bestiário → Novo inimigo).
   - Patente dita os limites FINAIS (`LIMITES_PATENTE`, coerentes com `regras/bestiario.ts` já ajustado):
     lacaio HP 8–40 · comum 18–70 · elite 60–180 · chefe 120–320; "Sugerir pela patente" preenche as medianas.
   - Técnicas: ids do grafo/bestiário ou próprias (`tecnicas[]`, só ataque/mental/cura/suporte, poder até o teto da patente,
     `anim` obrigatória, Limite só em chefe com `cutscene`, sem `golpe`/`invocar`). Escreva `desc` como manda `grafo-habilidades`.
   - Texto: `desc` e `falas` no tom de `atmosfera-dark-shounen` — a queda é um resto de humanidade, não ameaça.
2. **Validar**: `npx tsx ferramentas/inimigos/criar.ts ferramentas/inimigos/<id>.json --validar`.
3. **Sprites + importar**: `VJ_DADOS=<pasta> npx tsx ferramentas/inimigos/criar.ts <arquivo> [--provedor ...]` gera em
   `<VJ_DADOS>/sprites/<id>/`, grava `visual.manifesto` e salva em `<VJ_DADOS>/v2/bestiario.json` (a mesa lê ao abrir; com a
   mesa aberta, salve pelo editor). No editor: envie a referência (PNG/WebP até 8 MB), escreva a descrição visual,
   "Gerar sprites" (progresso por quadro; ao terminar, o servidor liga o manifesto ao inimigo) e confira a pré-visualização
   girando nas 4 direções e tocando as poses.
4. **Testar em batalha**: botão "Testar em batalha" (envia `mestre.batalha` com o id) ou `{ t: 'mestre.batalha', inimigos: ['<id>'] }`.
   Para equilíbrio, rode `npx tsx regras/sim.ts 300` com o inimigo num encontro e confira os alvos de `regras-combate`.
5. **Aprovar a arte** com o checklist acima e uma captura 1600×900 da batalha em `docs/capturas/`.
Testes: `npx vitest run ferramentas shared/bestiario.test.ts servidor/bestiario.test.ts regras/campanha.test.ts` (sempre com
dados em pasta temporária, nunca `data/`).
