// Ponto de entrada do servidor da mesa (`npm start`): liga os dados reais (grafo, fichas de exemplo, motor)
// à mesa de servidor/mesa.ts e mostra os endereços no console.
import { networkInterfaces } from 'node:os';
import { grafo } from '../grafo';
import { motor } from '../regras';
import { fichasExemplo } from '../shared/exemplos';
import { CAMINHO_WS, PORTA_PADRAO } from '../shared/protocolo';
import type { Ficha } from '../shared/tipos';
import { criarMesa } from './mesa';
import { abrirTunelPublico, type TunelPublico } from './tunel';

/** Donos das fichas de uma mesa nova (login do jogador). */
const DONOS: Record<string, string> = { shinkai: 'kurashi', mikhail: 'flex', thomas: 'kizuya' };

function fichasIniciais(): Ficha[] {
  return fichasExemplo(grafo).map((f) => ({ ...f, dono: DONOS[f.id] ?? f.dono }));
}

function enderecosDaRede(porta: number): string[] {
  const lista: string[] = [];
  for (const interfaces of Object.values(networkInterfaces())) {
    for (const i of interfaces ?? []) {
      if (i.family === 'IPv4' && !i.internal) lista.push(`http://${i.address}:${porta}`);
    }
  }
  return lista;
}

const portaPedida = Number(process.env.PORT ?? PORTA_PADRAO);
if (!Number.isInteger(portaPedida) || portaPedida < 0 || portaPedida > 65535) {
  throw new Error(`servidor: PORT inválida: ${process.env.PORT}`);
}

// Math.random só aqui, na borda: a mesa e a batalha recebem o Rng por injeção.
// Porta ocupada (outra mesa aberta, outro programa): tenta as 10 seguintes em vez de morrer, a não ser que PORT tenha sido fixada.
async function abrirMesa() {
  const fixa = process.env.PORT !== undefined;
  for (let porta = portaPedida; ; porta++) {
    try {
      return await criarMesa({ porta, fichasIniciais, motor, rng: Math.random });
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EADDRINUSE' || fixa || porta >= portaPedida + 10) throw e;
      console.log(`porta ${porta} ocupada, tentando ${porta + 1}...`);
    }
  }
}
const mesa = await abrirMesa();

console.log('');
console.log('virtualJRPG v2 — mesa no ar');
console.log(`  local:  http://localhost:${mesa.porta}`);
const rede = enderecosDaRede(mesa.porta);
for (const e of rede) console.log(`  rede:   ${e}`);
if (!rede.length) console.log('  rede:   (nenhuma interface de rede encontrada)');
console.log(`  ws:     ${CAMINHO_WS}   saúde: /saude`);
console.log(`  sessão: ${mesa.arquivoSessao}`);
console.log(`  chave do mestre: ${mesa.chave.origem}`);
if (mesa.chave.sorteada) console.log(`  chave sorteada agora: ${mesa.chave.chave}`);

// Acesso de fora da casa/rede: um Quick Tunnel público evita abrir portas no roteador e furar firewall.
// Fica ligado no iniciar.bat/iniciar.sh; definir VJ_TUNEL=0 mantém a mesa só local.
let tunel: TunelPublico | undefined;
if (process.env.VJ_TUNEL === '1') {
  console.log('  internet: abrindo túnel público...');
  try {
    tunel = await abrirTunelPublico({ porta: mesa.porta });
    console.log(`  internet: ${tunel.url}`);
    console.log('  compartilhe só este endereço com os jogadores (ele muda a cada execução)');
  } catch (e) {
    console.warn(`  internet: túnel indisponível: ${(e as Error).message}`);
    console.warn('  internet: a mesa continua acessível pelos endereços locais acima');
  }
}
console.log('');
// iniciar.bat/iniciar.sh pedem para abrir o navegador na porta que de fato abriu
if (process.env.VJ_ABRIR === '1') {
  const url = `http://localhost:${mesa.porta}`;
  const { exec } = await import('node:child_process');
  exec(process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`);
}

let fechando = false;
async function sair(): Promise<void> {
  if (fechando) return;
  fechando = true;
  tunel?.fechar();
  await mesa.fechar(); // grava a sessão pendente
  process.exit(0);
}
process.on('SIGINT', () => void sair());
process.on('SIGTERM', () => void sair());
