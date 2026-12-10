@echo off
cd /d "%~dp0"
dotnet publish src\Wildwall.App -c Release -o publicado -v q -nologo -clp:ErrorsOnly
if errorlevel 1 (
  echo No se pudo compilar Wildwall. Revisa los mensajes de arriba.
  pause
  exit /b 1
)
start "" "publicado\Wildwall.exe"
