@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion
title ShanHai-Travel Ver5.1 - local launcher

REM %~dp0 is this file's own folder (…\scripts\). The project root is its parent.
pushd "%~dp0.."
set "ROOT=%CD%\"
popd
cd /d "%ROOT%"

echo ==========================================================
echo   ShanHai Travel Ver5.1  ^|  local one-click launcher
echo   root: %ROOT%
echo ==========================================================
echo.

REM Prefer node from PATH; fall back to the path used on the development machine.
set "NODE="
where node >nul 2>nul
if not errorlevel 1 set "NODE=node"
if not defined NODE (
  if exist "E:\NodeJS\node.exe" set "NODE=E:\NodeJS\node.exe"
)
if not defined NODE (
  echo [ERROR] Node.js not found. Install Node 18+ and make sure "node" is on PATH.
  pause & exit /b 1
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
REM 2. backend\.env
REM ---------------------------------------------------------------
echo [2/5] Preparing backend\.env (JWT_SECRET / DB_PASSWORD) ...
"%NODE%" "%ROOT%scripts\ensure-env.js"
if errorlevel 1 (
  echo [ERROR] backend\.env preparation failed.
  pause & exit /b 1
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
REM 4. database account
REM ---------------------------------------------------------------
echo [4/5] Preparing database account ...
"%NODE%" "%ROOT%scripts\bootstrap-db.js"
if errorlevel 1 (
  echo [ERROR] Database account setup failed. Fix the message above and run again.
  pause & exit /b 1
)

REM ---------------------------------------------------------------
REM 5. database + server
REM ---------------------------------------------------------------
echo [5/5] Checking database tables ...
"%NODE%" "%ROOT%scripts\check-db.js"
if errorlevel 1 (
  echo       Tables missing, initialising database ...
  "%NODE%" "%ROOT%scripts\init-db.js"
)
echo       Aligning database structure (safe to repeat) ...
"%NODE%" "%ROOT%scripts\migrate-db.js"
if errorlevel 1 (
  echo [ERROR] Database structure alignment failed. See the message above.
  pause & exit /b 1
)

REM --- port 3000 already taken? (a second copy of the server cannot bind) ---
set "BUSY="
for /f "tokens=*" %%L in ('netstat -ano ^| findstr /c:":3000" ^| findstr /i "LISTENING"') do set "BUSY=1"
if defined BUSY (
  "%NODE%" -e "fetch('http://127.0.0.1:3000/api/health').then(r=>r.json()).then(j=>process.exit(j&&j.ok?0:2)).catch(()=>process.exit(3))"
  if errorlevel 2 goto :portbusy
  echo [4/4] ShanHai-Travel is already running on port 3000 - reusing it.
  echo       Close that server window first if you want a fresh start.
  start "" http://localhost:3000/
  echo.
  echo Press any key to close this window. The running server is not affected.
  pause >nul
  exit /b 0
)

echo.
echo Starting server ... browser will open http://localhost:3000/
start "" http://localhost:3000/
pushd "%ROOT%backend"
"%NODE%" src\app.js
set "EXITCODE=%ERRORLEVEL%"
popd

echo.
if not "%EXITCODE%"=="0" (
  echo [WARN] The server exited with code %EXITCODE%.
  echo        If the message above says EADDRINUSE, another program already uses port 3000:
  echo          netstat -ano ^| findstr :3000
  echo          taskkill /PID ^<pid^> /F
  echo        If it says ER_ACCESS_DENIED_ERROR / ECONNREFUSED, check MySQL80 and backend\.env.
) else (
  echo Server stopped.
)
pause
exit /b 0

:portbusy
echo.
echo [ERROR] Port 3000 is used by another program, and it is not ShanHai-Travel.
echo         Find and stop it, or run the server on a different port:
echo           netstat -ano ^| findstr :3000
echo           taskkill /PID ^<pid^> /F
echo         (or set PORT in backend\.env and open that port in the browser)
pause
exit /b 1
