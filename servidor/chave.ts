// Chave do mestre: env GM_KEY, senão <dados>/gm-key.txt (só leitura), senão <dados>/v2/chave-mestre.txt (sorteada uma vez).
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export interface ChaveMestre {
  chave: string;
  /** onde a chave está, para mostrar no console */
  origem: string;
  /** acabou de ser sorteada nesta execução */
  sorteada: boolean;
}

function ler(arquivo: string): string | undefined {
  if (!existsSync(arquivo)) return undefined;
  const texto = readFileSync(arquivo, 'utf8').trim();
  return texto || undefined;
}

export function resolverChaveMestre(dirDados: string, env: Record<string, string | undefined> = process.env): ChaveMestre {
  const doEnv = env.GM_KEY?.trim();
  if (doEnv) return { chave: doEnv, origem: 'variável de ambiente GM_KEY', sorteada: false };
  const antigo = join(dirDados, 'gm-key.txt');
  const doAntigo = ler(antigo);
  if (doAntigo) return { chave: doAntigo, origem: antigo, sorteada: false };
  const novo = join(dirDados, 'v2', 'chave-mestre.txt');
  const doNovo = ler(novo);
  if (doNovo) return { chave: doNovo, origem: novo, sorteada: false };
  // segredo de acesso, não regra de jogo: usa o gerador criptográfico do sistema
  const chave = randomBytes(9).toString('base64url');
  mkdirSync(join(dirDados, 'v2'), { recursive: true });
  writeFileSync(novo, `${chave}\n`, 'utf8');
  return { chave, origem: novo, sorteada: true };
}

export function chaveConfere(esperada: string, recebida: string): boolean {
  const a = Buffer.from(esperada, 'utf8');
  const b = Buffer.from(recebida.trim(), 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}
