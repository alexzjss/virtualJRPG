# Tarefas dos escritores de setores

Cada escritor lê `docs/tarefas/grafo-comum.md` (regras) e executa UMA das seções abaixo.

## A. Indra, Fuhaku, Hiruko (os Vínculos da campanha, os mais importantes)
Arquivos: `grafo/setores/indra.ts` (`export const INDRA: NoGrafo[]`), `fuhaku.ts` (`FUHAKU`), `hiruko.ts` (`HIRUKO`). 38 a 42 nós cada.
- Entram todas as técnicas do kit com `el` indra, fuhaku e hiruko. "Aperfeiçoamento de Corte de Fuhaku" é uma maestria em Fuhaku
  (`passiva.amplia` em fuhaku-corte-de-fuhaku, poder +2).
- TUDO o mais nasce dessas técnicas: cada técnica atual é raiz ou elo de cadeia com pelo menos uma evolução e uma derivada; as mais
  marcantes puxam cadeias de 4 a 6 elos até grau 5/6.
- Indra: raio, velocidade (acelerar, ct baixo), reações (gatilhos aparoPerfeito/esquivaPerfeita), selos, paralisia, formas
  (Ketsujutsu libera técnicas `naForma` de arma condutora; Manto da Tempestade; Cintilação; Energizar), Absorver Carga.
- Fuhaku: vento, multi-golpe, empurrar na fila, cortes/sangramento, marcado, eco, mobilidade (Asa-Branca, Salto de Ventania).
  "Dente-de-leão" no kit é um domínio MENOR: modele como tipo 'suporte' grau 3 de campo (aliados mais ágeis e certeiros, inimigos
  menos certeiros por 3 turnos); a versão plena é o Domínio grau 6 do setor, descendente dele.
- Hiruko: mutação do corpo, Doença acumulável como recurso de risco (acumular doenca no próprio usuário; técnicas que ficam mais
  fortes com Doença ou a gastam: `furia`, `detonar` 'doenca', `contra`), veneno, agarrões, Evolução Forçada, formas mutantes.
- Duplas destes setores: as 3 entre eles + indra-dupla-susanoo-mar-eletrico, fuhaku-dupla-kagutsuchi-tufao-de-brasas,
  hiruko-dupla-shukketsu-sangue-ruim.

## B. Kagutsuchi, Susanoo, Atlas
Arquivos: `grafo/setores/kagutsuchi.ts` (`KAGUTSUCHI`), `susanoo.ts` (`SUSANOO`), `atlas.ts` (`ATLAS`). 36 a 40 nós cada.
- Nenhum personagem usa ainda: cada setor nasce de 3 ou 4 raízes novas (grau 1, simples, no nível de "Faísca"/"Lâmina de Vento":
  poder 8–10, um efeito leve) e cada raiz puxa uma cadeia de 4 a 6 elos até grau 5/6, com bifurcações.
- Kagutsuchi: fogo; queimadura; SELOS de brasa que detonam (selo + detonar); fornalha interior (formas que drenam HP); furia.
- Susanoo: mar e tempestade; molhado (prepara raio e frio); ondas em área; empurrar na fila; INVOCAÇÕES (efeito invocar, ids livres
  como 'serpente-do-mar'); cura de maré.
- Atlas: terra; provocar e guardar aliados; escudo; defUp; quebra (dano extra na barra de Quebra); atordoado/derrubado;
  contra-ataques por gatilho 'ferido'/'aparoPerfeito'. ~15% suporte/cura em cada setor.
- Duplas: kagutsuchi⇄atlas, susanoo⇄atlas, kagutsuchi-dupla-fuhaku-tufao-de-brasas, kagutsuchi-dupla-amaterasu-sol-do-meio-dia,
  susanoo-dupla-indra-mar-eletrico, susanoo-dupla-shukketsu-mare-vermelha, atlas-dupla-amaterasu-muralha-da-aurora.
- Inspiração de conceitos antigos (não copie nomes em massa nem números): `git show b72674e:arvore/vinculos.js | head -120`.

## C. Amaterasu, Tsukuyomi, Shukketsu
Arquivos: `grafo/setores/amaterasu.ts` (`AMATERASU`), `tsukuyomi.ts` (`TSUKUYOMI`), `shukketsu.ts` (`SHUKKETSU`). 36 a 40 nós cada.
- Nenhum personagem usa ainda: cada setor nasce de 3 ou 4 raízes novas (grau 1, simples) e cada raiz puxa uma cadeia de 4 a 6 elos.
- ATENÇÃO Tsukuyomi: "Mundo do Tsukuyomi" e "Passo do Cão-de-Caça" NÃO ficam neste setor (ficam no Oculto, ramo "Contrato de Azazel",
  escritos por outro agente; os nomes já estão ocupados). O setor Tsukuyomi é o Vínculo verdadeiro com a lua; o Domínio tem outro nome.
