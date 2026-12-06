import { existsSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

// CAMINHO_WS e PORTA_PADRAO de shared/protocolo.ts (valores fixos para a config não depender do app)
const CAMINHO_WS = '/ws';
const PORTA_PADRAO = 3000;

// Multi-página: index.html + todas as demos/*.html (glob na hora de carregar a config).
const raiz = import.meta.dirname;
const paginas = [resolve(raiz, 'index.html')];
const pastaDemos = resolve(raiz, 'demos');
if (existsSync(pastaDemos)) {
  for (const arquivo of readdirSync(pastaDemos)) {
    if (arquivo.endsWith('.html')) paginas.push(resolve(pastaDemos, arquivo));
  }
}

export default defineConfig({
  publicDir: 'public',
  build: {
    outDir: 'dist',
    rollupOptions: { input: paginas },
  },
  server: {
    proxy: {
      [CAMINHO_WS]: { target: `ws://localhost:${PORTA_PADRAO}`, ws: true },
    },
  },
  test: {
    include: ['**/*.test.ts'],
    exclude: ['**/node_modules/**', 'dist/**', '.claude/**'],
  },
});
