@echo off
rem Inicia o virtualJRPG v2: instala dependencias na primeira vez, gera o build e sobe o servidor da mesa.
rem O servidor mostra o endereco local, o da rede e onde esta a chave do mestre. Porta: variavel PORT (padrao 3000).
cd /d "%~dp0" || exit /b 1
if not exist node_modules (
  echo Instalando dependencias ^(so na primeira vez^)...
  call npm.cmd install --no-audit --no-fund || exit /b 1
)
echo Gerando o build do cliente...
call npm.cmd run build || exit /b 1
echo.
echo Subindo a mesa. Jogadores entram pelo endereco "rede" mostrado abaixo.
echo Chave do mestre: variavel GM_KEY, senao data\gm-key.txt, senao data\v2\chave-mestre.txt ^(sorteada na primeira vez^).
echo Ctrl+C encerra e grava a sessao em data\v2\sessao.json.
call npm.cmd start