- Amaterasu: luz e sol; cura, purificar, reviver, regen, cego, dano que pune maldição/medo (`contra`), escudos de luz. ~30% cura/suporte.
- Tsukuyomi: lua e sombra; ataques `mental` (dano na Sanidade), medo, sono, ilusões (evasao, furtivo, marcado), selos, silêncio.
- Shukketsu: sangue; custo em HP (`custo.hpPct`), drenar, sangramento, votos (passivas com ganho forte e preço), furia e executar.
- Duplas: amaterasu⇄tsukuyomi, tsukuyomi⇄shukketsu, amaterasu-dupla-kagutsuchi-sol-do-meio-dia, amaterasu-dupla-atlas-muralha-da-aurora,
  shukketsu-dupla-hiruko-sangue-ruim, shukketsu-dupla-susanoo-mare-vermelha.
- Inspiração de conceitos antigos (não copie nomes em massa nem números): `git show b72674e:tree.js | head -200`.

## D. Marcial, Aura, Oculto (abertos a todos)
Arquivos: `grafo/setores/marcial.ts` (`MARCIAL`, 40 a 45 nós), `aura.ts` (`AURA`, 42 a 48), `oculto.ts` (`OCULTO`, 30 a 36).
Outros agentes JÁ referenciam os ids das técnicas atuais destes setores: não mude nomes do kit.
- MARCIAL (el fis): Golpe Pesado, Cólera (forma: dano físico muito maior, dreno de HP), Kai (forma: dano de Aura maior, drena Aura,
  dura 3 turnos e zera a Aura ao acabar), Clareza (forma de percepção: acerto e crítico), Inconsciência (forma brutal; cego e exausto
  ao acabar), Intuição, Carregar, Alvo na Mira (passiva, escopo 'arma:distancia'), Fio Afiado (passiva, escopo 'arma:corte'),
  Soco da Dualidade e Lâmina da Irmandade (rel 'dupla' com `dupla.parceiro` = o próprio id: os dois aliados precisam do mesmo nó).
  Ramos por corpo e arma: golpes, armas de corte, armas de distância, impacto/desarmado, estados de combate (formas), tática e
  reações (gatilhos aparoPerfeito/esquivaPerfeita), técnicas em dupla. Sem Domínio; 1 ápice de Limite.
- AURA (el aura): Ten: Envolver, Zetsu: Ocultar, Ren: Intensificar, Canhão de Aura, Canhão de Aura Gélido (rel 'infusao', infusao
  'frio', filho de Canhão de Aura), Força de Aura, Shukoudan, Teia de Aura, Punho Reforçado, Corpo Reforçado, Punho Meteoro.
  Nen: fundamentos Ten/Zetsu/Ren e depois Gyo, En, Ko, Ken, Ryu, In, Shu; categorias como ramos: Intensificação (punhos/corpo),
  Emissão (Shukoudan, Canhão), Transformação (infusões: frio e outras qualidades), Manipulação/Conjuração (Teia de Aura).
  1 ápice de Limite; sem Domínio.
- OCULTO: Ritual: Perceber o Outro Lado, Ritual: Desfazer, Ritual: Gota de Icor (Aura + `custo.san`); ramo "Contrato de Azazel" com
  Mundo do Tsukuyomi (elemento 'tsukuyomi'; no kit é um domínio MENOR: tipo 'suporte' grau 3 de campo: aliados +acerto, inimigos
  −acerto e medo) e Passo do Cão-de-Caça (elemento 'tsukuyomi', esquiva com rastro de sombra). Rituais por círculo (1 a 4) pagos em
  Sanidade, maldição e medo, exorcismo/purificação; o Contrato vai até a versão plena do Mundo do Tsukuyomi como Domínio grau 6
  (`despertar: true`). Tudo aqui cobra Sanidade ou Sanidade máxima.
- Cadeias: cada técnica atual é raiz ou elo com pelo menos uma evolução e uma derivada; as marcantes puxam 4 a 6 elos. Fusões entre
  ramos e entre estes três setores. Não cite nós de setores de Vínculo (são trancados).
