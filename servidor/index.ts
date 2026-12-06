// Ponto de entrada do servidor da mesa (`npm start`): liga os dados reais (grafo, fichas de exemplo, motor)
// à mesa de servidor/mesa.ts e mostra os endereços no console.
import { networkInterfaces } from 'node:os';
import { grafo } from '../grafo';
import { motor } from '../regras';
import { fichasExemplo } from '../shared/exemplos';
import { CAMINHO_WS, PORTA_PADRAO } from '../shared/protocolo';
import type { Ficha } from '../shared/tipos';
import { criarMesa } from './mesa';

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
const mesa = await criarMesa({ porta: portaPedida, fichasIniciais, motor, rng: Math.random });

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
console.log('');

let fechando = false;
async function sair(): Promise<void> {
  if (fechando) return;
  fechando = true;
  await mesa.fechar(); // grava a sessão pendente
  process.exit(0);
}
process.on('SIGINT', () => void sair());
process.on('SIGTERM', () => void sair());
