// Demo offline do mundo: começa na vila com as 3 fichas de exemplo (controla Shinkai); portais trocam de zona
// (inclusive a masmorra gerada); encontros só mostram um aviso e derrotam o inimigo.
import { criarContextoDemo } from '../cliente/nucleo/demo';
import { criarCenaMundo, type CenaMundoDiorama, type Hora } from '../cliente/mundo';
import { fichasExemplo } from '../shared/exemplos';
import { ID_MASMORRA, zonaPorId } from '../shared/zonas';
import type { ZonaDef } from '../shared/tipos';

const canvas = document.getElementById('tela') as HTMLCanvasElement;
const ctx = await criarContextoDemo(canvas, document.getElementById('ui')!);
const fichas = fichasExemplo(ctx.grafo);
const eu = fichas.find((f) => f.id === 'shinkai')?.id ?? fichas[0].id;

let cena: CenaMundoDiorama | null = null;
let zonaAtual: ZonaDef | null = null;
let trocando = false;
let horaForcada: Hora | null = null;
let modoPos: boolean | 'auto' = 'auto';
const derrotados = new Set<string>(); // "zona/inimigo": continuam derrotados ao voltar
const cacheZonas = new Map<string, ZonaDef>();

const elEncontro = document.getElementById('encontro')!;
let tEncontro = 0;
function avisarEncontro(texto: string): void {
  elEncontro.textContent = texto;
  elEncontro.style.display = 'block';
  clearTimeout(tEncontro);
  tEncontro = window.setTimeout(() => (elEncontro.style.display = 'none'), 3200);
}

function tamanho(): void {
  ctx.renderer.setSize(window.innerWidth, window.innerHeight);
  cena?.redimensionar(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', tamanho);

async function entrar(id: string, x?: number, z?: number): Promise<void> {
  if (trocando) return;
  let zona = cacheZonas.get(id);
  if (!zona) {
    zona = zonaPorId(id);
    if (!zona) {
      ctx.ui.aviso(`zona desconhecida: ${id}`);
      return;
    }
    cacheZonas.set(id, zona);
  }
  trocando = true;
  const antiga = cena;
  cena = null;
  antiga?.descartar();
  const px = x ?? zona.entrada.x;
  const pz = z ?? zona.entrada.z;
  const z0 = zona;
  const nova = await criarCenaMundo(ctx, {
    zona,
    fichas,
    meuId: eu,
    posicoes: fichas.map((f, i) => ({ id: f.id, x: px, z: pz + i * 0.9, dir: Math.PI, andando: false })),
    inimigos: zona.inimigos.map((i) => ({ ...i, derrotado: derrotados.has(`${z0.id}/${i.id}`) })),
  });
  nova.aoInteragir = (objeto) => {
    const o = z0.objetos.find((v) => v.id === objeto);
    if (o?.tipo === 'portal' && o.destino) void entrar(o.destino.zona, o.destino.x, o.destino.z);
  };
  nova.aoEncontro = (inimigo, vantagem) => {
    const def = z0.inimigos.find((v) => v.id === inimigo);
    const ids = def?.grupo ?? [def?.def ?? inimigo];
    avisarEncontro(`Encontro: ${ids.join(', ')}, vantagem: ${vantagem ? 'sim' : 'não'}`);
    derrotados.add(`${z0.id}/${inimigo}`);
    window.setTimeout(() => nova.derrotar(inimigo), 700);
  };
  if (horaForcada) nova.definirHora(horaForcada);
  nova.definirPos(modoPos);
  zonaAtual = zona;
  cena = nova;
  trocando = false;
  tamanho();
  marcar();
}

// ---------- painel ----------
const botoes: { el: HTMLButtonElement; ativo: () => boolean }[] = [];
function botao(pai: string, texto: string, acao: () => void, ativo: () => boolean = () => false): void {
  const el = document.createElement('button');
  el.textContent = texto;
  el.addEventListener('click', () => {
    acao();
    el.blur();
    marcar();
  });
  document.getElementById(pai)!.append(el);
  botoes.push({ el, ativo });
}
function marcar(): void {
  for (const b of botoes) b.el.classList.toggle('ativo', b.ativo());
}
for (const h of ['dia', 'tarde', 'noite'] as Hora[]) {
  botao('horas', h, () => {
    horaForcada = h;
    cena?.definirHora(h);
  }, () => cena?.hora() === h);
}
botao('zonas', 'vila', () => void entrar('vila'), () => zonaAtual?.id === 'vila');
botao('zonas', 'floresta', () => void entrar('floresta'), () => zonaAtual?.id === 'floresta');
botao('zonas', 'masmorra', () => void entrar(ID_MASMORRA), () => zonaAtual?.tema === 'masmorra');
botao('camera', '⟲', () => cena?.girarCamera(-1));
botao('camera', '⟳', () => cena?.girarCamera(1));
botao('camera', 'pós: auto', () => {
  modoPos = 'auto';
  cena?.definirPos(modoPos);
}, () => modoPos === 'auto');
botao('camera', 'ligado', () => {
  modoPos = true;
  cena?.definirPos(modoPos);
}, () => modoPos === true);
botao('camera', 'simples', () => {
  modoPos = false;
  cena?.definirPos(modoPos);
}, () => modoPos === false);

// V: criarContextoDemo já troca o estilo; aqui a cena recria os rigs
ctx.entrada.aoPressionar('estilo', () => void cena?.trocarEstilo?.());

// ---------- laço próprio (chama o pós-processamento da cena) ----------
const elFps = document.getElementById('fps')!;
const elModo = document.getElementById('modo')!;
let ultimo = performance.now();
let quadros = 0;
let tFps = ultimo;
function quadro(agora: number): void {
  const dt = Math.min((agora - ultimo) / 1000, 0.05);
  ultimo = agora;
  if (cena) {
    cena.atualizar(dt);
    cena.renderizar(ctx.renderer);
  }
  quadros++;
  if (agora - tFps >= 500) {
    elFps.textContent = `${Math.round((quadros * 1000) / (agora - tFps))} fps`;
    elModo.textContent = cena?.posAtivo() ? 'HD-2D' : 'simples';
    quadros = 0;
    tFps = agora;
  }
  requestAnimationFrame(quadro);
}
tamanho();
await entrar('vila');
requestAnimationFrame(quadro);

// para depuração no console do navegador
Object.assign(window, { mundo: { cena: () => cena, entrar, ctx } });
