// Automatic updates from GitHub Releases (see the `publish` section in electron-builder.yml).
//
// Thinker checks for a new version shortly after it starts and then every few hours, downloads it
// in the background, and installs it at a quiet moment: while Thinker sits in the tray with no
// alarm showing, when the user quits it, or straight away if they click "Restart now".
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { app, BrowserWindow, Notification, powerMonitor } from 'electron'
import { autoUpdater, type ProgressInfo, type UpdateInfo } from 'electron-updater'
import { IPC, type UpdateStatus } from '../shared/ipc'
import { currentAlarm } from './alarm'
import { iconPath } from './paths'
import { getMainWindow } from './windows'

const FIRST_CHECK_DELAY_MS = 20_000
const CHECK_EVERY_MS = 4 * 60 * 60_000
const QUIET_INSTALL_POLL_MS = 60_000
/** If the app is still running this long after starting the installer, the install failed. */
const INSTALL_GIVE_UP_MS = 30_000

/** Files kept next to Chromium's data in %APPDATA%\Thinker\electron. */
const showAfterUpdateFlag = (): string => join(app.getPath('userData'), 'show-after-update')
const lastVersionFile = (): string => join(app.getPath('userData'), 'last-version')

export interface UpdaterHooks {
  /** Stop reminders and the backend so the installer can replace every file. */
  prepareToQuit: () => Promise<void>
  /** Undo prepareToQuit when the installer could not start. */
  resume: () => Promise<void>
}

let status: UpdateStatus = { state: 'idle', currentVersion: app.getVersion() }
let hooks: UpdaterHooks | null = null
let installing = false

export function updateStatus(): UpdateStatus {
  return status
}

function setStatus(next: Omit<UpdateStatus, 'currentVersion'>): void {
  status = { ...next, currentVersion: app.getVersion() }
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send(IPC.updateChanged, status)
  }
}

/** Write updater events to %APPDATA%\Thinker\logs\updater.log, next to the backend's logs. */
function fileLogger(): Pick<Console, 'info' | 'warn' | 'error' | 'debug'> {
  const dataDir = process.env['THINKER_DATA_DIR'] || join(app.getPath('appData'), 'Thinker')
  const file = join(dataDir, 'logs', 'updater.log')
  const write =
    (level: string) =>
    (...parts: unknown[]): void => {
      try {
        mkdirSync(join(dataDir, 'logs'), { recursive: true })
        appendFileSync(
          file,
          `${new Date().toISOString()} ${level} ${parts.map(String).join(' ')}\n`
        )
      } catch {
        // Logging must never break updates.
      }
    }
  return { info: write('INFO'), warn: write('WARN'), error: write('ERROR'), debug: () => {} }
}

/** Turn technical errors into something a person can act on. */
export function friendlyUpdateError(error: unknown): string {
  const text = String(error instanceof Error ? error.message : error)
  if (
    /ENOTFOUND|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EAI_AGAIN|net::ERR_|socket hang up/i.test(text)
  ) {
    return "Couldn't reach the update server. Check your internet connection, then try again."
  }
  if (/\b40[34]\b/.test(text)) {
    return "Couldn't find Thinker's updates online. The download page may be private or moved."
  }
  if (/ENOSPC/i.test(text)) return 'Your disk is full. Free up some space, then try again.'
  return "Couldn't check for updates right now. Thinker will try again later."
}

