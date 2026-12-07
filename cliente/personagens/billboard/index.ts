// Rig billboard HD-2D — o ÚNICO rig do jogo.
// ManifestoSprite (4 direções + poses desenhadas) → plano que gira só em Y para a câmera.
// Direção: frente / perfil (espelhado pelo lado) / costas, com histerese. Poses em "dois" (fps da
// pose, sem interpolação; impacto segurado). Pose ausente → 'parado' + animação procedural do plano.
// Sem manifesto nem sprites → silhueta de tinta de yokai gerada em canvas (reserva.ts).
import * as THREE from 'three';
import type { Ancora, AnimNome, Rig } from '../../nucleo/contratos';
import type { DirecaoSprite, PoseSprite, VisualPersonagem } from '../../../shared/tipos';
import { Animador, criarSombra, curvas, DURACAO, efeitosAnim, EM_LACO, lerp, limitar, olharRaiz, yawMundo, type EfeitosAnim } from '../comum';
import { amostrar, CHAVES_QUADRO, novoQuadro, type Quadro } from './animar';
import { cacheSprites, carregarSprite, escolherResolvida, manifestoDo, resolverManifesto, soltarManifesto, temPoseDesenhada, type CamadaResolvida, type PoseResolvida, type PosesResolvidas, type QuadroResolvido, type Sprite } from './carregar';
import { reservaDo, soltarReserva } from './reserva';
import { criarMaterial, GEO_PLANO, type MaterialSprite } from './material';
import { escolherDirecao, poseDeAnim, quadroIndex, type EscolhaDir } from './logica';

const _v = new THREE.Vector3();
const _c = new THREE.Vector3();
const { sai } = curvas;

interface CamadaMalha {
  pivo: THREE.Group;
  malha: THREE.Mesh<THREE.PlaneGeometry, MaterialSprite>;
  camada: CamadaResolvida;
  /** estado da mola de balanço */
  ang: number; vel: number;
  /** semente do vento */
  fase: number;
}

interface Camada {
  pivo: THREE.Group;
  malha: THREE.Mesh<THREE.PlaneGeometry, MaterialSprite>;
}

