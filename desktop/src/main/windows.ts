// The main window. Closing it hides it to the tray so reminders keep working.
import { join } from 'node:path'
import { BrowserWindow, shell } from 'electron'
import { IPC } from '../shared/ipc'
import { iconPath } from './paths'

let mainWindow: BrowserWindow | null = null
let quitting = false

export function setQuitting(value = true): void {
  quitting = value
}

export function rendererUrl(hash: string): { url?: string; file?: string; hash: string } {
  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (devUrl) return { url: `${devUrl}#${hash}`, hash }
  return { file: join(__dirname, '../renderer/index.html'), hash }
}

export function loadRoute(win: BrowserWindow, hash: string): void {
  const target = rendererUrl(hash)
  if (target.url) void win.loadURL(target.url)
  else if (target.file) void win.loadFile(target.file, { hash })
}

export function secureWebPreferences(): Electron.WebPreferences {
  return {
    preload: join(__dirname, '../preload/index.js'),
    contextIsolation: true,
    nodeIntegration: false,
    sandbox: true
  }
}

/** Links open in the user's browser, never inside the app. */
export function openLinksExternally(win: BrowserWindow): void {
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('file:') && !url.startsWith(process.env['ELECTRON_RENDERER_URL'] ?? '\0')) {
      event.preventDefault()
    }
  })
}

export function createMainWindow(showOnReady: boolean, onFirstHide: () => void): BrowserWindow {
  const win = new BrowserWindow({
    width: 1100,
    height: 760,
    minWidth: 380,
    minHeight: 520,
    show: false,
    title: 'Thinker',
    icon: iconPath(),
    backgroundColor: '#0F172A',
    autoHideMenuBar: true,
    webPreferences: secureWebPreferences()
  })
  win.setMenuBarVisibility(false)
  openLinksExternally(win)
  if (showOnReady) win.once('ready-to-show', () => win.show())
  win.on('close', (event) => {
    if (quitting) return
    event.preventDefault()
    win.hide()
    onFirstHide()
  })
  win.on('closed', () => {
    mainWindow = null
  })
  loadRoute(win, '/today')
  mainWindow = win
  return win
}

export function getMainWindow(): BrowserWindow | null {
  return mainWindow
}

export function showMainWindow(route?: string): void {
  const win = mainWindow
  if (!win) return
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
  if (route) win.webContents.send(IPC.navigate, route)
}
