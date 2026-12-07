---
name: audio-jogo
description: Som do virtualJRPG - efeitos e ambiência sintetizados com WebAudio, trilha CC0, mixagem e nomes de eventos
---
# Áudio

API: `Contexto.som(nome, opts)` e `Contexto.musica(nome | null)` (contrato em `cliente/nucleo/contratos.ts`), implementadas em
`cliente/nucleo/som.ts`. Arquivos em `public/audio/<nome>.mp3` (já existem `fx/*` e `amb/*`; ver `public/audio/CREDITOS.md`).

## Regras
- Um único `AudioContext`, criado/retomado no primeiro gesto do usuário. Sem gesto: tudo vira no-op silencioso, sem erro no console.
- Resolução de um nome: 1) arquivo em `/audio/<nome>.mp3` (cache de `AudioBuffer`; um 404 é lembrado e não se repete);
  2) receita sintetizada com o mesmo nome; 3) silêncio.
- Barramentos: `fx`, `ui`, `amb`, `musica` → master com compressor suave. Volumes padrão: música 0,35 · ambiência 0,3 · fx 0,8 ·
  ui 0,5. Volume geral e mudo em localStorage (`vj_volume`, `vj_mudo`).
- `musica(nome)`: crossfade de 1,2 s; pedir a mesma faixa não reinicia. Batalha abaixa a ambiência (ducking).
- Limite de 12 vozes simultâneas de fx; a mesma amostra não dispara 2× em menos de 40 ms.

## Síntese (sem arquivos)
- Corte: ruído branco com passa-banda varrendo 6 kHz→1,5 kHz em 90 ms + clique. Impacto: seno 110→45 Hz com envelope de 120 ms +
  ruído curto. Raio: ruído com passa-alta + estalos aleatórios. Fogo: ruído marrom modulado. Vento/água: ruído filtrado com LFO.
- QTE: perfeito = sino (duas parciais, 880/1320 Hz, decaimento 600 ms) + estalo; bom = madeira (clave); falha = pancada surda
  descendente. UI: toques curtos de koto/madeira (dente de serra filtrado, 60–90 ms).
- Trilha gerada: drone grave (duas serras desafinadas com passa-baixa) + taiko (seno 60 Hz com pitch drop + ruído) em padrão
  lento para o mundo e acelerado para batalha; escala japonesa *in* (Mi–Fá–Lá–Si–Dó) para frases de koto/shakuhachi sintéticos.
  Chefe: taiko dobrado + coro (formantes) em quintas.
- Tom: sombrio e solene (skill `atmosfera-dark-shounen`). Silêncio também é recurso: a vila à noite quase não tem música.

## Trilha em arquivo (CC0)
Só domínio público/CC0 de fonte que declare a licença na página (ex.: OpenGameArt, Freesound com filtro CC0, Pixabay Music não é
CC0). Registrar em `public/audio/CREDITOS.md`: arquivo, autor, URL, licença. Máximo 12 MB no total; mp3/ogg ≤ 128 kbps.
Se não achar algo bom e claramente livre, fica a trilha sintetizada.

## Nomes de eventos (cena e UI chamam estes)
`fx/corte` `fx/impacto` `fx/impacto-forte` `fx/aparo` `fx/aparo-perfeito` `fx/esquiva` `fx/critico` `fx/quebra` `fx/queda`
`fx/cura` `fx/buff` `fx/forma` `fx/dominio` `fx/choque` `fx/passo` `fx/el-<elemento>` (um por elemento)
`fx/qte-aviso` `fx/qte-perfeito` `fx/qte-bom` `fx/qte-falha` `fx/qte-estrela` `fx/martelar`
`fx/ui-foco` `fx/ui-ok` `fx/ui-voltar` `fx/ui-erro` `fx/ui-aprender` `fx/cutin` `fx/titulo-forma`
`musica`: `mundo/vila` `mundo/floresta` `mundo/masmorra` `batalha/comum` `batalha/elite` `batalha/chefe` `vitoria` `derrota` `menu`
