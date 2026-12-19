// The 10 PM alarm: a small always-on-top window that plays a calm, rising chime.
import { BrowserWindow, screen } from 'electron'
import type { AlarmInfo } from '../shared/ipc'
import { iconPath } from './paths'
import { loadRoute, openLinksExternally, secureWebPreferences } from './windows'

let alarmWindow: BrowserWindow | null = null
let current: AlarmInfo | null = null

export function currentAlarm(): AlarmInfo | null {
  return current
}

export function showAlarm(info: AlarmInfo): void {
  current = info
  if (alarmWindow && !alarmWindow.isDestroyed()) {
    // Reload so the window shows the latest missing items.
    loadRoute(alarmWindow, '/alarm')
    alarmWindow.show()
    alarmWindow.focus()
    return
  }
  const { workArea } = screen.getPrimaryDisplay()
  const width = 420
  const height = 380
  const win = new BrowserWindow({
    width,
    height,
    x: workArea.x + workArea.width - width - 24,
    y: workArea.y + workArea.height - height - 24,
    resizable: false,
    minimizable: false,
    maximizable: false,
    alwaysOnTop: true,
    skipTaskbar: false,
    title: 'Thinker: daily minimum',
    icon: iconPath(),
    backgroundColor: '#0F172A',
    autoHideMenuBar: true,
    show: false,
    webPreferences: secureWebPreferences()
  })
  win.setAlwaysOnTop(true, 'screen-saver')
  openLinksExternally(win)
  win.once('ready-to-show', () => {
    win.show()
    win.focus()
    win.flashFrame(true)
  })
  win.on('closed', () => {
    alarmWindow = null
    current = null
  })
  loadRoute(win, '/alarm')
  alarmWindow = win
}

export function closeAlarm(): void {
  if (alarmWindow && !alarmWindow.isDestroyed()) alarmWindow.close()
  alarmWindow = null
  current = null
}
