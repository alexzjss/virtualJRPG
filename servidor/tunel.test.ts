// Testes das partes puras do túnel: reconhecimento do endereço público e extração do binário macOS.
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { extrairTarGz, extrairUrlTunel, sha256 } from './tunel';

function entradaTar(nome: string, dados: Buffer): Buffer {
  const cabecalho = Buffer.alloc(512);
  cabecalho.write(nome, 0, 'utf8');
  cabecalho.write(dados.length.toString(8).padStart(11, '0'), 124, 'ascii');
  cabecalho[156] = '0'.charCodeAt(0);
  const resto = dados.length % 512;
  const preenchimento = resto ? Buffer.alloc(512 - resto) : Buffer.alloc(0);
  return Buffer.concat([cabecalho, dados, preenchimento]);
}

describe('túnel público', () => {
  it('reconhece o endereço trycloudflare no meio do log', () => {
    const log = 'INF +--------------------------------------------------------------------------------------------+\n' +
      'INF |  https://ficha-sombria-vento.trycloudflare.com                                              |\n' +
      'INF +--------------------------------------------------------------------------------------------+';
    expect(extrairUrlTunel(log)).toBe('https://ficha-sombria-vento.trycloudflare.com');
    expect(extrairUrlTunel('sem endereço público')).toBeUndefined();
  });

  it('confere SHA-256 e extrai cloudflared de tar.gz', () => {
    const binario = Buffer.from('binário de teste do cloudflared');
    expect(sha256(Buffer.from('abc'))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    const tar = Buffer.concat([entradaTar('./cloudflared', binario), Buffer.alloc(1024)]);
    expect(extrairTarGz(gzipSync(tar))).toEqual(binario);
  });

  it('falha se o binário não existir no tar.gz', () => {
    const tar = Buffer.concat([entradaTar('outro', Buffer.from('x')), Buffer.alloc(1024)]);
    expect(() => extrairTarGz(gzipSync(tar))).toThrow(/não encontrado/);
  });
});
