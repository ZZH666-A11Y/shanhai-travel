@echo off
chcp 65001 >nul
setlocal DisableDelayedExpansion
set "NO_BROWSER="
if /i "%~1"=="--no-browser" set "NO_BROWSER=1"
title ShanHai-Travel Ver4.0 - local launcher

REM %~dp0 is this file's own folder (…\scripts\). The project root is its parent.
pushd "%~dp0.."
set "ROOT=%CD%\"
popd
cd /d "%ROOT%"

echo ==========================================================
echo   ShanHai Travel Ver4.0  ^|  local one-click launcher
echo   root: "%ROOT%"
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
  if not defined NO_BROWSER pause
  exit /b 1
)

if not exist "%ROOT%backend\.env" (
  copy "%ROOT%backend\.env.example" "%ROOT%backend\.env" >nul
  echo Configure database credentials and JWT_SECRET in backend\.env, then run again.
  if not defined NO_BROWSER pause
  exit /b 1
)
if not exist "%ROOT%backend\node_modules\express" (
  pushd "%ROOT%backend"
  call npm ci
  if errorlevel 1 exit /b 1
  popd
)
set "APP_PORT="
for /f %%P in ('call "%NODE%" -e "try { const p = require('./backend/src/config').port; if ([Number.isInteger(p), p > 0, p < 65536].includes(false)) throw Error('PORT must be an integer from 1 to 65535'); console.log(p); } catch (e) { console.error(e.message); process.exitCode = 1; }"') do set "APP_PORT=%%P"
if not defined APP_PORT (
  echo [ERROR] Invalid application configuration in backend\.env.
  if not defined NO_BROWSER pause
  exit /b 1
)
"%NODE%" "%ROOT%scripts\check-db.js"
if errorlevel 1 (
  echo Check the database configuration. For a new empty development database run node scripts\init-db.js.
  if not defined NO_BROWSER pause
  exit /b 1
)

REM --- port %APP_PORT% already taken? (a second copy of the server cannot bind) ---
set "BUSY="
for /f "tokens=*" %%L in ('netstat -ano ^| findstr /r /c:":%APP_PORT% " ^| findstr /i "LISTENING"') do set "BUSY=1"
if defined BUSY (
  "%NODE%" -e "fetch('http://127.0.0.1:%APP_PORT%/api/health',{signal:AbortSignal.timeout(3000)}).then(r=>r.ok?r.json():null).then(j=>process.exit(j&&j.ok===true&&j.data?.db==='up'&&typeof j.data.time==='string'?0:2)).catch(()=>process.exit(3))"
  if errorlevel 2 goto :portbusy
  echo [4/4] ShanHai-Travel is already running on port %APP_PORT% - reusing it.
  echo       Close that server window first if you want a fresh start.
  if not defined NO_BROWSER start "" http://127.0.0.1:%APP_PORT%/
  echo.
  echo Press any key to close this window. The running server is not affected.
  if not defined NO_BROWSER pause >nul
  exit /b 0
)

echo.
echo Starting server at http://127.0.0.1:%APP_PORT%/
if not defined NO_BROWSER start "" http://127.0.0.1:%APP_PORT%/
pushd "%ROOT%backend"
"%NODE%" src\app.js
set "EXITCODE=%ERRORLEVEL%"
popd

echo.
if not "%EXITCODE%"=="0" (
  echo [WARN] The server exited with code %EXITCODE%.
  echo        If the message above says EADDRINUSE, another program already uses port %APP_PORT%:
  echo          netstat -ano ^| findstr :%APP_PORT%
  echo          taskkill /PID ^<pid^> /F
  echo        If it says ER_ACCESS_DENIED_ERROR / ECONNREFUSED, check MySQL80 and backend\.env.
) else (
  echo Server stopped.
)
if not defined NO_BROWSER pause
exit /b %EXITCODE%

:portbusy
echo.
echo [ERROR] Port %APP_PORT% is used by another program, and it is not ShanHai-Travel.
echo         Find and stop it, or run the server on a different port:
echo           netstat -ano ^| findstr :%APP_PORT%
echo           taskkill /PID ^<pid^> /F
echo         (or set PORT in backend\.env and open that port in the browser)
if not defined NO_BROWSER pause
exit /b 1
