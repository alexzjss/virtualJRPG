// Atmosfera pintada do diorama: mar de névoa em volta do mapa (no lugar do vazio), anel de silhuetas chapadas ao fundo,
// névoa baixa em pinceladas que desliza sobre o chão e partículas lentas no ar (cinzas, pétalas, vaga-lumes).
// Nada aqui tem linha de contorno: o fundo é pintura, a linha é dos personagens.
import * as THREE from 'three';
import type { Clima, ZonaDef } from '../../shared/tipos';
import { tamanhoZona } from '../../shared/zonas';
import { rngPintura, texturaPinceladas } from './materiais';

export type HoraAtm = 'dia' | 'tarde' | 'noite';
interface Tons { nevoa: string; abismo: string; bruma: string; brumaOp: number; silhueta: string; particula: string; brilho: number }
const TONS: Record<HoraAtm, Tons> = {
  dia: { nevoa: '#aab6cc', abismo: '#8090aa', bruma: '#ffffff', brumaOp: 0.16, silhueta: '#4a5a78', particula: '#f4ead8', brilho: 1 },
  tarde: { nevoa: '#3a2c4a', abismo: '#2a2038', bruma: '#d88a78', brumaOp: 0.2, silhueta: '#1a1424', particula: '#ffb070', brilho: 1.6 },
  noite: { nevoa: '#141c3c', abismo: '#0e1430', bruma: '#6f8fd8', brumaOp: 0.24, silhueta: '#070a16', particula: '#cfe0ff', brilho: 1.5 },
};
const TONS_INTERIOR: Tons = { nevoa: '#0d0b18', abismo: '#08070f', bruma: '#6a58a8', brumaOp: 0.2, silhueta: '#050409', particula: '#ff8a5a', brilho: 2.2 };

