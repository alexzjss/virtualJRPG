// Rig procedural: boneco 3D cel-shaded montado por código (humanoide, colosso, espectro e besta).
// Peças rígidas presas a um esqueleto de grupos; poses vêm de poses.ts. Nenhuma malha usa escala (o contorno expande em espaço local).
import * as THREE from 'three';
import { gradienteRosto } from '../nucleo/cel';
import type { Ancora, AnimNome, Rig } from '../nucleo/contratos';
import type { VisualPersonagem } from '../../shared/tipos';
import { aparenciaDe, type Aparencia, type Traco } from './aparencias';
import {
  Animador, Cache, contornoTinta, criarSombra, curvas, descartarArvore, efeitosAnim, limitar, materialCelRim, olharRaiz, tom, yawMundo,
  type EfeitosAnim, type Rim,
} from './comum';
import { amostrarBesta, amostrarHumanoide, copiarPose, JUNTAS, misturarPose, novaPose, type EstiloAtaque, type Junta, type Pose } from './poses';


import { Oficina, aleatorio, geoMecha, geoMembro, osso, type Balanco, type Montagem, type V3 } from './corpo';
import { EXPRESSOES, cacheRostos, type Expressao } from './rosto';
import { estiloAtaqueDe } from './armas';
import { montarHumanoide } from './humanoide';
import { montarAranha, montarNue } from './monstros';
import { texTigre } from './formas';

export { Oficina } from './corpo';
export { criarArma, estiloAtaqueDe, type ArmaMontada } from './armas';

