// Vitrine: o mesmo personagem nos três estilos de rig, lado a lado, com todas as animações.
// Parâmetros de URL (para conferência/captura): ?fila=<id,id,...>&dist=<m> (só procedurais lado a lado) · ?fundo=papel · ?local=1 · ?p=<id>&anim=<AnimNome>&pausa=<s>&variante=<n>&cam=diorama&circulo=1&ancoras=1&tingir=1
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { materialCel } from '../cliente/nucleo/cel';
import type { AnimNome, Ancora, Rig } from '../cliente/nucleo/contratos';
import { criarRig } from '../cliente/personagens';
import { VISUAIS_YOKAI } from '../cliente/personagens/yokai';
import type { EstiloRig, VisualPersonagem } from '../shared/tipos';

const ESTILOS: EstiloRig[] = ['billboard', 'procedural', 'vrm'];
const NOME_ESTILO: Record<EstiloRig, string> = { billboard: 'billboard HD-2D', procedural: 'procedural', vrm: 'VRM' };
/** Prós e contras de cada estilo, para o usuário escolher. */
const NOTAS: Record<EstiloRig, [string, string]> = {
  billboard: ['é a arte original; leve; casa com a câmera diorama.',
    'uma pose por lado: a animação é só do plano (inclina, estica, desliza); em órbita livre parece papel; cada personagem novo pede arte nova.'],
  procedural: ['corpo inteiro animado com poses fortes; serve para qualquer personagem ou inimigo (4 formas); troca arma e cores sem arte; aguenta câmera próxima.',
    'desenho genérico: a roupa e o rosto vêm de regras (traje, cores, traços), não da arte original de cada personagem.'],
  vrm: ['qualidade de anime de verdade (rosto, expressões, cabelo com física) com as mesmas animações.',
    'precisa de um .vrm por personagem (VRoid Studio ou artista), ~10 MB cada; sem modelo próprio todos usam o mesmo modelo padrão.'],
};
const notas = (e: EstiloRig) => `<span class="notas"><span class="pro">+ ${NOTAS[e][0]}</span><span class="contra">− ${NOTAS[e][1]}</span></span>`;
const ANIMS: AnimNome[] = ['parado', 'andar', 'correr', 'guarda', 'ataque', 'conjurar', 'investida', 'atingido', 'aparar', 'esquivar', 'caido', 'erguer', 'vitoria'];
const ANCORAS: Ancora[] = ['pe', 'peito', 'cabeca', 'mao', 'arma'];
const DISTANCIA = 2.3;

// ---------- personagens ----------
/** Heróis de reserva, caso shared/exemplos (que depende de regras/ e grafo/) não carregue. */
const HEROIS_RESERVA: VisualPersonagem[] = [
  { nome: 'Shinkai', cor: '#f5c518', forma: 'humanoide', arma: 'katana', sprites: { frente: '/personagens/shinkai/frente.png', costas: '/personagens/shinkai/costas.png' } },
  { nome: 'Mikhail', cor: '#3ddc97', forma: 'humanoide', arma: 'revolver', sprites: { frente: '/personagens/mikhail-artes-batalha/frente.png', costas: '/personagens/mikhail-artes-batalha/costas.png' } },
  { nome: 'Thomas', cor: '#8fd400', forma: 'humanoide', arma: 'manoplas', sprites: { frente: '/characters/thomas-frente-sem-capa-v2.png', costas: '/characters/thomas-costas-sem-capa-v2.png' } },
];
/** Um inimigo de cada forma de corpo (só o samurai tem PNG; os outros caem para procedural no billboard e no VRM). */
const INIMIGOS: VisualPersonagem[] = [
  { nome: 'Satan Renascido', cor: '#d1123f', forma: 'humanoide', arma: 'katana', escala: 1.12, cabelo: '#1a1410', roupa: '#2b2622', pele: '#3a2c26',
    sprites: { frente: '/enemies/satan-renascido-frente.png', costas: '/enemies/satan-renascido-costas.png' } },
  { nome: 'Lobo de Cinzas', cor: '#ff5a2a', forma: 'besta', arma: 'garras', escala: 1.15 },
  { nome: 'Espectro do Véu', cor: '#7a5cff', forma: 'espectro', arma: 'nenhuma' },
  { nome: 'Colosso de Atlas', cor: '#c9a04a', forma: 'colosso', arma: 'nenhuma', escala: 1.45 },
];

