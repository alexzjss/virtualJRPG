#!/usr/bin/env sh
# Inicia o virtualJRPG v2: instala dependências na primeira vez, gera o build e sobe o servidor da mesa.
# O servidor mostra o endereço local, o da rede, o endereço público e onde está a chave do mestre. Porta: variável PORT (padrão 3000).
set -e
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "Instalando dependências (só na primeira vez)..."
  npm install --no-audit --no-fund
fi

echo "Gerando o build do cliente..."
npm run build

echo
echo "Subindo a mesa. Jogadores de outras redes entram pelo endereço 'internet' mostrado abaixo."
echo "Na primeira vez ele baixa o cloudflared verificado para data/bin; defina VJ_TUNEL=0 para desligar o acesso público."
echo "Chave do mestre: variável GM_KEY, senão data/gm-key.txt, senão data/v2/chave-mestre.txt (sorteada na primeira vez)."
echo "Ctrl+C encerra e grava a sessão em data/v2/sessao.json."
VJ_ABRIR=1 VJ_TUNEL="${VJ_TUNEL:-1}" exec npm start