function montarBesta(v: VisualPersonagem, ap: Aparencia, of: Oficina): Montagem {
  const corpo = new THREE.Group();
  corpo.name = 'corpo';
  const J = {} as Record<Junta, THREE.Object3D>;
  const balancos: Balanco[] = [];
  const pelo = of.mat(ap.roupa);
  const claro = of.mat(tom(ap.roupa, 0.22));
  const crina = of.mat(ap.cabelo, undefined, THREE.DoubleSide);
  const aceso = of.mat(of.tema, of.tema);
  const esp = 0.012;
  const QY = 0.62;

  J.quadril = osso('quadril', corpo, 0, QY, -0.32);
  J.coluna = osso('coluna', J.quadril, 0, 0, 0.32);
  J.peito = osso('peito', J.coluna, 0, 0.02, 0.32);
  J.pescoco = osso('pescoco', J.peito, 0, 0.1, 0.12);
  J.cabeca = osso('cabeca', J.pescoco, 0, 0.13, 0.1);

  of.peca(new THREE.SphereGeometry(0.17, 14, 10).scale(1, 0.95, 1.3), pelo, J.quadril, [0, 0, 0.03], esp);
  of.peca(new THREE.CylinderGeometry(0.175, 0.15, 0.5, 12).rotateX(Math.PI / 2), pelo, J.quadril, [0, 0.005, 0.32], esp);
  of.peca(new THREE.SphereGeometry(0.2, 14, 10).scale(1, 1.05, 1.15), pelo, J.peito, [0, 0, 0], esp);
  of.peca(new THREE.SphereGeometry(0.11, 10, 8).scale(1, 0.8, 1), claro, J.peito, [0, -0.1, 0.1], 0);
  of.peca(new THREE.SphereGeometry(0.12, 12, 8).scale(1, 1.1, 1), pelo, J.pescoco, [0, 0.03, 0.02], esp);
  // cabeça: crânio, focinho, mandíbula, orelhas, olhos acesos
  of.peca(new THREE.SphereGeometry(0.105, 14, 10).scale(1, 0.92, 1.1), pelo, J.cabeca, undefined, esp);
  of.peca(new THREE.CylinderGeometry(0.042, 0.072, 0.17, 10).rotateX(Math.PI / 2), pelo, J.cabeca, [0, -0.012, 0.15], esp);
  of.peca(new THREE.SphereGeometry(0.022, 8, 6), of.mat('#15161c'), J.cabeca, [0, 0.0, 0.24], 0);
  const mandibula = osso('mandibula', J.cabeca, 0, -0.05, 0.06);
  of.peca(new THREE.CylinderGeometry(0.03, 0.055, 0.15, 8).rotateX(Math.PI / 2).scale(1, 0.6, 1), claro, mandibula, [0, -0.01, 0.075], 0.008);
  for (const s of [-1, 1]) {
    of.peca(new THREE.ConeGeometry(0.008, 0.035, 4).rotateX(Math.PI), of.mat('#f4f0e6'), J.cabeca, [s * 0.03, -0.055, 0.2], 0);
    const orelha = of.peca(new THREE.ConeGeometry(0.04, 0.12, 5).translate(0, 0.06, 0).scale(1, 1, 0.5), pelo, J.cabeca, [s * 0.065, 0.07, -0.03], 0.008);
    orelha.rotation.set(-0.2, 0, -s * 0.35);
    of.peca(new THREE.SphereGeometry(0.02, 8, 6).scale(1.3, 0.7, 1), aceso, J.cabeca, [s * 0.055, 0.03, 0.085], 0);
  }
  // crina e espinhos dorsais
  const gm = [geoMecha(0.05, 0.16), geoMecha(0.045, 0.12)];
  const espinho = (pai: THREE.Object3D, pos: V3, dir: V3, i: number, mat: THREE.Material) => {
    const g = osso('mecha', pai, ...pos);
    const d = new THREE.Vector3(...dir).normalize();
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
    of.peca(gm[i % 2], mat, g, undefined, 0.008);
    balancos.push({ obj: g, base: g.quaternion.clone(), dir: d, ganho: 0.6, onda: 0.03, fase: i * 1.3 });
  };
  for (let i = 0; i < 5; i++) espinho(J.pescoco, [(i % 2 ? 0.04 : -0.04), 0.1 - i * 0.012, -0.02 - i * 0.03], [(i % 2 ? 0.3 : -0.3), 1, -0.9], i, crina);
  for (let i = 0; i < 4; i++) espinho(J.peito, [0, 0.19, -0.03 - i * 0.07], [0, 1, -0.8], i + 5, crina);
  for (let i = 0; i < 4; i++) espinho(J.quadril, [0, 0.15, 0.42 - i * 0.13], [0, 1, -0.7], i + 9, aceso);

  // patas
  const pes: THREE.Object3D[] = [];
  const pata = (nomes: [Junta, Junta, Junta], pai: THREE.Object3D, x: number, y: number, L0: number, L1: number) => {
    const a = osso(nomes[0], pai, x, y, 0);
    const b = osso(nomes[1], a, 0, -L0, 0);
    const c = osso(nomes[2], b, 0, -L1, 0);
    J[nomes[0]] = a; J[nomes[1]] = b; J[nomes[2]] = c;
    of.peca(new THREE.SphereGeometry(0.075, 8, 6), pelo, a, undefined, 0);
    of.peca(geoMembro(0.068, 0.045, L0), pelo, a, undefined, esp);
    of.peca(geoMembro(0.045, 0.034, L1), pelo, b, undefined, esp);
    of.peca(new THREE.SphereGeometry(0.05, 8, 6).scale(1, 0.75, 1.25), claro, c, [0, -0.012, 0.02], esp);
    pes.push(c);
  };
  pata(['bracoE', 'anteE', 'maoE'], J.peito, 0.13, -0.08, 0.27, 0.24);
  pata(['bracoD', 'anteD', 'maoD'], J.peito, -0.13, -0.08, 0.27, 0.24);
  pata(['coxaE', 'pernaE', 'peE'], J.quadril, 0.125, -0.06, 0.27, 0.24);
  pata(['coxaD', 'pernaD', 'peD'], J.quadril, -0.125, -0.06, 0.27, 0.24);

  // cauda em corrente (traço `cauda`: comprida, de serpente, com cabeça na ponta)
  const tem = (t: Traco) => ap.tracos.includes(t);
  const osseo = of.mat('#e4dcc6');
  const cauda: THREE.Object3D[] = [];
  if (!ap.aranha) {
    let pai: THREE.Object3D = J.quadril;
    const n = tem('cauda') ? 8 : 4;
    for (let i = 0; i < n; i++) {
      const seg = osso('cauda', pai, 0, i === 0 ? 0.06 : 0, i === 0 ? -0.17 : -0.12);
      const r0 = tem('cauda') ? 0.055 - i * 0.004 : 0.05 - i * 0.01;
      of.peca(new THREE.CylinderGeometry(r0, r0 - (tem('cauda') ? 0.004 : 0.009), 0.14, 7).rotateX(Math.PI / 2), !tem('cauda') && i === 3 ? aceso : tem('cauda') ? of.mat(tom(ap.roupa, i % 2 ? 0.25 : -0.3)) : pelo, seg, [0, 0, -0.06], 0.008);
      if (tem('cauda') && i === n - 1) {
        of.peca(new THREE.SphereGeometry(0.06, 8, 6).scale(1, 0.7, 1.5), of.mat(tom(ap.roupa, 0.25)), seg, [0, 0, -0.17], 0.008);
        for (const s of [-1, 1]) of.peca(new THREE.SphereGeometry(0.014, 6, 5), aceso, seg, [s * 0.035, 0.022, -0.2], 0);
      }
      cauda.push(seg);
      pai = seg;
    }
  } else {
    // aranha: abdômen inchado atrás e quatro pernas arqueadas por lado, joelhos acima do dorso
    of.peca(new THREE.SphereGeometry(0.3, 12, 10).scale(1, 0.85, 1.25), pelo, J.quadril, [0, 0.1, -0.36], esp);
    of.peca(new THREE.SphereGeometry(0.09, 8, 6).scale(1.6, 0.5, 1), aceso, J.quadril, [0, 0.33, -0.36], 0.006);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const g = osso('pata', J.coluna, s * 0.12, 0.04, 0.3 - i * 0.2);
        g.rotation.set(0, 0, s * 2.25);
        g.rotateX(0.45 - i * 0.32);
        of.peca(geoMembro(0.04, 0.03, 0.5), pelo, g, undefined, 0.01);
        const g2 = osso('pata2', g, 0, -0.5, 0);
        g2.rotation.z = -s * 1.9;
        of.peca(geoMembro(0.03, 0.008, 0.85), pelo, g2, undefined, 0.01);
        balancos.push({ obj: g, base: g.quaternion.clone(), dir: new THREE.Vector3(s, 0.5, 0).normalize(), ganho: 0.2, onda: 0.05, fase: i * 1.9 + (s > 0 ? 0 : 1) });
      }
    }
  }
  if (tem('cabelo-longo')) {
    // cabeleira escorrida: mechas longas da cabeça até o chão, dos dois lados
    const gl = [geoMecha(0.05, 0.62, 0.4), geoMecha(0.045, 0.5, 0.4)];
    for (let i = 0; i < 8; i++) {
      const s = i % 2 ? 1 : -1;
      const g = osso('mecha', i < 4 ? J.cabeca : J.pescoco, s * (0.07 + (i % 3) * 0.015), 0.06, -0.02 - (i >> 1) * 0.035);
      const d = new THREE.Vector3(s * 0.35, -1, -0.15 - (i >> 1) * 0.1).normalize();
      g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
      of.peca(gl[i % 2], crina, g, undefined, 0.008);
      balancos.push({ obj: g, base: g.quaternion.clone(), dir: d, ganho: 0.9, onda: 0.05, fase: i * 1.3 });
    }
  }
  if (tem('mascara')) {
    // máscara de nô presa ao focinho: rosto de gente num corpo de fera
    of.peca(new THREE.CylinderGeometry(0.1, 0.085, 0.02, 12).rotateX(Math.PI / 2).scale(1, 1.2, 1), of.mat('#e9e2d0'), J.cabeca, [0, 0.01, 0.245], 0.008);
    for (const s of [-1, 1]) {
      of.peca(new THREE.BoxGeometry(0.05, 0.014, 0.01), of.mat('#0b0d16'), J.cabeca, [s * 0.04, 0.03, 0.258], 0).rotation.z = s * 0.25;
      of.peca(new THREE.SphereGeometry(0.014, 6, 5).scale(1.4, 0.7, 0.3), of.mat('#a3122a'), J.cabeca, [s * 0.04, 0.075, 0.257], 0);
    }
    of.peca(new THREE.BoxGeometry(0.06, 0.012, 0.01), of.mat('#0b0d16'), J.cabeca, [0, -0.05, 0.258], 0);
  }
  if (ap.casco) {
    of.peca(new THREE.SphereGeometry(0.24, 10, 8).scale(1, 0.7, 1.5), of.mat('#2f4a3a'), J.coluna, [0, 0.13, 0.0], esp);
    of.peca(new THREE.CylinderGeometry(0.075, 0.085, 0.02, 10), of.mat('#cfe6dc', '#22302c'), J.cabeca, [0, 0.105, 0], 0.007);
    of.peca(new THREE.ConeGeometry(0.04, 0.08, 5).rotateX(Math.PI / 2), of.mat('#c8a45a'), J.cabeca, [0, -0.01, 0.27], 0.006);
  }
  if (tem('olhos')) {
    for (const s of [-1, 1]) {
      of.peca(new THREE.SphereGeometry(0.016, 8, 6), aceso, J.cabeca, [s * 0.03, 0.065, 0.09], 0);
      of.peca(new THREE.SphereGeometry(0.014, 8, 6), aceso, J.cabeca, [s * 0.085, 0.045, 0.045], 0);
      of.peca(new THREE.SphereGeometry(0.012, 8, 6), aceso, J.cabeca, [s * 0.04, 0.0, 0.17], 0);
    }
  }
  if (tem('presas')) {
    const gp = new THREE.ConeGeometry(0.014, 0.09, 5).rotateX(Math.PI);
    for (const s of [-1, 1]) of.peca(gp, osseo, J.cabeca, [s * 0.04, -0.075, 0.19], 0.005).rotation.z = s * 0.2;
  }
  if (tem('chifres')) {
    const gc = new THREE.ConeGeometry(0.028, 0.2, 6).translate(0, 0.1, 0);
    for (const s of [-1, 1]) of.peca(gc, osseo, J.cabeca, [s * 0.05, 0.08, 0.02], 0.008).rotation.set(-0.5, 0, -s * 0.45);
  }
  if (tem('chamas')) {
    const fora = of.mat(of.tema, of.tema);
    const dentro = of.mat(tom(of.tema, 0.6), tom(of.tema, 0.6));
    const gota = (rr: number, a: number) => new THREE.LatheGeometry([[0, 0], [rr * 0.85, a * 0.16], [rr, a * 0.36], [rr * 0.5, a * 0.7], [0, a]].map(([x, y]) => new THREE.Vector2(x, y)), 7);
    const gf = gota(0.075, 0.32);
    const gd = gota(0.04, 0.18);
    ([[0.22, 0.28, 0.1], [-0.2, 0.34, -0.15], [0, 0.42, -0.42], [0.18, -0.5, 0.2], [-0.18, -0.5, -0.5]] as V3[]).forEach((pt, i) => {
      const g = osso('chama', J.coluna, ...pt);
      of.peca(gf, fora, g, undefined, 0.007);
      of.peca(gd, dentro, g, [0, 0.015, 0], 0);
      balancos.push({ obj: g, base: g.quaternion.clone(), dir: new THREE.Vector3(0, 1, 0), ganho: 1.2, onda: 0.16 + i * 0.03, fase: i * 1.7 });
    });
  }

  // garras (visual.arma) nas patas da frente
  if (v.arma === 'garras') {
    for (const mao of [J.maoE, J.maoD]) {
      for (let i = -1; i <= 1; i++) {
        const g = of.peca(new THREE.ConeGeometry(0.01, 0.07, 4), of.mat('#f4f0e6'), mao, [i * 0.025, -0.03, 0.09], 0);
        g.rotation.x = 1.9;
      }
    }
  }
  const focinho = osso('pontoFocinho', J.cabeca, 0, -0.02, 0.25);
  return {
    corpo, juntas: J, pes, tornozelo: 0.05, quadrilY: QY, altura: 1.0,
    balancos, cauda, mandibula, rosto: null,
    ancoras: { peito: J.peito, cabeca: J.cabeca, mao: J.maoD, arma: focinho },
    raioSombra: 0.42, flutua: false,
  };
}

