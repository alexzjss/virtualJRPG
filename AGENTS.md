# virtualJRPG v2 — guia dos agentes

## Comandos

- `npm run dev` — Vite; demos em `http://localhost:5173/demos/`
- `npm run build` — build para `dist/`
- `npm start` — servidor estático na porta 3000 (rode `npm run build` antes)
- `npm test` — vitest
- `npm run typecheck` — `tsc --noEmit` (mostra erros dos módulos em construção dos outros; filtre os seus: `npx tsc --noEmit 2>&1 | grep <sua-pasta>`)

## Donos de pasta

A tabela de donos está em `docs/DESIGN.md` (seção Arquitetura). Os contratos —
`shared/tipos.ts`, `shared/protocolo.ts`, `cliente/nucleo/contratos.ts` — são só do líder: ninguém mais edita.
Precisou de um campo novo num contrato? Reporte no relatório final.

Convenções por módulo: skills em `.devin/skills/` (cel-anime-3d, coreografia-combate, grafo-habilidades, regras-combate).

## Convivência (vários agentes em paralelo)

- Edite **só** as pastas que são suas. Não rode `git add/commit/checkout/stash`. Não instale dependências: se faltar uma, reporte.
- Cada módulo de cliente entrega uma demo em `demos/` que roda sozinha com `npm run dev`, sem servidor.
- Imports entre módulos só pelos pontos de entrada (`index.ts`) e pelos contratos.
- Bootstrap das demos: `criarContextoDemo` + `rodar` em `cliente/nucleo/demo.ts`; dados de exemplo em `shared/exemplos.ts` e `shared/zonas/`.

## Dica de shell

Comandos de shell com mais de ~8 mil caracteres são truncados neste ambiente: escreva arquivos grandes com a ferramenta de escrita, não com heredocs.
