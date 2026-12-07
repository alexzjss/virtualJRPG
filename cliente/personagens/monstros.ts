// Yokai de silhueta própria: o esqueleto gigante (Gashadokuro) e a aranha de cara de oni (Tsuchigumo).
// Usam as mesmas juntas e poses dos outros bonecos (humanoide e besta), só o corpo é outro.
import * as THREE from 'three';
import type { VisualPersonagem } from '../../shared/tipos';
import type { Aparencia } from './aparencias';
import { tom } from './comum';
import { geoMecha, osso, type Balanco, type Montagem, type Oficina, type V3 } from './corpo';
import { geoManto, geoMembroOrg, geoTubo, texTigre } from './formas';
import type { Junta } from './poses';

const CIMA = new THREE.Vector3(0, 1, 0);

/** Osso longo com as duas cabeças mais grossas, descendo da origem até -L. */
const geoOsso = (L: number, r: number, cabeca = 1.9) =>
  geoTubo([[0, 0, 0], [0, -L * 0.12, 0], [0, -L * 0.5, 0], [0, -L * 0.88, 0], [0, -L, 0]], [r * cabeca, r * 1.05, r * 0.8, r * 1.05, r * cabeca], 8, 14);

/**
 * Gashadokuro: esqueleto gigante curvado para a frente. Crânio com mandíbula solta e órbitas fundas com brasa,
 * coluna em vértebras, costelas arqueadas (vazio por dentro), braços até o chão com dedos longos, trapos pendurados.
 */