/** pinceladas brancas horizontais sobre transparente (bruma), sem emenda */
function texturaBruma(): THREE.CanvasTexture {
  const T = 512;
  const c = document.createElement('canvas');
  c.width = c.height = T;
  const g = c.getContext('2d')!;
  const rng = rngPintura(31);
  for (let i = 0; i < 46; i++) {
    const x = rng() * T;
    const y = rng() * T;
    const l = 120 + rng() * 220;
    const a = 8 + rng() * 22;
    g.fillStyle = `rgba(255,255,255,${0.25 + rng() * 0.5})`;
    for (const ox of [-T, 0, T]) for (const oy of [-T, 0, T]) {
      g.beginPath();
      g.moveTo(x + ox - l / 2, y + oy);
      g.quadraticCurveTo(x + ox - l / 6, y + oy - a, x + ox + l / 2, y + oy - a * 0.15);
      g.quadraticCurveTo(x + ox + l / 8, y + oy + a * 0.7, x + ox - l / 2, y + oy);
      g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** faixa de silhuetas (branco sobre transparente; a cor vem do material): copas, pinheiros, serras e um torii aqui e ali */
function texturaSilhuetas(tema: string): THREE.CanvasTexture {
  const L = 2048;
  const A = 256;
  const c = document.createElement('canvas');
  c.width = L;
  c.height = A;
  const g = c.getContext('2d')!;
  const rng = rngPintura(tema.length * 13 + 5);
  g.fillStyle = '#ffffff';
  // serra ao fundo
  g.beginPath();
  g.moveTo(0, A);
  for (let x = 0; x <= L; x += 32) g.lineTo(x, 150 - Math.abs(Math.sin((x / L) * Math.PI * 6 + 1)) * 60 - Math.sin((x / L) * Math.PI * 22) * 10);
  g.lineTo(L, A);
  g.fill();
  // linha de árvores
  for (let x = 0; x < L; x += 26 + rng() * 30) {
    const base = 190 - rng() * 30;
    if (tema === 'vila' && rng() < 0.06) {
      // torii distante
      g.fillRect(x - 22, base - 70, 6, 90);
      g.fillRect(x + 16, base - 70, 6, 90);
      g.fillRect(x - 34, base - 78, 68, 8);
      g.fillRect(x - 26, base - 58, 52, 5);
    } else if (rng() < 0.55) {
      const h = 70 + rng() * 80;
      g.beginPath();
      g.moveTo(x - 20 - rng() * 10, base);
      g.lineTo(x, base - h);
      g.lineTo(x + 20 + rng() * 10, base);
      g.fill();
    } else {
      const r = 22 + rng() * 22;
      g.beginPath();
      g.arc(x, base - r * 1.4, r, 0, Math.PI * 2);
      g.arc(x - r * 0.7, base - r * 0.8, r * 0.7, 0, Math.PI * 2);
      g.arc(x + r * 0.7, base - r * 0.9, r * 0.75, 0, Math.PI * 2);
      g.fill();
      g.fillRect(x - 4, base - r, 8, r);
    }
  }
  g.fillRect(0, 186, L, A - 186);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

function texturaPonto(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.moveTo(16, 3); g.quadraticCurveTo(29, 14, 16, 29); g.quadraticCurveTo(5, 16, 16, 3); // pétala/cinza: gota chapada
  g.fill();
  return new THREE.CanvasTexture(c);
}

export interface Atmosfera {
  grupo: THREE.Group;
  /** cor da névoa da hora (a cena usa no Fog e no fundo) */
  corNevoa: THREE.Color;
  aplicarHora(h: HoraAtm): void;
  /** clima do mestre: chuva/tempestade em riscos de tinta, neve/cinzas em flocos chapados, neblina em camadas */
  aplicarClima(c: Clima): void;
  atualizar(dt: number, tempo: number, x: number, z: number): void;
  descartar(): void;
}

export function criarAtmosfera(zona: ZonaDef): Atmosfera {
  const { largura, profundidade } = tamanhoZona(zona);
  const interior = zona.tema !== 'vila' && zona.tema !== 'floresta';
  const grupo = new THREE.Group();
  grupo.name = 'atmosfera';
  const cx = largura / 2;
  const cz = profundidade / 2;
  const corNevoa = new THREE.Color();
  const descartaveis: { dispose(): void }[] = [];

  // --- mar de névoa no lugar do vazio ---
  const texAbismo = texturaPinceladas();
  texAbismo.repeat.set(14, 14);
  const matAbismo = new THREE.MeshBasicMaterial({ map: texAbismo });
  const abismo = new THREE.Mesh(new THREE.PlaneGeometry(520, 520).rotateX(-Math.PI / 2), matAbismo);
  abismo.position.set(cx, -2.58, cz);
  grupo.add(abismo);
  descartaveis.push(texAbismo, matAbismo, abismo.geometry);

  // --- anel de silhuetas ---
  let matAnel: THREE.MeshBasicMaterial | null = null;
  if (!interior) {
    const raio = Math.hypot(largura, profundidade) / 2 + 9;
    const tex = texturaSilhuetas(zona.tema);
    tex.repeat.set(3, 1);
    matAnel = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.5, side: THREE.BackSide, fog: false });
    const anel = new THREE.Mesh(new THREE.CylinderGeometry(raio, raio, 16, 72, 1, true), matAnel);
    anel.position.set(cx, 5.4, cz);
    grupo.add(anel);
    descartaveis.push(tex, matAnel, anel.geometry);
  }

  // --- névoa baixa ---
  const texBruma = texturaBruma();
  const lado = Math.max(largura, profundidade) + 60;
  texBruma.repeat.set(lado / 30, lado / 30);
  const matBruma = new THREE.MeshBasicMaterial({ map: texBruma, transparent: true, depthWrite: false, opacity: 0.2 });
  const bruma = new THREE.Mesh(new THREE.PlaneGeometry(lado, lado).rotateX(-Math.PI / 2), matBruma);
  bruma.position.set(cx, 0.28, cz);
  bruma.renderOrder = 2;
  const texBruma2 = texBruma.clone();
  texBruma2.needsUpdate = true;
  texBruma2.repeat.set(lado / 47, lado / 47);
  const matBruma2 = new THREE.MeshBasicMaterial({ map: texBruma2, transparent: true, depthWrite: false, opacity: 0.2 });
  const bruma2 = new THREE.Mesh(bruma.geometry, matBruma2);
  bruma2.position.set(cx, -2.2, cz);
  grupo.add(bruma, bruma2);
  descartaveis.push(texBruma, texBruma2, matBruma, matBruma2, bruma.geometry);

  // --- partículas lentas ---
  const N = 70;
  const pos = new Float32Array(N * 3);
  const fase = new Float32Array(N);
  const rng = rngPintura(zona.id.length * 97 + 3);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = (rng() - 0.5) * 34;
    pos[i * 3 + 1] = 0.3 + rng() * 5;
    pos[i * 3 + 2] = (rng() - 0.5) * 34;
    fase[i] = rng() * 20;
  }
  const geoP = new THREE.BufferGeometry();
  geoP.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const texP = texturaPonto();
  const matP = new THREE.PointsMaterial({ map: texP, size: zona.tema === 'floresta' ? 0.17 : 0.2, transparent: true, alphaTest: 0.4, depthWrite: false, toneMapped: false });
  const pontos = new THREE.Points(geoP, matP);
  pontos.frustumCulled = false;
  grupo.add(pontos);
  descartaveis.push(geoP, texP, matP);
  // floresta: vaga-lumes sobem e piscam; vila: pétalas/cinzas caem de lado; interior: brasas sobem
  const sobe = zona.tema !== 'vila';

  // --- clima do mestre (traço de anime, nunca partícula realista) ---
  // riscos de tinta para chuva/tempestade: traço fino e comprido, cor chapada
  const texTraco = (() => {
    const c = document.createElement('canvas');
    c.width = 32;
    c.height = 64;
    const g = c.getContext('2d')!;
    const grad = g.createLinearGradient(16, 0, 16, 64);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.35, 'rgba(255,255,255,.9)');
    grad.addColorStop(1, 'rgba(255,255,255,.15)');
    g.strokeStyle = grad;
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(24, 4);
    g.lineTo(9, 60);
    g.stroke();
    return new THREE.CanvasTexture(c);
  })();
  const NC = 320;
  const posC = new Float32Array(NC * 3);
  const faseC = new Float32Array(NC);
  for (let i = 0; i < NC; i++) {
    posC[i * 3] = (Math.random() - 0.5) * 36;
    posC[i * 3 + 1] = Math.random() * 14;
    posC[i * 3 + 2] = (Math.random() - 0.5) * 36;
    faseC[i] = Math.random() * 10;
  }
  const geoC = new THREE.BufferGeometry();
  geoC.setAttribute('position', new THREE.BufferAttribute(posC, 3));
  const matChuva = new THREE.PointsMaterial({ map: texTraco, size: 2.1, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false, color: '#b9cff8' });
  const chuva = new THREE.Points(geoC, matChuva);
  chuva.frustumCulled = false;
  chuva.visible = false;
  // segunda camada de riscos, mais perto da câmera (paralaxe): menos pontos, maiores e mais rápidos
  const NP2 = 90;
  const posC2 = new Float32Array(NP2 * 3);
  const faseC2 = new Float32Array(NP2);
  for (let i = 0; i < NP2; i++) {
    posC2[i * 3] = (Math.random() - 0.5) * 20;
    posC2[i * 3 + 1] = Math.random() * 12;
    posC2[i * 3 + 2] = (Math.random() - 0.5) * 20;
    faseC2[i] = Math.random() * 10;
  }
  const geoC2 = new THREE.BufferGeometry();
  geoC2.setAttribute('position', new THREE.BufferAttribute(posC2, 3));
  const matChuva2 = new THREE.PointsMaterial({ map: texTraco, size: 3.4, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false, color: '#d6e4ff' });
  const chuva2 = new THREE.Points(geoC2, matChuva2);
  chuva2.frustumCulled = false;
  chuva2.visible = false;
  // respingos chapados no chão: elipses claras que estalam perto do jogador
  const texRespingo = (() => {
    const c = document.createElement('canvas');
    c.width = 32;
    c.height = 32;
    const g = c.getContext('2d')!;
    g.strokeStyle = 'rgba(255,255,255,.95)';
    g.lineWidth = 2.5;
    g.beginPath();
    g.ellipse(16, 20, 11, 5.5, 0, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.moveTo(16, 2);
    g.lineTo(13, 12);
    g.stroke();
    g.beginPath();
    g.moveTo(9, 6);
    g.lineTo(12, 13);
    g.stroke();
    g.beginPath();
    g.moveTo(23, 6);
    g.lineTo(20, 13);
    g.stroke();
    return new THREE.CanvasTexture(c);
  })();
  const NR = 36;
  const posR = new Float32Array(NR * 3);
  const faseR = new Float32Array(NR);
  for (let i = 0; i < NR; i++) {
    posR[i * 3] = (Math.random() - 0.5) * 16;
    posR[i * 3 + 1] = 0.05;
    posR[i * 3 + 2] = (Math.random() - 0.5) * 16;
    faseR[i] = Math.random();
  }
  const geoR = new THREE.BufferGeometry();
  geoR.setAttribute('position', new THREE.BufferAttribute(posR, 3));
  const matRespingo = new THREE.PointsMaterial({ map: texRespingo, size: 0.42, transparent: true, opacity: 0.75, depthWrite: false, toneMapped: false, color: '#cdd9f4' });
  const respingos = new THREE.Points(geoR, matRespingo);
  respingos.frustumCulled = false;
  respingos.visible = false;
  // flocos chapados para neve/cinzas: reusa a gota de `texP` com cor própria
  const matFloco = new THREE.PointsMaterial({ map: texP, size: 0.18, transparent: true, alphaTest: 0.3, depthWrite: false, color: '#e8ecf4' });
  const flocos = new THREE.Points(geoC, matFloco); // mesma geometria: um sistema de cada vez
  flocos.frustumCulled = false;
  flocos.visible = false;
  grupo.add(chuva, chuva2, respingos, flocos);
  descartaveis.push(geoC, geoC2, geoR, texTraco, texRespingo, matChuva, matChuva2, matRespingo, matFloco);
  let clima: Clima = 'limpo';
  let horaAtual: HoraAtm = 'tarde';
  const NEVOA_CLIMA: Partial<Record<Clima, number>> = { neblina: 0.42, cinzas: 0.3, tempestade: 0.3, chuva: 0.24 };
  // céu carregado: abismo, silhuetas e névoa escurecem sob chuva/tempestade/neve
  const TINGE_CLIMA: Partial<Record<Clima, number>> = { chuva: 0.55, tempestade: 0.4, neve: 0.75, neblina: 0.8, cinzas: 0.85 };

  return {
    grupo,
    corNevoa,
    aplicarHora(h) {
      horaAtual = h;
      const t = interior ? TONS_INTERIOR : TONS[h];
      const tinge = TINGE_CLIMA[clima] ?? 1; // céu carregado escurece a cena
      corNevoa.set(t.nevoa).multiplyScalar(tinge);
      matAbismo.color.set(t.abismo).multiplyScalar(tinge);
      const extra = NEVOA_CLIMA[clima] ?? 0;
      matBruma.color.set(t.bruma);
      matBruma.opacity = Math.min(0.6, t.brumaOp + extra);
      matBruma2.color.set(t.bruma);
      matBruma2.opacity = Math.min(0.7, t.brumaOp * 1.3 + extra);
      matAnel?.color.set(t.silhueta).multiplyScalar(tinge);
      matP.color.set(zona.tema === 'floresta' && h !== 'dia' ? '#d8ff8a' : t.particula).multiplyScalar(t.brilho * tinge);
    },
    aplicarClima(c) {
      clima = c;
      const chove = c === 'chuva' || c === 'tempestade';
      chuva.visible = chove;
      chuva2.visible = chove;
      respingos.visible = chove;
      flocos.visible = c === 'neve' || c === 'cinzas';
      matChuva.size = c === 'tempestade' ? 2.6 : 2.1;
      matChuva2.size = c === 'tempestade' ? 4.2 : 3.4;
      matChuva.opacity = c === 'tempestade' ? 0.9 : 0.8;
      matFloco.size = c === 'neve' ? 0.24 : 0.16;
      matFloco.color.set(c === 'cinzas' ? '#8a8578' : '#e8ecf4');
      this.aplicarHora(horaAtual);
    },
    atualizar(dt, tempo, x, z) {
      texBruma.offset.set(tempo * 0.006, tempo * 0.0025);
      texBruma2.offset.set(-tempo * 0.004, tempo * 0.002);
      for (let i = 0; i < N; i++) {
        const k = i * 3;
        const f = fase[i];
        pos[k] += (Math.sin(tempo * 0.5 + f) * 0.25 + (sobe ? 0 : 0.35)) * dt;
        pos[k + 1] += (sobe ? 0.12 + 0.1 * Math.sin(tempo * 0.8 + f * 2) : -0.28) * dt;
        pos[k + 2] += Math.cos(tempo * 0.37 + f * 1.3) * 0.22 * dt;
        // a nuvem acompanha o jogador: quem sai da caixa volta pelo outro lado
        if (pos[k] - x > 17) pos[k] -= 34; else if (pos[k] - x < -17) pos[k] += 34;
        if (pos[k + 2] - z > 17) pos[k + 2] -= 34; else if (pos[k + 2] - z < -17) pos[k + 2] += 34;
        if (pos[k + 1] > 5.5) pos[k + 1] = 0.3; else if (pos[k + 1] < 0.2) pos[k + 1] = 5.4;
      }
      geoP.attributes.position.needsUpdate = true;
      // clima: chuva cai em diagonal em riscos; flocos descem devagar ondulando (em "dois", sem física)
      if (chuva.visible || flocos.visible) {
        const rapida = chuva.visible;
        const vy = clima === 'tempestade' ? 19 : rapida ? 13 : clima === 'cinzas' ? 0.55 : 0.9;
        const vx = clima === 'tempestade' ? -4.5 : rapida ? -2.6 : 0.5;
        for (let i = 0; i < NC; i++) {
          const k = i * 3;
          posC[k] += (vx + (rapida ? 0 : Math.sin(tempo * 1.3 + faseC[i]) * 0.5)) * dt;
          posC[k + 1] -= vy * dt;
          posC[k + 2] += (rapida ? 0 : Math.cos(tempo * 0.9 + faseC[i] * 2) * 0.4) * dt;
          if (posC[k + 1] < 0) posC[k + 1] = 12 + (faseC[i] % 3);
          if (posC[k] - x > 18) posC[k] -= 36; else if (posC[k] - x < -18) posC[k] += 36;
          if (posC[k + 2] - z > 18) posC[k + 2] -= 36; else if (posC[k + 2] - z < -18) posC[k + 2] += 36;
        }
        geoC.attributes.position.needsUpdate = true;
      }
      // camada próxima: riscos maiores e mais rápidos, caixa menor em volta do jogador (paralaxe)
      if (chuva2.visible) {
        const vy2 = clima === 'tempestade' ? 26 : 19;
        const vx2 = clima === 'tempestade' ? -7 : -4.2;
        for (let i = 0; i < NP2; i++) {
          const k = i * 3;
          posC2[k] += vx2 * dt;
          posC2[k + 1] -= vy2 * dt;
          if (posC2[k + 1] < 0) posC2[k + 1] = 11 + (faseC2[i] % 2);
          if (posC2[k] - x > 10) posC2[k] -= 20; else if (posC2[k] - x < -10) posC2[k] += 20;
          if (posC2[k + 2] - z > 10) posC2[k + 2] -= 20; else if (posC2[k + 2] - z < -10) posC2[k + 2] += 20;
        }
        geoC2.attributes.position.needsUpdate = true;
        // respingos estalam no chão em volta do jogador: ciclo curto, aparecem e somem
        for (let i = 0; i < NR; i++) {
          const k = i * 3;
          const f = faseR[i];
          const ciclo = (tempo * (clima === 'tempestade' ? 1.6 : 1.1) + f * 7) % 1;
          // visível só na fresta do ciclo; quando reseta, troca de lugar perto do jogador
          posR[k + 1] = ciclo < 0.18 ? 0.06 : -6;
          if (ciclo < dt * 1.7) {
            posR[k] = x + (Math.random() - 0.5) * 16;
            posR[k + 2] = z + (Math.random() - 0.5) * 16;
          }
        }
        geoR.attributes.position.needsUpdate = true;
      }
    },
    descartar() {
      grupo.removeFromParent();
      for (const d of descartaveis) d.dispose();
    },
  };
}
