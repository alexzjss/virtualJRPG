// HTTP nativo: arquivos estáticos de dist/ (build do Vite) e public/, mais GET /saude.
import { createReadStream, existsSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.vrm': 'model/gltf-binary',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
};

function texto(res: ServerResponse, status: number, corpo: string): void {
  res.writeHead(status, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
  res.end(corpo);
}

/** Procura `caminho` dentro de cada base, sem deixar escapar da pasta. */
function localizar(bases: string[], caminho: string): string | undefined {
  for (const base of bases) {
    const alvo = resolve(join(base, caminho));
    if (alvo !== base && !alvo.startsWith(base + sep)) continue;
    if (!existsSync(alvo)) continue;
    const st = statSync(alvo);
    if (st.isFile()) return alvo;
    if (st.isDirectory()) {
      const indice = join(alvo, 'index.html');
      if (existsSync(indice) && statSync(indice).isFile()) return indice;
    }
  }
  return undefined;
}

export function criarTratadorHttp(raiz: string): (req: IncomingMessage, res: ServerResponse) => void {
  const bases = [resolve(raiz, 'dist'), resolve(raiz, 'public')];
  return (req, res) => {
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') return texto(res, 405, 'método não permitido');
      let caminho: string;
      try {
        caminho = decodeURIComponent((req.url ?? '/').split('?')[0]);
      } catch {
        return texto(res, 400, 'endereço inválido');
      }
      if (caminho.includes('\0')) return texto(res, 400, 'endereço inválido');
      if (caminho === '/saude') return texto(res, 200, 'ok');
      const arquivo = localizar(bases, caminho);
      if (!arquivo) {
        const semBuild = caminho === '/' && !existsSync(bases[0]);
        return texto(res, 404, semBuild ? 'sem build: rode `npm run build` antes de `npm start`' : 'não encontrado');
      }
      const ext = extname(arquivo).toLowerCase();
      res.writeHead(200, {
        'content-type': MIME[ext] ?? 'application/octet-stream',
        'content-length': statSync(arquivo).size,
        // os arquivos com hash do Vite podem ficar em cache; o resto revalida
        'cache-control': /[\\/]assets[\\/]/.test(arquivo) ? 'public, max-age=31536000, immutable' : 'no-cache',
      });
      if (req.method === 'HEAD') return void res.end();
      createReadStream(arquivo)
        .on('error', () => res.destroy())
        .pipe(res);
    } catch {
      if (!res.headersSent) texto(res, 500, 'erro interno');
      else res.destroy();
    }
  };
}
