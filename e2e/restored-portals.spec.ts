import { expect, test } from '@playwright/test'

test.setTimeout(60000)

const user = (role: string) => ({
  id: role.toLowerCase(), name: 'Test User', email: 'test@example.test',
  role, approval: 'APPROVED',
})

for (const role of ['TOURIST', 'PROVIDER', 'COORDINATOR', 'ADMIN']) {
  test(`${role} has directory access and dashboard quick actions`, async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem('agianbutuan-token', 'test-token'))
    await page.route('**/api/ag/**', route => {
      const path = new URL(route.request().url()).pathname
      if (path.endsWith('/auth/me')) return route.fulfill({ json: user(role) })
      if (path.endsWith('/health')) return route.fulfill({ json: { demoMode: true } })
      return route.fulfill({ json: [] })
    })
    await page.goto('/workspace/overview')
    await expect(page.getByRole('heading', { name: 'Quick actions' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Provider directory' }).first()).toBeVisible()
    if (role === 'ADMIN') await expect(page.getByRole('link', { name: 'User List' })).toHaveCount(0)
  })
}

test('profile uses the real API shape and reports a failed picture upload after saving details', async ({ page }) => {
  let payload: Record<string, unknown> | undefined
  await page.addInitScript(() => sessionStorage.setItem('agianbutuan-token', 'test-token'))
  await page.route('**/api/ag/**', route => {
    const request = route.request()
    const path = new URL(request.url()).pathname.slice('/api/ag'.length)
    if (path === '/auth/me') return route.fulfill({ json: user('TOURIST') })
    if (path === '/health') return route.fulfill({ json: {} })
    if (path === '/users/me/profile-picture') return route.fulfill({ status: request.method() === 'GET' ? 404 : 503, json: { message: 'Picture unavailable' } })
    if (path === '/users/me/profile') {
      payload = request.postDataJSON()
      return route.fulfill({ json: { ...user('TOURIST'), ...payload } })
    }
    return route.fulfill({ json: [] })
  })
  await page.goto('/workspace/account')
  await expect(page.getByLabel('Email address')).toHaveAttribute('readonly', '')
  await page.getByLabel('Full name').fill('Updated Tourist')
  await page.locator('#profile-picture').setInputFiles({
    name: 'portrait.png', mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC', 'base64'),
  })
  await page.getByRole('button', { name: 'Save profile' }).click()
  await expect(page.getByRole('alert')).toContainText('Profile details were saved, but the picture was not')
  expect(payload).toMatchObject({ name: 'Updated Tourist' })
  expect(payload).not.toHaveProperty('email')
  expect(payload).not.toHaveProperty('avatar')
})

test('tourist reports a disruption, creates a case separately and requests assignment', async ({ page }) => {
  let reportBody: Record<string, unknown> | undefined
  let caseBody: Record<string, unknown> | undefined
  let assigned = false
  const report = { id: 'c880f9c8-d6e1-4f24-9d21-658f0d442cb3', location: 'Butuan', type: 'FLAT_TIRE' }
  const booking = { id: 'b3141f1a-0ce8-4c62-a61b-20a5a816f16b', serviceName: 'Heritage tour', status: 'VERIFIED', actions: ['RESCHEDULE'] }
  const savedCase = { id: '7d998a42-5978-440b-b73e-7378e37bce77', status: 'SUBMITTED', report, items: [] }
  let reports: object[] = []
  let cases: object[] = []
  await page.addInitScript(() => sessionStorage.setItem('agianbutuan-token', 'test-token'))
  await page.route('**/api/ag/**', async route => {
    const request = route.request()
    const path = new URL(request.url()).pathname.slice('/api/ag'.length)
    if (path === '/auth/me') return route.fulfill({ json: user('TOURIST') })
    if (path === '/health') return route.fulfill({ json: { demoMode: true } })
    if (path === '/disruptions' && request.method() === 'POST') {
      reportBody = request.postDataJSON()
      reports = [report]
      return route.fulfill({ json: report })
    }
    if (path === '/cases' && request.method() === 'POST') {
      caseBody = request.postDataJSON()
      cases = [savedCase]
      return route.fulfill({ json: savedCase })
    }
    if (path === `/cases/${savedCase.id}/assign`) {
      assigned = true
      return route.fulfill({ json: { ...savedCase, status: 'ASSIGNED' } })
    }
    if (path === '/bookings') return route.fulfill({ json: [booking] })
    if (path === '/disruptions') return route.fulfill({ json: reports })
    if (path === '/cases') return route.fulfill({ json: cases })
    return route.fulfill({ json: [] })
  })
  await page.goto('/workspace/disruptions')
  await page.getByRole('button', { name: 'Report disruption' }).click()
  let dialog = page.getByRole('dialog', { name: 'Report disruption' })
  await dialog.getByLabel('Location', { exact: true }).fill('Butuan')
  await dialog.getByLabel('Impact', { exact: true }).fill('Delayed')
  await dialog.getByRole('button', { name: 'Report disruption' }).click()
  await expect.poll(() => reportBody?.location).toBe('Butuan')
  expect(reportBody).not.toHaveProperty('bookingIds')
  await expect(page).toHaveURL(/workspace\/disruptions/)
  await dialog.getByRole('button', { name: 'Close dialog' }).click()
  await page.getByRole('link', { name: 'Coordination cases' }).click()
  await page.getByRole('button', { name: 'Create case' }).click()
  dialog = page.getByRole('dialog', { name: 'Create case' })
  await dialog.getByLabel('Report', { exact: true }).selectOption(report.id)
  await dialog.getByLabel('Booking', { exact: true }).selectOption(booking.id)
  await dialog.getByLabel('Action', { exact: true }).selectOption('RESCHEDULE')
  await dialog.getByRole('button', { name: 'Create case' }).click()
  await expect.poll(() => caseBody?.reportId).toBe(report.id)
  expect(caseBody).not.toHaveProperty('deadline')
  expect(assigned).toBe(false)
  await dialog.getByRole('button', { name: 'Close dialog' }).click()
  await page.getByRole('button', { name: /Butuan/ }).first().click()
  await page.getByRole('button', { name: 'Find a coordinator' }).click()
  await page.getByRole('button', { name: 'Find a coordinator' }).click()
  await expect.poll(() => assigned).toBe(true)
})