async function montar(visual: VisualPersonagem, poses: PosesResolvidas, altura: number, tema: THREE.Color, desenhada: (p: PoseSprite) => boolean, soltar: () => void): Promise<Rig> {
  const escala = altura / 1.7;
  const raiz = new THREE.Group();
  raiz.name = `rig:${visual.nome}`;
  const eixo = new THREE.Group();
  eixo.name = 'eixo';
  raiz.add(eixo);

  const criarCamada = (fantasma: boolean): Camada => {
    const pivo = new THREE.Group();
    const malha = new THREE.Mesh(GEO_PLANO, criarMaterial(fantasma, tema));
    malha.userData.compartilhada = true;
    malha.frustumCulled = false;
    pivo.add(malha);
    eixo.add(pivo);
    return { pivo, malha };
  };
  const principal = criarCamada(false);
  const fantasmas = [criarCamada(true), criarCamada(true)];
  fantasmas.forEach((f, i) => { f.pivo.visible = false; f.malha.renderOrder = -1 - i; });
  const camadas = [principal, ...fantasmas];

  // camadas separadas (cabelo/capa/arma) — filhas do PIVÔ do corpo (não da malha escalada):
  // acompanham a pose procedural e o espelho, mas mantêm escala própria em metros
  const grupoAtras = new THREE.Group();
  const grupoFrente = new THREE.Group();
  principal.pivo.add(grupoAtras, grupoFrente);
  grupoAtras.position.z = -0.02;
  grupoFrente.position.z = 0.02;
  let camadasVivas: CamadaMalha[] = [];
  let camadasDo: QuadroResolvido | null = null;
  const refazerCamadas = (q: QuadroResolvido | null) => {
    if (camadasDo === q) return;
    camadasDo = q;
    for (const c of camadasVivas) {
      c.malha.material.dispose();
      c.pivo.removeFromParent();
    }
    camadasVivas = [];
    for (const [i, c] of (q?.camadas ?? []).entries()) {
      const pivo = new THREE.Group();
      const malha = new THREE.Mesh(GEO_PLANO, criarMaterial(false, tema));
      malha.userData.compartilhada = true;
      malha.frustumCulled = false;
      const u = malha.material.uniforms;
      u.uMapa.value = c.sprite.tex;
      (u.uRect.value as THREE.Vector4).copy(c.rect);
      pivo.add(malha);
      (c.atras ? grupoAtras : grupoFrente).add(pivo);
      camadasVivas.push({ pivo, malha, camada: c, ang: 0, vel: 0, fase: i * 1.7 });
    }
  };

  // ---------- estado ----------
  let quadroAtual: QuadroResolvido | null = null;
  let espelhoAtual = false;
  let largura = altura * 0.5;
  let escalaPx = 1; // metros por px do quadro atual
  let rel = 0;
  const escolha: EscolhaDir = { dir: 'frente', espelho: false };
  let ladoTela = 1; // +1: virado para a direita da tela (âncoras)
  let ladoQueda = 1;
  let rastro = 0;
  const tinta = new THREE.Color();
  let forcaTinta = 0;
  let hitstop = 0;
  let rendererCanvas: HTMLCanvasElement | null = null;
  let descartado = false;
  let vento = 0;
  let velCamadas = 0; // estímulo da mola vindo do movimento do corpo

  /** Aplica o quadro no plano: textura, recorte e a escala/pivô que põe os pés na origem. */
  const usarQuadro = (q: QuadroResolvido, espelho: boolean) => {
    quadroAtual = q;
    escalaPx = altura / q.alturaPx;
    const lx = (q.rect.z - q.rect.x) * q.sprite.w;
    const ly = (q.rect.w - q.rect.y) * q.sprite.h;
    const larguraPlano = lx * escalaPx;
    const alturaPlano = ly * escalaPx;
    largura = larguraPlano;
    const espelhoK = espelho ? -1 : 1;
    for (const c of camadas) {
      const m = c.malha;
      m.scale.set(larguraPlano, alturaPlano, 1);
      // pés (pe, em px do recorte, y de cima) na origem do pivô; centro-x segue o pe mesmo espelhado
      m.position.set((lx / 2 - q.pe[0]) * escalaPx * espelhoK, -(ly - q.pe[1]) * escalaPx, 0);
      const u = m.material.uniforms;
      u.uMapa.value = q.sprite.tex;
      u.uSombra.value = q.sprite.sombra;
      (u.uRect.value as THREE.Vector4).copy(q.rect);
      u.uEspelho.value = espelho ? 1 : 0;
    }
    espelhoAtual = espelho;
    refazerCamadas(q);
    // âncoras das camadas: px do recorte → posição local no pivô do corpo (origem nos pés)
    for (const cv of camadasVivas) {
      const c = cv.camada;
      cv.pivo.position.set((c.ancora[0] - q.pe[0]) * escalaPx * espelhoK, (q.pe[1] - c.ancora[1]) * escalaPx, 0);
      const m = cv.malha;
      m.scale.set(c.larguraPx * escalaPx, c.alturaPxCamada * escalaPx, 1);
      // a peça gira pelo pivô dela (topo): desloca a malha abaixo do ponto de fixação
      m.position.set((c.larguraPx / 2 - c.pivo[0]) * escalaPx * espelhoK, -(c.alturaPxCamada - c.pivo[1]) * escalaPx, 0);
      m.material.uniforms.uEspelho.value = espelho ? 1 : 0;
    }
  };

  /** px do recorte → posição local do pivô do corpo (espelho já aplicado). */
  const pxParaLocal = (p: [number, number], q: QuadroResolvido, espelho: boolean, alvo: THREE.Vector3) => {
    alvo.set((p[0] - q.pe[0]) * escalaPx * (espelho ? -1 : 1), (q.pe[1] - p[1]) * escalaPx, 0.03);
    return alvo;
  };

  const raioSombra = 0.3 * escala;
  const sombra = criarSombra(raioSombra);
  raiz.add(sombra);

  const anim = new Animador();
  const q = novoQuadro();
  const qAnt = novoQuadro();
  const qDe = novoQuadro();
  let trocas = anim.trocas;
  const fx: EfeitosAnim = { branco: 0, brilho: 0, escuro: 0, rastro: 0 };

  /** Pose resolvida para a animação atual na direção atual; null = sem manifesto em tudo. */
  const poseAtual = (): { pd: PoseResolvida | null; desenhada: boolean } => {
    const pedido = poseDeAnim(anim.anim);
    const pd = escolherResolvida(poses, pedido.pose, escolha.dir);
    return { pd, desenhada: !!pd && desenhada(pedido.pose) };
  };

  const rig: Rig = {
    raiz,
    altura,
    estilo: 'billboard',
    tocar(a, opts) {
      if (a === 'caido') ladoQueda = ladoTela;
      return anim.tocar(a, opts);
    },
    /** congela o relógio da pose por ms (contrato Rig) */
    hitstop(ms: number) { hitstop = Math.max(hitstop, ms / 1000); },
    olharPara: (x, z) => olharRaiz(raiz, x, z),
    ancora(a: Ancora, alvo = new THREE.Vector3()) {
      const q0 = quadroAtual;
      const lado = ladoTela * (escolha.dir === 'frente' ? 1 : 0.6);
      if (a === 'pe') return raiz.localToWorld(alvo.set(sombra.position.x, 0, sombra.position.z));
      // âncoras da arte (px do recorte) quando existem; senão, estimativa pela altura
      if (q0) {
        if (a === 'mao' && q0.mao) return principal.pivo.localToWorld(pxParaLocal(q0.mao, q0, escolha.espelho, alvo));
        if (a === 'peito' && q0.peito) return principal.pivo.localToWorld(pxParaLocal(q0.peito, q0, escolha.espelho, alvo));
      }
      switch (a) {
        case 'peito': alvo.set(0, altura * 0.62, 0.02); break;
        case 'cabeca': alvo.set(0, altura * 0.9, 0.02); break;
        case 'mao': alvo.set(lado * altura * 0.2, altura * 0.56, 0.03); break;
        case 'arma': alvo.set(lado * altura * 0.33, altura * 0.6, 0.03); break;
      }
      return principal.pivo.localToWorld(alvo);
    },
    tingir(cor, forca = 1) {
      if (cor) { tinta.set(cor); forcaTinta = limitar(forca, 0, 1); } else forcaTinta = 0;
    },
    atualizar(dt, camera) {
      if (descartado) return;
      // hitstop: congela o relógio da pose (o resto do rig continua vivo)
      if (hitstop > 0) hitstop -= dt;
      else anim.avancar(dt);
      if (anim.trocas !== trocas) { trocas = anim.trocas; Object.assign(qDe, qAnt); }

      // ----- vira para a câmera (só em Y) e escolhe direção + espelho com histerese -----
      const yaw = yawMundo(raiz);
      if (camera) {
        raiz.getWorldPosition(_v);
        camera.getWorldPosition(_c);
        const paraCamera = Math.atan2(_c.x - _v.x, _c.z - _v.z);
        eixo.rotation.y = paraCamera - yaw;
        rel = Math.atan2(Math.sin(yaw - paraCamera), Math.cos(yaw - paraCamera));
        const nova = escolherDirecao(rel, escolha);
        escolha.dir = nova.dir;
        escolha.espelho = nova.espelho;
        const s = Math.sin(rel);
        if (Math.abs(s) > 0.16) ladoTela = s > 0 ? 1 : -1;
        // contorno com espessura constante ~2 px NA TELA: px de tela → metros → UV
        if (quadroAtual) {
          const canvasEl = rendererCanvas ?? (rendererCanvas = document.querySelector('canvas'));
          const alturaPxTela = canvasEl ? canvasEl.clientHeight : 900;
          const m11 = (camera as THREE.PerspectiveCamera).projectionMatrix?.elements[5] ?? 2.4;
          const dist = Math.max(0.5, _v.distanceTo(_c));
          const espM = (2 * 2.2 * dist) / (alturaPxTela * m11); // ~2,2 px de raio de halo
          const q0 = quadroAtual;
          const ly = (q0.rect.w - q0.rect.y) * q0.sprite.h;
          const alturaPlano = ly * escalaPx;
          for (const c of camadas) {
            (c.malha.material.uniforms.uHalo.value as THREE.Vector2)
              .set((espM / largura) * (q0.rect.z - q0.rect.x), (espM / alturaPlano) * (q0.rect.w - q0.rect.y));
          }
        }
      }

      // ----- pose e quadro -----
      const pedido = poseDeAnim(anim.anim);
      const { pd, desenhada: des } = poseAtual();
      const emLaco = EM_LACO.has(anim.anim);
      if (pd) {
        const dur = DURACAO[anim.anim] / Math.max(0.01, anim.vel);
        const laco = emLaco || (pd.laco && pedido.pose === 'parado');
        let i = quadroIndex(pd, anim.t * (pedido.vel ?? 1), dur, laco);
        if (pedido.reverso) i = pd.quadros.length - 1 - i;
        const quadro = pd.quadros[Math.max(0, Math.min(pd.quadros.length - 1, i))] ?? pd.quadros[0];
        if (quadro !== quadroAtual || escolha.espelho !== espelhoAtual) {
          const eraImpacto = pd.impacto !== undefined && i === pd.impacto && quadro !== quadroAtual;
          usarQuadro(quadro, escolha.espelho);
          // hitstop automático no quadro de impacto (golpe desenhado)
          if (eraImpacto && (anim.anim === 'ataque' || anim.anim === 'investida')) hitstop = 0.09;
        }
      }

      // ----- movimento: pose desenhada fica só nos quadros; pose ausente ganha o procedural -----
      if (!des) amostrar(anim.anim, anim.t, anim.fase, anim.variante, q);
      else novoQuadroZera(q, anim, pd);
      const k = sai(anim.desdeTroca / 0.12);
      if (k < 1) for (const c of CHAVES_QUADRO) q[c] = lerp(qDe[c], q[c], k);
      Object.assign(qAnt, q);

      // deslocamento: do referencial do personagem para o do eixo (que olha para a câmera)
      const e = -eixo.rotation.y;
      const cs = Math.cos(e); const sn = Math.sin(e);
      const lx = q.x * escala; const lz = q.z * escala;
      const px = lx * cs + lz * sn;
      const pz = -lx * sn + lz * cs;
      const sTela = Math.sin(rel); const cTela = Math.cos(rel);
      let giro = -q.inclina * (Math.abs(sTela) > 0.2 ? sTela : 0.2 * ladoTela) - q.inclinaLado * cTela + q.balanco;
      giro += q.deita * ladoQueda;
      const deitado = Math.min(1, Math.abs(q.deita) / 1.45);
      const prof = q.inclina * (1 - Math.abs(sTela));
      const p = principal.pivo;
      const posAntes = velCamadas;
      p.position.set(px, q.y * escala + deitado * largura * 0.2, pz);
      p.rotation.z = giro;
      p.scale.set(q.sx * (1 + Math.abs(prof) * 0.25), q.sy * (1 - prof * 0.2), 1);
      // estímulo das camadas: o quanto o corpo mexeu/girou neste quadro
      velCamadas = (Math.abs(giro) * 8 + Math.abs(q.y) * 20 + Math.abs(q.x) * 6) * (des ? 0.5 : 1);
      const estímulo = velCamadas - posAntes * 0.4;

      // ----- camadas secundárias (mola + vento) -----
      vento += dt;
      for (const cv of camadasVivas) {
        const alvo = (Math.sin(vento * 2.1 + cv.fase) * 0.06 + Math.sin(vento * 5.3 + cv.fase * 2) * 0.02 + estímulo * 0.4 - giro * 0.5) * cv.camada.balanco;
        cv.vel += (-30 * (cv.ang - alvo) - 7 * cv.vel) * dt;
        cv.ang += cv.vel * dt;
        cv.pivo.rotation.z = cv.ang * (escolha.espelho ? -1 : 1);
      }

      // ----- efeitos: piscar branco, brilho, escurecer, tingir, fantasmas -----
      efeitosAnim(anim.anim, anim.fase, anim.t, fx);
      const u = principal.malha.material.uniforms;
      u.uBranco.value = fx.branco;
      u.uEscuro.value = fx.escuro;
      (u.uBrilho.value as THREE.Color).copy(tema).multiplyScalar(fx.brilho * 0.32 + 0.05);
      (u.uTingir.value as THREE.Color).copy(tinta);
      u.uForca.value = forcaTinta;

      rastro += ((fx.rastro > 0 ? 1 : 0) - rastro) * Math.min(1, dt * (fx.rastro > 0 ? 30 : 7));
      let alvoRastro: THREE.Object3D = p;
      fantasmas.forEach((f, i) => {
        const g = f.pivo;
        g.visible = rastro > 0.03;
        if (!g.visible) {
          g.position.copy(p.position); g.rotation.z = p.rotation.z; g.scale.copy(p.scale);
        } else {
          const a = Math.min(1, dt * 13);
          g.position.lerp(alvoRastro.position, a);
          g.rotation.z += (alvoRastro.rotation.z - g.rotation.z) * a;
          g.scale.lerp(alvoRastro.scale, a);
          g.position.z = alvoRastro.position.z - 0.012;
        }
        f.malha.material.uniforms.uOpacidade.value = rastro * (i === 0 ? 0.5 : 0.28);
        alvoRastro = g;
      });

      // ----- sombra de mancha -----
      const alto = Math.max(0, q.y * escala);
      const ks = 1 / (1 + alto * 1.6);
      sombra.position.set(lx, 0.012, lz);
      const rs = raioSombra * (1 + deitado * 0.9) * ks;
      sombra.scale.set(rs, 1, rs * 0.62);
      sombra.material.opacity = 0.36 * ks;
    },
    descartar() {
      if (descartado) return;
      descartado = true;
      anim.encerrar();
      raiz.removeFromParent();
      for (const c of camadas) c.malha.material.dispose();
      refazerCamadas(null);
      sombra.material.dispose();
      soltar();
    },
  };

  /** Zera o quadro procedural mas mantém micro-respiração/balanço nas poses desenhadas. */
  function novoQuadroZera(qq: Quadro, a: Animador, pd0: PoseResolvida | null): void {
    qq.x = 0; qq.y = 0; qq.z = 0; qq.inclina = 0; qq.inclinaLado = 0; qq.balanco = 0; qq.deita = 0; qq.sx = 1; qq.sy = 1;
    if (a.anim === 'parado' || a.anim === 'guarda') qq.sy = 1 + 0.012 * Math.sin(a.t * 2.2);
    // pose desenhada em laço andar/correr: sobe e desce de leve (o desenho já traz o gesto)
    if ((a.anim === 'andar' || a.anim === 'correr') && pd0) qq.y = Math.abs(Math.sin(a.t * (pd0.fps > 0 ? pd0.fps : 8) * Math.PI)) * 0.02;
  }

  // quadro inicial
  const { pd } = poseAtual();
  if (pd?.quadros[0]) usarQuadro(pd.quadros[0], false);
  rig.atualizar(0, null as unknown as THREE.Camera);
  // hitstop chamável pela cena: rig.raiz.userData.hitstop(ms)
  raiz.userData.hitstop = (ms: number) => { hitstop = Math.max(hitstop, ms / 1000); };
  return rig;
}

