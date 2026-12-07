# virtualJRPG v2

Mesa online de JRPG em 3D estilo anime — Vite + TypeScript + three.js no cliente, Node (tsx) + ws no servidor. Reescrita do zero; o design e as decisões estão em `docs/DESIGN.md`.

## Rodar

```sh
npm install    # uma vez
npm run dev    # demos offline em http://localhost:5173/demos/
npm run build  # gera dist/
npm start      # servidor em http://localhost:3000
```

Ou direto: `iniciar.bat` (Windows) / `./iniciar.sh` (Linux/macOS). Os inicializadores abrem também um túnel público e mostram uma linha `internet: https://....trycloudflare.com`; esse é o endereço para jogadores de outras redes (muda a cada execução). Na primeira vez, um `cloudflared` de versão fixada e verificada por SHA-256 é baixado para `data/bin`. Para rodar sem acesso público: defina `VJ_TUNEL=0` antes de iniciar.

Para agentes: `AGENTS.md` · convenções por módulo: `.devin/skills/`.
