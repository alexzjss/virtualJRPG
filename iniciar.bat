@echo off
cd /d "%~dp0" || exit /b 1
if not exist node_modules (
  echo Instalando dependencias ^(so na primeira vez^)...
  call npm.cmd install --no-audit --no-fund || exit /b 1
)
call npm.cmd run build || exit /b 1
call npm.cmd start
