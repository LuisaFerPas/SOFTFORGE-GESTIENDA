@echo off
setlocal EnableExtensions

rem ============================================================================
rem Respaldo automatico de gestienda.db (compatible con SQLite WAL)
rem Genera copias con timestamp en OneDrive\Respaldos-Gestienda y verifica integridad.
rem ============================================================================

set "PROYECTO_DIR=%~dp0"
set "SCRIPT_NODE=%PROYECTO_DIR%backend\scripts\backup-sqlite.mjs"
set "LOG_FILE=%PROYECTO_DIR%backup-db.log"

where node >nul 2>&1
if errorlevel 1 (
  echo [%DATE% %TIME%] ERROR: Node.js no esta disponible en el PATH del sistema. >> "%LOG_FILE%"
  echo [Gestienda Backup] ERROR: Node.js no esta instalado o no esta en el PATH.
  exit /b 1
)

if not exist "%SCRIPT_NODE%" (
  echo [%DATE% %TIME%] ERROR: No se encontro "%SCRIPT_NODE%". >> "%LOG_FILE%"
  echo [Gestienda Backup] ERROR: No se encontro "%SCRIPT_NODE%".
  exit /b 1
)

echo [%DATE% %TIME%] Iniciando respaldo de Gestienda... >> "%LOG_FILE%"
node "%SCRIPT_NODE%" %* >> "%LOG_FILE%" 2>&1
set "EXIT_CODE=%ERRORLEVEL%"

if not "%EXIT_CODE%"=="0" (
  echo [%DATE% %TIME%] ERROR en el respaldo ^(codigo %EXIT_CODE%^). >> "%LOG_FILE%"
  echo [Gestienda Backup] Fallo al ejecutar el respaldo. Revisa "%LOG_FILE%".
  exit /b %EXIT_CODE%
)

echo [%DATE% %TIME%] Respaldo finalizado correctamente. >> "%LOG_FILE%"
echo [Gestienda Backup] Respaldo completado correctamente. Revisa "%LOG_FILE%".
exit /b 0