export function montarEsqueleto(_v: VisualPersonagem, ap: Aparencia, of: Oficina): Montagem {
  const corpo = new THREE.Group();
  corpo.name = 'corpo';
  const J = {} as Record<Junta, THREE.Object3D>;
  const balancos: Balanco[] = [];
  const o = of.mat(ap.pele);
  const o2 = of.mat(tom(ap.pele, -0.22));
  const breu = of.mat('#0d0b14');
  const brasa = of.mat(ap.olhos, ap.olhos);
  const trapo = of.mat('#1d1a28', undefined, THREE.DoubleSide, 'dobras');
  const esp = 0.011;
  const QY = 0.8;
  const balanco = (obj: THREE.Object3D, dir: V3, ganho: number, onda: number) => {
    balancos.push({ obj, base: obj.quaternion.clone(), dir: new THREE.Vector3(...dir).normalize(), ganho, onda, fase: balancos.length * 1.7 });
  };

  // juntas deslocadas para a frente: a postura curvada vem da própria estrutura
  J.quadril = osso('quadril', corpo, 0, QY, 0);
  J.coluna = osso('coluna', J.quadril, 0, 0.14, 0.05);
  J.peito = osso('peito', J.coluna, 0, 0.19, 0.15);
  J.pescoco = osso('pescoco', J.peito, 0, 0.27, 0.3);
  J.cabeca = osso('cabeca', J.pescoco, 0, 0.06, 0.13);

  // bacia
  for (const s of [-1, 1]) {
    const asa = of.peca(new THREE.SphereGeometry(0.14, 14, 10).scale(1, 0.95, 0.42), o, J.quadril, [s * 0.1, 0.0, -0.01], esp);
    asa.rotation.set(0.2, s * 0.5, s * 0.35);
  }
  of.peca(new THREE.ConeGeometry(0.07, 0.2, 8).rotateX(Math.PI), o2, J.quadril, [0, -0.06, -0.05], esp);
  // coluna: tubo curvo + vértebras salientes em cada trecho
  const trecho = (pai: THREE.Object3D, pts: V3[], n: number) => {
    of.peca(geoTubo(pts, [0.036], 8, 10), o2, pai, undefined, 0);
    const curva = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    for (let i = 0; i < n; i++) {
      const p = curva.getPointAt((i + 0.5) / n);
      const vt = of.peca(new THREE.SphereGeometry(0.052, 10, 8).scale(1.15, 0.6, 1.25), o, pai, [p.x, p.y, p.z - 0.012], 0.008);
      vt.rotation.x = -0.3;
    }
  };
  trecho(J.quadril, [[0, -0.02, -0.03], [0, 0.07, -0.01], [0, 0.14, 0.05]], 2);
  trecho(J.coluna, [[0, 0, 0], [0, 0.1, 0.05], [0, 0.19, 0.15]], 3);
  trecho(J.peito, [[0, 0, 0], [0, 0.12, 0.05], [0, 0.22, 0.16], [0, 0.27, 0.3]], 5);
  trecho(J.pescoco, [[0, 0, 0], [0, 0.04, 0.06], [0, 0.07, 0.13]], 2);

  // caixa torácica: costelas arqueadas da coluna ao esterno
  for (let i = 0; i < 6; i++) {
    const y = 0.27 - i * 0.052;
    const zc = 0.2 - i * 0.034;         // a coluna vai recuando para baixo
    const a = 0.2 + Math.sin(((i + 0.6) / 6) * Math.PI) * 0.1;
    const fecha = i < 4;               // as de baixo são flutuantes (não chegam ao esterno)
    for (const s of [-1, 1]) {
      const pts: V3[] = [[0, y + 0.02, zc - 0.03], [s * a * 0.75, y + 0.035, zc - 0.07], [s * a, y, zc + 0.08], [s * a * 0.78, y - 0.05, zc + 0.24]];
      if (fecha) pts.push([s * 0.035, y - 0.075, zc + 0.3]);
      of.peca(geoTubo(pts, fecha ? [0.024, 0.022, 0.02, 0.017, 0.013] : [0.022, 0.02, 0.016, 0.004], 7, 18), o, J.peito, undefined, 0.009);
    }
  }
  of.peca(geoTubo([[0, 0.22, 0.49], [0, 0.1, 0.45], [0, -0.02, 0.36]], [0.035, 0.03, 0.012], 8, 8, 0.5), o2, J.peito, undefined, 0.008);
  // clavículas e escápulas
  const OX = 0.36;
  const OY = 0.25;
  for (const s of [-1, 1]) {
    of.peca(geoTubo([[s * 0.02, 0.25, 0.46], [s * 0.2, 0.3, 0.3], [s * OX, OY + 0.02, 0.1]], [0.022, 0.02, 0.026], 7, 10), o, J.peito, undefined, 0.008);
    const esc = of.peca(new THREE.SphereGeometry(0.11, 10, 8).scale(1, 1.2, 0.3), o2, J.peito, [s * 0.2, 0.2, -0.02], 0.008);
    esc.rotation.set(-0.3, s * 0.4, s * 0.3);
  }

  // braços até o chão, mãos de dedos longos
  const LB = 0.44;
  const LA = 0.46;
  for (const [s, lado] of [[1, 'E'], [-1, 'D']] as const) {
    const braco = osso(`braco${lado}`, J.peito, s * OX, OY, 0.1);
    const ante = osso(`ante${lado}`, braco, 0, -LB, 0);
    const mao = osso(`mao${lado}`, ante, 0, -LA, 0);
    J[`braco${lado}`] = braco; J[`ante${lado}`] = ante; J[`mao${lado}`] = mao;
    of.peca(geoOsso(LB, 0.03), o, braco, undefined, esp);
    of.peca(geoOsso(LA, 0.02, 1.7), o, ante, [0.02, 0, 0], esp * 0.8);
    of.peca(geoOsso(LA, 0.017, 1.7), o2, ante, [-0.022, 0, 0.005], esp * 0.8);
    of.peca(new THREE.SphereGeometry(0.045, 10, 8).scale(1.2, 0.8, 0.7), o2, mao, [0, -0.02, 0], 0.008);
    // dedos: três falanges em garra
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * 0.026;
      const k = i === 0 || i === 4 ? 0.78 : 1;
      const polegar = i === (s > 0 ? 4 : 0);
      const pts: V3[] = polegar
        ? [[x, -0.03, 0.01], [x + s * 0.05, -0.08, 0.05], [x + s * 0.07, -0.15, 0.1]]
        : [[x, -0.04, 0], [x * 1.9, -0.13 * k, 0.012], [x * 2.5, -0.23 * k, 0.05], [x * 2.6, -0.3 * k, 0.12]];
      of.peca(geoTubo(pts, polegar ? [0.014, 0.012, 0.003] : [0.014, 0.013, 0.01, 0.002], 6, 12), o, mao, undefined, 0.007);
    }
  }

  // pernas
  const LC = 0.36;
  const LP = 0.34;
  const pes: THREE.Object3D[] = [];
  for (const [s, lado] of [[1, 'E'], [-1, 'D']] as const) {
    const coxa = osso(`coxa${lado}`, J.quadril, s * 0.12, -0.05, 0);
    const perna = osso(`perna${lado}`, coxa, 0, -LC, 0);
    const pe = osso(`pe${lado}`, perna, 0, -LP, 0);
    J[`coxa${lado}`] = coxa; J[`perna${lado}`] = perna; J[`pe${lado}`] = pe;
    pes.push(pe);
    of.peca(geoOsso(LC, 0.034), o, coxa, undefined, esp);
    of.peca(geoOsso(LP, 0.026, 1.7), o, perna, [0.012, 0, 0], esp * 0.8);
    of.peca(geoOsso(LP, 0.015, 1.6), o2, perna, [-0.03, 0, -0.01], esp * 0.7);
    of.peca(new THREE.SphereGeometry(0.045, 10, 8), o2, pe, [0, -0.01, -0.02], 0.008);
    for (let i = -1; i <= 1; i++) of.peca(geoTubo([[i * 0.022, -0.02, 0], [i * 0.04, -0.035, 0.1], [i * 0.05, -0.045, 0.19]], [0.016, 0.013, 0.004], 6, 8), o, pe, undefined, 0.007);
  }

  // crânio: calota, maçãs, órbitas fundas com brasa, nariz, dentes de cima e mandíbula solta
  const cab = J.cabeca;
  of.peca(new THREE.SphereGeometry(0.175, 20, 16).scale(0.94, 1.04, 1.2), o, cab, [0, 0.16, -0.03], esp);
  of.peca(new THREE.SphereGeometry(0.115, 16, 12).scale(1.12, 0.85, 0.9), o, cab, [0, 0.045, 0.115], esp);
  for (const s of [-1, 1]) {
    of.peca(new THREE.SphereGeometry(0.05, 10, 8).scale(1, 0.7, 0.9), o2, cab, [s * 0.125, 0.07, 0.085], 0.008);       // maçã do rosto
    of.peca(new THREE.SphereGeometry(0.07, 12, 10).scale(1.1, 1.2, 0.5), breu, cab, [s * 0.072, 0.13, 0.155], 0).rotation.z = s * 0.35;     // órbita
    of.peca(new THREE.SphereGeometry(0.02, 8, 6), brasa, cab, [s * 0.07, 0.13, 0.172], 0);
    // sobrancelha de osso: dá o olhar carregado
    of.peca(geoTubo([[s * 0.012, 0.185, 0.185], [s * 0.075, 0.215, 0.185], [s * 0.145, 0.185, 0.13]], [0.02, 0.024, 0.012], 6, 8), o, cab, undefined, 0.007);
  }
  of.peca(new THREE.ConeGeometry(0.03, 0.07, 3).rotateX(-0.25), breu, cab, [0, 0.07, 0.212], 0);
  const dente = new THREE.BoxGeometry(0.019, 0.04, 0.016);
  for (let i = 0; i < 9; i++) {
    const a = (i - 4) * 0.2;
    of.peca(dente, o, cab, [Math.sin(a) * 0.105, -0.035, 0.105 + Math.cos(a) * 0.105 - 0.01], 0.005).rotation.y = a;
  }
  const mandibula = osso('mandibula', cab, 0, 0.02, 0.0);
  of.peca(geoTubo([[-0.125, 0.03, 0.0], [-0.11, -0.07, 0.06], [-0.07, -0.115, 0.17], [0, -0.125, 0.215], [0.07, -0.115, 0.17], [0.11, -0.07, 0.06], [0.125, 0.03, 0.0]], [0.022, 0.028, 0.03, 0.034, 0.03, 0.028, 0.022], 8, 26), o, mandibula, undefined, esp * 0.8);
  for (let i = 0; i < 7; i++) {
    const a = (i - 3) * 0.23;
    of.peca(dente, o, mandibula, [Math.sin(a) * 0.092, -0.085, 0.1 + Math.cos(a) * 0.098], 0.005).rotation.y = a;
  }
  mandibula.rotation.x = 0.3;
  // faces encovadas
  for (const s of [-1, 1]) of.peca(new THREE.SphereGeometry(0.04, 8, 6).scale(0.6, 1.3, 0.5), breu, cab, [s * 0.1, 0.02, 0.15], 0);

  // trapos: manto rasgado nos ombros e farrapos na bacia
  const manto = osso('trapo', J.peito, 0, OY + 0.04, 0.02);
  of.peca(geoManto(1.0, -1.45, 1.45, OX + 0.05, 0.16, 0.25, 0.9, 7, 16, 7), trapo, manto, undefined, 0.009);
  balanco(manto, [0, -1, 0], 0.8, 0.04);
  for (const [a0, a1] of [[Math.PI - 1.1, Math.PI + 1.1], [-1.3, 1.3]] as const) {
    const g = osso('trapo', J.quadril, 0, 0.06, 0);
    of.peca(geoManto(0.5, a0, a1, 0.2, 0.13, 0.25, 0.5, 5, 10, 4), trapo, g, undefined, 0.009);
    balanco(g, [0, -1, 0], 0.7, 0.04);
  }
  for (const s of [-1, 1]) {
    const g = osso('trapo', J[s > 0 ? 'anteE' : 'anteD'], 0, -0.1, 0);
    of.peca(geoMecha(0.06, 0.4, 0.3).rotateX(Math.PI), trapo, g, undefined, 0.008);
    balanco(g, [0, -1, 0], 1.0, 0.07);
  }

  const pontoMao = osso('pontoMao', J.maoD, 0, -0.12, 0.02);
  const pontoArma = osso('pontoArma', J.maoD, 0, -0.3, 0.1);
  const pontoCabeca = osso('pontoCabeca', cab, 0, 0.12, 0.02);
  const pontoPeito = osso('pontoPeito', J.peito, 0, 0.14, 0.2);
  return {
    corpo, juntas: J, pes, tornozelo: 0.05, quadrilY: QY, altura: 1.82,
    balancos, cauda: [], mandibula, rosto: null,
    ancoras: { peito: pontoPeito, cabeca: pontoCabeca, mao: pontoMao, arma: pontoArma },
    raioSombra: 0.6, flutua: false,
  };
}

