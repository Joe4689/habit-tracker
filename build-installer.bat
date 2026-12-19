@echo off
rem Builds desktop\release\Thinker-Setup-VERSION.exe, a normal Windows installer.
rem publish-update.bat runs this with --quiet: no pauses and no Explorer window.
setlocal
cd /d "%~dp0"
set "QUIET="
if /i "%~1"=="--quiet" set "QUIET=1"

where uv >nul 2>nul
if errorlevel 1 goto no_uv
where npm >nul 2>nul
if errorlevel 1 goto no_node

echo.
echo [1/3] Installing backend packages...
pushd backend
uv sync
if errorlevel 1 goto failed

echo.
echo [2/3] Building the backend program. This takes a minute...
uv run pyinstaller thinker-backend.spec --noconfirm --clean
if errorlevel 1 goto failed
popd

echo.
echo [3/3] Building the Windows installer. This takes a few minutes...
pushd desktop
rem Remove installers from older versions so only the new one is there.
if exist release rmdir /s /q release
call npm install
if errorlevel 1 goto failed
call npm run build:win -- --publish never
if errorlevel 1 goto failed
popd

echo.
echo Done! Your installer is in desktop\release, named Thinker-Setup-VERSION.exe
if defined QUIET exit /b 0
explorer "%~dp0desktop\release"
pause
exit /b 0

:no_uv
echo.
echo uv is not installed yet. Follow step 1 in README.md, then double-click this file again.
if not defined QUIET pause
exit /b 1

:no_node
echo.
echo Node.js is not installed yet. Follow step 1 in README.md, then double-click this file again.
if not defined QUIET pause
exit /b 1

:failed
echo.
echo Something went wrong. Scroll up to read the error, or see "Troubleshooting" in README.md.
if not defined QUIET pause
exit /b 1
