// Formas orgânicas dos bonecos procedurais: sólidos por seções (tronco, quadril), membros com volume, tubos afilados ao longo
// de curvas (ossos, caudas, pernas de aranha), mantos abertos (casaco, saias) e as pinturas de roupa do tronco.
// Tudo com normais suaves: o corte da sombra cel sai como uma curva limpa, sem facetas.
import * as THREE from 'three';
import { luminancia, pintura, type V3 } from './corpo';

const suave = (t: number) => { const x = t < 0 ? 0 : t > 1 ? 1 : t; return x * x * (3 - 2 * x); };

/** Seção de um sólido: altura, meia-largura (x), meia-profundidade (z) e deslocamento em z. */
export type Secao = [y: number, rx: number, rz: number, dz?: number];

/**
 * Sólido de seções elípticas empilhadas de baixo para cima, com tampas (pontos no centro da primeira e da última seção).
 * uv: u dá a volta (0,5 = frente, +Z), v = 0 embaixo e 1 em cima.
 */
export function geoSecoes(secs: Secao[], seg = 22, tampas = true): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const y0 = secs[0][0];
  const y1 = secs[secs.length - 1][0];
  const n = seg + 1;
  secs.forEach(([y, rx, rz, dz = 0]) => {
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2;
      pos.push(Math.sin(a) * rx, y, -Math.cos(a) * rz + dz);
      uv.push(j / seg, (y - y0) / (y1 - y0));
    }
  });
  for (let i = 0; i < secs.length - 1; i++) {
    for (let j = 0; j < seg; j++) {
      const a = i * n + j;
      const b = (i + 1) * n + j;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  if (tampas) {
    const cb = pos.length / 3;
    pos.push(0, y0, secs[0][3] ?? 0);
    uv.push(0.5, 0);
    const ct = cb + 1;
    pos.push(0, y1, secs[secs.length - 1][3] ?? 0);
    uv.push(0.5, 1);
    const topo = (secs.length - 1) * n;
    for (let j = 0; j < seg; j++) {
      idx.push(cb, j, j + 1);
      idx.push(ct, topo + j + 1, topo + j);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // costura (j = 0 e j = seg são o mesmo ponto): iguala as normais para o corte da sombra não quebrar nas costas
  const nor = g.attributes.normal;
  for (let i = 0; i < secs.length; i++) {
    const a = i * n;
    const b = a + seg;
    const x = nor.getX(a) + nor.getX(b);
    const y = nor.getY(a) + nor.getY(b);
    const z = nor.getZ(a) + nor.getZ(b);
    const l = Math.hypot(x, y, z) || 1;
    nor.setXYZ(a, x / l, y / l, z / l);
    nor.setXYZ(b, x / l, y / l, z / l);
  }
  return g;
}

/**
 * Membro com volume: desce da origem até -L; raio r0 em cima, rm no ponto km (0..1) e r1 embaixo.
 * `achatar` escala a profundidade (z). Mantém as normais do cilindro (sem costura nem facetas).
 */
export function geoMembroOrg(r0: number, rm: number, km: number, r1: number, L: number, seg = 14, achatar = 1): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(1, 1, L, seg, 6).translate(0, -L / 2, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = -p.getY(i) / L;
    const r = t < km ? r0 + (rm - r0) * suave(t / km) : rm + (r1 - rm) * suave((t - km) / (1 - km));
    p.setXYZ(i, p.getX(i) * r, p.getY(i), p.getZ(i) * r * achatar);
  }
  return g;
}

/** Tubo afilado ao longo de uma curva suave pelos pontos; `raios` é interpolado ao longo do comprimento; pontas fechadas. */
export function geoTubo(pontos: V3[], raios: number[], seg = 8, passos = Math.max(6, pontos.length * 5), achatar = 1): THREE.BufferGeometry {
  const curva = new THREE.CatmullRomCurve3(pontos.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.5);
  const fr = curva.computeFrenetFrames(passos, false);
  const pos: number[] = [];
  const idx: number[] = [];
  const pt = new THREE.Vector3();
  for (let i = 0; i <= passos; i++) {
    const t = i / passos;
    curva.getPointAt(t, pt);
    const f = t * (raios.length - 1);
    const k = Math.min(raios.length - 2, Math.floor(f));
    const r = raios.length === 1 ? raios[0] : raios[k] + (raios[k + 1] - raios[k]) * (f - k);
    const N = fr.normals[i];
    const B = fr.binormals[i];
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2;
      const c = Math.cos(a) * r;
      const s = Math.sin(a) * r * achatar;
      pos.push(pt.x + N.x * c + B.x * s, pt.y + N.y * c + B.y * s, pt.z + N.z * c + B.z * s);
    }
  }
  for (let i = 0; i < passos; i++) {
    for (let j = 0; j < seg; j++) {
      const a = i * seg + j;
      const c = i * seg + ((j + 1) % seg);
      const b = a + seg;
      const d = c + seg;
      idx.push(a, c, b, b, c, d);
    }
  }
  const c0 = pos.length / 3;
  curva.getPointAt(0, pt);
  pos.push(pt.x, pt.y, pt.z);
  curva.getPointAt(1, pt);
  pos.push(pt.x, pt.y, pt.z);
  const fim = passos * seg;
  for (let j = 0; j < seg; j++) {
    idx.push(c0, (j + 1) % seg, j);
    idx.push(c0 + 1, fim + j, fim + ((j + 1) % seg));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * Manto aberto (casaco, saia, tanga): casca que desce de y = 0 até -L, entre os ângulos a0 e a1 (0 = costas, π = frente),
 * abrindo em sino. `zig` recorta a barra em pontas. uv: u ao longo do arco, v = 0 em cima.
 */
export function geoManto(L: number, a0: number, a1: number, rx0: number, rz0: number, abreX: number, abreZ: number, zig = 0, segA = 14, segY = 6): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= segY; i++) {
    const k = i / segY;
    for (let j = 0; j <= segA; j++) {
      const u = j / segA;
      const a = a0 + (a1 - a0) * u;
      const y = -L * k - (zig ? Math.abs(Math.sin(u * Math.PI * zig)) * 0.06 * L * k : 0);
      pos.push(Math.sin(a) * rx0 * (1 + abreX * k), y, -Math.cos(a) * rz0 * (1 + abreZ * k));
      uv.push(u, 1 - k);
    }
  }
  const n = segA + 1;
  for (let i = 0; i < segY; i++) {
    for (let j = 0; j < segA; j++) {
      const a = i * n + j;
      const b = a + n;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ---------- pintura do tronco: a roupa desenhada em traço sobre a forma lisa ----------
export type Traje = 'camisa' | 'haori' | 'tunica' | 'kimono' | 'nu' | 'trapo';
export interface CoresTraje { roupa: string; dentro?: string; detalhe: string; pele: string }

const hex = (c: THREE.Color) => `#${c.getHexString()}`;
const TINTA_TRACO = '#10131f';

/**
 * Textura do tronco (u = volta, 0,5 = frente; v = 0 na cintura, 1 no pescoço).
 * camisa: aberta sobre a peça de baixo, com gola · haori/kimono: sobreposição em V · tunica: fechada, gola alta, botões
 * nu: peitoral, costelas e abdômen em traço · trapo: pano rasgado.
 */
export function texTronco(traje: Traje, c: CoresTraje): THREE.CanvasTexture {
  const chave = `tronco|${traje}|${c.roupa}|${c.dentro ?? ''}|${c.detalhe}|${c.pele}`;
  return pintura(chave, 512, 512, (g) => {
    const X = (u: number) => u * 512;
    const Y = (v: number) => (1 - v) * 512;
    const base = traje === 'nu' ? c.pele : c.roupa;
    const claro = luminancia(base) > 0.35;
    const sombra = hex(new THREE.Color(base).multiply(new THREE.Color(claro ? '#aab4dc' : '#7c84c0')));
    const traco = hex(new THREE.Color(base).lerp(new THREE.Color(TINTA_TRACO), claro ? 0.8 : 0.7));
    const dentro = c.dentro ?? c.pele;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.fillStyle = base;
    g.fillRect(0, 0, 512, 512);
    const poli = (pts: [number, number][], cor: string, linha = 0) => {
      g.beginPath();
      pts.forEach(([u, v], i) => (i ? g.lineTo(X(u), Y(v)) : g.moveTo(X(u), Y(v))));
      g.closePath();
      g.fillStyle = cor;
      g.fill();
      if (linha) { g.strokeStyle = TINTA_TRACO; g.lineWidth = linha; g.stroke(); }
    };
    const linha = (pts: [number, number][], esp: number, cor = TINTA_TRACO) => {
      g.beginPath();
      pts.forEach(([u, v], i) => (i ? g.lineTo(X(u), Y(v)) : g.moveTo(X(u), Y(v))));
      g.strokeStyle = cor;
      g.lineWidth = esp;
      g.stroke();
    };
    /** dobra em traço afilado, de (u,v0) a (u+du,v1) */
    const dobra = (u: number, v0: number, v1: number, du: number, esp = 3.2, cor = traco) => {
      g.beginPath();
      g.moveTo(X(u) - esp, Y(v0));
      g.quadraticCurveTo(X(u + du * 0.3), Y((v0 + v1) / 2), X(u + du), Y(v1));
      g.quadraticCurveTo(X(u + du * 0.5), Y((v0 + v1) / 2), X(u) + esp, Y(v0));
      g.closePath();
      g.fillStyle = cor;
      g.fill();
    };
    // sombra chapada sob o peitoral/axilas e dobras que sobem da cintura (todas as roupas)
    if (traje !== 'nu') {
      for (const s of [-1, 1]) {
        poli([[0.5 + s * 0.2, 0.62], [0.5 + s * 0.3, 0.7], [0.5 + s * 0.27, 0.36], [0.5 + s * 0.215, 0.3]], sombra);
        dobra(0.5 + s * 0.17, 0.12, 0.34, s * 0.02);
        dobra(0.5 + s * 0.27, 0.12, 0.42, -s * 0.015);
        dobra(0.5 + s * 0.23, 0.78, 0.6, s * 0.03, 2.6);
      }
      // costas: costura central e duas dobras
      linha([[0.0, 0.1], [0.0, 0.8]], 3, traco);
      linha([[1.0, 0.1], [1.0, 0.8]], 3, traco);
      dobra(0.08, 0.12, 0.4, 0.015);
      dobra(0.92, 0.12, 0.4, -0.015);
    }
    if (traje === 'camisa') {
      // camisa aberta: faixa da peça de baixo, gola em duas pontas
      poli([[0.5 - 0.075, 0.93], [0.5 + 0.075, 0.93], [0.5 + 0.045, 0], [0.5 - 0.045, 0]], dentro);
      linha([[0.5 - 0.075, 0.93], [0.5 - 0.045, 0]], 5);
      linha([[0.5 + 0.075, 0.93], [0.5 + 0.045, 0]], 5);
      for (const s of [-1, 1]) poli([[0.5 + s * 0.05, 0.955], [0.5 + s * 0.15, 0.9], [0.5 + s * 0.085, 0.76], [0.5 + s * 0.06, 0.86]], c.roupa, 4.5);
      // gola da camiseta
      linha([[0.5 - 0.06, 0.9], [0.5, 0.85], [0.5 + 0.06, 0.9]], 3.5, hex(new THREE.Color(dentro).lerp(new THREE.Color('#ffffff'), 0.25)));
    } else if (traje === 'haori' || traje === 'kimono') {
      // V da sobreposição (esquerda de quem veste por cima) com a faixa da gola
      const fundoV = traje === 'kimono' && !c.dentro ? c.pele : dentro;
      const ab = traje === 'haori' ? 0.085 : 0.1;
      const vy = traje === 'haori' ? 0.34 : 0.26;
      poli([[0.5 - ab, 0.96], [0.5 + ab, 0.96], [0.5 + 0.012, vy]], fundoV);
      const gola = traje === 'haori' ? c.roupa : hex(new THREE.Color(c.roupa).lerp(new THREE.Color(claro ? '#20243a' : '#000000'), 0.35));
      for (const s of [1, -1]) {
        poli([[0.5 + s * ab, 0.97], [0.5 + s * (ab + 0.05), 0.97], [0.5 + 0.012 + s * 0.03, vy - 0.05], [0.5 + 0.012, vy]], gola, 4.5);
      }
      // a aba de cima segue em diagonal até a cintura
      linha([[0.5 + 0.012, vy], [0.5 - 0.11, 0.0]], 4.5);
      if (traje === 'haori') {
        // uniforme de baixo: botões; cordão do haori
        for (let i = 0; i < 3; i++) {
          g.beginPath();
          g.arc(X(0.5 + 0.004 * i), Y(0.86 - i * 0.12), 6, 0, Math.PI * 2);
          g.fillStyle = c.detalhe;
          g.fill();
          g.strokeStyle = TINTA_TRACO;
          g.lineWidth = 2.5;
          g.stroke();
        }
        linha([[0.5 - 0.03, vy + 0.07], [0.5 + 0.012, vy + 0.02], [0.5 + 0.05, vy + 0.07]], 4, c.detalhe);
      } else if (fundoV === c.pele) {
        // peito à mostra: esterno e clavículas
        linha([[0.5, 0.8], [0.5, 0.5]], 3, hex(new THREE.Color(c.pele).lerp(new THREE.Color(TINTA_TRACO), 0.6)));
        for (const s of [-1, 1]) linha([[0.5 + s * 0.012, 0.86], [0.5 + s * 0.06, 0.9]], 3, hex(new THREE.Color(c.pele).lerp(new THREE.Color(TINTA_TRACO), 0.6)));
      }
    } else if (traje === 'tunica') {
      // gola alta com debrum, fechamento central com botões, pala nos ombros
      poli([[0.5 - 0.05, 0.99], [0.5 + 0.05, 0.99], [0.5 + 0.012, 0.86], [0.5 - 0.012, 0.86]], dentro);
      linha([[0.5 - 0.05, 0.99], [0.5 - 0.012, 0.86], [0.5 - 0.012, 0]], 4.5);
      linha([[0.5 + 0.05, 0.99], [0.5 + 0.012, 0.86], [0.5 + 0.012, 0]], 4.5);
      linha([[0.5, 0.86], [0.5, 0]], 6, c.detalhe);
      linha([[0.2, 0.93], [0.5 - 0.06, 0.965]], 5, c.detalhe);
      linha([[0.8, 0.93], [0.5 + 0.06, 0.965]], 5, c.detalhe);
      for (let i = 0; i < 4; i++) {
        g.beginPath();
        g.arc(X(0.5 + 0.04), Y(0.78 - i * 0.16), 7, 0, Math.PI * 2);
        g.fillStyle = c.detalhe;
        g.fill();
        g.strokeStyle = TINTA_TRACO;
        g.lineWidth = 2.5;
        g.stroke();
      }
      for (const s of [-1, 1]) linha([[0.5 + s * 0.1, 0.9], [0.5 + s * 0.2, 0.8], [0.5 + s * 0.3, 0.82]], 3.5, traco);
    } else if (traje === 'nu') {
      // músculo em traço: peitorais, costelas, abdômen e clavículas; sombra fria sob o peito
      const t = hex(new THREE.Color(c.pele).lerp(new THREE.Color(TINTA_TRACO), 0.72));
      const sm = hex(new THREE.Color(c.pele).multiply(new THREE.Color('#7c84c0')));
      for (const s of [-1, 1]) {
        poli([[0.5 + s * 0.012, 0.58], [0.5 + s * 0.2, 0.6], [0.5 + s * 0.24, 0.68], [0.5 + s * 0.14, 0.535], [0.5 + s * 0.02, 0.52]], sm);
        linha([[0.5 + s * 0.012, 0.6], [0.5 + s * 0.11, 0.565], [0.5 + s * 0.215, 0.62], [0.5 + s * 0.25, 0.72]], 5, t);
        linha([[0.5 + s * 0.02, 0.9], [0.5 + s * 0.13, 0.875]], 4, t);
        for (let i = 0; i < 3; i++) {
          linha([[0.5 + s * 0.012, 0.44 - i * 0.12], [0.5 + s * 0.085, 0.455 - i * 0.12]], 3.5, t);
          linha([[0.5 + s * 0.27, 0.5 - i * 0.1], [0.5 + s * 0.2, 0.45 - i * 0.1]], 3.5, t);
        }
        linha([[0.5 + s * 0.1, 0.5], [0.5 + s * 0.095, 0.12]], 3.5, t);
      }
      linha([[0.5, 0.82], [0.5, 0.1]], 4, t);
      // costas: espinha e escápulas
      for (const u0 of [0, 1]) {
        linha([[u0, 0.9], [u0, 0.1]], 5, t);
        const s = u0 ? -1 : 1;
        linha([[u0 + s * 0.05, 0.8], [u0 + s * 0.13, 0.7], [u0 + s * 0.07, 0.56]], 4, t);
      }
    } else if (traje === 'trapo') {
      for (let i = 0; i < 9; i++) dobra(0.06 + i * 0.11, i % 2 ? 0.95 : 0.1, i % 2 ? 0.55 : 0.5, i % 3 ? 0.02 : -0.02, 3.5);
      poli([[0.5 - 0.06, 0.97], [0.5 + 0.06, 0.97], [0.5, 0.74]], c.pele, 4);
    }
  });
}

/** Pelagem de tigre: cor chapada com listras de tinta afiladas (corpo do Nue, tanga de oni). */
export function texTigre(cor: string, listra = '#17121a'): THREE.CanvasTexture {
  return pintura(`tigre|${cor}|${listra}`, 256, 256, (g) => {
    g.fillStyle = cor;
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = listra;
    for (let i = 0; i < 7; i++) {
      for (const lado of [0, 1]) {
        const y = 18 + i * 36 + lado * 14;
        const x0 = lado ? 256 : 0;
        const d = lado ? -1 : 1;
        g.beginPath();
        g.moveTo(x0, y - 9);
        g.quadraticCurveTo(x0 + d * 60, y - 4, x0 + d * (96 + (i % 3) * 18), y + 6);
        g.quadraticCurveTo(x0 + d * 60, y + 9, x0, y + 9);
        g.fill();
      }
    }
  });
}
