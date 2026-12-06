# Tarefa: personagens 3D em três estilos + vitrine (perfil anime3d-jrpg)

Repo: E:\Documentos\GitHub\virtualJRPG (Windows, Git Bash, Node 24; three 0.187 e @pixiv/three-vrm 3.6.0 já instalados).
Leia AGENTS.md, .devin/agents/anime3d-jrpg.md (seu papel), docs/DESIGN.md, cliente/nucleo/contratos.ts (Rig, CriarRig, AnimNome,
Ancora), shared/tipos.ts (VisualPersonagem, EstiloRig, FormaCorpo), cliente/nucleo/cel.ts, cliente/nucleo/demo.ts, shared/exemplos.ts,
.devin/skills/cel-anime-3d/SKILL.md. Dica: comando de shell com mais de ~8 mil caracteres é truncado; grave arquivos com a ferramenta
de escrita.

Você FAZ mudanças. Suas pastas: `cliente/personagens/`, `demos/vitrine.html` + `demos/vitrine.ts`, `public/modelos/`.
Substitua o placeholder de `cliente/personagens/index.ts` mantendo `export const criarRig: CriarRig` (nunca rejeita: se um estilo não
puder ser montado para aquele visual, cai para procedural e, por fim, para o mais simples).

1. **billboard** (HD-2D, estilo Octopath): usa `visual.sprites` (PNGs com transparência em /public: frente e costas; veja
   public/personagens/shinkai/, public/personagens/mikhail-artes-batalha/, public/characters/thomas-*-sem-capa-v2.png, public/enemies/).
   Plano que gira só em Y para a câmera; mostra frente ou costas conforme o personagem está de frente ou de costas para a câmera, e
   espelha conforme anda para a esquerda/direita; altura ajustada pela parte opaca da imagem (meça o alfa uma vez num canvas) para os
   pés ficarem na origem; sombra de mancha no chão; alphaTest e halo/contorno de tinta no shader; resposta à luz em faixas (cel).
   Só há uma pose por lado, então TODAS as animações são procedurais sobre o plano: respiração (squash/stretch), andar (balanço +
   quique), investida (inclina e avança), ataque (antecipação para trás, golpe com esticão, fantasma de rastro), atingido (recuo +
   piscar branco), aparar, esquivar (deslize lateral com rastro), caído (deita e escurece), conjurar (sobe + brilho), vitória, erguer.
   Sem sprites → cai para procedural.
2. **procedural** (boneco 3D cel-shaded gerado por código, proporção anime ~6 cabeças, não chibi): esqueleto simples (quadril,
   coluna, peito, pescoço/cabeça, ombro/braço/antebraço/mão ×2, coxa/perna/pé ×2), malhas por blocos com `materialCel` e `contorno`,
   rosto como textura de canvas (olhos anime grandes, sobrancelha, boca; íris na cor-tema), cabelo em mechas com balanço secundário
   (`visual.cabelo`), roupa por blocos (`visual.roupa`), pele (`visual.pele`), arma na mão conforme `visual.arma` (katana, revolver,
   manoplas, garras, cajado). Funciona para as 4 `forma`: humanoide; besta (quadrúpede); espectro (torso flutuante com véu, sem
   pernas); colosso (humanoide largo e pesado). Todas as AnimNome com poses-chave exageradas, antecipação, ultrapassagem e pose de
   impacto segurada (curvas próprias). Dê a Shinkai, Mikhail e Thomas aparência reconhecível a partir dos PNGs de retrato/frente
   (cores de cabelo, roupa, silhueta) em `cliente/personagens/aparencias.ts` por `visual.nome` (os campos cabelo/roupa/pele do
   visual têm prioridade quando presentes).
3. **vrm** (modelo anime real): GLTFLoader + VRMLoaderPlugin de `visual.vrm`; sem `visual.vrm`, usa `/modelos/padrao.vrm` se existir;
   animações procedurais nos ossos humanoides normalizados (mesmas AnimNome, reaproveitando as curvas do procedural quando der);
   cor-tema só no rim/emissivo. Tente baixar UM modelo VRM de exemplo de licença livre (ex.: os modelos de exemplo do repositório
   pixiv/three-vrm, packages/three-vrm/examples/models, com a licença indicada lá) para `public/modelos/padrao.vrm` e registre origem
   e licença em `public/modelos/CREDITOS.md`. Sem rede ou com licença duvidosa, NÃO invente: deixe o carregador pronto, o fallback
   funcionando e explique no relatório como o usuário coloca um .vrm.
4. Comum: `ancora()` correta em todos os estilos (pé, peito, cabeça, mão, arma); `tingir`; `olharPara`; `descartar` libera geometria,
   material e textura; cache de texturas/modelos entre rigs iguais.
5. **Vitrine** `demos/vitrine.html` (+ .ts): palco cel-shaded simples com luz de estúdio; o mesmo personagem nos TRÊS estilos lado a
   lado com legenda; seletor de personagem (Shinkai, Mikhail, Thomas de fichasExemplo, e um inimigo de cada `forma`); botões para cada
   AnimNome (toca nos três ao mesmo tempo); botão "andar em círculo"; câmera orbitável com o mouse e botão que alterna para a câmera
   diorama HD-2D (FOV ~30°, inclinada ~35°); texto curto com prós e contras de cada estilo para o usuário escolher. Sem frameworks.

Verificação: `npx tsc --noEmit 2>&1 | grep -E "^(cliente/personagens|demos/vitrine)"` limpo; `npx vite build` passa; abra
`npm run dev` e /demos/vitrine.html num navegador se tiver como (ferramenta de navegador ou captura headless) e confira cada estilo
e animação; se não conseguir ver, diga claramente no relatório que não foi verificado visualmente. Não use git; não edite fora das
suas pastas; não instale dependências.
Relate: arquivos, o que foi verificado e como, estado do VRM (baixou? de onde? licença?), limitações.
