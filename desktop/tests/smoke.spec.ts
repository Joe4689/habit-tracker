// Smoke test of the real Electron app: first run, Today check-in, and Settings.
import { expect, test } from '@playwright/test'
import { finishSetup, launch } from './helpers'

test('first run, check in for today, and the data is still there after a reload', async () => {
  const { app, page } = await launch()
  try {
    await finishSetup(page)
    await expect(page.getByText('0 of 3 done')).toBeVisible()

    const add = page.getByRole('button', { name: 'Add one pomodoro' })
    for (let i = 0; i < 3; i++) await add.click()
    await expect(page.getByLabel('3 pomodoros')).toBeVisible()
    await expect(page.getByText('1.5 h of focus')).toBeVisible()

    const save = page.getByRole('button', { name: 'Save check-in' })
    await page.getByLabel('Weight in kg').fill('5')
    await expect(page.getByText('Enter your weight in kg, e.g. 82.45.')).toBeVisible()
    await expect(save).toBeDisabled()
    await page.getByLabel('Weight in kg').fill('82.45')

    await page.getByLabel('Title').fill('Junior ML engineer at Acme')
    await page.getByLabel('What is it?').fill('Remote role found on LinkedIn.')
    await page.getByLabel('Conditions or requirements').fill('2 years of Python')
    await page.getByLabel('Link').fill('example.com/job')
    await page.getByLabel('Link').blur()
    await expect(page.getByText('Enter a full link starting with https://.')).toBeVisible()
    await expect(save).toBeDisabled()
    await page.getByLabel('Link').fill('https://example.com/job')
    const deadline = new Date(Date.now() + 7 * 86_400_000)
    const iso = `${deadline.getFullYear()}-${String(deadline.getMonth() + 1).padStart(2, '0')}-${String(deadline.getDate()).padStart(2, '0')}`
    await page.getByLabel('Deadline').fill(iso)

    await expect(save).toBeEnabled()
    await save.click()
    await expect(page.getByText(/Saved for .*minimum is met/)).toBeVisible()
    await expect(page.getByRole('heading', { name: "Today's minimum is met" })).toBeVisible()
    await page.screenshot({ path: 'test-results/today-met.png', fullPage: true })

    await page.reload()
    await expect(page.getByLabel('3 pomodoros')).toBeVisible()
    await expect(page.getByLabel('Weight in kg')).toHaveValue('82.45')
    await expect(page.getByText('Junior ML engineer at Acme')).toBeVisible()
  } finally {
    await app.close()
  }
})

test('settings: theme applies instantly and persists', async () => {
  const { app, page } = await launch()
  try {
    await finishSetup(page)
    await page.getByRole('link', { name: 'Settings' }).click()
    await page.getByRole('radio', { name: 'Light Red' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light-red')
    await expect(page.getByText('Theme changed')).toBeVisible()
    await page.getByRole('button', { name: 'Back up now' }).click()
    await expect(page.getByText('Backup created')).toBeVisible()
    await page.screenshot({ path: 'test-results/settings.png', fullPage: true })
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light-red')
    await expect(page.getByRole('radio', { name: 'Light Red' })).toHaveAttribute(
      'aria-checked',
      'true'
    )
  } finally {
    await app.close()
  }
})
