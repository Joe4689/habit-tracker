@echo off
rem Runs Thinker straight from the source code (no installer needed).
rem Keep this window open while you use Thinker; closing it closes the app.
setlocal
cd /d "%~dp0"

where uv >nul 2>nul
if errorlevel 1 goto no_uv
where npm >nul 2>nul
if errorlevel 1 goto no_node

echo.
echo [1/3] Preparing the backend. The first time this downloads Python and takes a minute or two...
pushd backend
uv sync
if errorlevel 1 goto failed
popd

echo.
echo [2/3] Preparing the desktop app. The first time this takes a few minutes...
pushd desktop
if not exist node_modules\electron\dist call npm install
if errorlevel 1 goto failed

echo.
echo [3/3] Starting Thinker...
call npm run dev
popd
exit /b 0

:no_uv
echo.
echo uv is not installed yet. Follow step 1 in README.md, then double-click this file again.
pause
exit /b 1

:no_node
echo.
echo Node.js is not installed yet. Follow step 1 in README.md, then double-click this file again.
pause
exit /b 1

:failed
echo.
echo Something went wrong. Scroll up to read the error, or see "Troubleshooting" in README.md.
pause
exit /b 1