async function carregarVisuais(): Promise<{ id: string; rotulo: string; visual: VisualPersonagem }[]> {
  let herois = HEROIS_RESERVA;
  const yokai = { ...VISUAIS_YOKAI };
  try {
    const [{ fichasExemplo }, { grafo }] = await Promise.all([import('../shared/exemplos'), import('../grafo')]);
    herois = fichasExemplo(grafo).map((f) => f.visual);
  } catch (erro) {
    console.warn('[vitrine] fichasExemplo indisponível, usando visuais de reserva', erro);
  }
  try {
    // visual oficial do bestiário, quando o motor já conhece o yokai (?local=1 força o visual da vitrine)
    const regras = await import('../regras');
    if (regras.motor && new URLSearchParams(location.search).get('local') !== '1') {
      for (const id of Object.keys(yokai)) {
        const def = regras.motor.inimigo(id);
        if (def?.visual?.tracos?.length) yokai[id] = def.visual;
      }
    }
  } catch (erro) {
    console.warn('[vitrine] bestiário indisponível, usando os yokai locais', erro);
  }
  const id = (n: string) => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, '-');
  return [
    ...herois.map((v) => ({ id: id(v.nome), rotulo: v.nome, visual: v })),
    ...Object.entries(yokai).map(([chave, v]) => ({ id: chave, rotulo: `${v.nome} (yokai · ${v.forma})`, visual: v })),
    ...INIMIGOS.map((v) => ({ id: id(v.nome), rotulo: `${v.nome} (${v.forma})`, visual: v })),
  ];
}

// ---------- palco ----------
const params = new URLSearchParams(location.search);
const canvas = document.getElementById('palco') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: params.has('pausa') });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;

const cena = new THREE.Scene();
cena.background = new THREE.Color('#0e1322');
// luz de episódio noturno: lua fria de cima/esquerda (define o corte da sombra) + ambiente azul chapado, sem degradê
const luz = new THREE.DirectionalLight('#eef0ff', 2.9);
luz.position.set(-5, 5.5, 2.6);
cena.add(luz, new THREE.AmbientLight('#8f9ad8', 0.9));

