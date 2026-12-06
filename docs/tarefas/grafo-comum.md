# Regras comuns a todos os escritores de setores do grafo (perfil narrativa-jrpg)

Repo: E:\Documentos\GitHub\virtualJRPG. Leia AGENTS.md, .devin/agents/narrativa-jrpg.md (seu papel), docs/DESIGN.md (seções
"Regras de combate" e "Grafo de habilidades"), shared/tipos.ts (NoGrafo, Efeito, Condicao, Mods, Gatilho, AnimSpec),
.devin/skills/grafo-habilidades/SKILL.md e docs/conceitos/kit-atual.json (kit atual de Shinkai/Indra, Mikhail/Fuhaku, Thomas/Hiruko).
Dica: comando de shell com mais de ~8 mil caracteres é truncado; grave arquivos com a ferramenta de escrita.

Você FAZ mudanças, só nos arquivos de setor que a sua tarefa lista. Não use git, não edite outros arquivos.

- Id = `${setor}-${slug(nome)}` (slug: minúsculas, sem acento, não alfanumérico vira '-', sem '-' repetido nem nas pontas).
  Ex.: 'Lâmina de Vento' → 'fuhaku-lamina-de-vento'; 'Ten: Envolver' → 'aura-ten-envolver'. Nomes únicos no grafo inteiro.
- Técnicas do kit atual mantêm o MESMO nome, levam `atual: true`, grau 1 a 3, e mecânica fiel ao que já fazem. Tradução dos efeitos
  antigos: push→empurrar, st para→cond paralisia, seal→selo, evade→cond evasao, haste→acelerar, brand→cond marcado, echo→eco,
  stack doenca→acumular doenca, pierce→perfurar, sure→certeiro, root→enraizado, bleed→sangramento, poison→veneno, down→derrubado,
  stun→atordoado, frozen→congelado, curse→maldicao, focus→foco, stealth→furtivo, gain→ganhar, shield→escudo, cleanse→purificar.
  Reescreva a descrição no tom novo sem mudar o sentido.
- Destino das técnicas do kit por `el`: indra/fuhaku/hiruko → setor do Vínculo; aura → setor aura; oculto e tsukuyomi → setor oculto;
  fis → setor marcial. Só escreva as que caem nos SEUS setores.
- Os únicos nós de OUTRO setor que você pode citar em `requer` são técnicas atuais de marcial/aura/oculto (ids pela regra acima):
  marcial-golpe-pesado, marcial-colera, marcial-kai, marcial-clareza, marcial-inconsciencia, marcial-intuicao, marcial-carregar,
  aura-ten-envolver, aura-zetsu-ocultar, aura-ren-intensificar, aura-canhao-de-aura, aura-forca-de-aura, aura-shukoudan,
  aura-teia-de-aura, aura-punho-reforcado, aura-punho-meteoro, oculto-ritual-perceber-o-outro-lado, oculto-ritual-desfazer,
  oculto-ritual-gota-de-icor, oculto-mundo-do-tsukuyomi, oculto-passo-do-cao-de-caca. Vínculo alheio é trancado.
- Use todos os tipos de relação: evolucao, derivada, infusao (com aura, oculto, frio, fis), fusao, maestria, dupla.
- Setor de Vínculo: 4 a 5 ramos nomeados, 1 Domínio (tipo 'dominio', grau 6, `despertar: true`), 1 ápice de Limite (`limite: true`,
  `anim.cutscene: true`), 2 a 4 formas, ~20% passivas/maestrias.
- Faixas de XP/poder/custo por grau: fim de "Regras de combate" do DESIGN.md. Grau do filho ≤ maior grau dos pais + 1 e ≥ grau de
  cada pai. Raiz = `requer` vazio e rel 'raiz'. Todo nó que não é passiva tem `alvo` e `anim`. Grau ≥ 4 de combate: `anim.cutin`
  e `kanji`. Só use Efeito/Condicao/Gatilho/Mods que existem em shared/tipos.ts.
- **Duplas** (ids e nomes fixos). O nó do setor A tem id `A-dupla-B-<slug>`, `dupla.parceiro` = `B-dupla-A-<slug>`, rel 'dupla',
  grau 3 ou 4, `requer` um nó grau 2–3 do próprio setor A, e nome com o setor entre parênteses, ex. "Tempestade Cortante (Indra)".
  Pares: indra⇄fuhaku tempestade-cortante "Tempestade Cortante" · indra⇄hiruko nervo-vivo "Nervo Vivo" ·
  fuhaku⇄hiruko sopro-da-peste "Sopro da Peste" · indra⇄susanoo mar-eletrico "Mar Elétrico" ·
  fuhaku⇄kagutsuchi tufao-de-brasas "Tufão de Brasas" · hiruko⇄shukketsu sangue-ruim "Sangue Ruim" ·
  kagutsuchi⇄atlas erupcao-tectonica "Erupção Tectônica" · susanoo⇄atlas lamacal-do-abismo "Lamaçal do Abismo" ·
  kagutsuchi⇄amaterasu sol-do-meio-dia "Sol do Meio-Dia" · susanoo⇄shukketsu mare-vermelha "Maré Vermelha" ·
  atlas⇄amaterasu muralha-da-aurora "Muralha da Aurora" · amaterasu⇄tsukuyomi eclipse "Eclipse" ·
  tsukuyomi⇄shukketsu lua-de-sangue "Lua de Sangue".
  Escreva o lado de cada setor seu; o espelho em setor de outro agente é escrito por ele.

Ao terminar: `npx vitest run grafo` e `npx tsx grafo/relatorio.ts` (outro agente está escrevendo o validador agora; se já existirem,
corrija os erros que citarem ids dos SEUS setores) e `npx tsc --noEmit 2>&1 | grep "grafo/setores/"` limpo para os seus arquivos.
Erros de parceiro de dupla inexistente em setor de outro agente podem persistir até ele terminar: liste-os no relatório.
Relate: contagem por setor/tipo/rel/grau, as 3 cadeias mais longas de cada setor (nomes em ordem) e onde ficou cada técnica atual.
