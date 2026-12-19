// The evening alarm: set the alarm time to "now" and wait for the alarm window.
import type {} from '../src/preload/index.d'
import { expect, test } from '@playwright/test'
import { finishSetup, launch } from './helpers'

test('alarm window lists what is missing and can be snoozed', async () => {
  test.setTimeout(120_000)
  const { app, page } = await launch()
  try {
    await finishSetup(page)
    const now = new Date()
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
    await page.evaluate(
      (t) => window.thinker!.request('PATCH', '/settings', { alarm_time: t }),
      hhmm
    )

    const alarm = await app.waitForEvent('window', { timeout: 45_000 })
    await expect(
      alarm.getByRole('heading', { name: "Today's minimum isn't met yet" })
    ).toBeVisible()
    await expect(alarm.getByText('3 more pomodoros')).toBeVisible()
    await alarm.screenshot({ path: 'test-results/alarm.png' })
    await alarm.getByRole('button', { name: /Snooze 15 min \(3 left\)/ }).click()
    await alarm.waitForEvent('close')
  } finally {
    await app.close()
  }
})
