import { join } from 'node:path'
import { app } from 'electron'

/** Files in desktop/assets, which electron-builder copies to resources/assets. */
export function assetPath(...parts: string[]): string {
  const base = app.isPackaged
    ? join(process.resourcesPath, 'assets')
    : join(app.getAppPath(), 'assets')
  return join(base, ...parts)
}

export function iconPath(): string {
  return assetPath('icons', process.platform === 'win32' ? 'icon.ico' : 'icon.png')
}