/** Entrada do rig billboard: manifesto → legado (sprites frente/costas) → silhueta de yokai. Nunca rejeita. */
export async function criarBillboard(visual: VisualPersonagem): Promise<Rig> {
  const tema = new THREE.Color(visual.cor || '#8a93b8');
  const manifesto = await manifestoDo(visual);
  if (manifesto) {
    const altura = manifesto.altura || 1.7 * (visual.escala ?? 1);
    if (manifesto.cor) tema.set(manifesto.cor);
    const poses = await resolverManifesto(manifesto);
    const temPerfil = Object.values(manifesto.poses).some((d) => d && 'perfil' in d);
    // URLs usadas por este rig (para soltar do cache no descarte)
    const urls = new Set<string>();
    for (const dirs of Object.values(manifesto.poses)) {
      for (const pd of Object.values(dirs ?? {})) {
        for (const q of pd!.quadros) {
          urls.add(q.arquivo);
          for (const c of q.camadas ?? []) urls.add(c.arquivo);
        }
      }
    }
    const rig = await montar(visual, poses, altura, tema, (p) => temPoseDesenhada(manifesto, p), () => {
      soltarManifesto(visual.manifesto);
      for (const u of urls) cacheSprites.soltar(u);
    });
    rig.raiz.userData.temPerfil = temPerfil;
    return rig;
  }
  // reserva: yokai/personagem sem arte — silhueta de tinta com olhos brilhantes
  const poses = await reservaDo(visual);
  const altura = 1.7 * (visual.escala ?? 1);
  const rig = await montar(visual, poses, altura, tema, () => false, () => soltarReserva(visual));
  rig.raiz.userData.temPerfil = false;
  return rig;
}

// usada por index.ts como reserva visual mínima compartilhada
export { carregarSprite, type Sprite, type DirecaoSprite };
