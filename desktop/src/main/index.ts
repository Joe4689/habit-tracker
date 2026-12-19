// Electron main process: single instance, backend lifecycle, tray, reminders, autostart.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { app, ipcMain, Notification, powerMonitor, shell, type Tray } from 'electron'
import { IPC } from '../shared/ipc'
import { closeAlarm, currentAlarm } from './alarm'
import { Backend } from './backend'
import { iconPath } from './paths'
import { ReminderPoller } from './reminders'
import { createTray } from './tray'
import {
  checkForUpdates,
  installUpdate,
  setupUpdater,
  startHiddenAfterUpdate,
  updateStatus
} from './updater'
import { createMainWindow, getMainWindow, setQuitting, showMainWindow } from './windows'

// Keep Chromium's files apart from the database in %APPDATA%\Thinker.
app.setPath('userData', join(app.getPath('appData'), 'Thinker', 'electron'))
app.setAppUserModelId(app.isPackaged ? 'app.thinker.desktop' : process.execPath)

const backend = new Backend()
const poller = new ReminderPoller(backend)
let tray: Tray | null = null
const hiddenAfterUpdate = startHiddenAfterUpdate() // Always read, so its flag file is cleared.
const startHidden = process.argv.includes('--hidden') || hiddenAfterUpdate

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => showMainWindow())
  void app.whenReady().then(start)
}

async function start(): Promise<void> {
  registerIpc()
  createMainWindow(!startHidden, showTrayHintOnce)
  tray = createTray({
    open: () => showMainWindow(),
    checkIn: () => showMainWindow('/today'),
    quit: () => app.quit()
  })

  backend.onCrash = () => {
    poller.stop()
    void backend.restartAfterCrash().then((ok) => ok && poller.start())
  }
  try {
    await backend.start()
    poller.start()
    await applyAutostartFromSettings()
  } catch {
    // The UI shows a "couldn't start" screen with a Try again button.
  }

  // Catch up on reminders straight after the PC wakes up.
  powerMonitor.on('resume', () => void poller.poll())
  powerMonitor.on('unlock-screen', () => void poller.poll())

  setupUpdater({
    prepareToQuit: async () => {
      setQuitting()
      poller.stop()
      await backend.stopAndWait()
    },
    resume: async () => {
      setQuitting(false)
      try {
        await backend.start()
        poller.start()
      } catch {
        // The UI shows the "couldn't start" screen.
      }
    }
  })
}

function registerIpc(): void {
  ipcMain.handle(IPC.request, async (_e, method: string, path: string, body?: unknown) => {
    try {
      return await backend.request(method, path, body)
    } catch {
      return {
        status: 0,
        body: { error: { code: 'offline', message: backend.lastError, fields: {} } }
      }
    }
  })

  ipcMain.handle(IPC.restartBackend, async () => {
    backend.stop()
    try {
      await backend.start()
      poller.start()
      return true
    } catch {
      return false
    }
  })

  ipcMain.handle(IPC.setAutostart, (_e, enabled: boolean) => setAutostart(Boolean(enabled)))

  ipcMain.handle(IPC.openExternal, async (_e, url: string) => {
    if (/^https?:\/\//i.test(url)) await shell.openExternal(url)
  })

  ipcMain.handle(IPC.alarmGet, () => currentAlarm())

  ipcMain.handle(IPC.alarmCheckIn, () => {
    closeAlarm()
    showMainWindow('/today')
  })

  ipcMain.handle(IPC.alarmSnooze, async () => {
    const alarm = currentAlarm()
    if (!alarm) return { ok: false, message: 'The alarm is no longer active.' }
    const res = await backend.request('POST', `/reminders/${alarm.reminderId}/snooze`)
    if (res.status !== 200) {
      const message = (res.body as { error?: { message?: string } })?.error?.message
      return { ok: false, message: message ?? 'Could not snooze.' }
    }
    closeAlarm()
    return { ok: true }
  })

  ipcMain.handle(IPC.alarmDismiss, () => closeAlarm())

  ipcMain.handle(IPC.updateGet, () => updateStatus())
  ipcMain.handle(IPC.updateCheck, () => checkForUpdates())
  ipcMain.handle(IPC.updateInstall, () => installUpdate(true))
}

function setAutostart(enabled: boolean): void {
  // Only the installed app registers itself; a development build would register electron.exe.
  if (!app.isPackaged) return
  app.setLoginItemSettings({ openAtLogin: enabled, args: ['--hidden'] })
}

async function applyAutostartFromSettings(): Promise<void> {
  const res = await backend.request('GET', '/settings')
  const autostart = (res.body as { autostart?: boolean } | null)?.autostart
  if (res.status === 200 && typeof autostart === 'boolean') setAutostart(autostart)
}

/** The first time the window is closed, explain that Thinker keeps running in the tray. */
function showTrayHintOnce(): void {
  const flag = join(app.getPath('userData'), 'tray-hint-shown')
  if (existsSync(flag) || !Notification.isSupported()) return
  try {
    mkdirSync(app.getPath('userData'), { recursive: true })
    writeFileSync(flag, '1')
  } catch {
    return
  }
  new Notification({
    title: 'Thinker is still running',
    body: 'It stays in the tray so reminders and the 10 PM alarm keep working. Right-click the tray icon to quit.',
    icon: iconPath()
  }).show()
}

app.on('before-quit', () => {
  setQuitting()
  poller.stop()
  backend.stop()
  tray?.destroy()
})

// Keep running in the tray when every window is closed.
app.on('window-all-closed', () => {
  /* intentionally empty */
})

app.on('activate', () => {
  if (getMainWindow()) showMainWindow()
})
