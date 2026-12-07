// PNG sem dependências (node:zlib): decodifica 8 bits (tons de cinza, RGB, paleta, com/sem alfa, não entrelaçado; 16 bits
// é reduzido a 8) e codifica RGBA 8 bits com filtro adaptativo por linha.
import { deflateSync, inflateSync } from 'node:zlib';

export interface Imagem { l: number; a: number; px: Uint8ClampedArray }

const ASSINATURA = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

const TABELA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(b: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = TABELA_CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function ehPng(b: Buffer): boolean {
  return b.length > 8 && b.subarray(0, 8).equals(ASSINATURA);
}

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

export function decodificarPng(b: Buffer): Imagem {
  if (!ehPng(b)) throw new Error('png: assinatura inválida (só PNG é aceito)');
  let pos = 8;
  let l = 0, a = 0, bits = 0, tipo = 0, entrelacado = 0;
  let paleta: Buffer | undefined;
  let trns: Buffer | undefined;
  const dados: Buffer[] = [];
  while (pos < b.length) {
    const len = b.readUInt32BE(pos);
    const nome = b.toString('latin1', pos + 4, pos + 8);
    const corpo = b.subarray(pos + 8, pos + 8 + len);
    pos += 12 + len;
    if (nome === 'IHDR') {
      l = corpo.readUInt32BE(0); a = corpo.readUInt32BE(4); bits = corpo[8]; tipo = corpo[9]; entrelacado = corpo[12];
    } else if (nome === 'PLTE') paleta = corpo;
    else if (nome === 'tRNS') trns = corpo;
    else if (nome === 'IDAT') dados.push(corpo);
    else if (nome === 'IEND') break;
  }
  if (entrelacado) throw new Error('png: entrelaçado não suportado');
  if (bits !== 8 && bits !== 16 && !(tipo === 3 && bits < 8)) throw new Error(`png: profundidade ${bits} não suportada`);
  const canais = ({ 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 } as Record<number, number>)[tipo];
  if (!canais) throw new Error(`png: tipo de cor ${tipo} não suportado`);
  const bpp = Math.max(1, (canais * bits) / 8);
  const linha = Math.ceil((l * canais * bits) / 8);
  const cru = inflateSync(Buffer.concat(dados));
  const out = new Uint8ClampedArray(l * a * 4);
  let ant = new Uint8Array(linha);
  let atual = new Uint8Array(linha);
  for (let y = 0; y < a; y++) {
    const f = cru[y * (linha + 1)];
    const src = cru.subarray(y * (linha + 1) + 1, (y + 1) * (linha + 1));
    const b = Math.floor(bpp);
    for (let i = 0; i < linha; i++) {
      const esq = i >= b ? atual[i - b] : 0;
      const cima = ant[i];
      const diag = i >= b ? ant[i - b] : 0;
      const x = src[i];
      atual[i] = f === 0 ? x : f === 1 ? x + esq : f === 2 ? x + cima : f === 3 ? x + ((esq + cima) >> 1) : x + paeth(esq, cima, diag);
    }
    if (bits === 8 && (tipo === 6 || tipo === 2)) {
      const o0 = y * l * 4;
      if (tipo === 6) out.set(atual.subarray(0, l * 4), o0);
      else for (let x = 0; x < l; x++) { const o = o0 + x * 4, s = x * 3; out[o] = atual[s]; out[o + 1] = atual[s + 1]; out[o + 2] = atual[s + 2]; out[o + 3] = 255; }
      [ant, atual] = [atual, ant];
      continue;
    }
    for (let x = 0; x < l; x++) {
      const o = (y * l + x) * 4;
      const amostra = (c: number): number => (bits === 16 ? atual[(x * canais + c) * 2] : atual[x * canais + c]);
      if (tipo === 3) {
        const porByte = 8 / bits;
        const byte = atual[Math.floor(x / porByte)];
        const idx = bits === 8 ? byte : (byte >> (8 - bits * ((x % porByte) + 1))) & ((1 << bits) - 1);
        out[o] = paleta![idx * 3]; out[o + 1] = paleta![idx * 3 + 1]; out[o + 2] = paleta![idx * 3 + 2];
        out[o + 3] = trns && idx < trns.length ? trns[idx] : 255;
      } else if (tipo === 0 || tipo === 4) {
        const g = amostra(0);
        out[o] = out[o + 1] = out[o + 2] = g;
        out[o + 3] = tipo === 4 ? amostra(1) : 255;
      } else {
        out[o] = amostra(0); out[o + 1] = amostra(1); out[o + 2] = amostra(2);
        out[o + 3] = tipo === 6 ? amostra(3) : 255;
      }
    }
    [ant, atual] = [atual, ant];
  }
  return { l, a, px: out };
}

function pedaco(nome: string, corpo: Buffer): Buffer {
  const cab = Buffer.alloc(8);
  cab.writeUInt32BE(corpo.length, 0);
  cab.write(nome, 4, 'latin1');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([cab.subarray(4), corpo])), 0);
  return Buffer.concat([cab, corpo, crc]);
}

export function codificarPng(img: Imagem): Buffer {
  const { l, a, px } = img;
  const linha = l * 4;
  const saida = Buffer.alloc((linha + 1) * a);
  const tent = [0, 1, 2, 4].map(() => Buffer.alloc(linha));
  for (let y = 0; y < a; y++) {
    const cur = px.subarray(y * linha, (y + 1) * linha);
    const ant = y > 0 ? px.subarray((y - 1) * linha, y * linha) : null;
    let melhor = 0, menor = Infinity;
    [0, 1, 2, 4].forEach((f, k) => {
      const t = tent[k];
      let soma = 0;
      for (let i = 0; i < linha; i++) {
        const esq = i >= 4 ? cur[i - 4] : 0;
        const cima = ant ? ant[i] : 0;
        const diag = ant && i >= 4 ? ant[i - 4] : 0;
        const v = (cur[i] - (f === 0 ? 0 : f === 1 ? esq : f === 2 ? cima : paeth(esq, cima, diag))) & 0xff;
        t[i] = v;
        soma += v < 128 ? v : 256 - v;
      }
      if (soma < menor) { menor = soma; melhor = k; }
    });
    saida[y * (linha + 1)] = [0, 1, 2, 4][melhor];
    tent[melhor].copy(saida, y * (linha + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(l, 0); ihdr.writeUInt32BE(a, 4); ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([ASSINATURA, pedaco('IHDR', ihdr), pedaco('IDAT', deflateSync(saida, { level: 7 })), pedaco('IEND', Buffer.alloc(0))]);
}

/** Lê largura × altura do cabeçalho sem decodificar. */
export function tamanhoPng(b: Buffer): { l: number; a: number } | null {
  return ehPng(b) && b.length > 24 ? { l: b.readUInt32BE(16), a: b.readUInt32BE(20) } : null;
}
