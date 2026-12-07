// Arquivos da campanha por HTTP:
//   POST /mestre/upload?nome=<arquivo>  (cabeçalho x-chave-mestre; corpo = PNG ou WebP cru, até 8 MB) → { url }
//   GET  /dados/(sprites|uploads)/...    arquivos de <VJ_DADOS>, sem escapar da pasta
// Devolve `true` quando tratou a requisição (o resto segue para o tratador estático de servidor/http.ts).
import { createReadStream, existsSync, mkdirSync, renameSync, statSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { CAMINHO_DADOS, CAMINHO_UPLOAD } from '../shared/protocolo';
import { chaveConfere } from './chave';

export const MAX_UPLOAD = 8 * 1024 * 1024;
const PASTAS_PUBLICAS = ['sprites', 'uploads'];
const MIME: Record<string, string> = { '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json; charset=utf-8' };

function responder(res: ServerResponse, status: number, corpo: unknown): true {
  const texto = typeof corpo === 'string' ? corpo : JSON.stringify(corpo);
  res.writeHead(status, {
    'content-type': typeof corpo === 'string' ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  });
  res.end(texto);
  return true;
}

/** Tipo pelo conteúdo (nunca pela extensão pedida). */
export function tipoImagem(b: Buffer): 'png' | 'webp' | null {
  if (b.length > 8 && b[0] === 0x89 && b.toString('latin1', 1, 4) === 'PNG') return 'png';
  if (b.length > 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  return null;
}

/** Nome seguro: minúsculas, números, hífen; sem acento, sem pasta, até 48 caracteres. */
export function sanearNome(nome: string): string {
  const base = nome.split(/[\\/]/).pop() ?? '';
  const semExt = base.replace(/\.[^.]*$/, '');
  const limpo = semExt.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);
  return limpo || 'imagem';
}

export function criarTratadorArquivos(op: { dirDados: string; chave: () => string; log?: (t: string) => void }): (req: IncomingMessage, res: ServerResponse) => boolean {
  const base = resolve(op.dirDados);
  return (req, res) => {
    const url = req.url ?? '/';
    const caminhoBruto = url.split('?')[0];
    if (caminhoBruto === CAMINHO_UPLOAD) {
      if (req.method !== 'POST') return responder(res, 405, 'use POST');
      const chave = req.headers['x-chave-mestre'];
      if (typeof chave !== 'string' || !chaveConfere(op.chave(), chave)) {
        req.resume();
        return responder(res, 403, { erro: 'só o mestre envia arquivos' });
      }
      const tamanho = Number(req.headers['content-length'] ?? 0);
      if (tamanho > MAX_UPLOAD) {
        req.resume();
        return responder(res, 413, { erro: `arquivo grande demais (máx. ${MAX_UPLOAD / 1024 / 1024} MB)` });
      }
      const nomePedido = new URL(url, 'http://x').searchParams.get('nome') ?? 'imagem';
      const partes: Buffer[] = [];
      let total = 0;
      let cortado = false;
      req.on('data', (c: Buffer) => {
        total += c.length;
        if (total > MAX_UPLOAD) {
          cortado = true;
          req.destroy();
          return;
        }
        partes.push(c);
      });
      req.on('error', () => { if (!res.headersSent) responder(res, 400, { erro: 'envio interrompido' }); });
      req.on('close', () => {
        if (res.headersSent) return;
        if (cortado) return void responder(res, 413, { erro: 'arquivo grande demais' });
      });
      req.on('end', () => {
        if (cortado || res.headersSent) return;
        const corpo = Buffer.concat(partes);
        const tipo = tipoImagem(corpo);
        if (!tipo) return void responder(res, 415, { erro: 'só PNG ou WebP' });
        const pasta = join(base, 'uploads');
        mkdirSync(pasta, { recursive: true });
        const raiz = sanearNome(nomePedido);
        let nome = `${raiz}.${tipo}`;
        for (let i = 2; existsSync(join(pasta, nome)); i++) nome = `${raiz}-${i}.${tipo}`;
        const tmp = join(pasta, `${nome}.tmp`);
        writeFileSync(tmp, corpo);
        renameSync(tmp, join(pasta, nome));
        op.log?.(`upload: uploads/${nome} (${Math.round(corpo.length / 1024)} KB)`);
        responder(res, 200, { url: `${CAMINHO_DADOS}/uploads/${nome}` });
      });
      return true;
    }
    if (caminhoBruto !== CAMINHO_DADOS && !caminhoBruto.startsWith(`${CAMINHO_DADOS}/`)) return false;
    if (req.method !== 'GET' && req.method !== 'HEAD') return responder(res, 405, 'método não permitido');
    let caminho: string;
    try {
      caminho = decodeURIComponent(caminhoBruto.slice(CAMINHO_DADOS.length + 1));
    } catch {
      return responder(res, 400, 'endereço inválido');
    }
    const pasta = caminho.split('/')[0];
    if (caminho.includes('\0') || caminho.includes('\\') || !PASTAS_PUBLICAS.includes(pasta)) return responder(res, 404, 'não encontrado');
    const alvo = resolve(base, caminho);
    const raizPasta = resolve(base, pasta);
    const ext = extname(alvo).toLowerCase();
    if (!alvo.startsWith(raizPasta + sep) || !MIME[ext] || !existsSync(alvo) || !statSync(alvo).isFile()) return responder(res, 404, 'não encontrado');
    // bruto/ e meta da geração ficam fora (só o resultado é público)
    if (/[\\/]bruto[\\/]/.test(alvo.slice(raizPasta.length))) return responder(res, 404, 'não encontrado');
    res.writeHead(200, { 'content-type': MIME[ext], 'content-length': statSync(alvo).size, 'cache-control': 'no-cache' });
    if (req.method === 'HEAD') return res.end(), true;
    createReadStream(alvo).on('error', () => res.destroy()).pipe(res);
    return true;
  };
}