// ---------- o rig ----------
const EXPR_POR_ANIM: Record<AnimNome, Expressao> = {
  parado: 'neutro', andar: 'neutro', correr: 'serio', guarda: 'serio', ataque: 'grito', conjurar: 'grito', investida: 'grito',
  atingido: 'dor', aparar: 'serio', esquivar: 'serio', caido: 'piscar', vitoria: 'feliz', erguer: 'serio',
};
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _cor = new THREE.Color();
const BRANCO = new THREE.Color('#ffffff');

export async function criarProcedural(visual: VisualPersonagem): Promise<Rig> {
  const escala = visual.escala ?? 1;
  const ap = aparenciaDe(visual);
  const of = new Oficina(visual.cor);
  // a mulher-serpente tem forma 'besta' no bestiário, mas o corpo e as poses são de gente
  const besta = visual.forma === 'besta' && !ap.serpente;
  const mt = besta ? (ap.aranha ? montarAranha(visual, ap, of) : ap.nue ? montarNue(visual, ap, of) : montarBesta(visual, ap, of)) : await montarHumanoide(visual, ap, of);
  const ataque = estiloAtaqueDe(visual.arma);
  // fogo-fátuo: o corpo inteiro é luz (cor chapada, sem sombra)
  if (ap.aceso) for (const m of of.mats) if (!m.map) m.userData.emissivoBase = m.color.clone().multiplyScalar(0.6);

  const raiz = new THREE.Group();
  raiz.name = `rig:${visual.nome}`;
  mt.corpo.scale.setScalar(escala);
  raiz.add(mt.corpo);
  const sombra = criarSombra(mt.raioSombra * escala);
  raiz.add(sombra);

  const anim = new Animador();
  let trocas = anim.trocas;
  const poseDe = novaPose();
  const poseAlvo = novaPose();
  const pose = novaPose();
  const fx: EfeitosAnim = { branco: 0, brilho: 0, escuro: 0, rastro: 0 };
  const tinta = new THREE.Color('#000000');
  let forcaTinta = 0;
  const tema = new THREE.Color(visual.cor);
  let relogio = aleatorio(visual.nome.length, 7) * 10;
  let descartado = false;

  // mola do balanço secundário
  const mola = new THREE.Vector3();
  const velMola = new THREE.Vector3();
  const posAnt = new THREE.Vector3();
  let temPosAnt = false;

  const expressao = (e: Expressao) => {
    if (!mt.rosto) return;
    const i = EXPRESSOES.indexOf(e);
    mt.rosto.tex.offset.set((i % 3) / 3, 1 - (Math.floor(i / 3) + 1) / 2);
  };
  expressao('neutro');

  const aplicar = (dt: number) => {
    const J = mt.juntas;
    for (const j of JUNTAS) { const r = pose.c[j]; J[j].rotation.set(r[0], r[1], r[2]); }
    const p = pose.c.pos; const r = pose.c.rot;
    const fator = (besta ? 0.8 : 1) * escala;
    mt.corpo.position.set(p[0] * fator, p[1] * fator, p[2] * fator);
    mt.corpo.rotation.set(r[0], r[1], r[2]);

    // prende os pés ao chão: mede o pé mais baixo no referencial do corpo e sobe/desce o quadril
    let y = mt.quadrilY;
    if (mt.flutua) y += 0.05 * Math.sin(relogio * 2.1);
    mt.juntas.quadril.position.y = y;
    if (mt.pes.length && pose.solto < 0.999) {
      mt.corpo.updateWorldMatrix(true, true);
      let min = Infinity;
      for (const pe of mt.pes) {
        pe.getWorldPosition(_v);
        mt.corpo.worldToLocal(_v);
        if (_v.y < min) min = _v.y;
      }
      mt.juntas.quadril.position.y = y + (mt.tornozelo - min) * (1 - pose.solto);
    }

    // balanço secundário: a mola persegue a velocidade da cabeça (no referencial do rig) com atraso e ultrapassagem
    mt.ancoras.cabeca.getWorldPosition(_v);
    if (temPosAnt && dt > 1e-4) {
      _v2.copy(_v).sub(posAnt).divideScalar(dt);
      if (_v2.lengthSq() > 64) _v2.setLength(8);
      _v2.applyAxisAngle(THREE.Object3D.DEFAULT_UP, -yawMundo(raiz)).multiplyScalar(-0.13);
      if (_v2.lengthSq() > 0.64) _v2.setLength(0.8);
      const h = Math.min(dt, 1 / 30);
      velMola.x += ((_v2.x - mola.x) * 130 - velMola.x * 9) * h;
      velMola.y += ((_v2.y - mola.y) * 130 - velMola.y * 9) * h;
      velMola.z += ((_v2.z - mola.z) * 130 - velMola.z * 9) * h;
      mola.addScaledVector(velMola, h);
    }
    posAnt.copy(_v);
    temPosAnt = true;
    for (const b of mt.balancos) {
      _v2.crossVectors(b.dir, mola);
      const ang = Math.min(1.1, _v2.length() * b.ganho * 2.2);
      if (ang > 1e-4) _q.setFromAxisAngle(_v2.normalize(), ang); else _q.identity();
      b.obj.quaternion.copy(_q).multiply(b.base);
      const extra = (b.extra ? b.extra() : 0) + (b.onda ? Math.sin(relogio * 2.6 + b.fase) * b.onda : 0);
      if (extra) b.obj.rotateX(extra);
    }
    mt.cauda.forEach((seg, i) => {
      seg.rotation.x = (i === 0 ? 0.55 : 0.12) + mola.z * 0.5 - mola.y * 0.4;
      seg.rotation.y = Math.sin(relogio * (anim.anim === 'guarda' ? 7 : 3) - i * 0.8) * 0.22 + mola.x * 0.8;
    });
  };

  const rig: Rig = {
    raiz,
    altura: mt.altura * escala,
    estilo: 'procedural',
    tocar: (a, opts) => anim.tocar(a, opts),
    olharPara: (x, z) => olharRaiz(raiz, x, z),
    ancora(a: Ancora, alvo = new THREE.Vector3()) {
      if (a === 'pe') return raiz.localToWorld(alvo.set(mt.corpo.position.x, 0, mt.corpo.position.z));
      return mt.ancoras[a].getWorldPosition(alvo);
    },
    tingir(cor, forca = 1) {
      if (cor) { tinta.set(cor); forcaTinta = limitar(forca, 0, 1); } else forcaTinta = 0;
    },
    atualizar(dt) {
      if (descartado) return;
      relogio += dt;
      anim.avancar(dt);
      if (anim.trocas !== trocas) { trocas = anim.trocas; copiarPose(pose, poseDe); }
      if (besta) amostrarBesta(anim.anim, anim.t, anim.fase, anim.variante, poseAlvo);
      else amostrarHumanoide(anim.anim, anim.t, anim.fase, anim.variante, ataque, poseAlvo);
      misturarPose(poseDe, poseAlvo, curvas.sai(anim.desdeTroca / 0.14), pose);
      aplicar(dt);

      efeitosAnim(anim.anim, anim.fase, anim.t, fx);
      for (const m of of.mats) {
        m.emissive.copy(m.userData.emissivoBase as THREE.Color);
        if (forcaTinta > 0) m.emissive.add(_cor.copy(tinta).multiplyScalar(forcaTinta * 0.8));
        if (fx.brilho > 0) m.emissive.add(_cor.copy(tema).multiplyScalar(fx.brilho * 0.32));
        if (fx.branco > 0) m.emissive.lerp(BRANCO, fx.branco);
      }
      // expressão do rosto + piscadas
      let e = EXPR_POR_ANIM[anim.anim];
      if ((anim.anim === 'ataque' || anim.anim === 'investida' || anim.anim === 'conjurar') && anim.fase < 0.22) e = 'serio';
      if (e === 'neutro' && relogio % 3.4 < 0.12) e = 'piscar';
      expressao(e);
      if (mt.mandibula) {
        const f = anim.fase;
        const abre = anim.anim === 'ataque' ? (f > 0.3 && f < 0.45 ? 0.8 : 0)
          : anim.anim === 'conjurar' || anim.anim === 'vitoria' ? (f > 0.38 ? 0.55 : 0)
            : anim.anim === 'atingido' ? 0.45 : anim.anim === 'guarda' ? 0.18 : 0;
        mt.mandibula.rotation.x += (abre - mt.mandibula.rotation.x) * Math.min(1, dt * 30);
      }
      // sombra de mancha: segue o corpo e encolhe quando ele sobe
      const alto = Math.max(0, mt.corpo.position.y);
      const k = 1 / (1 + alto * 1.6);
      sombra.position.set(mt.corpo.position.x, 0.012, mt.corpo.position.z);
      sombra.scale.set(mt.raioSombra * escala * k, 1, mt.raioSombra * escala * 0.62 * k);
      sombra.material.opacity = 0.36 * k;
    },
    descartar() {
      if (descartado) return;
      descartado = true;
      anim.encerrar();
      raiz.removeFromParent();
      descartarArvore(raiz);
      if (mt.rosto) {
        mt.rosto.tex.dispose();
        cacheRostos.soltar(mt.rosto.chave);
      }
    },
  };
  // primeira pose já aplicada (a cena pode pedir âncoras antes do primeiro quadro)
  rig.atualizar(0, null as unknown as THREE.Camera);
  return rig;
}
