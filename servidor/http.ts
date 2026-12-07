// HTTP nativo: arquivos estáticos de dist/ (build do Vite) e public/, mais GET /saude.
// Texto grande (bundle, JSON) sai comprimido em br/gzip com cache em memória; binários (PNG, mp3) não comprimem.
// ETag por tamanho+mtime: o navegador revalida barato através do túnel (304 em vez de rebaixar o arquivo).
import { createReadStream, existsSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { brotliCompress, gzip, constants as zc } from 'node:zlib';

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
/** tipos em que a compressão compensa (texto); imagem/áudio/fonte já vêm comprimidos */
const COMPRIMIVEL = new Set(['.html', '.js', '.mjs', '.css', '.json', '.map', '.txt', '.svg', '.gltf']);
const MIN_COMPRIMIR = 1024; // bytes: abaixo disso o ganho não paga a CPU
const MAX_CACHE = 64; // entradas; arquivos estáticos são poucos
const MAX_BUFFER = 8 * 1024 * 1024; // não mantém em memória nada maior que 8 MB

interface EntradaCache {
  etag: string;
  bruto?: Buffer; // presente só se <= MAX_BUFFER
  br?: Buffer;
  gz?: Buffer;
}
const cache = new Map<string, EntradaCache>();
const entradaCache = (arquivo: string, tamanho: number, mtimeMs: number): EntradaCache => {
  const chave = arquivo;
  const velha = cache.get(chave);
  const etag = `W/"${tamanho.toString(16)}-${Math.round(mtimeMs).toString(16)}"`;
  if (velha && velha.etag === etag) {
    cache.delete(chave); // re-insere no fim: LRU simples
    cache.set(chave, velha);
    return velha;
  }
  const nova: EntradaCache = { etag };
  cache.set(chave, nova);
  while (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value as string);
  return nova;
};

const comprimir = (dados: Buffer, qual: 'br' | 'gz'): Promise<Buffer> =>
  new Promise((ok, falha) => {
    const fim = (e: Error | null, r: Buffer) => (e ? falha(e) : ok(r));
    if (qual === 'br') brotliCompress(dados, { params: { [zc.BROTLI_PARAM_QUALITY]: 4 } }, fim);
    else gzip(dados, { level: 6 }, fim);
  });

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
    void (async () => {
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
        const st = statSync(arquivo);
        const ext = extname(arquivo).toLowerCase();
        const tipo = MIME[ext] ?? 'application/octet-stream';
        // os arquivos com hash do Vite podem ficar em cache para sempre; o resto revalida
        const cacheCtl = /[\\/]assets[\\/]/.test(arquivo) ? 'public, max-age=31536000, immutable' : 'no-cache';
        const entrada = entradaCache(arquivo, st.size, st.mtimeMs);
        if (req.headers['if-none-match'] === entrada.etag) {
          res.writeHead(304, { etag: entrada.etag, 'cache-control': cacheCtl });
          return void res.end();
        }
        const cabecalho: Record<string, string | number> = {
          'content-type': tipo,
          'cache-control': cacheCtl,
          etag: entrada.etag,
        };
        // compressão: só texto grande; brotli tem prioridade (melhor taxa, aceito por todos os navegadores)
        const aceita = String(req.headers['accept-encoding'] ?? '');
        const qual: 'br' | 'gz' | null = aceita.includes('br') ? 'br' : aceita.includes('gzip') ? 'gz' : null;
        if (qual && COMPRIMIVEL.has(ext) && st.size >= MIN_COMPRIMIR && st.size <= MAX_BUFFER) {
          entrada.bruto ??= await readFile(arquivo);
          let feito = qual === 'br' ? entrada.br : entrada.gz;
          if (!feito) {
            feito = await comprimir(entrada.bruto, qual);
            if (qual === 'br') entrada.br = feito;
            else entrada.gz = feito;
          }
          cabecalho['content-encoding'] = qual === 'br' ? 'br' : 'gzip';
          cabecalho.vary = 'accept-encoding';
          cabecalho['content-length'] = feito.length;
          res.writeHead(200, cabecalho);
          return void res.end(req.method === 'HEAD' ? undefined : feito);
        }
        cabecalho['content-length'] = st.size;
        res.writeHead(200, cabecalho);
        if (req.method === 'HEAD') return void res.end();
        createReadStream(arquivo)
          .on('error', () => res.destroy())
          .pipe(res);
      } catch {
        if (!res.headersSent) texto(res, 500, 'erro interno');
        else res.destroy();
      }
    })();
  };
}
