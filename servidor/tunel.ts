// Túnel público com cloudflared: baixa uma versão fixada e verificada por SHA-256,
// abre um Quick Tunnel e extrai o endereço trycloudflare.com da saída do processo.
import { spawn, type ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';

export interface TunelPublico {
  url: string;
  fechar(): void;
}

interface Ativo {
  arquivo: string;
  sha256: string;
  tarGz?: boolean;
}

// Versão fixada (não "latest") para o download ser reproduzível. Hashes publicados na página do release.
const VERSAO_CLOUDFLARED = '2026.11.0';
const ATIVOS: Record<string, Ativo> = {
  'win32-x64': {
    arquivo: 'cloudflared-windows-amd64.exe',
    sha256: 'd5c1d82031da6253dcdcff64c944cd0fe063016edeb2e4fd088075fc9bd52d0a',
  },
  'win32-ia32': {
    arquivo: 'cloudflared-windows-386.exe',
    sha256: 'dbefbddfe99cf4b6d0fc3bd1b8a7b120d5d207a33e3669b95116f4aa7c130062',
  },
  'linux-x64': {
    arquivo: 'cloudflared-linux-amd64',
    sha256: '51f7c68b57ed7269164075d7e789efce5b59355982f06392deeb037d982a51fd',
  },
  'linux-arm64': {
    arquivo: 'cloudflared-linux-arm64',
    sha256: 'abe54a006acf9faf2d19ee9d953cb0d0804e92f59c5382a162e57b84d086f56f',
  },
  'darwin-x64': {
    arquivo: 'cloudflared-darwin-amd64.tgz',
    sha256: 'be6be8d4aa0c3ff66917e265002fc9f702d42eae877edf495143f5b874c424af',
    tarGz: true,
  },
  'darwin-arm64': {
    arquivo: 'cloudflared-darwin-arm64.tgz',
    sha256: '97e24268d9704a570fab276293028f3580ae2c7d5d2678621a4809e90f776a5e',
    tarGz: true,
  },
};

export function sha256(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex');
}

/** Extrai o endereço público mesmo quando ele vem no meio das linhas de log do cloudflared. */
export function extrairUrlTunel(texto: string): string | undefined {
  return texto.match(/https:\/\/[-a-z0-9]+\.trycloudflare\.com/i)?.[0];
}

function textoTar(cabecalho: Buffer, inicio: number, tamanho: number): string {
  return cabecalho.subarray(inicio, inicio + tamanho).toString('utf8').replace(/\0.*$/s, '');
}

/** Extrai o binário `cloudflared` de um tar.gz simples (formato usado nos releases para macOS). */
export function extrairTarGz(compactado: Buffer, nome = 'cloudflared'): Buffer {
  const tar = gunzipSync(compactado);
  let pos = 0;
  while (pos + 512 <= tar.length) {
    const cab = tar.subarray(pos, pos + 512);
    if (cab.every((b) => b === 0)) break;
    const base = textoTar(cab, 0, 100);
    const prefixo = textoTar(cab, 345, 155);
    const caminho = prefixo ? `${prefixo}/${base}` : base;
    const tamanho = Number.parseInt(textoTar(cab, 124, 12).trim() || '0', 8);
    const tipo = String.fromCharCode(cab[156]);
    const inicio = pos + 512;
    if ((tipo === '0' || tipo === '\0') && (caminho === nome || caminho.endsWith(`/${nome}`))) {
      return Buffer.from(tar.subarray(inicio, inicio + tamanho));
    }
    pos = inicio + Math.ceil(tamanho / 512) * 512;
  }
  throw new Error(`túnel: ${nome} não encontrado no tar.gz do cloudflared`);
}

function ativoDaPlataforma(): Ativo {
  const ativo = ATIVOS[`${process.platform}-${process.arch}`];
  if (!ativo) throw new Error(`túnel: cloudflared automático não disponível para ${process.platform}/${process.arch}`);
  return ativo;
}

function cacheValido(executavel: string, marca: string, ativo: Ativo): boolean {
  if (!existsSync(executavel)) return false;
  const hashExecutavel = sha256(readFileSync(executavel));
  if (!ativo.tarGz) return hashExecutavel === ativo.sha256;
  if (!existsSync(marca)) return false;
  const [fonte, extraido] = readFileSync(marca, 'utf8').trim().split(/\s+/);
  return fonte === ativo.sha256 && extraido === hashExecutavel;
}

/** Garante um cloudflared verificado em `pasta` e devolve o caminho do executável. */
export async function garantirCloudflared(pasta: string): Promise<string> {
  if (process.env.VJ_CLOUDFLARED) {
    const personalizado = resolve(process.env.VJ_CLOUDFLARED);
    if (!existsSync(personalizado)) throw new Error(`túnel: VJ_CLOUDFLARED não existe: ${personalizado}`);
    return personalizado;
  }

  const executavel = join(pasta, process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared');
  const marca = `${executavel}.fonte.sha256`;
  const ativo = ativoDaPlataforma();
  if (cacheValido(executavel, marca, ativo)) return executavel;

  const url = `https://github.com/cloudflare/cloudflared/releases/download/${VERSAO_CLOUDFLARED}/${ativo.arquivo}`;
  console.log(`túnel: baixando cloudflared ${VERSAO_CLOUDFLARED} (só na primeira vez)...`);
  const resposta = await fetch(url);
  if (!resposta.ok) throw new Error(`túnel: falha ao baixar cloudflared (${resposta.status})`);
  const baixado = Buffer.from(await resposta.arrayBuffer());
  const hash = sha256(baixado);
  if (hash !== ativo.sha256) throw new Error(`túnel: SHA-256 do cloudflared não confere (${hash})`);

  const binario = ativo.tarGz ? extrairTarGz(baixado) : baixado;
  mkdirSync(pasta, { recursive: true });
  const temporario = `${executavel}.tmp-${process.pid}`;
  writeFileSync(temporario, binario);
  if (process.platform !== 'win32') chmodSync(temporario, 0o755);
  rmSync(executavel, { force: true });
  renameSync(temporario, executavel);
  writeFileSync(marca, `${ativo.sha256} ${sha256(binario)}\n`);
  return executavel;
}

function matar(filho: ChildProcess): void {
  if (!filho.killed) filho.kill();
}

/**
 * Abre um Quick Tunnel para a porta local. O endereço é aleatório e muda a cada execução;
 * como é HTTPS na mesma origem, o cliente passa a usar automaticamente `wss://` nesse host.
 */
export async function abrirTunelPublico(op: {
  porta: number;
  raiz?: string;
  esperaMs?: number;
}): Promise<TunelPublico> {
  const raiz = resolve(op.raiz ?? process.cwd());
  const executavel = await garantirCloudflared(join(raiz, 'data', 'bin'));
  const esperaMs = op.esperaMs ?? 20_000;

  return new Promise<TunelPublico>((ok, falha) => {
    const filho = spawn(executavel, ['tunnel', '--url', `http://127.0.0.1:${op.porta}`, '--no-autoupdate'], {
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    let saida = '';
    let resolvido = false;
    const tempo = setTimeout(() => {
      if (resolvido) return;
      resolvido = true;
      matar(filho);
      falha(new Error('túnel: cloudflared não publicou o endereço a tempo'));
    }, esperaMs);

    const fechar = () => matar(filho);
    const concluir = () => {
      const url = extrairUrlTunel(saida);
      if (!url || resolvido) return;
      resolvido = true;
      clearTimeout(tempo);
      ok({ url, fechar });
    };
    const juntar = (pedaco: Buffer) => {
      saida = (saida + pedaco.toString('utf8')).slice(-16_384);
      concluir();
    };
    filho.stdout.on('data', juntar);
    filho.stderr.on('data', juntar);
    filho.once('error', (e) => {
      if (resolvido) return;
      resolvido = true;
      clearTimeout(tempo);
      falha(e);
    });
    filho.once('exit', (codigo) => {
      if (resolvido) return;
      resolvido = true;
      clearTimeout(tempo);
      falha(new Error(`túnel: cloudflared encerrou antes de publicar (código ${codigo ?? 'desconhecido'})`));
    });
  });
}