/**
 * Tsuchigumo: aranha de verdade com cara de oni. Abdômen inchado, cefalotórax baixo, oito pernas arqueadas com o joelho
 * acima do dorso, chifres, oito olhos em brasa e quelíceras de presa. Usa as juntas da besta: as pernas da frente e de trás
 * andam com as poses; as do meio só oscilam.
 */
export function montarAranha(_v: VisualPersonagem, ap: Aparencia, of: Oficina): Montagem {
  const corpo = new THREE.Group();
  corpo.name = 'corpo';
  const J = {} as Record<Junta, THREE.Object3D>;
  const balancos: Balanco[] = [];
  const casca = of.mat(ap.roupa);
  const escuro = of.mat(tom(ap.roupa, -0.45));
  const osseo = of.mat('#e4dcc6');
  const brasa = of.mat(ap.olhos, ap.olhos);
  const esp = 0.012;
  const QY = 0.46;

  J.quadril = osso('quadril', corpo, 0, QY, -0.28);
  J.coluna = osso('coluna', J.quadril, 0, 0, 0.28);
  J.peito = osso('peito', J.coluna, 0, 0.0, 0.24);
  J.pescoco = osso('pescoco', J.peito, 0, 0.02, 0.1);
  J.cabeca = osso('cabeca', J.pescoco, 0, 0.0, 0.1);

  // abdômen com marcas e fiandeiras; cefalotórax baixo
  of.peca(new THREE.SphereGeometry(0.44, 20, 14).scale(1, 0.82, 1.25), of.mat(ap.roupa, undefined, THREE.FrontSide, texTigre(ap.roupa, tom(ap.roupa, -0.6))), J.quadril, [0, 0.2, -0.46], esp);
  of.peca(new THREE.ConeGeometry(0.07, 0.2, 8).rotateX(-Math.PI / 2), escuro, J.quadril, [0, 0.1, -1.02], 0.008);
  of.peca(new THREE.SphereGeometry(0.1, 10, 8).scale(1.5, 0.5, 1), brasa, J.quadril, [0, 0.545, -0.42], 0.006);
  of.peca(new THREE.SphereGeometry(0.3, 18, 12).scale(1.1, 0.62, 1.25), casca, J.coluna, [0, 0.03, 0.08], esp);

  // cara de oni: testa larga, chifres, oito olhos, mandíbula de presas
  const cab = J.cabeca;
  of.peca(new THREE.SphereGeometry(0.19, 16, 12).scale(1.15, 0.9, 0.95), casca, cab, [0, 0.03, 0.02], esp);
  const gc = geoTubo([[0, 0, 0], [0.03, 0.1, 0.02], [0.07, 0.2, 0.0], [0.08, 0.32, -0.06]], [0.045, 0.036, 0.022, 0.003], 8, 10);
  for (const s of [-1, 1]) {
    const ch = of.peca(gc, osseo, cab, [s * 0.1, 0.14, 0.06], 0.009);
    ch.scale.x = s;
    // sobrancelha pesada
    of.peca(geoTubo([[s * 0.02, 0.1, 0.19], [s * 0.1, 0.14, 0.17], [s * 0.2, 0.09, 0.08]], [0.03, 0.034, 0.014], 6, 8), escuro, cab, undefined, 0.007);
    of.peca(new THREE.SphereGeometry(0.04, 10, 8).scale(1.3, 0.75, 0.5), brasa, cab, [s * 0.085, 0.055, 0.185], 0.006);
    of.peca(new THREE.SphereGeometry(0.022, 8, 6), brasa, cab, [s * 0.17, 0.05, 0.12], 0);
    of.peca(new THREE.SphereGeometry(0.02, 8, 6), brasa, cab, [s * 0.05, 0.125, 0.165], 0);
    of.peca(new THREE.SphereGeometry(0.017, 8, 6), brasa, cab, [s * 0.14, 0.115, 0.12], 0);
  }
  of.peca(new THREE.BoxGeometry(0.2, 0.05, 0.04), of.mat('#0d0b14'), cab, [0, -0.04, 0.19], 0);
  const dente = new THREE.ConeGeometry(0.014, 0.05, 5).rotateX(Math.PI);
  for (let i = -3; i <= 3; i++) of.peca(dente, osseo, cab, [i * 0.028, -0.035, 0.205], 0);
  const mandibula = osso('mandibula', cab, 0, -0.05, 0.08);
  for (const s of [-1, 1]) {
    of.peca(geoTubo([[s * 0.07, 0, 0.06], [s * 0.1, -0.08, 0.14], [s * 0.04, -0.2, 0.17]], [0.04, 0.032, 0.004], 7, 10), osseo, mandibula, undefined, 0.008);
  }
  // juba rala caindo para trás
  const crina = of.mat(ap.cabelo, undefined, THREE.DoubleSide);
  for (let i = 0; i < 7; i++) {
    const g = osso('mecha', cab, (i - 3) * 0.05, 0.16, -0.06);
    const dir = new THREE.Vector3((i - 3) * 0.12, 0.25, -1).normalize();
    g.quaternion.setFromUnitVectors(CIMA, dir);
    of.peca(geoMecha(0.06, 0.42 + (i % 2) * 0.1, 0.4), crina, g, undefined, 0.008);
    balancos.push({ obj: g, base: g.quaternion.clone(), dir, ganho: 0.8, onda: 0.05, fase: i * 1.3 });
  }

  // oito pernas: sobem até o joelho (acima do dorso) e descem ao chão
  const perna = (s: number, dz: number, alcance: number) => geoTubo(
    [[0, 0, 0], [s * 0.3, 0.3, dz * 0.25], [s * 0.6, 0.46, dz * 0.5], [s * (0.6 + alcance * 0.55), 0.05, dz * 0.8], [s * (0.6 + alcance), -QY + 0.01, dz]],
    [0.07, 0.058, 0.05, 0.034, 0.006], 8, 26,
  );
  const defs: [Junta | null, Junta | null, Junta | null, number, number, number][] = [
    ['bracoE', 'anteE', 'maoE', 0.36, 0.75, 0.55],
    [null, null, null, 0.18, 0.28, 0.75],
    [null, null, null, 0.0, -0.3, 0.75],
    ['coxaE', 'pernaE', 'peE', -0.18, -0.8, 0.6],
  ];
  for (const s of [-1, 1]) {
    for (const [a, b, c, z, dz, alc] of defs) {
      const raiz = osso('perna', J.coluna, s * 0.2, 0.02, z);
      of.peca(perna(s, dz, alc), casca, raiz, undefined, 0.011);
      // joelho marcado
      of.peca(new THREE.SphereGeometry(0.062, 8, 6), escuro, raiz, [s * 0.6, 0.46, dz * 0.5], 0.008);
      if (a && b && c) {
        const troca = (j: Junta) => (s > 0 ? j : (j.replace('E', 'D') as Junta));
        J[troca(a)] = raiz;
        J[troca(b)] = osso('meio', raiz);
        J[troca(c)] = osso('ponta', raiz, s * (0.6 + alc), -QY, dz);
      } else {
        balancos.push({ obj: raiz, base: raiz.quaternion.clone(), dir: new THREE.Vector3(s, 0.4, 0).normalize(), ganho: 0.15, onda: 0.07, fase: z * 9 + (s > 0 ? 0 : 1.6) });
      }
    }
  }

  const focinho = osso('pontoFocinho', cab, 0, -0.06, 0.26);
  return {
    corpo, juntas: J, pes: [], tornozelo: 0.05, quadrilY: QY, altura: 0.98,
    balancos, cauda: [], mandibula, rosto: null,
    ancoras: { peito: J.peito, cabeca: cab, mao: J.maoD, arma: focinho },
    raioSombra: 0.95, flutua: false,
  };
}

