@echo off
rem Builds the newest Thinker and publishes it on GitHub, so every installed copy updates itself.
rem Run it after merging a change that raised "version" in desktop\package.json.
setlocal
cd /d "%~dp0"
set "REPO=Joe4689/habit-tracker"

where gh >nul 2>nul
if errorlevel 1 goto no_gh
where git >nul 2>nul
if errorlevel 1 goto no_git
where node >nul 2>nul
if errorlevel 1 goto no_node

gh auth status >nul 2>nul
if errorlevel 1 goto no_login

echo.
echo [1/4] Getting the latest code from GitHub...
git checkout main
if errorlevel 1 goto git_failed
git pull --ff-only
if errorlevel 1 goto git_failed

set "VERSION="
for /f "usebackq delims=" %%v in (`node -p "require('./desktop/package.json').version"`) do set "VERSION=%%v"
if not defined VERSION goto failed
for /f "usebackq delims=" %%c in (`git rev-parse HEAD`) do set "COMMIT=%%c"

gh release view "v%VERSION%" --repo %REPO% >nul 2>nul
if not errorlevel 1 goto already_released
echo Version %VERSION% is new. Building it now.

echo.
echo [2/4] Building the installer. This takes 5 to 10 minutes...
call build-installer.bat --quiet
if errorlevel 1 goto failed

echo.
echo [3/4] Checking the files...
set "SETUP=desktop\release\Thinker-Setup-%VERSION%.exe"
if not exist "%SETUP%" goto missing_files
if not exist "%SETUP%.blockmap" goto missing_files
if not exist "desktop\release\latest.yml" goto missing_files

echo.
echo [4/4] Publishing version %VERSION% on GitHub...
gh release create "v%VERSION%" --repo %REPO% --target %COMMIT% --title "Thinker %VERSION%" --generate-notes "%SETUP%" "%SETUP%.blockmap" "desktop\release\latest.yml"
if errorlevel 1 goto failed

echo.
echo Done! Thinker %VERSION% is published.
echo Installed copies find it within 4 hours and install it while Thinker is in the tray.
echo To update this PC right away: open Thinker, go to Settings, Updates, and click Check for updates.
pause
exit /b 0

:no_gh
echo.
echo The GitHub CLI is not installed yet. In PowerShell, run:
echo     winget install --id GitHub.cli -e
echo Then close PowerShell, run:  gh auth login   and double-click this file again.
pause
exit /b 1

:no_git
echo.
echo Git is not installed yet. In PowerShell, run:  winget install --id Git.Git -e
echo Then double-click this file again.
pause
exit /b 1

:no_node
echo.
echo Node.js is not installed yet. Follow step 1 in README.md, then double-click this file again.
pause
exit /b 1

:no_login
echo.
echo You're not signed in to GitHub yet. In PowerShell, run:  gh auth login
echo Choose GitHub.com, then HTTPS, then "Login with a web browser". Then double-click this file again.
pause
exit /b 1

:git_failed
echo.
echo Couldn't update the code. If you changed files in this folder yourself, Git won't overwrite them.
echo Run  git status  in this folder to see which files, then save or undo those changes.
pause
exit /b 1

:already_released
echo.
echo Version %VERSION% is already published, so there is nothing new to send.
echo A change only becomes an update when "version" in desktop\package.json is raised.
pause
exit /b 0

:missing_files
echo.
echo The build finished but some files are missing from desktop\release:
echo     Thinker-Setup-%VERSION%.exe, Thinker-Setup-%VERSION%.exe.blockmap, latest.yml
echo Nothing was published. Scroll up to read the build output.
pause
exit /b 1

:failed
echo.
echo Something went wrong and nothing was published. Scroll up to read the error,
echo or see "Troubleshooting" in README.md.
pause
exit /b 1
