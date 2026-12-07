---
name: audio-jogo
description: Som do virtualJRPG - efeitos, ambiência e trilha em arquivos (CC0/CC BY), mixagem, laços, pré-carga e nomes de eventos
---
# Áudio

API: `Contexto.som(nome, opts)` e `Contexto.musica(nome | null)` (contrato em `cliente/nucleo/contratos.ts`), implementadas em
`cliente/nucleo/som.ts`. **Todo som é arquivo** em `public/audio/` (créditos em `public/audio/CREDITOS.md`). Não há síntese: um nome
resolve para arquivo(s) ou para silêncio, sem erro no console.

## Regras do motor
- Um único `AudioContext`, criado/retomado no primeiro gesto do usuário. Sem gesto: tudo vira no-op silencioso, sem erro no console.
- Resolução: `EVENTOS` (nome da skill → 1 a 3 gravações alternadas) → `TRILHA` (faixa com ponto de laço) → `ARQUIVOS`
  (gravações avulsas `fx/*`, `amb/*`) → uma tentativa em `/audio/<nome>.mp3` → silêncio. Um 404 é lembrado e não se repete.
- Barramentos: `fx`, `ui`, `amb`, `musica` → master com compressor suave. Volumes padrão: música 0,35 · ambiência 0,3 · fx 0,8 ·
  ui 0,5. Volume geral e mudo em localStorage (`vj_volume`, `vj_mudo`).
- `musica(nome)`: crossfade de 1,2 s; pedir a mesma faixa não reinicia. Batalha abaixa a ambiência (ducking). As faixas do mundo
  tocam junto a ambiência da zona (`amb/noite`, `amb/floresta`, `amb/caverna`).
- Limite de 12 vozes simultâneas de fx; o mesmo nome não dispara 2× em menos de 40 ms.
- Variação: cada disparo sorteia uma gravação do evento sem repetir a anterior, e a velocidade varia ±4% (fx) / ±1,5% (ui).
- Ganho: `GANHO` nivela cada arquivo de efeito (janela de 100 ms mais forte → -17 dBFS) e `NIVEL` dá a intenção por evento
  (forte pesa mais, passo e foco de menu atrás). Trilhas: `ganho` da faixa (RMS → -19 dBFS × intenção da cena).
- Pré-carga: `preCarregar(nomes)` baixa e decodifica antes do uso (antes do gesto só baixa; decodifica no gesto). Ao entrar na
  batalha: `preCarregar([...SONS_BATALHA, 'batalha/<patente>'])`. Os efeitos da skill já são decodificados no primeiro gesto.

## Arquivos
- Licença: só **CC0** ou **CC BY** (com atribuição em `CREDITOS.md`) de fonte que declare a licença na página: OpenGameArt,
  Kenney, incompetech (Kevin MacLeod, CC BY 4.0), Freesound com filtro CC0/CC BY. **Não**: CC BY-SA, NC, "royalty free" sem licença
  CC, bancos que limitam download automatizado. O teste falha se a coluna de licença de CREDITOS.md citar SA ou NC.
- Limite: **30 MB** na pasta `public/audio` (o teste `cliente/nucleo/som.test.ts` confere). mp3/ogg ≤ 128 kbps. Efeitos em mp3 mono
  64–80 kbps; trilha em Ogg Vorbis q2–q3.
- Trilha em laço sem emenda audível: recortar no ponto em que a música se repete (semelhança espectral + correlação da forma de onda),
  cruzar a emenda dentro do arquivo e marcar `laco: [início, fim]` em `TRILHA`; deixar ~0,5 s depois do fim do laço no arquivo
  (o codificador estraga as últimas amostras).
- Todo arquivo novo: registrar em `FX_MP3`/`TRILHA` e em `CREDITOS.md` (arquivo, obra, autor, URL, licença). O teste falha se faltar.
- Tom: sombrio e solene (skill `atmosfera-dark-shounen`): taiko, koto, shakuhachi, sinos de templo, coro grave. QTE perfeito = sino
  claro; bom = madeira seca; falha = pancada surda. UI = toques curtos de koto/madeira. Nada de som genérico de arcade.
- Silêncio também é recurso: a vila à noite é um koto solo baixo sobre os grilos.
- Conferência: `demos/som.html` → "Conferir todos" carrega e decodifica cada nome (nenhum pode faltar).

## Nomes de eventos (cena e UI chamam estes)
`fx/corte` `fx/impacto` `fx/impacto-forte` `fx/aparo` `fx/aparo-perfeito` `fx/esquiva` `fx/critico` `fx/quebra` `fx/queda`
`fx/cura` `fx/buff` `fx/forma` `fx/dominio` `fx/choque` `fx/passo` `fx/el-<elemento>` (fis, aura, oculto, frio, kagutsuchi,
susanoo, atlas, indra, fuhaku, amaterasu, tsukuyomi, shukketsu, hiruko)
`fx/qte-aviso` `fx/qte-perfeito` `fx/qte-bom` `fx/qte-falha` `fx/qte-estrela` `fx/martelar` `fx/qte-corte` (entrada) `fx/qte-segurar`
(carga que sobe, um disparo de ~0,9 s, sem laço) `fx/qte-traco` (pincelada) `fx/qte-taiko` (ritmo) `fx/qte-secreto` (final secreto)
`fx/ui-foco` `fx/ui-ok` `fx/ui-voltar` `fx/ui-erro` `fx/ui-aprender` `fx/cutin` `fx/titulo-forma`
`musica`: `mundo/vila` `mundo/floresta` `mundo/masmorra` `batalha/comum` `batalha/elite` `batalha/chefe` `vitoria` `derrota` `menu`