/**
 * Nue: corpo de tigre em postura de bote (peito baixo, garupa alta), cara de macaco vermelha com juba clara em volta,
 * cauda que é uma serpente viva. Juntas e poses da besta.
 */
export function montarNue(_v: VisualPersonagem, ap: Aparencia, of: Oficina): Montagem {
  const corpo = new THREE.Group();
  corpo.name = 'corpo';
  const J = {} as Record<Junta, THREE.Object3D>;
  const balancos: Balanco[] = [];
  const pelo = of.mat(ap.pele, undefined, THREE.FrontSide, texTigre(ap.pele));
  const liso = of.mat(ap.pele);
  const ventre = of.mat(tom(ap.pele, 0.35));
  const juba = of.mat('#d8d2c2', undefined, THREE.DoubleSide);
  const cara = of.mat('#a8443a');
  const breu = of.mat('#0d0b14');
  const osseo = of.mat('#e4dcc6');
  const brasa = of.mat(ap.olhos, ap.olhos);
  const esp = 0.012;
  const QY = 0.69;

  J.quadril = osso('quadril', corpo, 0, QY, -0.36);
  J.coluna = osso('coluna', J.quadril, 0, 0, 0.36);
  J.peito = osso('peito', J.coluna, 0, -0.1, 0.36);
  J.pescoco = osso('pescoco', J.peito, 0, 0.1, 0.15);
  J.cabeca = osso('cabeca', J.pescoco, 0, 0.08, 0.13);

  // garupa alta, tronco descendo, peito largo
  of.peca(new THREE.SphereGeometry(0.22, 16, 12).scale(1, 1, 1.25), pelo, J.quadril, [0, 0.01, 0.02], esp);
  const tronco = of.peca(new THREE.CylinderGeometry(0.2, 0.21, 0.6, 16).rotateX(Math.PI / 2), pelo, J.quadril, [0, -0.045, 0.38], esp);
  tronco.rotation.x = 0.14;
  of.peca(new THREE.SphereGeometry(0.25, 16, 12).scale(1.08, 1, 1.15), pelo, J.peito, [0, 0.01, 0], esp);
  of.peca(new THREE.SphereGeometry(0.14, 12, 8).scale(1, 0.7, 1.2), ventre, J.peito, [0, -0.15, 0.08], 0);
  of.peca(new THREE.SphereGeometry(0.15, 14, 10).scale(1, 1.05, 1), liso, J.pescoco, [0, 0.0, 0.0], esp);
  // olhos abertos nos ombros
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) of.peca(new THREE.SphereGeometry(0.022, 8, 6).scale(1.4, 0.8, 0.6), brasa, J.peito, [s * (0.24 - i * 0.02), 0.08 - i * 0.07, 0.1 + i * 0.03], 0).rotation.y = s * 1.2;

  // cabeça de macaco
  const cab = J.cabeca;
  of.peca(new THREE.SphereGeometry(0.135, 16, 12).scale(1, 0.98, 1), liso, cab, undefined, esp);
  of.peca(new THREE.SphereGeometry(0.108, 16, 12).scale(1.02, 1.12, 0.42), cara, cab, [0, -0.005, 0.1], 0.009);
  of.peca(new THREE.SphereGeometry(0.06, 12, 10).scale(1.25, 0.8, 0.8), of.mat('#c96a5a'), cab, [0, -0.05, 0.135], 0.008);
  of.peca(new THREE.BoxGeometry(0.09, 0.016, 0.02), breu, cab, [0, -0.06, 0.178], 0);
  for (const s of [-1, 1]) {
    of.peca(geoTubo([[s * 0.008, 0.045, 0.15], [s * 0.05, 0.068, 0.145], [s * 0.1, 0.04, 0.1]], [0.016, 0.02, 0.008], 6, 8), breu, cab, undefined, 0.006);
    of.peca(new THREE.SphereGeometry(0.02, 8, 6).scale(1.5, 0.8, 0.5), brasa, cab, [s * 0.045, 0.028, 0.142], 0);
    of.peca(new THREE.SphereGeometry(0.008, 6, 5), breu, cab, [s * 0.015, -0.03, 0.182], 0);
    of.peca(new THREE.SphereGeometry(0.04, 10, 8).scale(0.5, 1, 1), cara, cab, [s * 0.135, 0.02, 0.0], 0.007);
    of.peca(new THREE.ConeGeometry(0.012, 0.06, 5).rotateX(Math.PI), osseo, cab, [s * 0.035, -0.085, 0.165], 0.005);
  }
  const mandibula = osso('mandibula', cab, 0, -0.06, 0.05);
  of.peca(new THREE.SphereGeometry(0.055, 10, 8).scale(1.2, 0.5, 1.1), cara, mandibula, [0, -0.02, 0.085], 0.007);
  for (const s of [-1, 1]) of.peca(new THREE.ConeGeometry(0.01, 0.045, 5), osseo, mandibula, [s * 0.045, 0.01, 0.12], 0.005);
  // juba clara em volta da cara + crista escura no dorso
  const gj = [geoMecha(0.06, 0.2, 0.5), geoMecha(0.055, 0.26, 0.5)];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const g = osso('mecha', cab, Math.sin(a) * 0.1, Math.cos(a) * 0.1, 0.02);
    const dir = new THREE.Vector3(Math.sin(a), Math.cos(a) * 0.9, -0.55).normalize();
    g.quaternion.setFromUnitVectors(CIMA, dir);
    of.peca(gj[i % 2], juba, g, undefined, 0.008);
    balancos.push({ obj: g, base: g.quaternion.clone(), dir, ganho: 0.6, onda: 0.04, fase: i * 1.3 });
  }
  const crista = of.mat(ap.cabelo, undefined, THREE.DoubleSide);
  for (let i = 0; i < 7; i++) {
    const g = osso('mecha', J.quadril, 0, 0.2 - Math.max(0, i - 3) * 0.035, 0.1 + i * 0.11);
    const dir = new THREE.Vector3(0, 1, -0.8).normalize();
    g.quaternion.setFromUnitVectors(CIMA, dir);
    of.peca(geoMecha(0.05, 0.17, 0.4), crista, g, undefined, 0.008);
    balancos.push({ obj: g, base: g.quaternion.clone(), dir, ganho: 0.6, onda: 0.03, fase: i });
  }

  // patas de tigre: as da frente mais curtas e flexionadas (bote)
  const pes: THREE.Object3D[] = [];
  const pata = (nomes: [Junta, Junta, Junta], pai: THREE.Object3D, x: number, y: number, L0: number, L1: number, r: number) => {
    const a = osso(nomes[0], pai, x, y, 0);
    const b = osso(nomes[1], a, 0, -L0, 0);
    const c = osso(nomes[2], b, 0, -L1, 0);
    J[nomes[0]] = a; J[nomes[1]] = b; J[nomes[2]] = c;
    of.peca(new THREE.SphereGeometry(r * 1.15, 12, 10), pelo, a, undefined, 0);
    of.peca(geoMembroOrg(r * 1.1, r * 1.15, 0.3, r * 0.72, L0, 14), pelo, a, undefined, esp);
    of.peca(new THREE.SphereGeometry(r * 0.72, 10, 8), liso, b, undefined, 0);
    of.peca(geoMembroOrg(r * 0.72, r * 0.74, 0.3, r * 0.56, L1, 14), pelo, b, undefined, esp);
    of.peca(new THREE.SphereGeometry(0.075, 12, 8).scale(1, 0.7, 1.3), liso, c, [0, -0.0, 0.03], esp);
    for (let i = -1; i <= 1; i++) of.peca(new THREE.ConeGeometry(0.012, 0.07, 5).rotateX(1.9), osseo, c, [i * 0.035, -0.025, 0.125], 0.005);
    pes.push(c);
  };
  pata(['bracoE', 'anteE', 'maoE'], J.peito, 0.17, -0.1, 0.24, 0.2, 0.085);
  pata(['bracoD', 'anteD', 'maoD'], J.peito, -0.17, -0.1, 0.24, 0.2, 0.085);
  pata(['coxaE', 'pernaE', 'peE'], J.quadril, 0.15, -0.06, 0.31, 0.27, 0.095);
  pata(['coxaD', 'pernaD', 'peD'], J.quadril, -0.15, -0.06, 0.31, 0.27, 0.095);

  // cauda-serpente: sobe por cima do dorso e termina numa cabeça de cobra de boca aberta
  const cauda: THREE.Object3D[] = [];
  let pai: THREE.Object3D = J.quadril;
  const n = 9;
  const escama = of.mat('#3f5a4a', undefined, THREE.FrontSide, texTigre('#3f5a4a', '#16241e'));
  for (let i = 0; i < n; i++) {
    const seg = osso('cauda', pai, 0, i === 0 ? 0.1 : 0, i === 0 ? -0.2 : -0.15);
    const r0 = 0.06 - i * 0.0035;
    of.peca(new THREE.CylinderGeometry(r0, r0 - 0.0035, 0.17, 10).rotateX(Math.PI / 2), escama, seg, [0, 0, -0.075], 0.009);
    if (i === n - 1) {
      of.peca(new THREE.SphereGeometry(0.07, 12, 10).scale(1, 0.62, 1.5), of.mat('#3f5a4a'), seg, [0, 0.01, -0.21], 0.009);
      of.peca(new THREE.SphereGeometry(0.05, 10, 8).scale(1, 0.35, 1.3), of.mat('#a3122a'), seg, [0, -0.035, -0.23], 0.006);
      for (const s of [-1, 1]) {
        of.peca(new THREE.SphereGeometry(0.014, 6, 5), brasa, seg, [s * 0.04, 0.035, -0.24], 0);
        of.peca(new THREE.ConeGeometry(0.008, 0.05, 4).rotateX(Math.PI), osseo, seg, [s * 0.025, -0.02, -0.29], 0);
      }
    }
    cauda.push(seg);
    pai = seg;
  }

  const focinho = osso('pontoFocinho', cab, 0, -0.05, 0.2);
  return {
    corpo, juntas: J, pes, tornozelo: 0.05, quadrilY: QY, altura: 1.02,
    balancos, cauda, mandibula, rosto: null,
    ancoras: { peito: J.peito, cabeca: cab, mao: J.maoD, arma: focinho },
    raioSombra: 0.6, flutua: false,
  };
}
