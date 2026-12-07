// Cena de exploração em diorama HD-2D: monta a zona (terreno + objetos cel-shaded), move o grupo, cuida da câmera,
// da interação, dos inimigos visíveis e do pós-processamento (profundidade de campo, bloom, vinheta).
//
// Para o integrador: a cena devolvida tem o método extra `renderizar(renderer)`. O laço padrão
// (`renderer.render(cena.cena, cena.camera)`) funciona, mas sem pós-processamento; para o visual completo chame
// `cena.renderizar(ctx.renderer)` no lugar do render. Ver `CenaMundoDiorama`.
import * as THREE from 'three';
import type { CenaMundo, Contexto, DadosMundo } from '../nucleo/contratos';
import type { DirecaoCena, InimigoMundo, ObjetoZona, PosJogador, VistaJogador, VisualPersonagem } from '../../shared/tipos';
import { alturaChao, linhaDeVisao, raioObjeto, resolverColisao, zonaPorId } from '../../shared/zonas';
import { criarMateriais } from './materiais';
import { criarTerreno, paletaDoTema } from './terreno';
import { criarObjetos } from './objetos';
import { CameraDiorama } from './camera';
import { PosProcesso } from './pos';
import { Boneco } from './boneco';
import { criarAtmosfera } from './atmosfera';
import { VISUAIS_YOKAI } from '../personagens/yokai';

export type Hora = 'dia' | 'tarde' | 'noite';

/** A cena de mundo com os extras do diorama (o contrato `CenaMundo` continua valendo). */
export interface CenaMundoDiorama extends CenaMundo {
  /** desenha com pós-processamento (ou direto, no modo simples). Use no lugar de `renderer.render(cena, camera)`. */
  renderizar(renderer: THREE.WebGLRenderer): void;
  definirHora(h: Hora): void;
  hora(): Hora;
  /** true/false força o pós; 'auto' (padrão) desliga sozinho se o fps cair */
  definirPos(modo: boolean | 'auto'): void;
  posAtivo(): boolean;
  /** gira a câmera em passos de 45° */
  girarCamera(passos: number): void;
  /** some com o inimigo (equivale a marcar `derrotado` no InimigoMundo passado em DadosMundo) */
  derrotar(id: string): void;
  /** posição atual do personagem controlado */
  posicao(): PosJogador;
}

// visual de reserva dos inimigos, enquanto o motor não conhecer o id
const VISUAIS: Record<string, VisualPersonagem> = {
  'larva-de-hiruko': { nome: 'Larva de Hiruko', cor: '#8fd400', forma: 'besta', escala: 0.6, pele: '#b7c98a', roupa: '#6f8f2a' },
  carnical: { nome: 'Carniçal', cor: '#a8553f', forma: 'besta', escala: 0.9, pele: '#8f7a70', roupa: '#5a3a34', arma: 'garras' },
  acolito: { nome: 'Acólito', cor: '#9b2fd6', forma: 'humanoide', roupa: '#3a2452', cabelo: '#201530', pele: '#d9c7c0', arma: 'cajado' },
  'golem-de-selo': { nome: 'Golem de Selo', cor: '#c9a04a', forma: 'colosso', escala: 1.25, pele: '#8a8791', roupa: '#6a6578' },
  'kitsune-sombria': { nome: 'Kitsune Sombria', cor: '#7a5cff', forma: 'besta', pele: '#3a3358', roupa: '#272040' },
  ...VISUAIS_YOKAI,
  'satan-renascido': { nome: 'Satã Renascido', cor: '#d1123f', forma: 'colosso', escala: 1.6, pele: '#5a1a26', roupa: '#1a0f18', cabelo: '#0e0a0e' },
};
const CORES_NPC = ['#c98a5a', '#6fa0c8', '#b8c46a', '#c86f8a', '#8a7cc8', '#6ac8a8'];
const CABELOS_NPC = ['#d8d4d0', '#3a2a22', '#5a4030', '#22242e', '#8a5a34'];

interface Ambiente { fundo: string; ceu: string; solo: string; hemi: number; sol: string; solF: number; dir: [number, number, number]; luz: string; tochas: number }
// Episódio noturno: a tarde é um entardecer carmesim já escuro e a noite é luar índigo. Sombra fria e funda,
// luz quente só das lanternas (as tochas ganham força conforme escurece).
const AMBIENTES: Record<Hora, Ambiente> = {
  dia: { fundo: '#aab6cc', ceu: '#dfe8f6', solo: '#77806e', hemi: 1.45, sol: '#fff0d6', solF: 1.9, dir: [-0.55, 1, 0.5], luz: '#f4f2f0', tochas: 0.3 },
  tarde: { fundo: '#3a2c4a', ceu: '#8e7ab4', solo: '#3a2a46', hemi: 0.95, sol: '#ff8a52', solF: 2.3, dir: [-0.95, 0.42, 0.3], luz: '#c49aa8', tochas: 1 },
  noite: { fundo: '#141c3c', ceu: '#5266b8', solo: '#14162e', hemi: 1.0, sol: '#a8baff', solF: 1.7, dir: [0.5, 0.9, 0.4], luz: '#6f82cc', tochas: 1.25 },
};

