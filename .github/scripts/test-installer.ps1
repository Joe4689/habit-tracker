# Installs the freshly built Thinker on this Windows machine, starts it, then installs it again the
# way the automatic updater does (silently, over the running app) and checks that:
#   - the installed app starts and its backend creates the database,
#   - the update closes the running app, installs, and starts it again,
#   - the user's data folder (%APPDATA%\Thinker) is untouched by the update and by an uninstall.
param([Parameter(Mandatory = $true)][string]$Version)
$ErrorActionPreference = 'Stop'

$setup = Resolve-Path "desktop/release/Thinker-Setup-$Version.exe"
$dataDir = Join-Path $env:APPDATA 'Thinker'
$db = Join-Path $dataDir 'thinker.db'

function Wait-Until([scriptblock]$Condition, [string]$What, [int]$Seconds = 90) {
  $deadline = (Get-Date).AddSeconds($Seconds)
  while ((Get-Date) -lt $deadline) {
    if (& $Condition) { Write-Host "OK: $What"; return }
    Start-Sleep -Seconds 1
  }
  throw "Timed out waiting for: $What"
}

function Install-Thinker([string[]]$Arguments) {
  $p = Start-Process -FilePath $setup -ArgumentList $Arguments -PassThru -Wait
  if ($p.ExitCode -ne 0) { throw "Installer exited with code $($p.ExitCode)" }
}

function Get-InstalledExe {
  Get-ChildItem (Join-Path $env:LOCALAPPDATA 'Programs') -Recurse -Depth 2 -Filter 'Thinker.exe' -ErrorAction SilentlyContinue |
    Select-Object -First 1
}

if (-not (Test-Path 'desktop/release/latest.yml')) { throw 'latest.yml was not created; updates would not be found.' }
if (-not (Select-String -Path 'desktop/release/latest.yml' -Pattern "version: $Version" -Quiet)) {
  throw "latest.yml does not name version $Version"
}
Write-Host 'OK: latest.yml names this version'

# 1. First install, then start the app the way Windows does at login.
Install-Thinker @('/S')
$exe = Get-InstalledExe
if (-not $exe) { throw 'Thinker.exe was not installed' }
Write-Host "Installed at $($exe.FullName)"
Start-Process -FilePath $exe.FullName -ArgumentList '--hidden'
Wait-Until { Test-Path $db } 'the installed app started its backend and created the database'
Wait-Until { Get-Process thinker-backend -ErrorAction SilentlyContinue } 'the backend is running'

# Something only the user would have: if the update removes it, data is at risk.
$marker = Join-Path $dataDir 'keep-me.txt'
Set-Content -Path $marker -Value 'user data'
$dbBefore = (Get-Item $db).CreationTimeUtc

# 2. Update over the running app, exactly as electron-updater runs the installer.
Install-Thinker @('--updated', '/S', '--force-run')
Wait-Until { Get-Process Thinker -ErrorAction SilentlyContinue } 'the app started again after the update'
Wait-Until { Get-Process thinker-backend -ErrorAction SilentlyContinue } 'the backend started again after the update'
if (-not (Test-Path $marker)) { throw 'The update deleted files from the data folder' }
if ((Get-Item $db).CreationTimeUtc -ne $dbBefore) { throw 'The update replaced the database' }
Write-Host 'OK: the update kept the data folder and the database'

# 3. A silent uninstall (also used by updates) must keep the data too.
Get-Process Thinker, thinker-backend -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Seconds 2
$uninstaller = Get-ChildItem $exe.DirectoryName -Filter 'Uninstall*.exe' | Select-Object -First 1
$p = Start-Process -FilePath $uninstaller.FullName -ArgumentList '/S' -PassThru -Wait
Wait-Until { -not (Test-Path $exe.FullName) } 'the app was uninstalled'
if (-not (Test-Path $db) -or -not (Test-Path $marker)) { throw 'Uninstalling deleted the user data' }
Write-Host 'OK: uninstalling kept the data folder'
