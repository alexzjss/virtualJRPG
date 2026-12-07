// Folha de contato para aprovação visual: todos os quadros de um manifesto lado a lado, sobre tinta azul-noite, com a
// linha do chão e a altura-padrão marcadas, e a referência oficial (thomas-frente.png ou a 1ª referência) à esquerda.
//   npx tsx ferramentas/sprites/folha.ts <pasta-com-manifesto> [--ref /characters/thomas-frente.png] [--saida arquivo.png]
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { ManifestoSprite } from '../../shared/tipos';
import { DIRECOES, POSES } from '../../shared/sprites';
import { colar, criar, escalar, recortar } from './imagem';
import { codificarPng, decodificarPng, type Imagem } from './png';
import { lerArgs } from './gerar';

const RAIZ = resolve(import.meta.dirname, '..', '..');

export function folhaDeContato(pasta: string, manifesto: ManifestoSprite, ref?: Imagem, celula = 192): Imagem {
  const colunas: { titulo: string; img: Imagem | null; pe?: [number, number]; alturaPx?: number }[][] = [];
  const carregadas = new Map<string, Imagem>();
  const abrir = (url: string): Imagem => {
    const nome = url.split('/').pop()!.split('?')[0];
    if (!carregadas.has(nome)) carregadas.set(nome, decodificarPng(readFileSync(join(pasta, nome))));
    return carregadas.get(nome)!;
  };
  for (const dir of DIRECOES) {
    const linha: (typeof colunas)[number] = [];
    for (const pose of POSES) {
      const pd = manifesto.poses[pose]?.[dir];
      for (const q of pd?.quadros ?? []) {
        const base = abrir(q.arquivo);
        linha.push({ titulo: pose, img: q.rect ? recortar(base, q.rect) : base, pe: q.pe, alturaPx: q.alturaPx });
      }
    }
    colunas.push(linha);
  }
  const n = Math.max(...colunas.map((l) => l.length));
  const out = criar(celula * (n + 1), celula * DIRECOES.length);
  for (let o = 0; o < out.px.length; o += 4) { out.px[o] = 20; out.px[o + 1] = 23; out.px[o + 2] = 31; out.px[o + 3] = 255; }
  const chao = Math.round(celula * 0.94);
  const linhaH = (y: number, x0: number, x1: number, c: [number, number, number]) => {
    for (let x = x0; x < x1; x++) { const o = (y * out.l + x) * 4; out.px[o] = c[0]; out.px[o + 1] = c[1]; out.px[o + 2] = c[2]; }
  };
  colunas.forEach((linha, j) => {
    linha.forEach((c, i) => {
      if (!c.img || !c.pe || !c.alturaPx) return;
      const s = (celula * 0.8) / c.alturaPx;
      const img = escalar(c.img, s);
      const x0 = (i + 1) * celula;
      linhaH(j * celula + chao, x0 + 4, x0 + celula - 4, [200, 164, 90]); // chão em ouro velho
      linhaH(j * celula + chao - Math.round(celula * 0.8), x0 + 4, x0 + 24, [111, 143, 216]); // altura-padrão em índigo
      colar(out, img, Math.round(x0 + celula / 2 - c.pe[0] * s), Math.round(j * celula + chao - c.pe[1] * s));
    });
  });
  if (ref) {
    const s = (celula * DIRECOES.length * 0.9) / ref.a;
    const r = escalar(ref, Math.min(s, celula / ref.l));
    colar(out, r, Math.round((celula - r.l) / 2), Math.round((out.a - r.a) / 2));
  }
  return out;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  const { pos, op } = lerArgs(process.argv.slice(2));
  const pasta = resolve(pos[0] ?? '.');
  const manifesto = JSON.parse(readFileSync(join(pasta, 'manifesto.json'), 'utf8')) as ManifestoSprite;
  const refUrl = typeof op.ref === 'string' ? op.ref : '/characters/thomas-frente.png';
  const refArq = join(RAIZ, 'public', refUrl.replace(/^\//, ''));
  const ref = existsSync(refArq) ? decodificarPng(readFileSync(refArq)) : undefined;
  const saida = typeof op.saida === 'string' ? resolve(op.saida) : join(pasta, 'folha-contato.png');
  writeFileSync(saida, codificarPng(folhaDeContato(pasta, manifesto, ref)));
  console.log(`folha de contato: ${saida}`);
}