const VEL_ANDAR = 3.3;
const VEL_CORRER = 6;
const RAIO = 0.3;

interface Inimigo {
  def: InimigoMundo; b: Boneco; marca: THREE.Sprite;
  estado: 'patrulha' | 'alerta' | 'perseguir' | 'voltar' | 'espera';
  t: number; ponto: number; casa: { x: number; z: number }; sumiu: boolean; alvoRede?: { x: number; z: number };
}
interface Npc { o: ObjetoZona; b: Boneco; nome: string; fala: string; rot: number }

function semente(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
function texturaMarca(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.font = '900 58px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = 9;
  g.strokeStyle = '#1c3038';
  g.strokeText('!', 32, 34);
  g.fillStyle = '#ffd23a';
  g.fillText('!', 32, 34);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export async function criarCenaMundo(ctx: Contexto, d: DadosMundo): Promise<CenaMundoDiorama> {
  const zona = d.zona;
  const interior = zona.tema !== 'vila' && zona.tema !== 'floresta';
  const cena = new THREE.Scene();
  const kit = criarMateriais();
  const terreno = criarTerreno(zona, kit);
  const altura = (x: number, z: number) => (terreno.ponte(x, z) ? 0.1 : alturaChao(zona, x, z));
  const objetos = criarObjetos(zona, kit, terreno.enfeites, altura);
  cena.add(terreno.grupo, objetos.grupo);
  const cam = new CameraDiorama(ctx.renderer.domElement);
  const camera = cam.camera;
  const descartaveis: { dispose(): void }[] = [];

  // ---------- luz, céu e névoa por hora do dia ----------
  const hemi = new THREE.HemisphereLight('#ffffff', '#444444', 1);
  const sol = new THREE.DirectionalLight('#ffffff', 1);
  sol.castShadow = true;
  sol.shadow.mapSize.set(2048, 2048);
  const sc = sol.shadow.camera;
  sc.left = -26; sc.right = 26; sc.top = 26; sc.bottom = -26; sc.near = 1; sc.far = 110;
  sol.shadow.bias = -0.0006;
  sol.shadow.normalBias = 0.04;
  cena.add(hemi, sol, sol.target);
  const fundo = new THREE.Color();
  cena.background = fundo;
  const nevoa = new THREE.Fog(fundo, 30, 90);
  cena.fog = nevoa;
  const dirSol = new THREE.Vector3();
  const focos: THREE.PointLight[] = [];
  for (let i = 0; i < 4; i++) {
    const l = new THREE.PointLight('#ffad5c', 0, 9, 1.5);
    focos.push(l);
    cena.add(l);
  }
  let forcaTochas = 1;
  let horaAtual: Hora = zona.hora ?? 'tarde';
  const atm = criarAtmosfera(zona);
  cena.add(atm.grupo);
  const sombrasAntes = { ligado: ctx.renderer.shadowMap.enabled, tipo: ctx.renderer.shadowMap.type };
  ctx.renderer.shadowMap.enabled = true;
  ctx.renderer.shadowMap.type = THREE.PCFShadowMap;

  const corPoeira = new THREE.Color();
  const aplicarHora = (h: Hora) => {
    horaAtual = h;
    const a = AMBIENTES[h];
    atm.aplicarHora(h);
    kit.u.uLua.value = interior || h === 'dia' ? 0 : h === 'noite' ? 1 : 0.6;
    fundo.copy(atm.corNevoa);
    if (interior) {
      hemi.color.set('#8f88c8');
      hemi.groundColor.set('#1a1530');
      hemi.intensity = 1.1 + a.hemi * 0.2;
      sol.color.set('#8f9cff');
      sol.intensity = 0.8;
      dirSol.set(-0.3, 1, 0.45).normalize();
      kit.u.uLuz.value.set('#8d88c4');
      forcaTochas = 1;
    } else {
      hemi.color.set(a.ceu);
      hemi.groundColor.set(a.solo);
      hemi.intensity = a.hemi;
      sol.color.set(a.sol);
      sol.intensity = a.solF;
      dirSol.set(...a.dir).normalize();
      kit.u.uLuz.value.set(a.luz);
      forcaTochas = a.tochas;
    }
    corPoeira.set(paletaDoTema(zona.tema).caminho[2]).multiply(kit.u.uLuz.value);
    matPoeira.color.copy(corPoeira);
  };

  // ---------- efeitos pequenos: poeira, corte, marca "!" ----------
  const geoSombra = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2);
  const matSombra = new THREE.MeshBasicMaterial({ color: '#151a36', transparent: true, opacity: 0.3, depthWrite: false });
  const geoPoeira = new THREE.IcosahedronGeometry(0.13, 0);
  const matPoeira = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const poeira = new THREE.InstancedMesh(geoPoeira, matPoeira, 24);
  poeira.frustumCulled = false;
  const puffs = Array.from({ length: 24 }, () => ({ x: 0, y: -9, z: 0, vida: 1, vx: 0, vz: 0 }));
  let proxPuff = 0;
  const soltarPoeira = (x: number, y: number, z: number, n = 1) => {
    for (let i = 0; i < n; i++) {
      const p = puffs[proxPuff++ % puffs.length];
      p.x = x + (Math.random() - 0.5) * 0.3;
      p.y = y + 0.08;
      p.z = z + (Math.random() - 0.5) * 0.3;
      p.vx = (Math.random() - 0.5) * 0.8;
      p.vz = (Math.random() - 0.5) * 0.8;
      p.vida = 0;
    }
  };
  const geoCorte = new THREE.RingGeometry(0.75, 1.45, 14, 1, -Math.PI / 2 - 1.15, 2.3);
  const matCorte = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
  matCorte.color.setRGB(2.4, 2.2, 1.5);
  const corte = new THREE.Group();
  const corteMalha = new THREE.Mesh(geoCorte, matCorte);
  corteMalha.rotation.x = -Math.PI / 2;
  corte.add(corteMalha);
  corte.visible = false;
  let corteT = 1;
  const texMarca = texturaMarca();
  const matMarca = new THREE.SpriteMaterial({ map: texMarca, depthTest: false, fog: false });
  cena.add(poeira, corte);
  descartaveis.push(geoSombra, matSombra, geoPoeira, matPoeira, poeira, geoCorte, matCorte, texMarca, matMarca);
  aplicarHora(horaAtual);

  // ---------- personagens ----------
  const novoBoneco = (visual: VisualPersonagem) => new Boneco(visual, cena, geoSombra, matSombra);
  const meuId = d.meuId ?? (ctx.rede ? undefined : d.fichas[0]?.id);
  const grupo = new Map<string, Boneco>();
  const alvosRemotos = new Map<string, PosJogador>();
  const montagens: Promise<void>[] = [];
  d.fichas.forEach((f, i) => {
    const b = novoBoneco(f.visual);
    const p = d.posicoes.find((q) => q.id === f.id);
    const livre = resolverColisao(zona, (p?.x ?? zona.entrada.x) + (p ? 0 : i * 0.01), (p?.z ?? zona.entrada.z) + (p ? 0 : i * 0.5), RAIO);
    b.x = livre.x;
    b.z = livre.z;
    b.y = altura(b.x, b.z);
    b.dir = p?.dir ?? Math.PI;
    grupo.set(f.id, b);
    montagens.push(b.montar(ctx));
  });
  const eu = meuId ? grupo.get(meuId) : undefined;
  // sem personagem próprio (mestre): um ponto livre que a câmera segue
  const livre = { x: zona.entrada.x, z: zona.entrada.z };
  const seguidores = ctx.rede ? [] : [...grupo.entries()].filter(([id]) => id !== meuId).map(([, b]) => b);

  const npcs: Npc[] = [];
  for (const o of zona.objetos) {
    if (o.tipo !== 'npc') continue;
    const s = semente(o.id);
    const partes = /^([^:]{1,28}):\s*(.+)$/s.exec(o.texto ?? '');
    const nome = o.nome ?? (partes ? partes[1] : 'Morador');
    const b = novoBoneco(o.visual ?? {
      nome, cor: CORES_NPC[s % CORES_NPC.length], forma: 'humanoide', escala: (o.escala ?? 1) * (0.92 + ((s >> 4) % 10) / 100),
      roupa: CORES_NPC[(s >> 8) % CORES_NPC.length], cabelo: CABELOS_NPC[(s >> 12) % CABELOS_NPC.length], arma: 'nenhuma',
    });
    b.x = o.x;
    b.z = o.z;
    b.y = altura(o.x, o.z);
    b.dir = o.rot ?? 0;
    npcs.push({ o, b, nome, fala: partes ? partes[2] : o.texto ?? '...', rot: b.dir });
    montagens.push(b.montar(ctx));
  }

  const inimigos: Inimigo[] = [];
  for (const def of d.inimigos) {
    let visual: VisualPersonagem | undefined;
    try {
      visual = ctx.motor.inimigo(def.def)?.visual;
      if (visual && VISUAIS_YOKAI[def.def] && !visual.tracos?.length) visual = undefined;
    } catch {
      visual = undefined;
    }
    const b = novoBoneco(visual ?? VISUAIS[def.def] ?? { nome: def.def, cor: '#b0483a', forma: 'humanoide' });
    b.x = def.x;
    b.z = def.z;
    b.y = altura(b.x, b.z);
    b.dir = (semente(def.id) % 628) / 100;
    const marca = new THREE.Sprite(matMarca);
    marca.visible = false;
    marca.renderOrder = 10;
    cena.add(marca);
    const ini: Inimigo = { def, b, marca, estado: 'patrulha', t: (semente(def.id) % 100) / 60, ponto: 0, casa: { x: def.x, z: def.z }, sumiu: !!def.derrotado };
    b.visivel = !ini.sumiu;
    inimigos.push(ini);
    if (!ini.sumiu) montagens.push(b.montar(ctx));
  }
  await Promise.all(montagens);

  // ---------- estado do jogador ----------
  const vel = { x: 0, z: 0 };
  const trilha: { x: number; z: number }[] = [];
  let pausado = false;
  /** menu/mandala aberto: o herói fica parado, o resto do mundo segue (inimigos ainda podem encostar) */
  let travado = false;
  let tempo = 0;
  let distPasso = 0;
  let tPoeira = 0;
  let tEnvio = 0;
  let andandoEnviado = false;
  let recargaGolpe = 0;
  let janelaGolpe = 0;
  let rodaAntes = ctx.entrada.mouse.roda;
  let pediuInteragir = false;
  let pediuGolpe = false;
  let dicaAtual: string | undefined;
  let hudFeito = false;
  /** câmera do jogador assistido (mestre): quando definida, a câmera copia a vista dele */
  let camExterna: VistaJogador['camera'] | null = null;
  const alvoExterno = new THREE.Vector3();
  // diálogo local (sem rede)
  let dialogo: { travado: boolean; x: number; z: number } | null = null;
  const nomesZona = new Map<string, string>();
  const nomeZona = (id: string) => {
    let n = nomesZona.get(id);
    if (n === undefined) {
      n = zonaPorId(id)?.nome ?? id;
      nomesZona.set(id, n);
    }
    return n;
  };
  const cancelar = [
    ctx.entrada.aoPressionar('interagir', () => { pediuInteragir = true; }),
    ctx.entrada.aoPressionar('confirmar', () => { pediuGolpe = true; }),
  ];
  const px = () => (eu ? eu.x : livre.x);
  const pz = () => (eu ? eu.z : livre.z);
  cam.saltar(px(), eu?.y ?? 0, pz());

  const fecharDialogo = () => {
    if (!dialogo) return;
    dialogo = null;
    void ctx.ui.dialogo(null);
  };
  const abrirDialogo = (texto: string, quem?: string) => {
    const dlg = { travado: true, x: px(), z: pz() };
    dialogo = dlg;
    void ctx.ui.dialogo(texto, quem).then(() => {
      dlg.travado = false;
    });
  };

  const interagiveis = zona.objetos.filter((o) => o.tipo === 'placa' || o.tipo === 'npc' || o.tipo === 'bau' || o.tipo === 'portal' || o.tipo === 'fogueira');
  const dicaDe = (o: ObjetoZona): string => {
    if (o.tipo === 'placa') return 'E · Ler a placa';
    if (o.tipo === 'npc') return `E · Falar com ${npcs.find((n) => n.o === o)?.nome ?? 'alguém'}`;
    if (o.tipo === 'bau') return objetos.bauAberto(o.id) ? 'E · Olhar o baú' : 'E · Abrir o baú';
    if (o.tipo === 'fogueira') return 'E · Descansar na fogueira';
    return `E · Atravessar para ${o.destino ? nomeZona(o.destino.zona) : '?'}`;
  };
  const interagir = (o: ObjetoZona) => {
    api.aoInteragir?.(o.id);
    if (o.tipo === 'bau') {
      const novo = !objetos.bauAberto(o.id);
      objetos.abrirBau(o.id);
      if (novo) ctx.som('fx/clique', { volume: 0.5 });
      if (!ctx.rede) abrirDialogo(novo ? o.texto ?? 'Vazio. Só poeira e um cheiro doce de coisa velha.' : 'Não sobrou nada aqui dentro.');
    } else if (!ctx.rede && o.tipo === 'npc') {
      const n = npcs.find((v) => v.o === o);
      abrirDialogo(n?.fala ?? o.texto ?? '...', n?.nome);
    } else if (!ctx.rede && o.tipo === 'placa') {
      abrirDialogo(o.texto ?? '...');
    }
  };

  const encontro = (ini: Inimigo, vantagem: boolean) => {
    ini.estado = 'espera';
    ini.t = 3;
    ini.marca.visible = false;
    ini.b.animar('parado');
    if (vantagem) ini.b.golpe('atingido');
    else ini.b.golpe('ataque');
    api.aoEncontro?.(ini.def.id, vantagem);
  };

  // ---------- atualização ----------
  const vF = new THREE.Vector3();
  const vD = new THREE.Vector3();
  const mTmp = new THREE.Matrix4();
  const qTmp = new THREE.Quaternion();
  const eTmp = new THREE.Vector3();
  const pTmp = new THREE.Vector3();

  const andar = (b: Boneco, alvoX: number, alvoZ: number, velocidade: number, dt: number, raio: number): number => {
    const dx = alvoX - b.x;
    const dz = alvoZ - b.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.05) {
      b.animar('parado');
      return dist;
    }
    const passo = Math.min(dist, velocidade * dt);
    const r = resolverColisao(zona, b.x + (dx / dist) * passo, b.z + (dz / dist) * passo, raio);
    b.olhar(b.x + dx, b.z + dz);
    b.x = r.x;
    b.z = r.z;
    b.animar(velocidade > 4.4 ? 'correr' : 'andar');
    return dist;
  };

  const moverJogador = (dt: number) => {
    const eixo = dialogo?.travado || travado ? { x: 0, y: 0 } : ctx.entrada.eixo();
    cam.frente(vF);
    cam.direita(vD);
    const correndo = !travado && ctx.entrada.pressionada('correr');
    const vMax = eu ? (correndo ? VEL_CORRER : VEL_ANDAR) : 9;
    const ax = (vD.x * eixo.x + vF.x * eixo.y) * vMax;
    const az = (vD.z * eixo.x + vF.z * eixo.y) * vMax;
    // aceleração e freada curtas
    const taxa = (ax !== 0 || az !== 0 ? 26 : 34) * dt;
    const ex = ax - vel.x;
    const ez = az - vel.z;
    const em = Math.hypot(ex, ez);
    if (em <= taxa) {
      vel.x = ax;
      vel.z = az;
    } else {
      vel.x += (ex / em) * taxa;
      vel.z += (ez / em) * taxa;
    }
    if (!eu) {
      livre.x += vel.x * dt;
      livre.z += vel.z * dt;
      return;
    }
    const antesX = eu.x;
    const antesZ = eu.z;
    const r = resolverColisao(zona, eu.x + vel.x * dt, eu.z + vel.z * dt, RAIO);
    eu.x = r.x;
    eu.z = r.z;
    const rapidez = Math.hypot(eu.x - antesX, eu.z - antesZ) / Math.max(dt, 1e-4);
    const querAndar = Math.hypot(vel.x, vel.z) > 0.3;
    if (querAndar) eu.dir = Math.atan2(vel.x, vel.z);
    eu.animar(rapidez > 4.3 ? 'correr' : rapidez > 0.25 && querAndar ? 'andar' : 'parado');
    eu.y += (altura(eu.x, eu.z) - eu.y) * Math.min(1, dt * 14);

    // rastro para a fila de seguidores
    const ult = trilha[trilha.length - 1];
    if (!ult || Math.hypot(ult.x - eu.x, ult.z - eu.z) > 0.15) {
      trilha.push({ x: eu.x, z: eu.z });
      if (trilha.length > 80) trilha.shift();
    }
    // passos e poeira
    distPasso += rapidez * dt;
    if (distPasso > (rapidez > 4.3 ? 1.7 : 1.1)) {
      distPasso = 0;
      ctx.som('fx/passos', { volume: rapidez > 4.3 ? 0.35 : 0.22 });
    }
    tPoeira -= dt;
    if (rapidez > 4.3 && tPoeira <= 0) {
      tPoeira = 0.11;
      soltarPoeira(eu.x - Math.sin(eu.dir) * 0.25, eu.y, eu.z - Math.cos(eu.dir) * 0.25);
    }
    // avisa o app (10 Hz enquanto anda, e uma vez ao parar)
    tEnvio -= dt;
    const andando = rapidez > 0.25;
    if ((andando && tEnvio <= 0) || andando !== andandoEnviado) {
      tEnvio = 0.1;
      andandoEnviado = andando;
      api.aoMover?.({ id: meuId!, x: eu.x, z: eu.z, dir: eu.dir, andando });
    }
  };

  const moverGrupo = (dt: number) => {
    // offline: fila indiana pelo rastro do líder
    seguidores.forEach((b, k) => {
      const i = trilha.length - 1 - Math.round(((k + 1) * 1.15) / 0.15);
      if (i < 0) {
        b.animar('parado');
        return;
      }
      const alvo = trilha[i];
      const dist = Math.hypot(alvo.x - b.x, alvo.z - b.z);
      const v = dist > 2.2 ? VEL_CORRER + 1 : dist > 0.25 ? Math.min(VEL_CORRER, Math.max(VEL_ANDAR, dist * 5)) : 0;
      if (v === 0) b.animar('parado');
      else andar(b, alvo.x, alvo.z, v, dt, 0.2);
      b.y += (altura(b.x, b.z) - b.y) * Math.min(1, dt * 14);
    });
    // em rede: os outros ficam nas posições do servidor, interpoladas
    for (const [id, alvo] of alvosRemotos) {
      const b = grupo.get(id);
      if (!b || b === eu) continue;
      const k = Math.min(1, dt * 10);
      const dist = Math.hypot(alvo.x - b.x, alvo.z - b.z);
      if (dist > 6) {
        b.x = alvo.x;
        b.z = alvo.z;
      } else {
        b.x += (alvo.x - b.x) * k;
        b.z += (alvo.z - b.z) * k;
      }
      b.dir = alvo.dir;
      b.animar(alvo.andando || dist > 0.3 ? (dist > 1.2 ? 'correr' : 'andar') : 'parado');
      b.y += (altura(b.x, b.z) - b.y) * Math.min(1, dt * 14);
    }
  };

  const atualizarInimigos = (dt: number) => {
    const jx = px();
    const jz = pz();
    for (const ini of inimigos) {
      if (ini.sumiu) continue;
      const b = ini.b;
      if (ini.def.derrotado) {
        ini.sumiu = true;
        b.visivel = false;
        ini.marca.visible = false;
        soltarPoeira(b.x, b.y + 0.5, b.z, 8);
        continue;
      }
      const dx = jx - b.x;
      const dz = jz - b.z;
      const dist = Math.hypot(dx, dz);
      const ve = (): boolean => {
        if (!eu) return false;
        if (dist < 2.1) return true;
        if (dist > 7.5) return false;
        const ang = Math.atan2(dx, dz) - b.dir;
        if (Math.abs(Math.atan2(Math.sin(ang), Math.cos(ang))) > 1.05) return false;
        return linhaDeVisao(zona, b.x, b.z, jx, jz);
      };
      ini.t -= dt;
      if (ctx.rede) {
        // o servidor move; aqui só interpola e mostra o alerta
        if (ini.alvoRede) {
          const d0 = Math.hypot(ini.alvoRede.x - b.x, ini.alvoRede.z - b.z);
          if (d0 > 8) {
            b.x = ini.alvoRede.x;
            b.z = ini.alvoRede.z;
          } else if (d0 > 0.05) {
            b.olhar(ini.alvoRede.x, ini.alvoRede.z);
            b.x += (ini.alvoRede.x - b.x) * Math.min(1, dt * 8);
            b.z += (ini.alvoRede.z - b.z) * Math.min(1, dt * 8);
          }
          b.animar(d0 > 0.15 ? (d0 > 1.5 ? 'correr' : 'andar') : 'parado');
        }
        ini.marca.visible = ini.estado !== 'espera' && ve();
      } else if (ini.estado === 'patrulha' || ini.estado === 'voltar') {
        const rota = ini.def.patrulha;
        const alvo = ini.estado === 'voltar' || !rota?.length ? ini.casa : rota[ini.ponto % rota.length];
        if (ini.t <= 0) {
          const falta = andar(b, alvo.x, alvo.z, ini.estado === 'voltar' ? 2.4 : 1.4, dt, 0.35);
          if (falta < 0.15) {
            ini.t = 1 + (semente(ini.def.id) % 10) / 8;
            if (ini.estado === 'voltar') ini.estado = 'patrulha';
            else ini.ponto++;
            if (!rota?.length) ini.t = 1e9; // sem rota: fica de guarda
          }
        } else b.animar('parado');
        if (ve()) {
          ini.estado = 'alerta';
          ini.t = 0.45;
          ini.marca.visible = true;
          ini.marca.scale.setScalar(0.1);
          b.animar('parado');
          ctx.som('fx/chime', { volume: 0.3 });
        }
      } else if (ini.estado === 'alerta') {
        b.olhar(jx, jz);
        if (ini.t <= 0) ini.estado = 'perseguir';
      } else if (ini.estado === 'perseguir') {
        andar(b, jx, jz, 3.9, dt, 0.35);
        const longe = Math.hypot(b.x - ini.casa.x, b.z - ini.casa.z);
        if (dist > 11 || longe > 16) {
          ini.estado = 'voltar';
          ini.t = 0.8;
          ini.marca.visible = false;
          b.animar('parado');
        }
      } else if (ini.t <= 0) {
        ini.estado = 'voltar';
        ini.t = 0;
      }
      b.y += (altura(b.x, b.z) - b.y) * Math.min(1, dt * 14);
      if (ini.marca.visible) {
        const s = ini.marca.scale.x + (0.75 - ini.marca.scale.x) * Math.min(1, dt * 16);
        ini.marca.scale.setScalar(s);
        ini.marca.position.set(b.x, b.y + b.altura + 0.45 + Math.sin(tempo * 9) * 0.04, b.z);
      }
      // contato: o inimigo pega o grupo desprevenido
      if (eu && ini.estado !== 'espera' && dist < 0.8 + 0.25 * (b.visual.escala ?? 1)) encontro(ini, false);
    }
  };

  const golpear = () => {
    if (!eu || recargaGolpe > 0) return;
    recargaGolpe = 0.55;
    janelaGolpe = 0.22;
    eu.golpe('ataque');
    ctx.som('fx/lamina-movimento', { volume: 0.4 });
    corteT = 0;
    corte.visible = true;
    corte.position.set(eu.x, eu.y + 1, eu.z);
    corte.rotation.y = eu.dir;
  };
  const acertarGolpe = () => {
    if (!eu) return;
    for (const ini of inimigos) {
      if (ini.sumiu || ini.estado === 'espera') continue;
      const dx = ini.b.x - eu.x;
      const dz = ini.b.z - eu.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 2.0 + 0.3 * (ini.b.visual.escala ?? 1)) continue;
      const ang = Math.atan2(dx, dz) - eu.dir;
      if (Math.abs(Math.atan2(Math.sin(ang), Math.cos(ang))) > 1.3) continue;
      janelaGolpe = 0;
      ctx.som('fx/hit', { volume: 0.5 });
      soltarPoeira(ini.b.x, ini.b.y + 0.8, ini.b.z, 4);
      encontro(ini, true);
      return;
    }
  };

  const atualizarInteracao = () => {
    let melhor: ObjetoZona | undefined;
    let melhorD = 1.15;
    if (eu) {
      for (const o of interagiveis) {
        const dist = Math.hypot(o.x - eu.x, o.z - eu.z) - raioObjeto(o) * (o.tipo === 'portal' ? 0.4 : 1);
        if (dist < melhorD) {
          melhorD = dist;
          melhor = o;
        }
      }
    }
    const dica = melhor && !dialogo?.travado ? dicaDe(melhor) : undefined;
    if (dica !== dicaAtual || !hudFeito) {
      dicaAtual = dica;
      hudFeito = true;
      ctx.ui.mundo({ zona: zona.nome, grupo: d.fichas, dica });
    }
    if (dialogo && !dialogo.travado && (pediuInteragir || pediuGolpe || Math.hypot(px() - dialogo.x, pz() - dialogo.z) > 1.6)) {
      fecharDialogo();
      pediuInteragir = false;
      pediuGolpe = false;
    }
    if (travado) {
      pediuInteragir = false;
      pediuGolpe = false;
    }
    if (pediuInteragir && melhor && !dialogo) interagir(melhor);
    if (pediuGolpe && !dialogo) golpear();
    pediuInteragir = false;
    pediuGolpe = false;
  };

  const atualizarLuzes = () => {
    const jx = px();
    const jz = pz();
    const perto = objetos.luzes
      .map((l) => ({ l, d: Math.hypot(l.x - jx, l.z - jz) }))
      .sort((a, b) => a.d - b.d);
    focos.forEach((foco, i) => {
      const item = perto[i];
      if (!item || item.d > 22) {
        foco.intensity = 0;
        return;
      }
      const l = item.l;
      const tremor = 0.85 + 0.1 * Math.sin(tempo * 13 + l.fase) + 0.06 * Math.sin(tempo * 29 + l.fase * 3);
      foco.position.set(l.x, l.y, l.z);
      foco.color.set(l.cor);
      foco.intensity = 6 * l.forca * forcaTochas * tremor * (1 - THREE.MathUtils.smoothstep(item.d, 15, 22));
    });
  };

  const atualizarEfeitos = (dt: number) => {
    puffs.forEach((p, i) => {
      p.vida = Math.min(1, p.vida + dt / 0.5);
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.y += dt * 0.5;
      const s = Math.sin(p.vida * Math.PI) * (1 + p.vida);
      mTmp.compose(pTmp.set(p.x, p.y, p.z), qTmp, eTmp.setScalar(Math.max(0.0001, s)));
      poeira.setMatrixAt(i, mTmp);
    });
    poeira.instanceMatrix.needsUpdate = true;
    if (corte.visible) {
      corteT += dt / 0.2;
      const k = Math.min(1, corteT);
      corte.scale.setScalar(0.7 + 0.6 * (1 - (1 - k) * (1 - k)));
      corteMalha.rotation.z = (k - 0.5) * 1.2;
      matCorte.opacity = 1 - k * k;
      if (corteT >= 1) corte.visible = false;
    }
  };

  // ---------- pós-processamento e modo simples ----------
  let pos: PosProcesso | null = null;
  let modoPos: boolean | 'auto' = 'auto';
  let posLigado = true;
  let quadros = 0;
  let somaDt = 0;
  let relogio = performance.now();
  let inicio = relogio;
  let lentos = 0;
  const medirFps = () => {
    const agora = performance.now();
    const dtq = agora - relogio;
    relogio = agora;
    // quadros com intervalo enorme são aba em segundo plano ou engasgo de carga: não contam
    if (dtq > 200 || modoPos !== 'auto' || !posLigado || agora - inicio < 3000 || pausado || document.hidden) return;
    quadros++;
    somaDt += dtq;
    if (quadros < 90) return;
    const fps = (quadros * 1000) / somaDt;
    quadros = 0;
    somaDt = 0;
    lentos = fps < 38 ? lentos + 1 : 0;
    if (lentos >= 3) {
      posLigado = false;
      ctx.ui.aviso('fps baixo: modo simples (sem pós-processamento)');
    }
  };

  const api: CenaMundoDiorama = {
    cena,
    camera,
    atualizar(dt) {
      if (pausado) return;
      tempo += dt;
      kit.u.uTempo.value = tempo;
      const roda = ctx.entrada.mouse.roda;
      if (roda !== rodaAntes) {
        if (!travado) cam.zoom(roda - rodaAntes);
        rodaAntes = roda;
      }
      recargaGolpe -= dt;
      moverJogador(dt);
      moverGrupo(dt);
      atualizarInimigos(dt);
      atualizarInteracao();
      if (janelaGolpe > 0) {
        janelaGolpe -= dt;
        acertarGolpe();
      }
      for (const n of npcs) {
        if (eu && Math.hypot(eu.x - n.b.x, eu.z - n.b.z) < 4) n.b.olhar(eu.x, eu.z);
        else n.b.dir = n.rot;
      }
      const y = eu?.y ?? 0;
      if (camExterna) {
        // espectador: a câmera do mestre segue a vista do jogador assistido
        camera.position.lerp(pTmp.set(camExterna.pos[0], camExterna.pos[1], camExterna.pos[2]), Math.min(1, dt * 8));
        alvoExterno.lerp(vD.set(camExterna.alvo[0], camExterna.alvo[1], camExterna.alvo[2]), Math.min(1, dt * 8));
        camera.lookAt(alvoExterno);
        if (Math.abs(camera.fov - camExterna.fov) > 0.5) {
          camera.fov += (camExterna.fov - camera.fov) * Math.min(1, dt * 8);
          camera.updateProjectionMatrix();
        }
      } else cam.atualizar(dt, px(), y, pz());
      kit.u.uOclAlvo.value.set(px(), y + 1, pz());
      kit.u.uOclRaio.value = eu ? 1.25 : 0;
      terreno.definirJogador(px(), pz());
      nevoa.near = cam.distancia + (interior ? 5 : 9);
      nevoa.far = cam.distancia + (interior ? 34 : 58);
      // o sol acompanha o jogador (em passos de 2 m, para a sombra não tremer)
      const sx = Math.round(px() / 2) * 2;
      const sz = Math.round(pz() / 2) * 2;
      sol.target.position.set(sx, 0, sz);
      sol.position.set(sx + dirSol.x * 50, dirSol.y * 50, sz + dirSol.z * 50);
      atualizarLuzes();
      objetos.atualizar(tempo, dt);
      atm.atualizar(dt, tempo, px(), pz());
      atualizarEfeitos(dt);
      for (const b of grupo.values()) b.atualizar(dt, camera);
      for (const n of npcs) n.b.atualizar(dt, camera);
      for (const i of inimigos) if (!i.sumiu) i.b.atualizar(dt, camera);
      if (pos) pos.foco = cam.distancia;
    },
    renderizar(renderer) {
      medirFps();
      if (posLigado && modoPos !== false) {
        pos ??= new PosProcesso(renderer);
        pos.foco = cam.distancia;
        pos.renderizar(renderer, cena, camera);
      } else renderer.render(cena, camera);
    },
    redimensionar(l, a) {
      cam.redimensionar(l, a);
      kit.u.uPxMetro.value = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / Math.max(1, a);
    },
    sincronizar(posicoes, lista) {
      for (const p of posicoes) {
        if (p.id === meuId) {
          // a mesa pode mover a ficha sem mover (derrota → entrada, recusa de passo):
          // longe demais da posição local = teleporte, não eco do próprio andar
          if (eu && Math.hypot(p.x - eu.x, p.z - eu.z) > 2.5) {
            eu.x = p.x;
            eu.z = p.z;
            eu.y = altura(p.x, p.z);
            vel.x = 0;
            vel.z = 0;
            trilha.length = 0;
          }
          continue;
        }
        alvosRemotos.set(p.id, p);
      }
      for (const i of lista) {
        const ini = inimigos.find((v) => v.def.id === i.id);
        if (ini) ini.alvoRede = { x: i.x, z: i.z };
      }
    },
    pausar(p) {
      pausado = p;
      if (p) {
        vel.x = 0;
        vel.z = 0;
        eu?.animar('parado');
        ctx.ui.mundo(null); // o HUD de exploração sai debaixo do HUD de batalha
      } else {
        hudFeito = false; // reenvia o HUD no próximo tique
      }
    },
    travarJogador(sim) {
      travado = sim;
      if (sim) {
        vel.x = 0;
        vel.z = 0;
        eu?.animar('parado');
      }
    },
    async trocarEstilo() {
      const todos = [...grupo.values(), ...npcs.map((n) => n.b), ...inimigos.filter((i) => !i.sumiu).map((i) => i.b)];
      await Promise.all(todos.map((b) => b.montar(ctx)));
    },
    definirHora: aplicarHora,
    hora: () => horaAtual,
    definirPos(modo) {
      modoPos = modo;
      posLigado = modo !== false;
      lentos = 0;
      inicio = performance.now();
    },
    posAtivo: () => posLigado && modoPos !== false,
    girarCamera: (passos) => cam.girar(passos),
    derrotar(id) {
      const ini = inimigos.find((v) => v.def.id === id);
      if (ini) ini.def.derrotado = true;
    },
    posicao: () => ({ id: meuId ?? '', x: px(), z: pz(), dir: eu?.dir ?? 0, andando: Math.hypot(vel.x, vel.z) > 0.3 }),
    aplicarCena(c: DirecaoCena) {
      if (c.hora) aplicarHora(c.hora);
      if (c.clima) atm.aplicarClima(c.clima);
    },
    seguirCamera(cam2) {
      camExterna = cam2 ?? null;
      if (camExterna) alvoExterno.set(camExterna.alvo[0], camExterna.alvo[1], camExterna.alvo[2]);
      // ao soltar, a câmera volta ao alvo local sem salto
      if (!cam2) cam.saltar(px(), eu?.y ?? 0, pz());
    },
    cameraAtual(): VistaJogador['camera'] {
      const dir = vF;
      camera.getWorldDirection(dir);
      const alvo = dir.multiplyScalar(12).add(camera.position);
      return { pos: [camera.position.x, camera.position.y, camera.position.z], alvo: [alvo.x, alvo.y, alvo.z], fov: camera.fov };
    },
    descartar() {
      for (const f of cancelar) f();
      fecharDialogo();
      ctx.ui.mundo(null);
      for (const b of grupo.values()) b.descartar();
      for (const n of npcs) n.b.descartar();
      for (const i of inimigos) {
        i.b.descartar();
        i.marca.removeFromParent();
      }
      atm.descartar();
      terreno.descartar();
      objetos.descartar();
      kit.descartar();
      cam.descartar();
      pos?.descartar();
      sol.shadow.map?.dispose();
      for (const x of descartaveis) x.dispose();
      ctx.renderer.shadowMap.enabled = sombrasAntes.ligado;
      ctx.renderer.shadowMap.type = sombrasAntes.tipo;
      cena.clear();
    },
  };
  api.redimensionar(ctx.renderer.domElement.clientWidth || window.innerWidth, ctx.renderer.domElement.clientHeight || window.innerHeight);
  return api;
}
