#!/usr/bin/env sh
# Inicia o virtualJRPG v2: instala dependências na primeira vez, gera o build e sobe o servidor da mesa.
# O servidor mostra o endereço local, o da rede e onde está a chave do mestre. Porta: variável PORT (padrão 3000).
set -e
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "Instalando dependências (só na primeira vez)..."
  npm install --no-audit --no-fund
fi

echo "Gerando o build do cliente..."
npm run build

echo
echo "Subindo a mesa. Jogadores entram pelo endereço 'rede' mostrado abaixo."
echo "Chave do mestre: variável GM_KEY, senão data/gm-key.txt, senão data/v2/chave-mestre.txt (sorteada na primeira vez)."
echo "Ctrl+C encerra e grava a sessão em data/v2/sessao.json."
exec npm start
