@echo off
setlocal
rem Inicia o virtualJRPG v2: instala dependencias na primeira vez, gera o build e sobe o servidor da mesa.
rem O servidor mostra o endereco local, o da rede, o endereco publico e onde esta a chave do mestre. Porta: variavel PORT (padrao 3000).
cd /d "%~dp0" || exit /b 1
if not exist node_modules (
  echo Instalando dependencias ^(so na primeira vez^)...
  call npm.cmd install --no-audit --no-fund || goto :erro
)
echo Gerando o build do cliente...
call npm.cmd run build || goto :erro
echo.
echo Subindo a mesa. Jogadores de outras redes entram pelo endereco "internet" mostrado abaixo.
echo Na primeira vez ele baixa o cloudflared verificado para data\bin; defina VJ_TUNEL=0 para desligar o acesso publico.
echo Chave do mestre: variavel GM_KEY, senao data\gm-key.txt, senao data\v2\chave-mestre.txt ^(sorteada na primeira vez^).
echo Ctrl+C encerra e grava a sessao em data\v2\sessao.json.
if not defined VJ_TUNEL set VJ_TUNEL=1
set VJ_ABRIR=1
call npm.cmd start || goto :erro
exit /b 0

:erro
echo.
echo Algo falhou acima. Confira se o Node.js 20+ esta instalado ^(node -v^) e tente de novo.
pause
exit /b 1

