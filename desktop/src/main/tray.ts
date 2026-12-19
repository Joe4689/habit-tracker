import { Menu, Tray, nativeImage } from 'electron'
import { assetPath } from './paths'

export function createTray(actions: {
  open: () => void
  checkIn: () => void
  quit: () => void
}): Tray {
  const image = nativeImage.createFromPath(assetPath('icons', 'tray.png'))
  const tray = new Tray(image)
  tray.setToolTip('Thinker')
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Open Thinker', click: actions.open },
      { label: 'Check in now', click: actions.checkIn },
      { type: 'separator' },
      { label: 'Quit Thinker', click: actions.quit }
    ])
  )
  tray.on('click', actions.open)
  tray.on('double-click', actions.open)
  return tray
}
