@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion
title ShanHai-Travel Ver4.0 - local launcher
cd /d "%~dp0"

echo ==========================================================
echo   ShanHai Travel Ver4.0  ^|  local one-click launcher
echo ==========================================================
echo.

set "ROOT=%~dp0"
set "NODE=E:\NodeJS\node.exe"
if not exist "%NODE%" (
  where node >nul 2>nul
  if errorlevel 1 (
    echo [ERROR] Node.js not found. Install Node 18+ or edit NODE in this file.
    pause & exit /b 1
  )
  set "NODE=node"
)

REM ---------------------------------------------------------------
REM 1. MySQL service
REM ---------------------------------------------------------------
sc query MySQL80 | find "RUNNING" >nul
if errorlevel 1 (
  echo [1/4] MySQL80 is not running, trying to start it ...
  net start MySQL80 >nul 2>nul
  if errorlevel 1 (
    echo [WARN] Could not start MySQL80 automatically.
    echo        Run this file as Administrator, or start the service manually:
    echo        services.msc  -^>  MySQL80  -^>  Start
  ) else (
    echo       MySQL80 started.
  )
) else (
  echo [1/4] MySQL80 is running. OK
)

REM ---------------------------------------------------------------
REM 2. backend/.env
REM ---------------------------------------------------------------
if not exist "%ROOT%backend\.env" (
  echo [2/4] backend\.env not found, copying from .env.example ...
  copy /y "%ROOT%backend\.env.example" "%ROOT%backend\.env" >nul
) else (
  echo [2/4] backend\.env exists. OK
)

REM ---------------------------------------------------------------
REM 3. dependencies
REM ---------------------------------------------------------------
if not exist "%ROOT%backend\node_modules\express" (
  echo [3/4] Installing backend dependencies, this may take a while ...
  pushd "%ROOT%backend"
  call npm install
  popd
) else (
  echo [3/4] backend dependencies present. OK
)

REM ---------------------------------------------------------------
REM 4. database + server
REM ---------------------------------------------------------------
echo [4/4] Checking database tables ...
"%NODE%" "%ROOT%scripts\check-db.js"
if errorlevel 1 (
  echo       Tables missing, initialising database ...
  "%NODE%" "%ROOT%scripts\init-db.js"
)

echo.
echo Starting server ... browser will open http://localhost:3000/
start "" http://localhost:3000/
pushd "%ROOT%backend"
"%NODE%" src\app.js
popd

echo.
echo Server stopped.
pause
