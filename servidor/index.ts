// Servidor provisório: só arquivos estáticos (dist/ do `npm run build`, depois public/).
// O agente de rede substitui isto pela sessão WebSocket de verdade (ver shared/protocolo.ts).
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { PORTA_PADRAO } from '../shared/protocolo';

const RAIZ = process.cwd();
const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.glb': 'model/gltf-binary',
  '.vrm': 'model/gltf-binary',
  '.ico': 'image/x-icon',
};

const servidor = createServer((req, res) => {
  let caminho = decodeURIComponent((req.url ?? '/').split('?')[0]);
  if (caminho === '/') caminho = '/index.html';
  const arquivo = [join(RAIZ, 'dist', caminho), join(RAIZ, 'public', caminho)]
    .map((c) => normalize(c))
    .find((c) => c.startsWith(RAIZ) && existsSync(c) && statSync(c).isFile());
  if (!arquivo) {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('não encontrado');
    return;
  }
  res.writeHead(200, { 'content-type': MIME[extname(arquivo).toLowerCase()] ?? 'application/octet-stream' });
  createReadStream(arquivo).pipe(res);
});

const porta = Number(process.env.PORT ?? PORTA_PADRAO);
servidor.listen(porta, () => console.log(`virtualJRPG v2 em http://localhost:${porta}`));