export function setupUpdater(updaterHooks: UpdaterHooks): void {
  hooks = updaterHooks
  announceIfJustUpdated()

  if (!app.isPackaged) {
    setStatus({ state: 'disabled' })
    return
  }

  autoUpdater.logger = fileLogger()
  autoUpdater.autoDownload = true
  // If the user quits from the tray, install silently on the way out.
  autoUpdater.autoInstallOnAppQuit = true

  autoUpdater.on('checking-for-update', () => {
    // Keep showing "ready" or download progress if a check happens meanwhile.
    if (status.state !== 'ready' && status.state !== 'downloading') setStatus({ state: 'checking' })
  })
  autoUpdater.on('update-not-available', () => {
    setStatus({ state: 'up-to-date', lastChecked: new Date().toISOString() })
  })
  autoUpdater.on('update-available', (info: UpdateInfo) => {
    setStatus({ state: 'downloading', newVersion: info.version, percent: 0 })
  })
  autoUpdater.on('download-progress', (p: ProgressInfo) => {
    setStatus({
      state: 'downloading',
      newVersion: status.newVersion,
      percent: Math.round(p.percent)
    })
  })
  autoUpdater.on('update-downloaded', (info: UpdateInfo) => {
    setStatus({ state: 'ready', newVersion: info.version, lastChecked: new Date().toISOString() })
    void installIfQuiet()
  })
  autoUpdater.on('error', (error: unknown) => {
    // A ready update stays ready even if a later check fails.
    if (status.state === 'ready') return
    setStatus({
      state: 'error',
      message: friendlyUpdateError(error),
      lastChecked: new Date().toISOString()
    })
  })

  setTimeout(() => void checkForUpdates(), FIRST_CHECK_DELAY_MS)
  setInterval(() => void checkForUpdates(), CHECK_EVERY_MS)
  setInterval(() => void installIfQuiet(), QUIET_INSTALL_POLL_MS)
  powerMonitor.on('resume', () => {
    const last = status.lastChecked ? Date.parse(status.lastChecked) : 0
    if (Date.now() - last > CHECK_EVERY_MS) void checkForUpdates()
  })
}

export async function checkForUpdates(): Promise<UpdateStatus> {
  if (!app.isPackaged || installing) return status
  if (['checking', 'downloading', 'ready'].includes(status.state)) return status
  try {
    await autoUpdater.checkForUpdates()
  } catch (error) {
    // The 'error' event has already updated the status; this only stops an unhandled rejection.
    if (status.state === 'checking') {
      setStatus({ state: 'error', message: friendlyUpdateError(error) })
    }
  }
  return status
}

/** Restart into the new version. `showWindow` reopens the window afterwards. */
export async function installUpdate(showWindow: boolean): Promise<void> {
  if (status.state !== 'ready' || installing) return
  installing = true
  try {
    if (showWindow) writeFileSync(showAfterUpdateFlag(), '1')
    await hooks?.prepareToQuit()
  } catch {
    // Installing matters more than the flag; the installer closes anything still running.
  }
  // Silent install, then start Thinker again. This normally ends the app within a second.
  autoUpdater.quitAndInstall(true, true)
  setTimeout(() => {
    installing = false
    rmSync(showAfterUpdateFlag(), { force: true })
    setStatus({
      state: 'error',
      message: "The update couldn't be installed. Thinker will download it again and retry later."
    })
    void hooks?.resume()
  }, INSTALL_GIVE_UP_MS).unref()
}

/** Install without interrupting: only while the window is hidden and no alarm is on screen. */
async function installIfQuiet(): Promise<void> {
  if (status.state !== 'ready') return
  const win = getMainWindow()
  const windowInUse = !!win && !win.isDestroyed() && win.isVisible()
  if (windowInUse || currentAlarm()) return
  await installUpdate(false)
}

/**
 * After an update the app restarts in the tray, unless the user clicked "Restart now", in which
 * case the window opens again. Returns true when the window should start hidden.
 */
export function startHiddenAfterUpdate(): boolean {
  const flag = showAfterUpdateFlag()
  if (existsSync(flag)) {
    rmSync(flag, { force: true })
    return false
  }
  return process.argv.includes('--updated')
}

/** Show "Thinker was updated" once, the first time a new version runs. */
function announceIfJustUpdated(): void {
  const version = app.getVersion()
  let previous = ''
  try {
    previous = readFileSync(lastVersionFile(), 'utf8').trim()
  } catch {
    // First run on this PC.
  }
  if (previous === version) return
  try {
    mkdirSync(app.getPath('userData'), { recursive: true })
    writeFileSync(lastVersionFile(), version)
  } catch {
    return
  }
  if (!previous || !app.isPackaged || !Notification.isSupported()) return
  new Notification({
    title: `Thinker was updated to version ${version}`,
    body: 'Your check-ins and settings are just where you left them.',
    icon: iconPath()
  }).show()
}
