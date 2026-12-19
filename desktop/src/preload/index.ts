// The only bridge between the UI and Node/Electron. Exposes a small, explicit API.
import { contextBridge, ipcRenderer } from 'electron'
import { IPC, type ThinkerBridge, type UpdateStatus } from '../shared/ipc'

const bridge: ThinkerBridge = {
  request: (method, path, body) => ipcRenderer.invoke(IPC.request, method, path, body),
  restartBackend: () => ipcRenderer.invoke(IPC.restartBackend),
  onNavigate: (callback) => {
    const listener = (_event: unknown, route: string): void => callback(route)
    ipcRenderer.on(IPC.navigate, listener)
    return () => ipcRenderer.removeListener(IPC.navigate, listener)
  },
  setAutostart: (enabled) => ipcRenderer.invoke(IPC.setAutostart, enabled),
  openExternal: (url) => ipcRenderer.invoke(IPC.openExternal, url),
  alarm: {
    get: () => ipcRenderer.invoke(IPC.alarmGet),
    checkIn: () => ipcRenderer.invoke(IPC.alarmCheckIn),
    snooze: () => ipcRenderer.invoke(IPC.alarmSnooze),
    dismiss: () => ipcRenderer.invoke(IPC.alarmDismiss)
  },
  updates: {
    get: () => ipcRenderer.invoke(IPC.updateGet),
    check: () => ipcRenderer.invoke(IPC.updateCheck),
    install: () => ipcRenderer.invoke(IPC.updateInstall),
    onChange: (callback) => {
      const listener = (_event: unknown, status: UpdateStatus): void => callback(status)
      ipcRenderer.on(IPC.updateChanged, listener)
      return () => ipcRenderer.removeListener(IPC.updateChanged, listener)
    }
  }
}

contextBridge.exposeInMainWorld('thinker', bridge)
