// The update UI: version in Settings, and the "ready to install" banner.
import { expect, test } from '@playwright/test'
import { finishSetup, launch } from './helpers'

test('settings shows the version, and a downloaded update shows a banner', async () => {
  const { app, page } = await launch()
  try {
    await finishSetup(page)
    await page.getByRole('link', { name: 'Settings' }).click()
    const version = await app.evaluate(({ app: electronApp }) => electronApp.getVersion())
    await expect(page.getByRole('heading', { name: 'Updates' })).toBeVisible()
    await expect(page.getByText(`You have Thinker ${version}.`)).toBeVisible()
    // Running from source: no update checks, and the page says why.
    await expect(page.getByText('This copy runs from the source code.')).toBeVisible()

    // Pretend the main process finished downloading a new version.
    await app.evaluate(({ BrowserWindow }) => {
      for (const win of BrowserWindow.getAllWindows()) {
        win.webContents.send('update:changed', {
          state: 'ready',
          currentVersion: '1.1.0',
          newVersion: '9.9.9'
        })
      }
    })
    await expect(page.getByText('Thinker 9.9.9 is ready.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Restart now' })).toHaveCount(2)
    await page.screenshot({ path: 'test-results/update-ready.png' })
  } finally {
    await app.close()
  }
})
