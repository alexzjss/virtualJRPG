// Corpo humanoide procedural (heróis, gente, oni, espectros, mulher-serpente): formas orgânicas de normais suaves
// (tronco afilado por seções, ombros contínuos com o braço, membros com volume) e a roupa desenhada em traço sobre o tronco.
import * as THREE from 'three';
import { gradienteRosto } from '../nucleo/cel';
import type { VisualPersonagem } from '../../shared/tipos';
import type { Aparencia, Traco } from './aparencias';
import { limitar, tom } from './comum';
import { aleatorio, geoCabeca, geoMecha, osso, sombraDe, type Balanco, type Medidas, type Montagem, type Oficina, type V3 } from './corpo';
import { geoManto, geoMembroOrg, geoSecoes, geoTubo, texTigre, texTronco } from './formas';
import { cacheRostos, criarAtlasRosto } from './rosto';
import { criarArma } from './armas';
import { montarEsqueleto } from './monstros';
import type { Junta } from './poses';

// proporção shounen: ~6,6 cabeças, ombro largo, cintura fina, pernas longas
const HUMANO: Medidas = {
  quadrilY: 0.94, coluna: 0.12, peito: 0.16, pescoco: 0.205, ombroX: 0.2, ombroY: 0.148, braco: 0.285, ante: 0.26, mao: 0.095,
  coxaX: 0.09, coxa: 0.44, perna: 0.42, tornozelo: 0.05, rCabeca: 0.118, larg: 0.17, prof: 0.095, rBraco: 0.047, rPerna: 0.068,
};
/** oni de corpo humano: mais largo e pesado que um herói */
const ONI: Medidas = { ...HUMANO, ombroX: 0.235, larg: 0.205, prof: 0.118, rBraco: 0.06, rPerna: 0.08, rCabeca: 0.132 };
const COLOSSO: Medidas = {
  quadrilY: 0.78, coluna: 0.17, peito: 0.25, pescoco: 0.3, ombroX: 0.37, ombroY: 0.22, braco: 0.38, ante: 0.38, mao: 0.14,
  coxaX: 0.15, coxa: 0.36, perna: 0.34, tornozelo: 0.05, rCabeca: 0.175, larg: 0.31, prof: 0.2, rBraco: 0.09, rPerna: 0.108,
};
const ESPECTRO: Medidas = { ...HUMANO, quadrilY: 1.02, braco: 0.3, ante: 0.33, rBraco: 0.032, larg: 0.145, prof: 0.085 };

const CIMA = new THREE.Vector3(0, 1, 0);

