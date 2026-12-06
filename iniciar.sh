#!/usr/bin/env sh
# Inicia o virtualJRPG v2: instala dependências na primeira vez, gera o build e sobe o servidor.
set -e
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "Instalando dependências (só na primeira vez)..."
  npm install --no-audit --no-fund
fi

npm run build
exec npm start