/** Fundo pintado em canvas: céu em faixas de pincel, lua grande e serras chapadas (sem linha: a linha é dos personagens). */
function texturaFundo(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const g = c.getContext('2d')!;
  const faixas = ['#0b0d18', '#10142a', '#172044', '#22305e', '#34406f', '#4b4a78'];
  faixas.forEach((cor, i) => {
    g.fillStyle = cor;
    g.beginPath();
    const y = (i / faixas.length) * 400;
    g.moveTo(0, y);
    for (let x = 0; x <= 1024; x += 64) g.lineTo(x, y + Math.sin(x * 0.011 + i * 2.1) * 14 + Math.sin(x * 0.037 + i) * 5);
    g.lineTo(1024, 512); g.lineTo(0, 512);
    g.fill();
  });
  g.fillStyle = '#e9e2d0';
  g.beginPath(); g.arc(700, 150, 74, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#cfc8c0';
  g.beginPath(); g.arc(722, 168, 20, 0, Math.PI * 2); g.arc(676, 126, 12, 0, Math.PI * 2); g.fill();
  // nuvens de pincel cortando a lua
  g.fillStyle = '#22305e';
  for (const [x, y, l] of [[560, 178, 260], [690, 208, 200], [120, 120, 300], [330, 250, 240]]) {
    g.beginPath(); g.ellipse(x, y, l / 2, 9, 0, 0, Math.PI * 2); g.ellipse(x + 40, y + 9, l / 3, 7, 0, 0, Math.PI * 2); g.fill();
  }
  ['#1b2444', '#131a33', '#0c1020'].forEach((cor, i) => {
    g.fillStyle = cor;
    g.beginPath();
    g.moveTo(0, 512);
    for (let x = 0; x <= 1024; x += 32) g.lineTo(x, 330 + i * 45 - Math.abs(Math.sin(x * 0.006 * (i + 1) + i * 1.7)) * (70 - i * 18) - Math.sin(x * 0.05 + i) * 6);
    g.lineTo(1024, 512);
    g.fill();
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const chao = new THREE.Mesh(new THREE.CylinderGeometry(7.5, 7.5, 0.3, 48), materialCel('#2a3154'));
chao.position.y = -0.15;
cena.add(chao);
const fundo = new THREE.Mesh(new THREE.CylinderGeometry(11, 11, 9, 48, 1, true, Math.PI * 0.5, Math.PI), new THREE.MeshBasicMaterial({ map: texturaFundo(), side: THREE.BackSide }));
fundo.position.y = 2.6;
cena.add(fundo);
// ?fundo=papel: prova de linha (fundo claro chapado, para conferir contorno e silhueta)
if (new URLSearchParams(location.search).get('fundo') === 'papel') {
  cena.background = new THREE.Color('#e9e2d0');
  fundo.visible = false;
  (chao.material as THREE.MeshToonMaterial).color.set('#cfc8b6');
}
ESTILOS.forEach((_, i) => {
  // marca de cada vaga no chão
  const disco = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.05, 0.05, 40), materialCel(['#3a4470', '#444f80', '#3a4470'][i]));
  disco.position.set((i - 1) * DISTANCIA, 0.0, 0);
  disco.position.y = -0.026;
  disco.visible = !new URLSearchParams(location.search).has('fila');
  cena.add(disco);
});

const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
const orbita = new OrbitControls(camera, canvas);
orbita.target.set(0, 0.55, 0);
orbita.maxPolarAngle = Math.PI * 0.52;
orbita.minDistance = 1.5;
orbita.maxDistance = 16;
let diorama = false;
function aplicarCamera(): void {
  document.body.classList.toggle('diorama', diorama);
  if (diorama) {
    // câmera diorama HD-2D: FOV baixo, inclinada ~35°, olhando de lado
    camera.fov = 30;
    const alvo = new THREE.Vector3(0, 0.3, 0);
    const dist = 11.5;
    const incl = THREE.MathUtils.degToRad(35);
    camera.position.set(alvo.x + 1.2, alvo.y + Math.sin(incl) * dist, alvo.z + Math.cos(incl) * dist);
    camera.lookAt(alvo);
    orbita.enabled = false;
  } else {
    camera.fov = 40;
    // ?olho=x,y,z&alvo=x,y,z posiciona a câmera livre (capturas)
    const num = (n: string, padrao: number[]) => params.get(n)?.split(',').map(Number) ?? padrao;
    const [ox, oy, oz] = num('olho', [0, 1.25, 7.6]);
    const [ax, ay, az] = num('alvo', [0, 0.55, 0]);
    camera.position.set(ox, oy, oz);
    orbita.target.set(ax, ay, az);
    orbita.enabled = true;
    orbita.update();
  }
  camera.updateProjectionMatrix();
}
function redimensionar(): void {
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', redimensionar);

// ---------- estado ----------
interface Vaga { estilo: EstiloRig; rig: Rig | null; centro: THREE.Vector3; legenda: HTMLDivElement; marcas: THREE.Mesh[] }
const geoMarca = new THREE.SphereGeometry(0.045, 10, 8);
const CORES_MARCA: Record<Ancora, string> = { pe: '#ffffff', peito: '#7fe3ff', cabeca: '#f5c518', mao: '#3ddc97', arma: '#ff5a2a' };
const vagas: Vaga[] = ESTILOS.map((estilo, i) => {
  const legenda = document.createElement('div');
  legenda.className = 'legenda';
  document.getElementById('legendas')!.append(legenda);
  const marcas = ANCORAS.map((a) => {
    const m = new THREE.Mesh(geoMarca, new THREE.MeshBasicMaterial({ color: CORES_MARCA[a], depthTest: false }));
    m.renderOrder = 10;
    m.visible = false;
    cena.add(m);
    return m;
  });
  return { estilo, rig: null, centro: new THREE.Vector3((i - 1) * DISTANCIA, 0, 0), legenda, marcas };
});

let animAtual: AnimNome = 'parado';
let variante = Number(params.get('variante') ?? 0) || 0;
let circulo = params.get('circulo') === '1';
let correndo = false;
let tingido = params.get('tingir') === '1';
let verAncoras = params.get('ancoras') === '1';
let anguloCirculo = 0;
// para onde os personagens olham quando não andam em círculo (0 = para a câmera inicial)
const GIROS: [string, number][] = [['frente', 0], ['perfil →', Math.PI / 2], ['costas', Math.PI], ['perfil ←', -Math.PI / 2]];
let giro = Math.max(0, GIROS.findIndex((g) => g[0].startsWith(params.get('giro') ?? 'frente')));
let geracao = 0;
let visualAtual: VisualPersonagem | null = null;
const pausa = params.has('pausa') ? Number(params.get('pausa')) : -1;
let tempoAnim = 0;

const botoesAnim = new Map<AnimNome, HTMLButtonElement>();
const marcarBotao = () => botoesAnim.forEach((b, a) => b.classList.toggle('ativo', a === animAtual));

function tocar(a: AnimNome): void {
  animAtual = a;
  tempoAnim = 0;
  marcarBotao();
  const minha = ++geracao;
  const fim = vagas.map((v) => v.rig?.tocar(a, { variante }) ?? Promise.resolve());
  // ao terminar uma animação de uma vez só nos três, o botão volta para o laço em que os rigs ficaram
  void Promise.all(fim).then(() => {
    if (minha !== geracao || ['parado', 'andar', 'correr', 'guarda', 'caido'].includes(a)) return;
    animAtual = a === 'erguer' ? 'parado' : lacoAtual;
    marcarBotao();
  });
  if (['parado', 'andar', 'correr', 'guarda', 'caido'].includes(a)) lacoAtual = a;
  if (a === 'erguer') lacoAtual = 'parado';
}
let lacoAtual: AnimNome = 'parado';

async function trocarPersonagem(visual: VisualPersonagem): Promise<void> {
  visualAtual = visual;
  for (const v of vagas) {
    v.rig?.descartar();
    v.rig = null;
    v.legenda.innerHTML = `<b>${NOME_ESTILO[v.estilo]}</b>carregando…${notas(v.estilo)}`;
  }
  await Promise.all(vagas.map(async (v) => {
    const rig = await criarRig(visual, v.estilo);
    if (visualAtual !== visual) { rig.descartar(); return; } // trocaram de personagem enquanto carregava
    v.rig = rig;
    rig.raiz.position.copy(v.centro);
    rig.raiz.rotation.y = GIROS[giro][1];
    cena.add(rig.raiz);
    const caiu = rig.estilo !== v.estilo;
    v.legenda.innerHTML = `<b>${NOME_ESTILO[v.estilo]}</b>${caiu ? `<span class="aviso">sem ${v.estilo === 'billboard' ? 'PNG' : 'modelo .vrm'} para este personagem → ${NOME_ESTILO[rig.estilo]}</span>` : `${rig.altura.toFixed(2)} m`}${notas(v.estilo)}`;
    if (tingido) rig.tingir(visual.cor, 0.6);
    void rig.tocar(lacoAtual);
  }));
  lacoAtual = circulo ? (correndo ? 'correr' : 'andar') : 'parado';
  tocar(lacoAtual);
}

// ---------- controles ----------
function montarControles(lista: { id: string; rotulo: string; visual: VisualPersonagem }[]): void {
  const sel = document.getElementById('personagem') as HTMLSelectElement;
  for (const p of lista) sel.add(new Option(p.rotulo, p.id));
  sel.addEventListener('change', () => { const p = lista.find((x) => x.id === sel.value); if (p) void trocarPersonagem(p.visual); });

  const caixa = document.getElementById('anims')!;
  for (const a of ANIMS) {
    const b = document.createElement('button');
    b.textContent = a;
    b.addEventListener('click', () => {
      if (circulo && a !== 'andar' && a !== 'correr') alternarCirculo(false);
      tocar(a);
    });
    caixa.append(b, ' ');
    botoesAnim.set(a, b);
  }
  const botao = (id: string) => document.getElementById(id) as HTMLButtonElement;
  botao('variante').addEventListener('click', () => { variante = (variante + 1) % 2; botao('variante').textContent = `variante ${variante}`; });
  botao('variante').textContent = `variante ${variante}`;
  botao('virar').textContent = `virar: ${GIROS[giro][0]}`;
  botao('virar').addEventListener('click', () => {
    giro = (giro + 1) % GIROS.length;
    botao('virar').textContent = `virar: ${GIROS[giro][0]}`;
    if (!circulo) for (const v of vagas) if (v.rig) v.rig.raiz.rotation.y = GIROS[giro][1];
  });
  botao('circulo').addEventListener('click', () => alternarCirculo(!circulo));
  botao('correr').addEventListener('click', () => {
    correndo = !correndo;
    botao('correr').classList.toggle('ativo', correndo);
    if (circulo) tocar(correndo ? 'correr' : 'andar');
  });
  botao('tingir').addEventListener('click', () => {
    tingido = !tingido;
    botao('tingir').classList.toggle('ativo', tingido);
    for (const v of vagas) v.rig?.tingir(tingido && visualAtual ? visualAtual.cor : null, 0.6);
  });
  botao('ancoras').addEventListener('click', () => { verAncoras = !verAncoras; botao('ancoras').classList.toggle('ativo', verAncoras); });
  botao('camera').addEventListener('click', () => {
    diorama = !diorama;
    botao('camera').classList.toggle('ativo', diorama);
    botao('camera').textContent = diorama ? 'câmera livre (órbita)' : 'câmera diorama HD-2D';
    aplicarCamera();
  });
  botao('circulo').classList.toggle('ativo', circulo);
  botao('tingir').classList.toggle('ativo', tingido);
  botao('ancoras').classList.toggle('ativo', verAncoras);
  botao('camera').classList.toggle('ativo', diorama);
}

function alternarCirculo(liga: boolean): void {
  circulo = liga;
  document.getElementById('circulo')!.classList.toggle('ativo', liga);
  if (liga) {
    tocar(correndo ? 'correr' : 'andar');
  } else {
    for (const v of vagas) {
      if (!v.rig) continue;
      v.rig.raiz.position.copy(v.centro);
      v.rig.raiz.rotation.y = GIROS[giro][1];
    }
    if (animAtual === 'andar' || animAtual === 'correr') tocar('parado');
  }
}

// ---------- laço ----------
const _p = new THREE.Vector3();
let ultimo = performance.now();
function quadro(agora: number): void {
  let dt = Math.min((agora - ultimo) / 1000, 0.05);
  ultimo = agora;
  // ?pausa=s congela a animação s segundos depois de começar (para capturas)
  if (pausa >= 0 && vagas.every((v) => v.rig)) {
    if (tempoAnim + dt >= pausa) dt = Math.max(0, pausa - tempoAnim);
  }
  tempoAnim += dt;

  if (circulo) {
    const raio = 0.75;
    anguloCirculo += dt * (correndo ? 3.4 : 1.35) / raio;
    for (const v of vagas) {
      if (!v.rig) continue;
      const x = v.centro.x + Math.cos(anguloCirculo) * raio;
      const z = v.centro.z + Math.sin(anguloCirculo) * raio;
      // olha para a tangente do círculo
      v.rig.raiz.position.set(x, 0, z);
      v.rig.olharPara(x - Math.sin(anguloCirculo), z + Math.cos(anguloCirculo));
    }
  }
  if (!diorama) orbita.update();
  camera.updateMatrixWorld();
  for (const v of vagas) {
    v.rig?.atualizar(dt, camera);
    // legenda sob a vaga
    _p.copy(v.centro).setY(-0.05).project(camera);
    v.legenda.style.left = `${(_p.x * 0.5 + 0.5) * window.innerWidth}px`;
    v.legenda.style.top = `${(-_p.y * 0.5 + 0.5) * window.innerHeight + 14}px`;
    ANCORAS.forEach((a, i) => {
      const m = v.marcas[i];
      m.visible = verAncoras && !!v.rig;
      if (m.visible) v.rig!.ancora(a, m.position);
    });
  }
  renderer.render(cena, camera);
  requestAnimationFrame(quadro);
}

// ---------- início ----------
void (async () => {
  const lista = await carregarVisuais();
  montarControles(lista);
  diorama = params.get('cam') === 'diorama';
  redimensionar();
  aplicarCamera();
  document.getElementById('camera')!.classList.toggle('ativo', diorama);
  // ?fila=a,b,c: só os bonecos procedurais lado a lado (capturas); &dist= espaçamento, &anim=, &giro=
  if (params.has('fila')) {
    document.body.classList.add('fila');
    const ids = params.get('fila')!.split(',');
    const dist = Number(params.get('dist') ?? 1.5);
    const rigs: Rig[] = [];
    for (const [i, idp] of ids.entries()) {
      const p = lista.find((x) => x.id === idp);
      if (!p) continue;
      const rig = await criarRig(p.visual, 'procedural');
      rig.raiz.position.set((i - (ids.length - 1) / 2) * dist, 0, 0);
      rig.raiz.rotation.y = GIROS[giro][1] + (i - (ids.length - 1) / 2) * -0.12;
      cena.add(rig.raiz);
      rigs.push(rig);
      const a0 = params.get('anim') as AnimNome | null;
      void rig.tocar(a0 && ANIMS.includes(a0) ? a0 : 'parado');
    }
    let t0 = performance.now();
    let soma = 0;
    const laco = (agora: number): void => {
      let dt = Math.min((agora - t0) / 1000, 0.05);
      t0 = agora;
      if (pausa >= 0 && soma + dt >= pausa) dt = Math.max(0, pausa - soma);
      soma += dt;
      orbita.update();
      for (const r of rigs) r.atualizar(dt, camera);
      renderer.render(cena, camera);
      requestAnimationFrame(laco);
    };
    requestAnimationFrame(laco);
    document.body.dataset.pronto = '1';
    return;
  }
  requestAnimationFrame(quadro);
  const inicial = lista.find((p) => p.id === params.get('p')) ?? lista[0];
  (document.getElementById('personagem') as HTMLSelectElement).value = inicial.id;
  await trocarPersonagem(inicial.visual);
  const animUrl = params.get('anim') as AnimNome | null;
  if (animUrl && ANIMS.includes(animUrl)) {
    if (animUrl === 'erguer') { tocar('caido'); await new Promise((r) => setTimeout(r, 900)); }
    tocar(animUrl);
  }
  // para depuração no console: contagem de recursos da GPU e os rigs
  Object.assign(window, { vitrine: { renderer, vagas, trocarPersonagem, lista } });
  document.body.dataset.pronto = '1';
})();
