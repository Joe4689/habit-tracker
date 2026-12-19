import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron as electron, type ElectronApplication, type Page } from '@playwright/test'

/** Launch the built app (run `npm run build` first) with a throwaway data folder. */
export async function launch(): Promise<{ app: ElectronApplication; page: Page; dataDir: string }> {
  const dataDir = mkdtempSync(join(tmpdir(), 'thinker-test-'))
  const args = ['.']
  if (process.platform === 'linux') args.push('--no-sandbox')
  const app = await electron.launch({
    args,
    cwd: join(__dirname, '..'),
    env: { ...process.env, THINKER_DATA_DIR: dataDir, ELECTRON_RENDERER_URL: '' }
  })
  const page = await app.firstWindow()
  return { app, page, dataDir }
}

export async function finishSetup(page: Page): Promise<void> {
  await page.getByRole('heading', { name: 'Welcome to Thinker' }).waitFor({ timeout: 60_000 })
  await page.getByRole('button', { name: 'Start tracking' }).click()
  await page.getByRole('heading', { name: 'Today', exact: true }).waitFor()
}