export async function montarHumanoide(v: VisualPersonagem, ap: Aparencia, of: Oficina): Promise<Montagem> {
  if (ap.esqueleto) return montarEsqueleto(v, ap, of);
  const colosso = v.forma === 'colosso';
  const espectro = v.forma === 'espectro';
  const serpente = !!ap.serpente;
  const semPernas = espectro || serpente;
  const yokai = ap.tracos.length > 0;
  const tem = (t: Traco) => ap.tracos.includes(t);
  const m = colosso ? COLOSSO : espectro ? ESPECTRO : yokai && tem('chifres') ? ONI : HUMANO;
  const nu = ap.traje === 'nu';
  const w = m.larg;
  const d = m.prof;
  const rB = m.rBraco;
  const rP = m.rPerna;
  const N = m.pescoco;
  const C = m.coluna;

  const corpo = new THREE.Group();
  corpo.name = 'corpo';
  const balancos: Balanco[] = [];
  const cauda: THREE.Object3D[] = [];
  const J = {} as Record<Junta, THREE.Object3D>;
  const pele = of.mat(ap.pele);
  const roupa = nu ? pele : of.mat(ap.roupa);
  const pano = of.mat(ap.roupa, undefined, THREE.DoubleSide, 'dobras');
  const calca = of.mat(ap.calca);
  const detalhe = of.mat(ap.detalhe, (colosso || espectro) && !yokai ? ap.detalhe : undefined);
  const osseo = of.mat('#e4dcc6');
  const esp = colosso ? 0.013 : 0.011;

  const balanco = (obj: THREE.Object3D, dir: V3, ganho: number, onda = 0, extra?: () => number) => {
    balancos.push({ obj, base: obj.quaternion.clone(), dir: new THREE.Vector3(...dir).normalize(), ganho, onda, fase: balancos.length * 1.7, extra });
  };

  // ----- esqueleto de juntas -----
  const corc = ap.corcunda ? 1 : 0; // coluna curvada: tronco e pescoço saem para a frente
  J.quadril = osso('quadril', corpo, 0, m.quadrilY, 0);
  J.coluna = osso('coluna', J.quadril, 0, C, 0);
  J.peito = osso('peito', J.coluna, 0, m.peito * (1 - 0.08 * corc), 0.05 * corc);
  J.pescoco = osso('pescoco', J.peito, 0, N * (1 - 0.15 * corc), 0.08 * corc);
  J.cabeca = osso('cabeca', J.pescoco, 0, 0.075, 0.04 * corc);

  // ----- tronco: uma peça só do pescoço à cintura, afilada (ombro largo → cintura), com a roupa pintada -----
  const rPesc = rB * (colosso ? 1.3 : 0.95);
  const tronco = geoSecoes([
    [-(m.peito + 0.075), w * 0.8, d * 0.9],
    [-(m.peito + 0.02), w * 0.84, d * 0.95],
    [-m.peito * 0.45, w * 0.8, d * 0.92],
    [0.0, w * 0.92, d * 1.02],
    [N * 0.42, w * 1.1, d * 1.17, d * 0.05],
    [m.ombroY - 0.03, m.ombroX * 1.0, d * 1.1, d * 0.02],
    [m.ombroY + 0.022, m.ombroX * 0.9, d * 0.98],
    [N - 0.02, m.ombroX * 0.5, d * 0.74],
    [N - 0.002, rPesc * 1.35, rPesc * 1.3],
    [N + 0.012, rPesc * 1.08, rPesc * 1.08],
  ], 24);
  const matTronco = of.mat(nu ? ap.pele : ap.roupa, undefined, THREE.FrontSide, texTronco(ap.traje, { roupa: ap.roupa, dentro: ap.dentro, detalhe: ap.detalhe, pele: ap.pele }));
  of.peca(tronco, matTronco, J.peito, undefined, esp);
  // pescoço à vista, sempre na sombra fria do queixo
  of.peca(new THREE.CylinderGeometry(rPesc * 0.9, rPesc, 0.17, 14), of.mat(`#${new THREE.Color(sombraDe(ap.pele)).lerp(new THREE.Color(ap.pele), 0.5).getHexString()}`), J.pescoco, [0, 0.015, 0], esp * 0.7);
  // gola: em pé na túnica, aberta em duas pontas na camisa
  if (ap.traje === 'tunica') {
    of.peca(geoManto(0.055, -2.95, 2.95, rPesc * 1.22, rPesc * 1.22, 0.12, 0.12, 0, 16, 2), of.mat(ap.roupa, undefined, THREE.DoubleSide), J.peito, [0, N + 0.062, 0], 0.008);
  } else if (ap.traje === 'camisa') {
    of.peca(geoManto(0.05, -2.45, 2.45, rPesc * 1.5, rPesc * 1.4, -0.22, -0.2, 0, 16, 2), of.mat(ap.roupa, undefined, THREE.DoubleSide), J.peito, [0, N + 0.05, 0], 0.008);
  }

  // ----- quadril + cinto/obi -----
  if (!semPernas) {
    const matQuadril = ap.tanga ? of.mat(ap.abas ?? ap.roupa, undefined, THREE.FrontSide, texTigre(ap.abas ?? '#c8a45a')) : nu ? of.mat(ap.roupa) : calca;
    of.peca(geoSecoes([
      [-0.155, w * 0.3, d * 0.5],
      [-0.1, w * 0.88, d * 0.96],
      [-0.02, w * 0.97, d * 1.05],
      [C * 0.6, w * 0.9, d * 1.0],
      [C + 0.03, w * 0.82, d * 0.93],
    ], 22), matQuadril, J.quadril, undefined, esp);
  }
  const obi = ap.traje === 'haori' || ap.traje === 'kimono';
  of.peca(geoSecoes([
    [C - (obi ? 0.065 : 0.04), w * 0.9, d * 1.05],
    [C - 0.01, w * 0.9, d * 1.06],
    [C + (obi ? 0.035 : 0.012), w * 0.86, d * 1.0],
  ], 22), of.mat(ap.cinto), J.quadril, undefined, esp * 0.7);
  if (!obi && !nu && !semPernas) of.peca(new THREE.BoxGeometry(0.052, 0.038, 0.02), detalhe, J.quadril, [0, C - 0.015, d * 1.06], 0.006);
  if (obi && !yokai) {
    // nó do obi nas costas
    of.peca(new THREE.SphereGeometry(0.05, 10, 8).scale(1.5, 0.9, 0.6), of.mat(ap.cinto), J.quadril, [0, C - 0.015, -d * 1.1], 0.008);
  }

  // ----- cabeça e rosto -----
  const r = m.rCabeca;
  const centro: V3 = [0, r * 0.95, 0];
  const peleRosto = of.mat(ap.pele, '#000001');
  peleRosto.gradientMap = gradienteRosto();
  of.peca(geoCabeca(r), peleRosto, J.cabeca, centro, esp);
  // orelhas (dão a linha da lateral do rosto)
  if (ap.rosto === 'anime' || (yokai && !espectro)) {
    const pontuda = yokai;
    for (const s of [-1, 1]) {
      const o = of.peca(new THREE.SphereGeometry(r * 0.2, 8, 6).scale(0.45, pontuda ? 1.5 : 1, 0.8), pele, J.cabeca, [s * r * 0.9, centro[1] - r * 0.08, -r * 0.05], 0.007);
      o.rotation.z = -s * (pontuda ? 0.45 : 0.1);
    }
  }
  // rosto: máscara curva logo à frente da pele, com o atlas de expressões
  const chaveRosto = [ap.rosto, ap.olhos, ap.cabelo, ap.estiloCabelo, ap.cicatriz ? 1 : 0, ap.chifres ? 1 : 0, ap.narizLongo ? 1 : 0, ap.tracos.join('+')].join('|');
  const atlas = await cacheRostos.pegar(chaveRosto, async () => criarAtlasRosto(ap));
  const tex = atlas.clone();
  tex.repeat.set(1 / 3, 1 / 2);
  tex.needsUpdate = true;
  const matRosto = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.04, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const mascara = new THREE.Mesh(geoCabeca(r * 1.012, { phi0: Math.PI / 2 - 0.95, phiL: 1.9, th0: Math.PI * 0.25, thL: Math.PI * 0.52 }), matRosto);
  mascara.position.set(...centro);
  mascara.renderOrder = 1;
  J.cabeca.add(mascara);

  /** ponto na superfície da cabeça: az a partir da frente (+Z) para a esquerda dele (+X), el acima do horizonte */
  const naCabeca = (az: number, el: number, k = 1): THREE.Vector3 =>
    new THREE.Vector3(Math.sin(az) * Math.cos(el) * r * 0.95 * k, centro[1] + Math.sin(el) * r * 1.1 * k, Math.cos(az) * Math.cos(el) * r * k);
  const mecha = (geo: THREE.BufferGeometry, mat: THREE.Material, p: THREE.Vector3, dir: THREE.Vector3, ganho: number, onda: number, giro = 0) => {
    const g = new THREE.Group();
    g.position.copy(p);
    g.quaternion.setFromUnitVectors(CIMA, dir.normalize());
    g.rotateY(giro);
    J.cabeca.add(g);
    of.peca(geo, mat, g, undefined, 0.008);
    balanco(g, [dir.x, dir.y, dir.z], ganho, onda);
  };
  // olhos acesos dos yokai: brasa emissiva sobre o desenho do rosto
  if (yokai && ap.rosto !== 'vazio' && ap.rosto !== 'anime') {
    const brasa = of.mat(ap.olhos, ap.olhos);
    for (const s of [-1, 1]) {
      if (ap.cabeloNoRosto && s < 0) continue; // o cabelo deixa um olho só
      of.peca(new THREE.SphereGeometry(r * 0.1, 8, 6).scale(1.5, 0.75, 0.4), brasa, J.cabeca, naCabeca(s * 0.36, -0.1, 1.0).toArray() as V3, 0);
    }
  }

  // ----- cabelo: capacete fechado (nuca coberta) + mechas largas que se sobrepõem -----
  const kc = r / 0.138;
  const cabFaixa = of.mat(ap.cabelo, tom(ap.cabelo, -0.85), THREE.DoubleSide, 'cabelo');
  const cab = of.mat(ap.cabelo, tom(ap.cabelo, -0.85), THREE.DoubleSide);
  if (ap.estiloCabelo !== 'nenhum') {
    const k = ap.estiloCabelo === 'ondulado' ? 1.12 : 1.08;
    of.peca(geoCabeca(r * k, { phi0: 0, phiL: Math.PI * 2, th0: 0, thL: Math.PI * 0.4 }), cabFaixa, J.cabeca, centro, 0.009);
    of.peca(geoCabeca(r * k, { phi0: Math.PI / 2 + 1.0, phiL: Math.PI * 2 - 2.0, th0: Math.PI * 0.3, thL: Math.PI * 0.44 }), cab, J.cabeca, centro, 0.009);
    if (ap.estiloCabelo === 'espetado' || ap.estiloCabelo === 'ondulado') {
      const ond = ap.estiloCabelo === 'ondulado';
      const ach = ond ? 0.8 : 0.62;
      const gs = ond
        ? [geoMecha(0.105 * kc, 0.18 * kc, ach), geoMecha(0.095 * kc, 0.21 * kc, ach), geoMecha(0.09 * kc, 0.15 * kc, ach)]
        : [geoMecha(0.105 * kc, 0.24 * kc, ach), geoMecha(0.098 * kc, 0.29 * kc, ach), geoMecha(0.09 * kc, 0.2 * kc, ach)];
      const gNuca = geoMecha(0.085 * kc, 0.12 * kc, ach);
      let n = 0;
      // fileiras: topo, coroa, lateral/trás e nuca (a de baixo aponta para baixo e cobre o pescoço)
      for (const [el, qtd, az0, az1] of [[1.2, 3, 0, 6.28], [0.72, 7, 0, 6.28], [0.24, 8, 0.95, 5.33], [-0.28, 6, 1.6, 4.68]] as const) {
        for (let i = 0; i < qtd; i++, n++) {
          const az = az0 + ((az1 - az0) * (i + 0.25 + aleatorio(n, ond ? 5 : 1) * 0.5)) / qtd;
          const p = naCabeca(az, el, 0.93);
          const dir = p.clone().sub(new THREE.Vector3(...centro)).normalize();
          if (ond) dir.add(new THREE.Vector3(Math.cos(az) * 0.7, el < 0 ? -1.3 : el < 0.2 ? -0.6 : 0.15, -Math.sin(az) * 0.7 - 0.1));
          else {
            dir.y += el < 0 ? -1.3 : 0.25;
            dir.z -= el < 0 ? 0.1 : 0.3;
            dir.x += (aleatorio(n, 2) - 0.5) * 0.5;
          }
          mecha(el < 0 ? gNuca : gs[n % 3], cab, p, dir, 0.5, 0.02, aleatorio(n, 3) * 3);
        }
      }
      // franja larga caindo na testa, com a faixa de brilho
      const gf = geoMecha(0.075 * kc, (ond ? 0.15 : 0.16) * kc, 0.5);
      const qf = ond ? 6 : 5;
      for (let i = 0; i < qf; i++) {
        const az = (i - (qf - 1) / 2) * (ond ? 0.3 : 0.36);
        mecha(gf, cabFaixa, naCabeca(az, 0.7, 1.07), new THREE.Vector3(Math.sin(az) * 0.5 + (ond ? (i % 2 ? 0.25 : -0.2) : (i - 2) * 0.1), -1, 0.42), 0.7, 0.025, 0.3);
      }
      // costeletas
      for (const s of [-1, 1]) mecha(geoMecha(0.05 * kc, 0.15 * kc, 0.5), cab, naCabeca(s * 1.05, 0.2, 1.05), new THREE.Vector3(s * 0.05, -1, 0.1), 0.6, 0.02, 0);
    } else {
      // liso: franja reta + mechas longas nas costas
      const gf = geoMecha(0.06 * kc, 0.13 * kc, 0.5);
      for (let i = 0; i < 6; i++) {
        const az = (i - 2.5) * 0.3;
        mecha(gf, cabFaixa, naCabeca(az, 0.68, 1.06), new THREE.Vector3(Math.sin(az) * 0.4, -1, 0.4), 0.7, 0.02, 0.3);
      }
      if (!tem('cabelo-longo')) {
        const gl = geoMecha(0.085 * kc, 0.36 * kc, 0.5);
        for (let i = 0; i < 6; i++) {
          const az = Math.PI + (i - 2.5) * 0.4;
          mecha(gl, cab, naCabeca(az, -0.1, 1.02), new THREE.Vector3(Math.sin(az) * 0.25, -1, Math.cos(az) * 0.25), 0.9, 0.035, 0);
        }
      }
    }
  }
  if (tem('cabelo-longo')) {
    // cortina de cabelo até a cintura, fechando os lados do rosto
    const K = (colosso ? 1.6 : 1) * kc;
    const longa = [geoMecha(0.1 * K, 0.95 * K, 0.4), geoMecha(0.09 * K, 0.78 * K, 0.4)];
    for (let i = 0; i < 8; i++) {
      const az = Math.PI + (i - 3.5) * 0.34;
      mecha(longa[i % 2], cab, naCabeca(az, 0.1, 1.04), new THREE.Vector3(Math.sin(az) * 0.16, -1, Math.cos(az) * 0.16), 1.0, 0.045, 0);
    }
    const frente = geoMecha(0.07 * K, 0.6 * K, 0.4);
    for (const s of [-1, 1]) mecha(frente, cab, naCabeca(s * 0.95, 0.4, 1.06), new THREE.Vector3(s * 0.06, -1, 0.1), 1.0, 0.05, 0);
    if (ap.cabeloNoRosto) {
      // onryō: o cabelo cai sobre o rosto e deixa um olho só
      const veu = [geoMecha(0.06 * K, 0.5 * K, 0.35), geoMecha(0.055 * K, 0.62 * K, 0.35)];
      [-0.62, -0.34, -0.06, 0.62].forEach((az, i) => mecha(veu[i % 2], cab, naCabeca(az, 0.8, 1.1), new THREE.Vector3(Math.sin(az) * 0.12, -1, 0.34), 0.9, 0.05, 0));
    }
  }
  if (ap.volumoso) {
    // juba de oni: mechas grossas abertas para trás e para os lados
    const K = (colosso ? 0.85 : 1) * kc;
    const gj = [geoMecha(0.15 * K, 0.5 * K, 0.6), geoMecha(0.14 * K, 0.64 * K, 0.6), geoMecha(0.13 * K, 0.42 * K, 0.6)];
    let n = 0;
    for (const [el, qtd] of [[0.95, 5], [0.45, 8], [0.0, 7]] as const) {
      for (let i = 0; i < qtd; i++, n++) {
        const az = 0.85 + ((4.58) * (i + 0.5)) / qtd;
        const p = naCabeca(az, el, 0.95);
        const dir = p.clone().sub(new THREE.Vector3(...centro)).normalize();
        dir.multiplyScalar(0.55);
        dir.y += el > 0.6 ? 0.1 : -0.8;
        dir.z -= 0.55;
        mecha(gj[n % 3], cab, p, dir, 0.7, 0.035, aleatorio(n, 9) * 3);
      }
    }
  }
  if (ap.chifres) {
    // chifres curvos de osso (curtos no oni menor, acima da linha do cabelo)
    const kh = (ap.chifreCurto ? 0.7 : colosso ? 1.7 : ap.volumoso ? 1.6 : 1.1) * kc;
    const gc = geoTubo([[0, 0, 0], [0.012 * kh, 0.07 * kh, 0.012 * kh], [0.03 * kh, 0.14 * kh, 0.006 * kh], [0.035 * kh, 0.23 * kh, -0.03 * kh]], [0.034 * kh, 0.028 * kh, 0.018 * kh, 0.003], 8, 10);
    for (const s of [-1, 1]) {
      const ch = of.peca(gc, osseo, J.cabeca, [s * r * (ap.chifreCurto ? 0.68 : 0.55), centro[1] + r * (ap.chifreCurto ? 1.08 : 0.78), r * (ap.chifreCurto ? 0.3 : 0.3)], 0.009);
      ch.scale.x = s;
      ch.rotation.set(ap.chifreCurto ? -0.25 : -0.2, 0, -s * (ap.chifreCurto ? 0.16 : 0.3));
    }
  }
  if (espectro && !tem('cabelo-longo')) {
    // capuz com ponta
    of.peca(geoCabeca(r * 1.22, { phi0: 0, phiL: Math.PI * 2, th0: 0, thL: Math.PI * 0.36 }), pano, J.cabeca, centro, 0.01);
    of.peca(geoCabeca(r * 1.22, { phi0: Math.PI / 2 + 0.85, phiL: Math.PI * 2 - 1.7, th0: Math.PI * 0.3, thL: Math.PI * 0.55 }), pano, J.cabeca, centro, 0.01);
    const pontaCapuz = of.peca(geoMecha(0.07, 0.24, 0.8), pano, J.cabeca, [0, centro[1] + r * 0.9, -r * 0.6], 0.009);
    pontaCapuz.rotation.x = -1.2;
  }

  // ----- braços: ombro redondo contínuo com o braço, cotovelo, antebraço afilado, mão em luva -----
  const corMao = ap.maos ? of.mat(ap.maos) : pele;
  for (const [s, lado] of [[1, 'E'], [-1, 'D']] as const) {
    const braco = osso(`braco${lado}`, J.peito, s * m.ombroX, m.ombroY, 0);
    const ante = osso(`ante${lado}`, braco, 0, -m.braco, 0);
    const mao = osso(`mao${lado}`, ante, 0, -m.ante, 0);
    J[`braco${lado}`] = braco; J[`ante${lado}`] = ante; J[`mao${lado}`] = mao;
    const forte = colosso || m === ONI;
    let corAnte: THREE.Material = pele;
    of.peca(new THREE.SphereGeometry(rB * (forte ? 1.5 : 1.2), 16, 12), roupa, braco, undefined, esp);
    if (ap.mangas === 'larga') {
      // manga justa da peça de baixo + manga em sino por cima (abre no punho)
      const baixo = ap.dentro ? of.mat(ap.dentro) : pele;
      corAnte = baixo;
      of.peca(geoMembroOrg(rB * 1.1, rB * 1.12, 0.35, rB * 0.94, m.braco), baixo, braco, undefined, 0);
      const sino = geoSecoes([
        [-(m.braco * 1.32), rB * 3.1, rB * 2.0],
        [-(m.braco * 0.75), rB * 2.3, rB * 1.65],
        [-0.03, rB * 1.5, rB * 1.45],
        [0.035, rB * 1.15, rB * 1.15],
      ], 16, false);
      of.peca(sino, pano, braco, undefined, esp);
    } else if (ap.mangas === 'curta' && !nu) {
      // braço à mostra, manga curta com a barra dobrada
      of.peca(geoMembroOrg(rB * 1.12, rB * 1.16, 0.35, rB * 0.96, m.braco), pele, braco, undefined, esp);
      of.peca(geoMembroOrg(rB * 1.22, rB * 1.36, 0.5, rB * 1.36, m.braco * 0.66, 16), roupa, braco, undefined, esp);
      of.peca(geoMembroOrg(rB * 1.46, rB * 1.48, 0.5, rB * 1.44, 0.05, 16), roupa, braco, [0, -m.braco * 0.62, 0], esp * 0.8);
    } else {
      if (ap.mangas === 'longa' && !nu) corAnte = roupa;
      of.peca(geoMembroOrg(rB * (forte ? 1.45 : 1.18), rB * (forte ? 1.55 : 1.22), 0.35, rB * 1.04, m.braco, 16), roupa, braco, undefined, esp);
    }
    of.peca(new THREE.SphereGeometry(rB * 1.0, 12, 10), corAnte, ante, undefined, 0);
    if (corAnte === roupa && !nu) {
      // manga longa: segue larga até o punho e termina num debrum
      of.peca(geoMembroOrg(rB * 1.04, rB * 1.1, 0.3, rB * 1.02, m.ante * 0.93, 16), roupa, ante, undefined, esp);
      of.peca(geoMembroOrg(rB * 1.1, rB * 1.12, 0.5, rB * 1.1, 0.035, 16), detalhe, ante, [0, -m.ante * 0.9, 0], 0.007);
    } else {
      of.peca(geoMembroOrg(rB * 1.0, rB * (forte ? 1.3 : 1.05), 0.3, rB * (forte ? 0.95 : 0.68), m.ante, 16), corAnte, ante, undefined, esp);
    }
    if (espectro) {
      // dedos compridos
      for (let i = -1; i <= 1; i++) {
        const g = of.peca(new THREE.ConeGeometry(0.012, 0.17, 6).rotateX(Math.PI), of.mat(tom(ap.pele, 0.1)), mao, [i * 0.022, -0.085, 0.01], 0.006);
        g.rotation.z = i * 0.25;
      }
    } else {
      const km = forte ? 1.5 : 1;
      const cm = forte ? pele : corMao;
      of.peca(new THREE.SphereGeometry(rB * 1.05 * km, 12, 10).scale(1, 1.2, 0.64), cm, mao, [0, -m.mao * 0.42, 0], esp);
      of.peca(new THREE.SphereGeometry(rB * 0.95 * km, 12, 8).scale(0.95, 1.0, 0.52), cm, mao, [0, -m.mao * 0.86, 0.008], esp * 0.8);
      of.peca(new THREE.SphereGeometry(rB * 0.42 * km, 8, 6).scale(1, 1.5, 1), cm, mao, [0, -m.mao * 0.55, rB * 0.78 * km], esp * 0.7);
    }
  }

  // ----- pernas (ou manto de espectro, ou corpo de serpente) -----
  const pes: THREE.Object3D[] = [];
  if (semPernas) for (const j of ['coxaE', 'pernaE', 'peE', 'coxaD', 'pernaD', 'peD'] as const) J[j] = osso(j, J.quadril);
  if (serpente) {
    // tronco de mulher sobre corpo de serpente: desce da cintura, dobra no chão e se afasta em S
    const ch = -m.quadrilY;
    const escama = of.mat(tom(v.cor, -0.25), undefined, THREE.FrontSide, texTigre(tom(v.cor, -0.25), tom(v.cor, -0.7)));
    void escama;
    const cobra = geoTubo(
      [[0, C * 0.5, 0], [0, -0.3, 0.12], [0.04, -0.66, 0.1], [0.22, ch + 0.13, -0.22], [-0.3, ch + 0.11, -0.72], [0.28, ch + 0.09, -1.22], [-0.16, ch + 0.07, -1.7], [0.05, ch + 0.035, -2.15]],
      [w * 0.86, w * 0.92, w * 0.9, w * 0.82, w * 0.66, w * 0.46, w * 0.24, 0.015], 12, 44,
    );
    of.peca(cobra, of.mat(tom(v.cor, -0.25)), J.quadril, undefined, esp);
    // ventre claro e anéis escuros
    const anel = of.mat(tom(v.cor, -0.7));
    ([[0.1, ch + 0.2, -0.05, 0.84], [-0.05, ch + 0.115, -0.47, 0.76], [-0.02, ch + 0.1, -0.97, 0.58], [0.06, ch + 0.08, -1.46, 0.37]] as const).forEach(([x, y, z, k]) => {
      of.peca(new THREE.SphereGeometry(w * k * 1.03, 10, 8).scale(1, 1, 0.35), anel, J.quadril, [x, y, z], 0);
    });
  } else if (espectro) {
    // quimono que afina até sumir: sem pés
    of.peca(geoSecoes([
      [-0.86, 0.015, 0.015],
      [-0.6, w * 0.5, d * 0.55],
      [-0.22, w * 0.98, d * 1.08],
      [0.0, w * 0.96, d * 1.04],
      [C + 0.03, w * 0.82, d * 0.93],
    ], 20), of.mat(ap.roupa, undefined, THREE.FrontSide, 'dobras'), J.quadril, undefined, esp);
    const gv = [geoMecha(0.075, 0.6, 0.5), geoMecha(0.065, 0.78, 0.5), geoMecha(0.07, 0.48, 0.5)];
    for (let i = 0; i < 8; i++) {
      const az = (i / 8) * Math.PI * 2;
      const g = new THREE.Group();
      g.position.set(Math.sin(az) * 0.1, -0.12, Math.cos(az) * 0.07);
      const dir = new THREE.Vector3(Math.sin(az) * 0.22, -1, Math.cos(az) * 0.22).normalize();
      g.quaternion.setFromUnitVectors(CIMA, dir);
      J.quadril.add(g);
      of.peca(gv[i % 3], pano, g, undefined, 0.009);
      balanco(g, [dir.x, dir.y, dir.z], 1.3, 0.09);
    }
  } else {
    const calcado = of.mat(ap.calcado);
    const corPerna = nu ? pele : calca;
    for (const [s, lado] of [[1, 'E'], [-1, 'D']] as const) {
      const coxa = osso(`coxa${lado}`, J.quadril, s * m.coxaX, -0.03, 0);
      const perna = osso(`perna${lado}`, coxa, 0, -m.coxa, 0);
      const pe = osso(`pe${lado}`, perna, 0, -m.perna, 0);
      J[`coxa${lado}`] = coxa; J[`perna${lado}`] = perna; J[`pe${lado}`] = pe;
      pes.push(pe);
      if (ap.calcaLarga) {
        // hakama/calça balão: abre até o joelho, fecha na canela enfaixada
        const larga = of.mat(ap.calca, undefined, THREE.FrontSide, 'dobras');
        of.peca(geoMembroOrg(rP * 1.5, rP * 1.98, 0.6, rP * 2.08, m.coxa, 18), larga, coxa, undefined, esp);
        of.peca(new THREE.SphereGeometry(rP * 2.06, 14, 10), calca, perna, undefined, 0);
        of.peca(geoMembroOrg(rP * 2.08, rP * 1.9, 0.3, rP * 0.98, m.perna * 0.74, 18), larga, perna, undefined, esp);
        of.peca(geoMembroOrg(rP * 0.84, rP * 0.86, 0.3, rP * 0.64, m.perna * 0.32, 14), of.mat(ap.faixasCanela ?? ap.calcado), perna, [0, -m.perna * 0.68, 0], esp * 0.7);
      } else {
        of.peca(geoMembroOrg(rP * 1.36, rP * 1.34, 0.22, rP * 0.97, m.coxa, 16), corPerna, coxa, undefined, esp);
        of.peca(new THREE.SphereGeometry(rP * 0.97, 12, 10), corPerna, perna, undefined, 0);
        // panturrilha com volume; a calça cai reta até a barra
        of.peca(geoMembroOrg(rP * 0.98, rP * (nu ? 1.18 : 1.04), 0.28, rP * (nu ? 0.6 : 0.76), m.perna, 16), corPerna, perna, undefined, esp);
        if (ap.botaAlta) {
          of.peca(geoMembroOrg(rP * 1.12, rP * 1.1, 0.4, rP * 0.84, m.perna * 0.68, 16), calcado, perna, [0, -m.perna * 0.32, 0], esp);
          of.peca(geoMembroOrg(rP * 1.24, rP * 1.25, 0.5, rP * 1.2, 0.04, 16), calcado, perna, [0, -m.perna * 0.3, 0], 0.007);
        }
      }
      const rp = m.tornozelo * (colosso ? 1.7 : 1.04);
      of.peca(new THREE.CapsuleGeometry(rp, colosso ? 0.17 : 0.16, 4, 12).rotateX(Math.PI / 2).scale(1.16, 0.9, 1), calcado, pe, [0, rp * 0.9 - m.tornozelo, colosso ? 0.06 : 0.065], esp);
    }
  }

  // ----- saias (abas de túnica, saia de quimono, tanga de oni): três panos curvos que acompanham as coxas -----
  if (ap.abas && !semPernas) {
    const tex = ap.tanga ? texTigre(ap.abas) : 'dobras';
    const mat = of.mat(ap.abas, undefined, THREE.DoubleSide, tex);
    const L = ap.abasL ?? 0.34;
    const zig = yokai ? 6 : 0;
    const c = (j: Junta) => J[j].rotation.x;
    const abre = L > 0.5 ? 0.42 : 0.24;
    const defs: [number, number, () => number][] = [
      [Math.PI - 1.5, Math.PI - 0.04, () => Math.min(0, c('coxaE')) * 0.85],
      [Math.PI + 0.04, Math.PI + 1.5, () => Math.min(0, c('coxaD')) * 0.85],
      [-1.7, 1.7, () => Math.max(0, c('coxaE'), c('coxaD')) * 0.85],
    ];
    for (const [a0, a1, extra] of defs) {
      const g = osso('aba', J.quadril, 0, C - 0.03, 0);
      of.peca(geoManto(L, a0, a1, w * 0.93, d * 1.08, abre, abre * 1.5, zig, 12, 5), mat, g, undefined, 0.009);
      balanco(g, [0, -1, 0], 0.5, 0.02, extra);
    }
  }
  // ----- casaco nos ombros, gola alta -----
  if (ap.capa) {
    const mat = of.mat(ap.capa, undefined, THREE.DoubleSide, 'dobras');
    const g = osso('capa', J.peito, 0, m.ombroY + 0.03, 0);
    of.peca(geoManto(1.06, -1.95, 1.95, m.ombroX + rB * 1.3, d * 1.5, 0.3, 1.0, 3, 18, 8), mat, g, undefined, 0.01);
    const inclina = () => {
      const curva = J.quadril.rotation.x + J.coluna.rotation.x + J.peito.rotation.x + corpo.rotation.x;
      return limitar(-curva * 0.85, -0.15, 1.2) * (Math.abs(corpo.rotation.x) > 1 ? 0 : 1);
    };
    balanco(g, [0, -1, 0], 0.8, 0.035, inclina);
    of.peca(geoManto(0.15, -2.35, 2.35, rPesc * 2.3, rPesc * 2.2, -0.3, -0.3, 0, 16, 2), of.mat(ap.capa, undefined, THREE.DoubleSide), J.peito, [0, N + 0.115, -0.005], 0.009);
  }
  if (colosso && !yokai) {
    // núcleo aceso no peito e placas nas costas
    of.peca(new THREE.SphereGeometry(0.075, 12, 10), of.mat(of.tema, of.tema), J.peito, [0, N * 0.45, d * 1.2], 0);
    for (let i = 0; i < 3; i++) {
      const pl = of.peca(new THREE.ConeGeometry(0.07, 0.2, 6), of.mat(tom(ap.roupa, -0.35)), J.peito, [0, 0.05 + i * 0.1, -d - 0.05], 0.012);
      pl.rotation.x = -1.1;
    }
  }

  // ----- traços de yokai -----
  if (tem('presas') && ap.rosto !== 'mascara') {
    const gp = new THREE.ConeGeometry(r * 0.1, r * 0.55, 6).translate(0, r * 0.27, 0);
    for (const s of [-1, 1]) {
      const pr = of.peca(gp, osseo, J.cabeca, [s * r * 0.33, centro[1] - r * 0.64, r * 0.86], 0.007);
      pr.rotation.set(0.25, 0, -s * 0.2);
    }
  }
  if (ap.narizLongo) {
    of.peca(new THREE.ConeGeometry(r * 0.16, r * 1.25, 8).rotateX(Math.PI / 2), of.mat('#a3122a'), J.cabeca, [0, centro[1] - r * 0.1, r * 1.55], 0.007);
  }
  if (tem('olhos') && !espectro) {
    // olhos abertos pelo corpo
    const go = new THREE.SphereGeometry(rB * 0.5, 8, 6).scale(1.3, 0.8, 0.6);
    const aceso = of.mat(ap.olhos, ap.olhos);
    for (const [x, y] of [[0.5, 0.75], [-0.45, 0.4], [0.15, 0.2]] as const) of.peca(go, aceso, J.peito, [x * w, y * N, d * 1.14], 0.005);
  }
  if (tem('asas')) {
    // asas de penas em leque: chapas finas com a borda em pontas
    const f = new THREE.Shape();
    f.moveTo(0, 0); f.quadraticCurveTo(0.3, 0.5, 0.86, 0.62);
    f.lineTo(0.7, 0.28); f.lineTo(0.84, 0.2); f.lineTo(0.6, -0.04); f.lineTo(0.7, -0.16); f.lineTo(0.44, -0.3);
    f.lineTo(0.5, -0.44); f.lineTo(0.22, -0.48); f.lineTo(0.2, -0.62); f.lineTo(0.02, -0.3);
    f.closePath();
    const k = colosso ? 1.6 : 1;
    const ga = new THREE.ExtrudeGeometry(f, { depth: 0.022, bevelEnabled: false }).scale(k, k, 1);
    const pena = of.mat(tom(ap.cabelo, -0.1), undefined, THREE.DoubleSide, 'dobras');
    for (const s of [-1, 1]) {
      const g = osso('asa', J.peito, s * w * 0.45, N * 0.55, -d - 0.04);
      g.rotation.set(0.12, s > 0 ? -0.5 : Math.PI + 0.5, s * 0.12);
      of.peca(ga, pena, g, undefined, 0.01);
      balanco(g, [s, 0.3, -0.4], 0.5, 0.07);
    }
  }
  if (tem('cauda') && !serpente) {
    let pai: THREE.Object3D = J.quadril;
    const n = 6;
    for (let i = 0; i < n; i++) {
      const seg = osso('cauda', pai, 0, i === 0 ? -0.02 : 0, i === 0 ? -d * 0.8 : -0.16);
      const r0 = rP * (1.15 - i * 0.16);
      of.peca(new THREE.CylinderGeometry(r0, Math.max(0.008, r0 - rP * 0.16), 0.19, 10).rotateX(Math.PI / 2), i === n - 1 ? of.mat(of.tema, of.tema) : pele, seg, [0, 0, -0.08], 0.008);
      cauda.push(seg);
      pai = seg;
    }
  }
  if (ap.aranha) {
    // quatro pernas de aranha arqueadas saindo das costas
    for (const s of [-1, 1]) {
      for (let i = 0; i < 2; i++) {
        const g = osso('pata', J.peito, s * w * 0.4, N * (0.7 - i * 0.45), -d * 0.9);
        const perna = geoTubo(
          [[0, 0, 0], [s * 0.3, 0.3 - i * 0.12, -0.14], [s * 0.62, 0.42 - i * 0.2, -0.16], [s * 0.86, 0.0 - i * 0.25, -0.02], [s * 0.98, -0.62 - i * 0.2, 0.12]],
          [0.034, 0.03, 0.028, 0.02, 0.004], 7, 22,
        );
        of.peca(perna, of.mat(tom(ap.roupa, -0.35)), g, undefined, 0.009);
        balanco(g, [s, 0.6, -0.3], 0.25, 0.05);
      }
    }
  }
  if (tem('chamas')) {
    // fogos-fátuos desenhados: gotas chapadas em dois tons, flutuando em volta
    const fora = of.mat(of.tema, of.tema);
    const dentro = of.mat(tom(of.tema, 0.6), tom(of.tema, 0.6));
    const gota = (rr: number, a: number) => new THREE.LatheGeometry([[0, 0], [rr * 0.85, a * 0.16], [rr, a * 0.36], [rr * 0.5, a * 0.7], [0, a]].map(([x, y]) => new THREE.Vector2(x, y)), 10);
    const kf = colosso ? 1.6 : 1;
    const gf = gota(0.07 * kf, 0.3 * kf);
    const gd = gota(0.038 * kf, 0.17 * kf);
    const pts: V3[] = espectro ? [[0.3, 0.25, 0.05], [-0.32, 0.05, 0], [0.12, 0.55, -0.2], [-0.1, -0.3, 0.1]] : [[m.ombroX + 0.25, 0.3, -0.1], [-m.ombroX - 0.25, 0.34, -0.1], [0, N + 0.55 * kf, -0.25]];
    pts.forEach((pt, i) => {
      const g = osso('chama', J.peito, ...pt);
      of.peca(gf, fora, g, undefined, 0.007);
      of.peca(gd, dentro, g, [0, 0.015, 0], 0);
      balanco(g, [0, 1, 0], 1.2, 0.16 + i * 0.03);
    });
  }
  if (ap.casco) {
    // casco largo que passa dos ombros (lê na silhueta de frente), prato com água e bico
    of.peca(new THREE.SphereGeometry(w * 1.5, 14, 10).scale(1, 1.35, 0.6), of.mat('#2f4a3a'), J.peito, [0, 0.02, -d * 1.1], esp);
    of.peca(new THREE.SphereGeometry(w * 1.52, 14, 6, 0, Math.PI * 2, 0, Math.PI * 0.16), of.mat('#1d332a'), J.peito, [0, 0.05, -d * 1.1], esp);
    of.peca(new THREE.CylinderGeometry(r * 0.68, r * 0.78, 0.024, 14), of.mat('#cfe6dc', '#22302c'), J.cabeca, [0, centro[1] + r * 1.02, 0], 0.007);
    of.peca(new THREE.CylinderGeometry(r * 0.5, r * 0.58, 0.014, 14), of.mat('#5a7d8a', '#5a7d8a'), J.cabeca, [0, centro[1] + r * 1.03, 0], 0);
    of.peca(new THREE.ConeGeometry(r * 0.3, r * 0.62, 6).rotateX(Math.PI / 2), of.mat('#c8a45a'), J.cabeca, [0, centro[1] - r * 0.34, r * 1.05], 0.006);
  }
  if (ap.cabaca) {
    // cabaça de sake presa ao obi
    const cab2 = of.mat('#b98a4a');
    of.peca(new THREE.SphereGeometry(0.085, 12, 10), cab2, J.quadril, [-w * 1.05, C - 0.16, 0.05], 0.009);
    of.peca(new THREE.SphereGeometry(0.055, 12, 10), cab2, J.quadril, [-w * 1.05, C - 0.055, 0.05], 0.009);
    of.peca(new THREE.CylinderGeometry(0.014, 0.018, 0.04, 8), of.mat('#2a1c18'), J.quadril, [-w * 1.05, C + 0.005, 0.05], 0.006);
    of.peca(new THREE.TorusGeometry(0.06, 0.012, 6, 14), of.mat('#a3122a'), J.quadril, [-w * 1.05, C - 0.1, 0.05], 0).rotation.x = Math.PI / 2;
  }
  // bainha da katana na cintura
  if (v.arma === 'katana' && !colosso && !semPernas) {
    const bainha = of.peca(new THREE.CylinderGeometry(0.02, 0.016, 0.82, 8).rotateX(Math.PI / 2), of.mat('#1a1b24'), J.quadril, [w * 1.0, C - 0.05, -0.2], 0.008);
    bainha.rotation.set(0.42, -0.12, 0);
    of.peca(new THREE.CylinderGeometry(0.023, 0.023, 0.04, 8).rotateX(Math.PI / 2), detalhe, bainha, [0, 0, 0.36], 0);
  }

  // ----- arma -----
  const arma = criarArma(of, v.arma ?? 'nenhuma', m.mao);
  const ka = ap.volumoso ? 1.3 : colosso ? 1.35 : 1; // oni empunha arma maior
  if (arma.direita) { arma.direita.scale.setScalar(ka); J.maoD.add(arma.direita); }
  if (arma.esquerda) { arma.esquerda.scale.setScalar(ka); J.maoE.add(arma.esquerda); }
  const pontoMao = osso('pontoMao', J.maoD, 0, -m.mao * 0.55, 0);
  const pontoCabeca = osso('pontoCabeca', J.cabeca, ...centro);
  const pontoPeito = osso('pontoPeito', J.peito, 0, N * 0.45, 0);

  return {
    corpo, juntas: J, pes, tornozelo: m.tornozelo, quadrilY: m.quadrilY,
    altura: m.quadrilY + C + m.peito + N + 0.075 + r * 2.15,
    balancos, cauda, mandibula: null, rosto: { mat: matRosto, tex, chave: chaveRosto },
    ancoras: { peito: pontoPeito, cabeca: pontoCabeca, mao: pontoMao, arma: arma.ponta },
    raioSombra: colosso ? 0.55 : serpente ? 0.5 : 0.32, flutua: espectro,
  };
}
