// Objetos da zona: instancia os modelos por tipo (malha cel + contorno + partes emissivas), anima chamas, portais,
// cristais e tampas de baú, e lista as fontes de luz para o conjunto de luzes pontuais da cena.
import * as THREE from 'three';
import type { ObjetoZona, ZonaDef } from '../../shared/tipos';
import { NEVOA, type KitMateriais } from './materiais';
import { chaveModelo, criarModelo, geoChama, modeloBau } from './modelos';
import type { Enfeite } from './terreno';

export interface FonteLuz { x: number; y: number; z: number; cor: string; forca: number; fase: number }
export interface Objetos {
  grupo: THREE.Group;
  luzes: FonteLuz[];
  atualizar(tempo: number, dt: number): void;
  abrirBau(id: string): void;
  bauAberto(id: string): boolean;
  descartar(): void;
}

const EIXO_Y = new THREE.Vector3(0, 1, 0);

export function criarObjetos(zona: ZonaDef, kit: KitMateriais, enfeites: Enfeite[], alturaEm: (x: number, z: number) => number): Objetos {
  const grupo = new THREE.Group();
  grupo.name = 'objetos';
  const descartaveis: { dispose(): void }[] = [];
  const luzes: FonteLuz[] = [];
  const chamas: { x: number; y: number; z: number; tam: number; fase: number }[] = [];

  // --- agrupa por modelo ---
  const porChave = new Map<string, THREE.Matrix4[]>();
  const q = new THREE.Quaternion();
  const matriz = (x: number, y: number, z: number, rot: number, escala: number) =>
    new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(EIXO_Y, rot), new THREE.Vector3(escala, escala, escala));
  const juntar = (chave: string, m: THREE.Matrix4) => {
    const lista = porChave.get(chave);
    if (lista) lista.push(m);
    else porChave.set(chave, [m]);
  };
  const baus: ObjetoZona[] = [];
  const portais: ObjetoZona[] = [];
  zona.objetos.forEach((o, i) => {
    const y = alturaEm(o.x, o.z);
    const esc = o.escala ?? 1;
    if (o.tipo === 'bau') baus.push(o);
    if (o.tipo === 'portal') {
      portais.push(o);
      luzes.push({ x: o.x, y: y + 1.3, z: o.z, cor: '#9b6cff', forca: 0.9, fase: i });
    }
    if (o.tipo === 'cristal') luzes.push({ x: o.x, y: y + 0.8, z: o.z, cor: '#7f8cff', forca: 0.7 * esc, fase: i * 1.7 });
    if (o.tipo === 'tocha') luzes.push({ x: o.x, y: y + 1.8, z: o.z, cor: '#ffad5c', forca: 1, fase: i * 2.3 });
    if (o.tipo === 'casa') {
      // lanterna de papel no beiral: a luz quente da porta
      const r = o.rot ?? 0;
      luzes.push({ x: o.x + (-0.1 * Math.cos(r) + 2.1 * Math.sin(r)) * esc, y: y + 1.9 * esc, z: o.z + (0.1 * Math.sin(r) + 2.1 * Math.cos(r)) * esc, cor: '#ff9a5a', forca: 0.9, fase: i * 1.1 });
    }
    if (o.tipo === 'fogueira') luzes.push({ x: o.x, y: y + 0.9, z: o.z, cor: '#ff9a4a', forca: 1.5, fase: i });
    const chave = chaveModelo(o, zona.tema, i);
    if (chave) juntar(chave, matriz(o.x, y, o.z, o.rot ?? (o.tipo === 'pedra' ? i * 1.3 : 0), esc));
  });
  for (const e of enfeites) juntar(`enf:${e.chave}`, matriz(e.x, e.y, e.z, e.rot, e.escala));

  const p = new THREE.Vector3();
  for (const [chave, matrizes] of porChave) {
    const enfeite = chave.startsWith('enf:');
    const modelo = criarModelo(enfeite ? chave.slice(4) : chave);
    const n = matrizes.length;
    const instanciar = (geo: THREE.BufferGeometry, mat: THREE.Material, sombra: boolean) => {
      const inst = new THREE.InstancedMesh(geo, mat, n);
      matrizes.forEach((m, i) => inst.setMatrixAt(i, m));
      inst.instanceMatrix.needsUpdate = true;
      inst.castShadow = sombra;
      inst.receiveShadow = sombra && !modelo.macio;
      inst.computeBoundingSphere();
      grupo.add(inst);
      descartaveis.push(inst);
      return inst;
    };
    instanciar(modelo.geo, enfeite ? kit.celEnfeite : kit.cel, true);
    if (!modelo.semContorno) instanciar(kit.geoContorno(modelo.geo), enfeite ? kit.contornoEnfeite : kit.contorno, false);
    if (modelo.emissivo) {
      instanciar(modelo.emissivo, kit.emissivo, false);
      descartaveis.push(modelo.emissivo);
    }
    descartaveis.push(modelo.geo);
    for (const m of matrizes) {
      const esc = m.getMaxScaleOnAxis();
      for (const c of modelo.chamas ?? []) {
        p.set(c.x, c.y, c.z).applyMatrix4(m);
        chamas.push({ x: p.x, y: p.y, z: p.z, tam: c.tam * esc, fase: p.x * 3.1 + p.z * 1.7 });
      }
    }
  }

  // --- chamas ---
  let instChamas: THREE.InstancedMesh | null = null;
  if (chamas.length) {
    const g = geoChama();
    instChamas = new THREE.InstancedMesh(g, kit.emissivo, chamas.length);
    instChamas.frustumCulled = false;
    grupo.add(instChamas);
    descartaveis.push(g, instChamas);
  }

  // --- baús (tampa que abre) ---
  const tampas = new Map<string, { pivo: THREE.Group; aberto: boolean; ang: number }>();
  if (baus.length) {
    const mb = modeloBau();
    descartaveis.push(mb.corpo, mb.tampa);
    for (const o of baus) {
      const g = new THREE.Group();
      g.position.set(o.x, alturaEm(o.x, o.z), o.z);
      g.rotation.y = o.rot ?? 0;
      g.scale.setScalar(o.escala ?? 1);
      const corpo = new THREE.Mesh(mb.corpo, kit.cel);
      corpo.castShadow = true;
      corpo.add(new THREE.Mesh(kit.geoContorno(mb.corpo), kit.contorno));
      const pivo = new THREE.Group();
      pivo.position.copy(mb.dobradica);
      const tampa = new THREE.Mesh(mb.tampa, kit.cel);
      tampa.castShadow = true;
      tampa.add(new THREE.Mesh(kit.geoContorno(mb.tampa), kit.contorno));
      pivo.add(tampa);
      g.add(corpo, pivo);
      grupo.add(g);
      tampas.set(o.id, { pivo, aberto: false, ang: 0 });
    }
  }

  // --- véu dos portais ---
  let matPortal: THREE.ShaderMaterial | null = null;
  if (portais.length) {
    const g = new THREE.PlaneGeometry(1.5, 2.36);
    g.translate(0, 1.18, 0);
    matPortal = new THREE.ShaderMaterial({
      fog: true,
      side: THREE.DoubleSide,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTempo: kit.u.uTempo },
      vertexShader: /* glsl */ `
        varying vec2 vP;
        ${NEVOA.parsV}
        void main() {
          vP = position.xy;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          ${NEVOA.v}
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTempo;
        varying vec2 vP;
        ${NEVOA.parsF}
        void main() {
          // vão do arco: retângulo + meia-lua
          if (abs(vP.x) > 0.74) discard;
          if (vP.y > 1.6 && length(vec2(vP.x, vP.y - 1.6)) > 0.74) discard;
          vec2 c = vP - vec2(0.0, 1.25);
          float r = length(c * vec2(1.0, 0.7));
          float a = atan(c.y, c.x);
          float espiral = sin(a * 3.0 + r * 7.0 - uTempo * 2.2);
          float anel = sin(r * 11.0 - uTempo * 3.0);
          vec3 cor = mix(vec3(0.07, 0.03, 0.22), vec3(0.42, 0.2, 1.0), step(0.0, espiral));
          cor = mix(cor, vec3(0.75, 0.55, 1.6), step(0.72, anel) * step(0.2, espiral));
          cor = mix(cor, vec3(2.4, 2.1, 2.8), 1.0 - smoothstep(0.0, 0.24 + 0.04 * sin(uTempo * 4.0), r));
          gl_FragColor = vec4(cor, 1.0);
          ${NEVOA.f}
        }`,
    });
    descartaveis.push(g, matPortal);
    for (const o of portais) {
      const veu = new THREE.Mesh(g, matPortal);
      veu.position.set(o.x, alturaEm(o.x, o.z), o.z);
      veu.rotation.y = o.rot ?? 0;
      veu.scale.setScalar(o.escala ?? 1);
      grupo.add(veu);
    }
  }

  const m = new THREE.Matrix4();
  const esc = new THREE.Vector3();
  const pos = new THREE.Vector3();
  return {
    grupo,
    luzes,
    atualizar(tempo, dt) {
      if (instChamas) {
        chamas.forEach((c, i) => {
          const sy = c.tam * (1 + 0.16 * Math.sin(tempo * 11 + c.fase) + 0.08 * Math.sin(tempo * 23 + c.fase * 2));
          const sx = c.tam * (1 + 0.1 * Math.sin(tempo * 13 + c.fase * 3));
          q.setFromAxisAngle(EIXO_Y, tempo * 2 + c.fase);
          m.compose(pos.set(c.x + Math.sin(tempo * 9 + c.fase) * 0.012 * c.tam, c.y, c.z), q, esc.set(sx, sy, sx));
          instChamas!.setMatrixAt(i, m);
        });
        instChamas.instanceMatrix.needsUpdate = true;
      }
      for (const t of tampas.values()) {
        const alvo = t.aberto ? -1.9 : 0;
        if (Math.abs(alvo - t.ang) > 1e-3) {
          t.ang += (alvo - t.ang) * Math.min(1, dt * 9);
          t.pivo.rotation.x = t.ang;
        }
      }
    },
    abrirBau(id) {
      const t = tampas.get(id);
      if (t) t.aberto = true;
    },
    bauAberto: (id) => tampas.get(id)?.aberto ?? false,
    descartar() {
      grupo.removeFromParent();
      for (const d of descartaveis) d.dispose();
    },
  };
}
