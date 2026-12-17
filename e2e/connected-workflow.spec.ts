import { expect, test, type Page } from '@playwright/test'

const account = { id: 'tourist-test', name: 'Mia Santos', email: 'mia@example.test', role: 'TOURIST', approval: 'APPROVED' }
const provider = { id: '5ae68111-a182-42ea-8df6-5b6c41ddc848', name: 'Sample Riverside Café', category: 'FOOD_AND_DINING', barangay: 'Baan Riverside', address: 'Butuan City', services: [] }
const booking = { id: '930aafcc-176e-44ac-afcf-1c9560fcb754', touristId: account.id, providerId: provider.id, holder: account.name, serviceName: 'Riverside table reservation', status: 'VERIFIED', startsAt: '2026-12-17T03:00:00Z', actions: ['LATE_ARRIVAL', 'RESCHEDULE'] }
const reportId = '396377bd-b7d1-4dd9-abc5-2764727b13af'
const caseId = '01b19760-0e01-4faa-9098-4cabc4165652'
const profilePicture = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC', 'base64')

test('a signed-in member accepts revised terms and can reopen the acceptance history', async ({ page }) => {
  await prepare(page, 'TOURIST')
  const current = { role: 'TOURIST', version: 'tourist-v2', terms: { Privacy: 'Keep evidence private.' } }
  const original = { id: 'old-receipt', acceptedAt: '2026-12-01T00:00:00Z',
    linkAgreementId: { ...current, version: 'tourist-v1', terms: { Privacy: 'Original privacy terms.' } } }
  const accepted = { id: 'new-receipt', acceptedAt: '2026-12-20T00:00:00Z' }
  let saved = false
  await page.route('**/api/ag/agreements/**', route => {
    const action = new URL(route.request().url()).pathname.split('/').at(-1)
    if (action === 'current') return route.fulfill({ json: current })
    if (action === 'history') return route.fulfill({ json: saved ? [{ ...accepted, linkAgreementId: current }, original] : [original] })
    expect(route.request().method()).toBe('POST')
    expect(route.request().postDataJSON()).toEqual({ version: current.version })
    saved = true
    return route.fulfill({ json: accepted })
  })
  await page.goto('/workspace/profile')
  const open = page.getByRole('button', { name: 'Terms and Agreement' })
  await open.click()
  const dialog = page.getByRole('dialog', { name: 'Terms and Agreement' })
  await dialog.getByText('tourist-v1', { exact: false }).click()
  await expect(dialog.getByText('Original privacy terms.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Accept this agreement' }).click()
  await expect(dialog.getByText('Agreement accepted.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Close agreement' }).click()
  await open.click()
  await expect(dialog.getByText('You have accepted this version.')).toBeVisible()
  await expect(dialog.getByRole('heading', { name: 'Acceptance history' })).toBeVisible()
})

test('provider can download a receipt, revise a booking policy, and restore an archived listing', async ({ page }) => {
  await prepare(page, 'PROVIDER')
  const listing = { id: 'archived-listing', name: 'Private transfer', archived: true, priceCents: 5000, category: provider.category }
  const filesPath = `/bookings/${booking.id}/files`
  let policy = 'Original booking policy.'
  await page.route('**/api/ag/**', route => {
    const request = route.request()
    const path = new URL(request.url()).pathname.slice('/api/ag'.length)
    if (path === '/bookings') return route.fulfill({ json: [{ ...booking, policy }] })
    if (path === filesPath) return route.fulfill({ json: [{ id: 'receipt', fileName: 'receipt.png', sizeBytes: profilePicture.length }] })
    if (path === filesPath + '/receipt') return route.fulfill({ contentType: 'image/png', body: profilePicture })
    if (path === `/bookings/${booking.id}/policy`) {
      expect(request.method()).toBe('PATCH')
      policy = request.postDataJSON().policy
      return route.fulfill({ json: { policy } })
    }
    if (path === '/services') return route.fulfill({ json: [listing] })
    if (path === '/services/' + listing.id) {
      expect(request.method()).toBe('PATCH')
      expect(request.postDataJSON()).toEqual({ archived: false })
      listing.archived = false
      return route.fulfill({ json: listing })
    }
    return route.fallback()
  })
  await page.goto('/workspace/booking-verification')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download receipt.png' }).click()
  expect((await download).suggestedFilename()).toBe('receipt.png')
  await page.getByRole('button', { name: 'Update booking policy' }).click()
  const editor = page.getByRole('dialog', { name: 'Update booking policy' })
  await editor.getByLabel('Policy for this verified reservation').fill('Revised booking policy.')
  await editor.getByRole('button', { name: 'Record decision' }).click()
  await expect(page.getByText('Revised booking policy.', { exact: false })).toBeVisible()
  await page.goto('/workspace/service-listings')
  await expect(page.getByText('Archived', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Restore listing' }).click()
  await page.getByRole('button', { name: 'Restore service', exact: true }).click()
  await expect(page.getByText('Active', { exact: true })).toBeVisible()
})

test('admin can save a refund reference and manage a payout hold on the selected case', async ({ page }) => {
  await prepare(page, 'ADMIN')
  const payment = { amountCents: 5000, commissionCents: 500, earningsCents: 4500, holdReason: null as string | null }
  const settlement = { refundedCents: 0, commissionCents: 500, earningsCents: 4500 }
  const dispute = { id: 'open-dispute', reason: 'Please review the coordination fee.', status: 'OPEN', resolution: '' }
  const completed = { id: caseId, status: 'COMPLETED', report: { type: 'FLAT_TIRE' }, items: [], payment, acknowledgedAt: '2026-12-15T00:00:00Z', coordinator: { name: 'Coordinator' } }
  let payout: { amountCents: number; reference: string } | undefined
  await page.route('**/api/ag/**', route => {
    const request = route.request()
    const path = new URL(request.url()).pathname.slice('/api/ag'.length)
    if (path === '/cases') return route.fulfill({ json: [completed] })
    if (path === `/cases/${caseId}`) return route.fulfill({ json: completed })
    if (path === `/cases/${caseId}/history`) return route.fulfill({ json: {
      linkedDisputeCaseId: [dispute], linkedCaseSettlementCaseId: settlement, linkedPayoutRecordCaseId: payout,
    } })
    if (path === '/disputes/open-dispute/resolve') {
      expect(request.postDataJSON()).toEqual({ resolution: 'Fee refund recorded.', refundCents: 1250, refundReference: 'REF-1250' })
      Object.assign(dispute, { resolution: 'Fee refund recorded.', status: 'RESOLVED' })
      Object.assign(settlement, { refundedCents: 1250, commissionCents: 375, earningsCents: 3375 })
      return route.fulfill({ json: dispute })
    }
    if (path === `/cases/${caseId}/payout-hold`) {
      payment.holdReason = request.postDataJSON().reason
      return route.fulfill({ json: payment })
    }
    if (path === `/cases/${caseId}/demo-payout`) {
      payout = { amountCents: settlement.earningsCents, ...request.postDataJSON() }
      return route.fulfill({ json: payment })
    }
    return route.fallback()
  })
  await page.goto('/workspace/disputes')
  await page.getByLabel('Resolution and recorded reason').fill('Fee refund recorded.')
  await page.getByLabel('Coordination fee refunded').fill('12.50')
  await page.getByLabel('External refund reference').fill('REF-1250')
  await page.getByRole('button', { name: 'Record resolution' }).click()
  await expect(page.getByRole('heading', { name: 'Resolved dispute' })).toBeVisible()
  await page.goto('/workspace/settlements')
  await page.getByRole('button', { name: 'Place payout hold' }).click()
  await page.getByLabel('Reason for the manual hold').fill('Check settlement record.')
  await page.getByRole('button', { name: 'Record decision' }).click()
  await expect(page.getByRole('button', { name: 'Record test payout' })).toBeDisabled()
  await page.getByRole('button', { name: 'Clear payout hold' }).click()
  await page.getByRole('button', { name: 'Clear hold', exact: true }).click()
  await page.getByLabel('Test payout reference').fill('PAYOUT-33')
  await page.getByRole('button', { name: 'Record test payout' }).click()
  await expect(page.getByText('PAYOUT-33', { exact: true })).toBeVisible()
})

test('tourist can update, resolve, and delete an unused disruption report', async ({ page }) => {
  await prepare(page, 'TOURIST')
  const report = { id: reportId, type: 'FLAT_TIRE', occurredAt: '2026-12-15T00:00:00Z',
    location: 'Ampayon', impact: 'Delayed arrival', evidence: 'Initial reference', resolvedAt: null as string | null }
  const other = { ...report, id: 'other-report', location: 'Bading', impact: 'Road closed' }
  const path = `/disruptions/${reportId}`
  let deleted = false
  await page.route('**/api/ag/disruptions**', route => {
    const request = route.request()
    const resource = new URL(request.url()).pathname.slice('/api/ag'.length)
    if (resource === '/disruptions') return route.fulfill({ json: deleted ? [other] : [report, other] })
    if (resource === path + '/files') return route.fulfill({ json: [] })
    if (resource === path + '/evidence') {
      expect(request.method()).toBe('PATCH')
      report.evidence = request.postDataJSON().evidence
      return route.fulfill({ json: report })
    }
    if (resource === path + '/resolved') {
      expect(request.method()).toBe('PATCH')
      report.resolvedAt = '2026-12-15T02:00:00Z'
      return route.fulfill({ json: report })
    }
    expect(request.method()).toBe('DELETE')
    deleted = true
    return route.fulfill({ json: { id: reportId, deleted: true } })
  })
  await page.goto('/workspace/road-disruptions')
  const selector = page.getByLabel('Saved disruption reports')
  await expect(selector).toHaveValue('')
  await expect(page.getByRole('form', { name: 'Disruption report at Bading' })).toBeVisible()
  await selector.selectOption(report.id)
  await expect(page.getByRole('form', { name: 'Disruption report at Bading' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Update written evidence' }).click()
  await page.getByLabel('Evidence reference or explanation').fill('Traffic desk report')
  await page.getByRole('button', { name: 'Record decision' }).click()
  await expect(page.getByText('Traffic desk report')).toBeHidden()
  await page.getByRole('button', { name: 'Show private evidence' }).click()
  await expect(page.getByText('Traffic desk report')).toBeVisible()
  await page.getByRole('button', { name: 'Mark resolved' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Mark resolved' }).click()
  await expect(selector.locator('option:checked')).toContainText('Resolved')
  await page.getByRole('button', { name: 'Delete unused report' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete report' }).click()
  await expect(page.getByText('Disruption report deleted.')).toBeVisible()
  await expect(selector).toHaveValue('')
  await expect(page.getByRole('form', { name: 'Disruption report at Bading' })).toBeVisible()
})

test('coordination cases and disruption reports show their case outcomes', async ({ page }) => {
  await prepare(page, 'TOURIST')
  const reports = ['Pending', 'Withdrawn', 'Successful', 'Rejected'].map((status, index) => ({
    id: `report-${index}`, type: 'FLAT_TIRE', location: `${status} location`, occurredAt: '2026-12-15T00:00:00Z', impact: 'Delayed arrival',
  }))
  const rows = ['SUBMITTED', 'CANCELLED', 'COMPLETED', 'REJECTED'].map((status, index) => ({
    id: `${index}0000000-case`, status, report: reports[index],
    items: [{ id: `request-${index}`, status: index === 2 ? 'CONFIRMED' : 'PENDING', action: 'RESCHEDULE', bookingId: booking.id }],
  }))
  await page.route('**/api/ag/**', route => {
    const path = new URL(route.request().url()).pathname.slice('/api/ag'.length)
    if (path === '/disruptions') return route.fulfill({ json: reports })
    if (path === '/cases') return route.fulfill({ json: rows })
    const row = rows.find(entry => path === '/cases/' + entry.id)
    if (row) return route.fulfill({ json: row })
    if (path === '/cases/00000000-case/history') return route.fulfill({ json: {
      linkedCaseIncidentUpdateCaseId: [{ note: 'Alternate road reopened', createdAt: '2026-12-15T01:00:00Z' }],
    } })
    return route.fallback()
  })
  await page.goto('/workspace/coordination-cases')
  for (const [index, group] of ['Pending', 'Withdrawn', 'Successful', 'Other closed cases'].entries()) {
    await expect(page.getByRole('region', { name: `${group} cases`, exact: true })).toContainText(`AB-${index}0000000`)
  }
  await page.getByRole('navigation').getByRole('button', { name: 'Road disruptions', exact: true }).click()
  for (const report of reports) {
    const form = page.getByRole('form', { name: `Disruption report at ${report.location}` })
    await expect(form.getByRole('list', { name: 'Linked coordination cases' })).toContainText(report.location.split(' ')[0]!)
  }
  await expect(page.getByRole('form', { name: 'Disruption report at Pending location' })).toContainText('Alternate road reopened')
})

async function prepare(page: Page, role?: string) {
  if (role) await page.addInitScript(() => {
    if (sessionStorage.getItem('e2e-session-seeded')) return
    sessionStorage.setItem('e2e-session-seeded', 'true')
    sessionStorage.setItem('agianbutuan-token', 'workspace-token')
  })
  let report: Record<string, unknown> | undefined
  let savedCase: Record<string, unknown> | undefined
  let submittedItems: Record<string, unknown>[] = []
  let assigned = false
  let picture: Buffer | undefined
  let payoutReady = true
  const evidence = new Map<string, { id: string; fileName: string; mimeType: string; bytes: Buffer }>()
  let user = { ...account, role: role ?? account.role, branch: role === 'PROVIDER' ? provider : null }
  await page.route('**/api/ag/**', async route => {
    const request = route.request()
    const path = new URL(request.url()).pathname.slice('/api/ag'.length)
    const method = request.method()
    if (path === '/auth/login') {
      expect(request.postDataJSON()).toEqual({ email: account.email, password: 'classroom-test-password' })
      return route.fulfill({ json: { accessToken: 'workspace-token' } })
    }
    if (path === '/auth/me') return route.fulfill({ json: user })
    if (path === '/users/me' && method === 'PATCH') {
      const { name } = request.postDataJSON()
      expect(request.postDataJSON()).toEqual({ name })
      user = { ...user, name }
      return route.fulfill({ json: { id: user.id, name } })
    }
    if (path === '/health') return route.fulfill({ json: { demoMode: true, paymentMode: 'simulated' } })
    if (path === '/providers') return route.fulfill({ json: [provider] })
    if (path === '/bookings') return route.fulfill({ json: [booking] })
    if (path === '/coordinator/profile') {
      if (method === 'PATCH') {
        expect(request.postDataJSON()).toEqual({ available: true, payoutReady: false, providerAffiliations: [] })
        payoutReady = false
      }
      return route.fulfill({ json: { available: true, payoutReady } })
    }
    if (path === '/agreements/me/current') return route.fulfill({ json: { role, version: 'v1.2', terms: { Privacy: 'Keep case evidence private.' } } })
    if (path === '/users/me/profile-picture') {
      expect(request.headers().authorization).toBe('Bearer workspace-token')
      if (method === 'PUT') {
        expect(request.postDataJSON()).toEqual({ mimeType: 'image/png', base64: profilePicture.toString('base64') })
        picture = Buffer.from(request.postDataJSON().base64, 'base64')
        return route.fulfill({ json: { mimeType: 'image/png' } })
      }
      if (method === 'DELETE') {
        picture = undefined
        return route.fulfill({ status: 204 })
      }
      return picture ? route.fulfill({ contentType: 'image/png', body: picture }) : route.fulfill({ status: 404 })
    }
    if (path === '/disruptions' && method === 'POST') {
      report = { ...request.postDataJSON(), id: reportId }
      return route.fulfill({ json: report })
    }
    if (path === '/disruptions') return route.fulfill({ json: report ? [report] : [] })
    const evidencePath = `/disruptions/${reportId}/files`
    if (path === evidencePath) {
      if (method === 'POST') {
        const { name, mimeType, base64 } = request.postDataJSON()
        const file = { id: name, fileName: name, mimeType, bytes: Buffer.from(base64, 'base64') }
        evidence.set(file.id, file)
        return route.fulfill({ json: file })
      }
      return route.fulfill({ json: Array.from(evidence.values()) })
    }
    if (path.startsWith(evidencePath + '/')) {
      const id = decodeURIComponent(path.slice(evidencePath.length + 1))
      if (method === 'DELETE') {
        evidence.delete(id)
        return route.fulfill({ status: 204 })
      }
      const file = evidence.get(id)
      return file ? route.fulfill({ contentType: 'application/octet-stream', body: file.bytes }) : route.fulfill({ status: 404 })
    }
    if (path === '/cases' && method === 'POST') {
      const body = request.postDataJSON()
      expect(body.reportId).toBe(reportId)
      submittedItems = body.items
      savedCase = { id: caseId, status: 'SUBMITTED', report, items: [{ id: booking.id, bookingId: booking.id, booking,
        status: 'PENDING', action: body.items[0].action, instructions: body.items[0].instructions }] }
      return route.fulfill({ json: savedCase })
    }
    if (path === '/cases/' + caseId + '/assign') {
      assigned = true
      savedCase = { ...savedCase, status: 'ASSIGNED', coordinator: { name: 'Jules Reyes' } }
      return route.fulfill({ json: savedCase })
    }
    if (path === '/cases') return route.fulfill({ json: savedCase ? [savedCase] : [] })
    if (path === '/cases/' + caseId || path === '/cases/' + caseId + '/history') return route.fulfill({ json: savedCase })
    return route.fulfill({ json: [] })
  })
  return { items: () => submittedItems, assigned: () => assigned, report: () => report, evidence: () => Array.from(evidence.keys()) }
}

test('the restored landing and sign-in pages use the original wordmark and teal buttons', async ({ page }) => {
  await prepare(page)
  await page.setViewportSize({ width: 1920, height: 900 })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /When the road changes your plans/ })).toBeVisible()
  const homepageGutter = await page.locator('.ab-hero').evaluate(hero => hero.getBoundingClientRect().left)
  expect(homepageGutter).toBeCloseTo(24, 0)
  await expect(page.locator('.ab-provider-image img').first()).toHaveAttribute('src', '/agianbutuan-wordmark.png')
  await expect(page.getByRole('banner').getByRole('img', { name: 'AgianButuan' })).toHaveAttribute('src', '/agianbutuan-wordmark.png')
  await expect(page.getByRole('combobox', { name: 'Demo role' })).toHaveCount(0)
  await expect(page.getByRole('banner').getByRole('link', { name: /^(Create account|Sign in)$/ })).toHaveText(['Create account', 'Sign in'])
  await expect(page.getByRole('link', { name: 'Create account' })).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await expect(page.getByRole('link', { name: 'Sign in', exact: true })).toHaveCSS('background-color', 'rgb(22, 68, 91)')
  await page.getByRole('link', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'WELCOME!', exact: true })).toBeVisible()
  await expect(page.locator('.form-card')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await expect(page.getByRole('img', { name: 'AgianButuan' })).toHaveAttribute('src', '/agianbutuan-wordmark.png')
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toHaveCSS('background-color', 'rgb(22, 68, 91)')
  await expect(page.getByRole('button', { name: 'Show password' })).toBeVisible()
  const home = page.getByRole('link', { name: 'Back to Homepage' })
  await expect(home.locator('svg')).toBeVisible()
  await expect(home.locator('span')).toBeVisible()
  await expect(home.locator('span')).toHaveCSS('opacity', '1')
  await expect(home).toHaveCSS('background-color', 'rgb(220, 238, 244)')
  const homeWidth = await home.evaluate(link => link.getBoundingClientRect().width)
  await home.hover()
  await expect(home.locator('span')).toHaveCSS('opacity', '1')
  expect(await home.evaluate(link => link.getBoundingClientRect().width)).toBe(homeWidth)
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.locator('.cover-panel')).toBeHidden()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  await home.click()
  await expect(page.getByRole('heading', { name: /When the road changes your plans/ })).toBeVisible()
})

test('the landing page uses the same logo for every provider when signed in', async ({ page }) => {
  await prepare(page, 'PROVIDER')
  const other = { ...provider, id: 'another-branch', name: 'Other tourism branch' }
  await page.route('**/api/ag/providers', route => route.fulfill({ json: [provider, other] }))
  let photoRequests = 0
  await page.route('**/api/ag/users/me/profile-picture', route => {
    photoRequests++
    return route.fulfill({ contentType: 'image/png', body: profilePicture })
  })
  await page.goto('/')
  const card = page.getByRole('article').filter({ has: page.getByRole('heading', { name: provider.name }) })
  const otherCard = page.getByRole('article').filter({ has: page.getByRole('heading', { name: other.name }) })
  const dialog = page.getByRole('dialog')
  await expect(card.locator('img')).toHaveAttribute('src', '/agianbutuan-wordmark.png')
  await expect(card.locator('img')).toHaveCSS('object-fit', 'contain')
  await expect(otherCard.locator('img')).toHaveAttribute('src', '/agianbutuan-wordmark.png')
  await card.getByRole('button', { name: 'View provider' }).click()
  await expect(dialog.locator('img')).toHaveAttribute('src', '/agianbutuan-wordmark.png')
  await dialog.getByRole('button', { name: 'Close provider details' }).click()
  await expect(dialog).toBeHidden()
  await otherCard.getByRole('button', { name: 'View provider' }).click()
  await expect(dialog.locator('img')).toHaveAttribute('src', '/agianbutuan-wordmark.png')
  await expect(dialog.locator('img')).toHaveCSS('object-fit', 'contain')
  expect(photoRequests).toBe(0)
})

for (const [role, route, portal, heading, links] of [
  ['TOURIST', 'overview', 'Tourist', 'Welcome, Mia.', ['Overview', 'My bookings', 'Road disruptions', 'Coordination cases', 'Messages']],
  ['COORDINATOR', 'overview', 'Booking Coordinator', 'Coordinator overview', ['Overview', 'Assigned cases', 'Availability', 'Messages']],
  ['PROVIDER', 'branch-overview', 'Provider Representative', provider.name, ['Branch Overview', 'Service listings', 'Booking verification', 'Requests', 'Messages']],
  ['ADMIN', 'overview', 'Administrator', 'Admin overview', ['Overview', 'Applications', 'Accounts', 'Cases', 'Disputes', 'Settlements', 'Agreements']],
] as const) {
  test(role + ' dashboard, picture editor, and sign-out', async ({ page }) => {
    await prepare(page, role)
    await page.clock.setFixedTime(new Date('2026-12-16T20:04:00Z'))
    await page.goto(role === 'PROVIDER' ? '/workspace/branch-profile' : '/workspace/' + route)
    await expect(page).toHaveURL(new RegExp(`/workspace/${route}$`))
    const nav = page.getByRole('navigation', { name: portal + ' navigation' })
    await expect(nav.getByRole('button')).toHaveText([...links, 'Sign Out'])
    await expect(nav.locator('.portal-nav-link').nth(links.length)).toHaveText('Profile')
    await expect(nav.locator('.portal-nav-link').last()).toHaveText('Sign Out')
    const header = page.getByRole('banner')
    const sidebar = page.getByRole('complementary')
    await expect(page.locator('html')).toHaveCSS('scrollbar-width', 'none')
    await expect(sidebar.locator('.portal-sidebar-inner')).toHaveCSS('scrollbar-width', 'none')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize()!.width)
    await expect(sidebar.getByRole('img', { name: 'AgianButuan' })).toHaveAttribute('src', '/agianbutuan-wordmark.png')
    await expect(sidebar).toHaveCSS('background-color', 'rgb(13, 46, 61)')
    await expect(sidebar.getByRole('button', { name: 'Edit profile picture' })).toHaveCount(0)
    await expect(sidebar.getByRole('button', { name: 'Open navigation' })).toBeHidden()
    const accountSummary = sidebar.locator('.portal-account-summary')
    await expect(accountSummary.getByText(account.name, { exact: true })).toBeVisible()
    await expect(accountSummary.getByText(account.email, { exact: true })).toBeVisible()
    expect((await sidebar.boundingBox())!.x).toBeLessThan((await header.boundingBox())!.x)
    await expect(header.getByRole('heading', { name: heading, level: 1 })).toBeVisible()
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    const calendar = page.getByRole('region', { name: 'Calendar' })
    await expect(calendar.getByText('Thursday, December 17, 2026')).toBeVisible()
    await expect(calendar.getByText('4:04:00 AM PHT')).toBeVisible()
    await expect(calendar.locator('[aria-current="date"]')).toHaveText('17')
    const profile = page.getByRole('region', { name: 'Profile', exact: true })
    await expect(profile).toHaveCount(0)
    await expect(page.locator('.portal-stat')).toHaveCount(4)
    if (role === 'PROVIDER') {
      await expect(page.getByRole('heading', { name: 'Public branch details' })).toHaveCount(0)
      await expect(page.getByRole('region', { name: 'Branch reservation status' })).toBeVisible()
    }
    if (role === 'TOURIST') {
      const verified = page.getByRole('region', { name: 'Reservation status' }).getByRole('listitem').filter({ hasText: /^Verified/ })
      await expect(verified.locator('.portal-chart-value')).toHaveText('1')
    }
    await expect(nav.locator('[aria-current="page"]')).toHaveText(links[0])
    await expect(nav.locator('[aria-current="page"]')).toHaveCSS('background-color', 'rgb(35, 103, 129)')
    const inactiveSection = nav.getByRole('button', { name: links[1], exact: true })
    await inactiveSection.hover()
    await expect(inactiveSection).toHaveCSS('background-color', 'rgb(22, 68, 91)')

    await page.setViewportSize({ width: 390, height: 844 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
    await expect(nav).toBeHidden()
    await expect(accountSummary).toBeHidden()
    const openMenu = sidebar.getByRole('button', { name: 'Open navigation' })
    await openMenu.click()
    await expect(sidebar.getByRole('button', { name: 'Close navigation' })).toHaveAttribute('aria-expanded', 'true')
    await expect(accountSummary.getByText(account.email, { exact: true })).toBeVisible()
    await expect(nav.getByRole('button')).toHaveText([...links, 'Sign Out'])
    await page.keyboard.press('Escape')
    await expect(nav).toBeHidden()
    await expect(openMenu).toBeFocused()
    await openMenu.click()
    await inactiveSection.click()
    await expect(header.getByRole('heading', { name: links[1], level: 1 })).toBeVisible()
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    await expect(nav).toBeHidden()
    await openMenu.click()
    await nav.getByRole('link', { name: 'Profile', exact: true }).click()
    await expect(page).toHaveURL(/\/workspace\/profile$/)
    await expect(profile).toBeFocused()
    await expect(header.getByRole('heading', { name: 'Profile', level: 1 })).toBeVisible()
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    const sidebarHeight = await sidebar.evaluate(element => element.getBoundingClientRect().height)
    const menuRowHeight = await sidebar.locator('.portal-sidebar-inner').evaluate(element => element.getBoundingClientRect().height)
    expect(sidebarHeight).toBeCloseTo(menuRowHeight, 0)
    await expect(calendar).toHaveCount(0)
    await expect(page.locator('.portal-stat')).toHaveCount(0)
    await expect(page.locator('.legacy-public')).toHaveCount(0)
    await expect(header.getByText('Demo role')).toHaveCount(0)
    await expect(header.getByRole('button', { name: 'Public home' })).toHaveCount(0)

    const editProfile = profile.getByRole('button', { name: 'Edit personal details' })
    const fullName = profile.getByLabel('Full name')
    await expect(fullName).toBeVisible()
    await expect(fullName).toHaveValue(account.name)
    await expect(fullName).toHaveAttribute('readonly', '')
    await editProfile.click()
    await expect(fullName).toBeEditable()
    await expect(profile.getByLabel('Email address')).toHaveAttribute('readonly', '')
    if (role === 'TOURIST') {
      await profile.getByLabel('Full name').fill('Mia Garcia Santos')
      await expect(profile.getByLabel('Phone number')).toHaveCount(0)
      await profile.getByRole('button', { name: 'Save profile' }).click()
      await expect(profile.getByRole('status')).toHaveText('Profile settings saved.')
      await expect(profile.getByRole('region', { name: 'Profile picture' }).getByText('Mia Garcia Santos')).toBeVisible()
    } else await profile.getByRole('button', { name: 'Cancel edit' }).click()
    await expect(fullName).toBeVisible()
    await expect(fullName).toHaveAttribute('readonly', '')
    const edit = profile.getByRole('button', { name: 'Change profile picture' })
    const portrait = profile.getByRole('img', { name: 'Your profile picture' })
    const dialog = page.getByRole('dialog', { name: 'Edit profile picture' })
    await edit.click()
    await dialog.getByLabel('Choose a picture').setInputFiles({ name: 'portrait.png', mimeType: 'image/png', buffer: profilePicture })
    await expect(dialog.getByRole('img', { name: 'Profile picture preview' })).toBeVisible()
    await dialog.getByRole('button', { name: 'Save picture' }).click()
    await expect(dialog).toBeHidden()
    await expect(portrait).toBeVisible()
    await page.reload()
    await expect(portrait).toBeVisible()
    await expect.poll(() => portrait.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBe(1)
    await edit.click()
    await dialog.getByRole('button', { name: 'Remove picture' }).click()
    await expect(dialog).toBeHidden()
    await expect(portrait).toHaveCount(0)

    await expect(profile.getByRole('heading', { name: 'Payment details' })).toHaveCount(0)
    if (role !== 'ADMIN') {
      await profile.getByRole('button', { name: 'Terms and Agreement' }).click()
      const terms = page.getByRole('dialog', { name: 'Terms and Agreement' })
      await expect(terms.getByText('Keep case evidence private.')).toBeVisible()
      await terms.getByRole('button', { name: 'Close agreement' }).click()
    }

    if (role === 'ADMIN') {
      await openMenu.click()
      await nav.getByRole('button', { name: 'Disputes', exact: true }).click()
      await expect(page.getByText('No disputes filed.')).toBeVisible()
      await openMenu.click()
      await nav.getByRole('button', { name: 'Settlements', exact: true }).click()
      await expect(page.getByText('No confirmed test payments yet.')).toBeVisible()
    }

    await openMenu.click()
    await nav.getByRole('button', { name: 'Sign Out', exact: true }).click()
    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByRole('heading', { name: 'WELCOME!', exact: true })).toBeVisible()
    expect(await page.evaluate(() => sessionStorage.getItem('agianbutuan-token'))).toBeNull()
    await page.goto('/workspace/' + route)
    await expect(page).toHaveURL(/\/login\?next=/)
  })
}

test('the profile picture editor keeps the selection when saving fails', async ({ page }) => {
  await prepare(page, 'TOURIST')
  await page.route('**/users/me/profile-picture', route => route.request().method() === 'PUT'
    ? route.fulfill({ status: 503, json: { message: 'Picture upload unavailable.' } })
    : route.fallback())
  await page.goto('/workspace/overview#portal-profile')
  await expect(page).toHaveURL(/\/workspace\/profile$/)
  const edit = page.getByRole('button', { name: 'Change profile picture' })
  await edit.click()
  const dialog = page.getByRole('dialog', { name: 'Edit profile picture' })
  const file = dialog.getByLabel('Choose a picture')
  const save = dialog.getByRole('button', { name: 'Save picture' })
  await file.setInputFiles({ name: 'portrait.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF89a') })
  await expect(dialog.getByRole('alert')).toContainText('Choose a JPEG, PNG, or WebP')
  await expect(save).toBeDisabled()
  await file.setInputFiles({ name: 'portrait.png', mimeType: 'image/png', buffer: profilePicture })
  await save.click()
  await expect(dialog.getByRole('alert')).toHaveText('Picture upload unavailable.')
  await expect(dialog.getByRole('img', { name: 'Profile picture preview' })).toBeVisible()
  await expect(save).toBeEnabled()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(edit).toBeFocused()
})

test('the workspace displays and updates backend notifications', async ({ page }) => {
  await prepare(page, 'TOURIST')
  const notice = {
    id: '680ebc17-4036-4b80-93a8-2be522b6ab85', message: 'Your reservation was verified.',
    createdAt: '2026-12-16T20:00:00Z', readAt: null as string | null,
  }
  let dismissed = false
  await page.route(url => url.pathname.startsWith('/api/ag/notifications'), route => {
    const request = route.request()
    const path = new URL(request.url()).pathname.slice('/api/ag'.length)
    expect(request.headers().authorization).toBe('Bearer workspace-token')
    if (path === '/notifications/unread-count') return route.fulfill({ json: { unreadCount: notice.readAt || dismissed ? 0 : 1 } })
    if (path === '/notifications') return route.fulfill({ json: dismissed ? [] : [notice] })
    if (path === `/notifications/${notice.id}/read` && request.method() === 'PATCH') {
      notice.readAt = '2026-12-16T20:01:00Z'
      return route.fulfill({ json: notice })
    }
    expect(path).toBe(`/notifications/${notice.id}`)
    expect(request.method()).toBe('DELETE')
    dismissed = true
    return route.fulfill({ json: { id: notice.id, dismissed } })
  })
  await page.goto('/workspace/overview')
  await page.getByRole('button', { name: 'Notifications, 1 unread' }).click()
  const inbox = page.getByRole('region', { name: 'Notifications' })
  await expect(inbox.getByText(notice.message)).toBeVisible()
  await inbox.getByRole('button', { name: 'Mark as read' }).click()
  await expect(page.getByRole('button', { name: 'Notifications', exact: true })).toBeVisible()
  await inbox.getByRole('button', { name: 'Dismiss' }).click()
  await expect(inbox.getByText('You have no notifications.')).toBeVisible()
})

test('the administrator sees the backend agreement version for the selected role', async ({ page }) => {
  await prepare(page, 'ADMIN')
  await page.route(url => url.pathname === '/api/ag/agreements/current', route => {
    const role = new URL(route.request().url()).searchParams.get('role')
    return route.fulfill({ json: { role, version: `agianbutuan-${role?.toLowerCase()}-v1`, terms: { Privacy: 'Keep case evidence private.' } } })
  })
  await page.goto('/workspace/agreements')
  await expect(page.getByText('Version agianbutuan-tourist-v1')).toBeVisible()
  await page.getByLabel('Agreement role').selectOption('COORDINATOR')
  await expect(page.getByText('Version agianbutuan-coordinator-v1')).toBeVisible()
})

test('a tourist can assign an existing case and message its coordinator', async ({ page }) => {
  await prepare(page, 'TOURIST')
  const coordinator = { id: 'coordinator-test', name: 'Jules Reyes' }
  let assigned = false
  let sends = 0
  const message = { id: 'tourist-message', senderId: account.id, body: 'Can we move my reservation?', createdAt: '2026-12-16T20:05:00Z' }
  await page.route('**/api/ag/**', route => {
    const path = new URL(route.request().url()).pathname.slice('/api/ag'.length)
    if (path === `/cases/${caseId}/assign`) {
      expect(route.request().postDataJSON()).toEqual({})
      assigned = true
      return route.fulfill({ json: { id: caseId, coordinatorId: coordinator.id } })
    }
    if (path === '/cases' || path === `/cases/${caseId}`) {
      const entry = { id: caseId, status: assigned ? 'ASSIGNED' : 'SUBMITTED', coordinatorId: assigned ? coordinator.id : null,
        coordinator: assigned ? coordinator : null, report: { type: 'FLAT_TIRE' }, items: [] }
      return route.fulfill({ json: path === '/cases' ? [entry] : entry })
    }
    if (path === `/cases/${caseId}/messages`) {
      expect(assigned).toBe(true)
      if (route.request().method() === 'POST') {
        expect(route.request().postDataJSON()).toEqual({ text: message.body })
        sends++
        return route.fulfill({ json: message })
      }
      return route.fulfill({ json: sends ? [message] : [] })
    }
    return route.fallback()
  })
  await page.goto('/workspace/messages')
  await expect(page.getByRole('heading', { name: 'Unassigned case' })).toBeVisible()
  await page.getByRole('button', { name: 'Assign coordinator' }).click()
  await expect(page.getByRole('heading', { name: coordinator.name })).toBeVisible()
  await page.getByRole('textbox', { name: 'Message', exact: true }).fill(message.body)
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.getByRole('log').getByText(message.body)).toBeVisible()
  await expect(page.getByRole('button', { name: /new chat/i })).toHaveCount(0)
  expect(sends).toBe(1)
})

const requestItemId = '4813ee02-6ddb-41c7-b378-66c70da04431'

for (const role of ['COORDINATOR', 'PROVIDER'] as const) {
  test(`${role} uses the existing provider request thread`, async ({ page }) => {
    await prepare(page, role)
    const item = { id: requestItemId, bookingId: booking.id, booking, status: 'SENT', action: 'RESCHEDULE' }
    const entry = {
      id: caseId, status: 'IN_PROGRESS', coordinatorId: account.id, coordinator: { id: account.id, name: account.name },
      tourist: { id: 'another-tourist', name: 'Guest name' }, authorizedAt: '2026-12-16T20:00:00Z',
      report: { type: 'FLAT_TIRE' }, items: [item], payment: { amountCents: 5000, commissionCents: 500, earningsCents: 4500, coordinatorId: account.id },
    }
    const message = { id: 'provider-thread-message', senderId: account.id, body: 'The request is being reviewed.', createdAt: '2026-12-16T20:05:00Z' }
    const recipientName = role === 'COORDINATOR' ? provider.name : 'Booking coordinator'
    let sends = 0
    await page.route('**/api/ag/**', route => {
      const path = new URL(route.request().url()).pathname.slice('/api/ag'.length)
      if (path === '/cases' || path === `/cases/${caseId}`) return route.fulfill({ json: path === '/cases' ? [entry] : entry })
      if (path === `/cases/${caseId}/history`) return route.fulfill({ json: { linkedCaseSettlementCaseId: {
        coordinatorId: account.id, commissionCents: 450, earningsCents: 4050, refundedCents: 500,
      } } })
      if (path === '/provider/requests') return route.fulfill({ json: [{ ...item, case: { report: entry.report } }] })
      expect(path).not.toContain('/messages/recipient')
      if (path === `/items/${requestItemId}/messages`) {
        if (route.request().method() === 'POST') {
          expect(route.request().postDataJSON()).toEqual({ text: message.body })
          sends++
          return route.fulfill({ json: message })
        }
        return route.fulfill({ json: sends ? [message] : [] })
      }
      return route.fallback()
    })

    if (role === 'COORDINATOR') {
      await page.goto('/workspace/overview')
      const commission = page.getByRole('region', { name: 'Payout and commission' })
      await expect(commission.getByText('₱4.50', { exact: true })).toBeVisible()
      await expect(commission.getByText('₱40.50', { exact: true })).toBeVisible()
      const nav = page.getByRole('navigation')
      await nav.getByRole('link', { name: 'Profile', exact: true }).click()
      await page.getByRole('button', { name: 'Edit personal details' }).click()
      await expect(page.getByLabel('Full name')).toBeEditable()
      await page.getByRole('button', { name: 'Cancel edit' }).click()
      await expect(page.getByLabel('Full name')).toHaveAttribute('readonly', '')
      await nav.getByRole('button', { name: 'Availability', exact: true }).click()
      await expect(page).toHaveURL(/\/workspace\/availability$/)
      const readiness = page.getByLabel('Ready to receive test payouts')
      await expect(readiness).toBeChecked()
      await readiness.uncheck()
      await page.getByRole('button', { name: 'Save availability' }).click()
      await expect(page.getByText('Availability, payout readiness, and affiliations saved.')).toBeVisible()
      await page.reload()
      await expect(readiness).not.toBeChecked()
      await nav.getByRole('button', { name: 'Assigned cases' }).click()
    } else {
      await page.goto('/workspace/requests')
    }
    const messageButton = page.getByRole('button', { name: role === 'COORDINATOR' ? 'Message provider' : 'Message coordinator', exact: true })
    const messageAction = page.locator('.message-action').filter({ has: messageButton })
    await expect(messageAction.getByText(recipientName, { exact: true })).toBeVisible()
    await messageButton.click()
    await expect(page).toHaveURL(new RegExp(`/workspace/messages\\?thread=item-${requestItemId}`))
    await page.getByRole('textbox', { name: 'Message', exact: true }).fill(message.body)
    await page.getByRole('button', { name: 'Send', exact: true }).click()
    await expect(page.getByRole('log').getByText(message.body)).toBeVisible()
    expect(sends).toBe(1)
  })
}

test('a rejected checkout shows a retry and an uncertain checkout only checks status', async ({ page }) => {
  await prepare(page, 'TOURIST')
  const casePath = '/cases/' + caseId
  let attempts = 0
  let status: 'FAILED' | 'CREATING' | undefined
  let confirmed = false
  const rejection = 'Xendit rejected or could not confirm checkout. Check the test key and dashboard configuration.'
  const uncertain = 'Checkout status is uncertain. Verify the reference in Xendit before trying again.'
  const record = {
    id: caseId, status: 'AWAITING_PAYMENT', authorizedAt: '2026-12-17T00:00:00Z', quoteCents: 5000,
    report: { type: 'FLAT_TIRE', location: 'Butuan' }, items: [],
  }
  const payment = { id: 'test-payment', amountCents: 5000 }
  await page.route('**/api/ag/**', route => {
    const path = new URL(route.request().url()).pathname.slice('/api/ag'.length)
    if (path === '/health') return route.fulfill({ json: { demoMode: false, paymentMode: 'xendit-test' } })
    if (path === '/cases' || path === casePath) {
      const current = confirmed ? { ...record, status: 'IN_PROGRESS', payment } : record
      return route.fulfill({ json: path === '/cases' ? [current] : current })
    }
    if (path === `${casePath}/checkout`) {
      attempts += 1
      status = attempts === 1 ? 'FAILED' : 'CREATING'
      return route.fulfill({ status: 502, json: { message: status === 'FAILED' ? rejection : uncertain } })
    }
    if (path === `${casePath}/payment`) return route.fulfill({ json: { payment: confirmed ? payment : null, attempt: status ? { status } : null } })
    return route.fallback()
  })
  await page.goto('/workspace/coordination-cases')
  await page.getByRole('button', { name: /Start test checkout/ }).click()
  const checkout = page.getByRole('heading', { name: 'Test checkout', exact: true }).locator('..').locator('..')
  await expect(checkout.getByRole('alert')).toHaveText(rejection)
  await expect(checkout.getByText('Failed', { exact: true })).toBeVisible()
  const retry = checkout.getByRole('button', { name: /Retry test checkout/ })
  await retry.click()
  await expect(checkout.getByRole('alert')).toHaveText(uncertain)
  await expect(retry).toHaveCount(0)

  const checkStatus = checkout.getByRole('button', { name: 'Check payment status' })
  await checkStatus.click()
  await expect(checkStatus).toBeEnabled()
  await expect(checkout.getByText('Checking payment', { exact: true })).toBeVisible()
  expect(attempts).toBe(2)

  confirmed = true
  await checkStatus.click()
  await expect(checkout.getByText('Payment confirmed. Your coordinator can now contact the providers.')).toBeVisible()
  await expect(checkout.getByRole('alert')).toHaveCount(0)
  expect(attempts).toBe(2)
})

test('a provider selected on the old landing page is carried into the current reservation form', async ({ page }) => {
  await prepare(page, 'TOURIST')
  await page.goto('/')
  await page.getByRole('button', { name: 'View provider' }).click()
  await page.getByRole('link', { name: 'Register existing reservation' }).click()
  await expect(page).toHaveURL(/\/workspace\/register-reservation\?providerId=/)
  await expect(page.getByRole('heading', { name: 'Register existing reservation' })).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Approved branch' }).locator('option:checked')).toHaveText(provider.name)
})

test('the Sign in link shows the form even with a saved session', async ({ page }) => {
  await prepare(page, 'TOURIST')
  await page.goto('/')
  await page.getByRole('link', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByRole('heading', { name: 'WELCOME!', exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('textbox', { name: 'Email address' })).toBeVisible()
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeEnabled()

  await page.getByRole('textbox', { name: 'Email address' }).fill(account.email)
  await page.getByLabel('Password', { exact: true }).fill('classroom-test-password')
  const loginRequest = page.waitForRequest(request => request.method() === 'POST' && request.url().endsWith('/api/ag/auth/login'))
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await loginRequest
  await expect(page).toHaveURL(/\/workspace\/overview$/)
})

test('sign-in returns to an already requested Figma workspace screen', async ({ page }) => {
  await prepare(page)
  await page.route('**/api/ag/auth/login', route => route.request().postDataJSON().password === 'incorrect-test-password'
    ? route.fulfill({ status: 401, json: { message: 'Invalid credentials or unverified email.' } })
    : route.fallback())
  await page.goto('/workspace/road-disruptions')
  await page.getByRole('textbox', { name: 'Email address' }).fill(account.email)
  const password = page.getByLabel('Password', { exact: true })
  const submit = page.getByRole('button', { name: 'Sign in', exact: true })
  await password.fill('incorrect-test-password')
  await submit.click()
  await expect(page.getByRole('alert')).toHaveText('Sign-in failed. Check your email and password and confirm your email is verified.')
  await expect(page.getByRole('link', { name: 'Finish email confirmation' })).toHaveCount(0)
  await expect(page).toHaveURL(/\/login\?next=/)

  await password.fill('classroom-test-password')
  await submit.click()
  await expect(page.getByRole('heading', { name: 'Report road disruption' })).toBeVisible()
  await expect(page).toHaveURL(/\/workspace\/road-disruptions$/)
})

test('tourists can register using a booking reference or a receipt', async ({ page }) => {
  await prepare(page, 'TOURIST')
  const submissions: Record<string, unknown>[] = []
  await page.route('**/api/ag/bookings', async route => {
    if (route.request().method() !== 'POST') return route.fallback()
    submissions.push(route.request().postDataJSON())
    return route.fulfill({ json: { ...booking, status: 'PENDING' } })
  })
  await page.goto('/workspace/register-reservation')
  await page.getByLabel('Booked service').fill('Riverside table reservation')
  await page.getByLabel('Booking reference (optional)').fill('CONFIRM-123')
  await page.getByRole('button', { name: 'Submit for verification' }).click()
  await expect(page).toHaveURL(/\/workspace\/my-bookings$/)
  expect(submissions[0]).toMatchObject({ reference: 'CONFIRM-123', channel: 'Direct website', serviceName: booking.serviceName })
  expect(submissions[0]).not.toHaveProperty('proof')

  await page.getByRole('button', { name: 'Register existing reservation', exact: true }).click()
  await page.getByLabel('Booked service').fill('Riverside table reservation')
  await page.getByLabel('Upload receipt (optional)').setInputFiles({ name: 'receipt.png', mimeType: 'image/png', buffer: profilePicture })
  await page.getByRole('button', { name: 'Submit for verification' }).click()
  await expect(page).toHaveURL(/\/workspace\/my-bookings$/)
  expect(submissions[1]).toMatchObject({ attachments: [{ name: 'receipt.png', mimeType: 'image/png', base64: profilePicture.toString('base64') }] })
  expect(submissions[1]).not.toHaveProperty('receipt')
})

test('tourists can edit pending bookings until the provider verifies them', async ({ page }) => {
  await prepare(page, 'TOURIST')
  await page.clock.setFixedTime(new Date('2026-12-16T00:00:00Z'))
  const service = { id: 'd04957c2-1991-4d59-ba27-1ce35a21f64f', name: booking.serviceName }
  const verified = { ...booking, id: 'verified-booking', serviceName: 'Verified reservation' }
  let pending = { ...booking, serviceId: null as string | null, status: 'PENDING', reference: null, proof: 'confirmation.pdf', startsAt: '2026-12-17T03:00:23Z' }
  let attempts = 0
  let releaseSave!: () => void
  const waitForSave = new Promise<void>(resolve => { releaseSave = resolve })
  await page.route('**/api/ag/**', async route => {
    const request = route.request()
    const path = new URL(request.url()).pathname.slice('/api/ag'.length)
    if (path === '/providers') return route.fulfill({ json: [{ ...provider, services: [service] }] })
    if (path === '/bookings') return route.fulfill({ json: [pending, verified] })
    if (path === `/bookings/${pending.id}/files`) return route.fulfill({ json: [] })
    if (path === `/bookings/${pending.id}` && request.method() === 'PATCH') {
      attempts++
      if (attempts > 1) {
        pending = { ...pending, status: 'VERIFIED' }
        return route.fulfill({ status: 409, json: { message: 'Only pending bookings without case history can be edited.' } })
      }
      const changes = request.postDataJSON()
      expect(changes).toEqual({ providerId: provider.id, serviceId: service.id, serviceName: service.name, holder: 'Mia Garcia Santos',
        reference: null, proof: 'confirmation.pdf', startsAt: pending.startsAt })
      await waitForSave
      pending = { ...pending, ...changes, reference: null }
      return route.fulfill({ json: pending })
    }
    return route.fallback()
  })
  await page.goto('/workspace/my-bookings')
  await expect(page.getByRole('article').filter({ hasText: verified.serviceName }).getByRole('button', { name: 'Edit booking' })).toHaveCount(0)
  const pendingCard = page.getByRole('article').filter({ hasText: booking.serviceName })
  await pendingCard.getByRole('button', { name: 'Edit booking' }).click()
  const editor = page.getByRole('dialog', { name: 'Edit booking' })
  const bookedService = editor.getByRole('combobox', { name: 'Booked service' })
  await expect(bookedService).toHaveValue('')
  await expect(editor.getByLabel('Service name', { exact: true })).toHaveValue(booking.serviceName)
  await bookedService.selectOption(service.id)
  await expect(editor.getByLabel('Booking reference', { exact: true })).toHaveValue('')
  await expect(editor.getByLabel('Proof reference', { exact: true })).toHaveValue('confirmation.pdf')
  await expect(editor.locator('input[type="time"]')).toHaveValue('11:00')
  await editor.getByLabel('Reservation holder').fill('Mia Garcia Santos')
  try {
    await editor.getByRole('button', { name: 'Save changes' }).click()
    await expect(editor.getByRole('button', { name: 'Close dialog' })).toBeDisabled()
  } finally { releaseSave() }
  await expect(editor).toBeHidden()
  await expect(pendingCard.getByText('Mia Garcia Santos', { exact: true })).toBeVisible()
  await expect(pendingCard.getByText('Pending verification', { exact: true })).toBeVisible()

  await page.reload()
  await expect(pendingCard.getByText('Mia Garcia Santos', { exact: true })).toBeVisible()
  await pendingCard.getByRole('button', { name: 'Edit booking' }).click()
  await editor.getByRole('button', { name: 'Save changes' }).click()
  await expect(editor.getByRole('alert')).toContainText('Only pending bookings')
  await expect(editor.getByRole('button', { name: 'Save changes' })).toBeDisabled()
  await editor.getByRole('button', { name: 'Close dialog' }).click()
  await expect(pendingCard.getByText('Verified', { exact: true })).toBeVisible()
  await expect(pendingCard.getByRole('button', { name: 'Edit booking' })).toHaveCount(0)
})

test('My bookings keeps past schedules and removed bookings in history without interrupting active cases', async ({ page }) => {
  await prepare(page, 'TOURIST')
  await page.clock.install({ time: new Date('2026-12-16T15:57:00Z') })
  const upcoming = { ...booking, serviceName: 'Upcoming reservation' }
  const today = { ...booking, id: 'today-booking', serviceName: 'Today’s reservation', startsAt: '2026-12-16T03:00:00Z' }
  const past = { ...booking, id: 'past-booking', serviceName: 'Past reservation', startsAt: '2026-12-15T03:00:00Z' }
  const linked = { ...past, id: 'linked-booking', serviceName: 'Booking in coordination' }
  const cancelled = { ...booking, id: 'cancelled-booking', serviceName: 'Cancelled reservation', reservationOutcome: 'CANCELLED' }
  const coordination = { id: caseId, status: 'ASSIGNED', tourist: { name: account.name },
    report: { type: 'FLAT_TIRE' }, items: [{ id: 'linked-item', booking: linked, bookingId: linked.id, action: 'RESCHEDULE', status: 'PENDING' }] }
  const bookingWrites: string[] = []
  await page.route('**/api/ag/**', route => {
    const request = route.request()
    const path = new URL(request.url()).pathname.slice('/api/ag'.length)
    if (path.startsWith('/bookings') && request.method() !== 'GET') bookingWrites.push(request.method())
    if (path === '/bookings') return route.fulfill({ json: [upcoming, today, past, linked, cancelled] })
    if (path === '/cases') return route.fulfill({ json: [coordination] })
    if (path === `/cases/${caseId}`) return route.fulfill({ json: coordination })
    return route.fallback()
  })
  await page.goto('/workspace/my-bookings')
  const upcomingCard = page.getByRole('article').filter({ hasText: upcoming.serviceName })
  const linkedCard = page.getByRole('article').filter({ hasText: linked.serviceName })
  const history = page.locator('details').filter({ hasText: 'Booking history' })
  const summary = history.locator('summary')
  await expect(upcomingCard).toBeVisible()
  await expect(page.getByText(today.serviceName, { exact: true })).toBeVisible()
  await expect(linkedCard.getByText('In coordination', { exact: true })).toBeVisible()
  await expect(linkedCard.getByRole('button', { name: 'Remove from active bookings' })).toHaveCount(0)
  await expect(summary).toHaveText('Booking history (2)')
  await expect(page.getByText(past.serviceName, { exact: true })).toBeHidden()
  await summary.click()
  await expect(history.getByText(past.serviceName, { exact: true })).toBeVisible()
  await expect(history.getByText(cancelled.serviceName, { exact: true })).toBeVisible()

  await upcomingCard.getByRole('button', { name: 'Remove from active bookings' }).click()
  await expect(page.getByText('Booking moved to history in this browser.', { exact: true })).toBeVisible()
  await expect(summary).toHaveText('Booking history (3)')
  await page.reload()
  await expect(summary).toHaveText('Booking history (3)')
  await summary.click()
  await history.getByRole('button', { name: 'Restore booking' }).click()
  await expect(page.getByText('Booking restored to the active list in this browser.', { exact: true })).toBeVisible()
  await expect(upcomingCard).toBeVisible()
  await expect(history.getByText(upcoming.serviceName, { exact: true })).toHaveCount(0)

  await page.clock.fastForward(3 * 60_000)
  await expect(summary).toHaveText('Booking history (3)')
  await expect(history.getByText(today.serviceName, { exact: true })).toBeVisible()
  await expect(linkedCard).toBeVisible()
  expect(bookingWrites).toEqual([])
})

test('the case picker shows verified bookings and explains why a booking is unavailable', async ({ page }) => {
  await prepare(page, 'TOURIST')
  let newlyVerified = false
  const recent = { ...booking, id: 'booking-just-reviewed', serviceName: 'Booking recently sent for verification' }
  const locked = { ...booking, id: 'booking-in-active-case', serviceName: 'Booking already in coordination' }
  const noChanges = { ...booking, id: 'booking-without-changes', serviceName: 'Booking without change options', actions: [] }
  const report = { id: reportId, type: 'FLAT_TIRE', location: 'Butuan City', impact: 'Delayed arrival', occurredAt: '2026-12-16T00:00:00Z' }
  const active = { id: caseId, status: 'ASSIGNED', report, items: [{ id: 'active-item', bookingId: locked.id, activeBookingKey: locked.id, booking: locked, status: 'PENDING', action: 'RESCHEDULE' }] }
  const cancelled = { id: 'cancelled-case', status: 'CANCELLED', tourist: { id: account.id, name: 'Earlier profile name' }, report,
    items: [{ id: 'cancelled-item', bookingId: recent.id, activeBookingKey: null, booking: { ...recent, status: 'PENDING' }, status: 'WITHDRAWN', action: 'RESCHEDULE' }] }
  await page.route('**/api/ag/**', route => {
    const path = new URL(route.request().url()).pathname.slice('/api/ag'.length)
    if (path === '/bookings') return route.fulfill({ json: [{ ...recent, status: newlyVerified ? 'VERIFIED' : 'PENDING' }, locked, noChanges] })
    if (path === '/disruptions') return route.fulfill({ json: [report] })
    if (path === '/cases') return route.fulfill({ json: [active, cancelled] })
    if (path === `/cases/${active.id}`) return route.fulfill({ json: active })
    if (path === `/cases/${cancelled.id}`) return route.fulfill({ json: cancelled })
    return route.fallback()
  })
  await page.goto('/workspace/create-coordination-case')
  await expect(page.getByRole('heading', { name: 'No bookings available for a new case' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'No verified bookings yet' })).toHaveCount(0)
  const lockedCard = page.getByRole('article').filter({ hasText: locked.serviceName })
  await expect(lockedCard.getByText('Verified', { exact: true })).toBeVisible()
  await expect(lockedCard.getByText('Already in an active case')).toBeVisible()
  await expect(lockedCard.getByRole('checkbox')).toBeDisabled()
  await expect(page.getByText('No provider-supported changes')).toBeVisible()
  const reviewed = page.getByRole('checkbox', { name: new RegExp(recent.serviceName) })
  await expect(reviewed).toBeDisabled()

  newlyVerified = true
  await page.getByRole('button', { name: 'Refresh bookings' }).click()
  await expect(reviewed).toBeEnabled()
  await reviewed.check()
  await expect(page.getByRole('combobox', { name: 'Requested change' })).toHaveValue('Late arrival')
  await expect(page.getByRole('button', { name: 'Create coordination case', exact: true })).toBeEnabled()
  await lockedCard.getByRole('button', { name: /View case AB-/ }).click()
  await expect(page).toHaveURL(/\/workspace\/coordination-cases$/)
  await expect(page.getByRole('region', { name: 'Pending cases' }).getByRole('button', { pressed: true })).toContainText('AB-01B19760')
})

test('tourists can correct a saved disruption and carry its evidence into the case', async ({ page }) => {
  await prepare(page, 'TOURIST')
  const original = { id: reportId, type: 'ENGINE_FAILURE', occurredAt: '2026-12-15T21:58:24Z',
    location: 'Original landmark', impact: 'Original impact', evidence: 'Dispatcher reference', affectedBookings: [{ bookingId: booking.id }] }
  let saved = original
  const photo = { id: 'photo', fileName: 'road.png', mimeType: 'image/png', body: profilePicture }
  const pdf = { id: 'pdf', fileName: 'notice.pdf', mimeType: 'application/pdf', body: Buffer.from('%PDF-1.4\nnotice') }
  const savedFiles = [photo]
  let corrections = 0
  let pdfAttempts = 0
  await page.route('**/api/ag/**', route => {
    const request = route.request()
    const path = new URL(request.url()).pathname.slice('/api/ag'.length)
    if (path === '/disruptions') {
      expect(request.method()).toBe('GET')
      return route.fulfill({ json: [saved] })
    }
    if (path === `/disruptions/${original.id}` && request.method() === 'PATCH') {
      const data = request.postDataJSON()
      corrections++
      expect(data).toEqual({ type: original.type, occurredAt: original.occurredAt, location: 'Corrected landmark', impact: 'Revised arrival estimate' })
      saved = { ...original, ...data }
      return route.fulfill({ json: saved })
    }
    if (path === `/disruptions/${original.id}/files` && request.method() === 'GET') return route.fulfill({ json: savedFiles })
    if (path === `/disruptions/${original.id}/files` && request.method() === 'POST') {
      expect(request.postDataJSON()).toEqual({ name: pdf.fileName, mimeType: pdf.mimeType, base64: pdf.body.toString('base64') })
      if (++pdfAttempts === 1) return route.fulfill({ status: 503, json: { message: 'Evidence upload unavailable.' } })
      savedFiles.push(pdf)
      return route.fulfill({ json: pdf })
    }
    const file = [photo, pdf].find(entry => path.endsWith(`/files/${entry.id}`))
    if (file) return route.fulfill({ contentType: 'application/octet-stream', body: file.body })
    return route.fallback()
  })
  await page.goto('/workspace/road-disruptions')
  await page.getByRole('button', { name: 'Edit details' }).click()
  await expect(page.getByRole('combobox', { name: 'Incident type' })).toHaveValue('Other road disruption')
  await expect(page.getByLabel('Incident time (PHT)')).toHaveValue('2026-12-16T05:58')
  await expect(page.getByLabel('Road or nearby landmark')).toHaveValue(original.location)
  await expect(page.getByLabel('How does this affect your arrival?')).toHaveValue(original.impact)
  await page.getByRole('button', { name: 'Cancel edit' }).click()
  await expect(page.getByText(original.impact, { exact: true })).toBeVisible()
  expect(corrections).toBe(0)

  await page.getByRole('button', { name: 'Edit details' }).click()
  await page.getByLabel('Road or nearby landmark').fill('Corrected landmark')
  await page.getByLabel('How does this affect your arrival?').fill('Revised arrival estimate')
  await page.getByRole('button', { name: 'Show private evidence' }).click()
  await page.getByRole('button', { name: 'Open preview of road.png' }).click()
  const preview = page.getByRole('dialog', { name: 'road.png' })
  await expect(preview.getByRole('img', { name: 'road.png' })).toBeVisible()
  await preview.getByRole('button', { name: 'Close image preview' }).click()
  await page.getByLabel('Add evidence (optional)').setInputFiles({ name: pdf.fileName, mimeType: pdf.mimeType, buffer: pdf.body })
  await page.getByRole('button', { name: 'Save corrections and select bookings' }).click()
  await expect(page.getByText(/Retry or remove the files that did not upload/)).toBeVisible()
  await expect(page).toHaveURL(/\/workspace\/road-disruptions$/)
  await page.getByRole('button', { name: 'Save report and select bookings' }).click()
  await expect(page).toHaveURL(/\/workspace\/create-coordination-case$/)
  await expect(page.getByText('Revised arrival estimate', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Show private evidence' }).click()
  await expect(page.getByRole('img', { name: 'Preview of road.png' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Download notice.pdf' })).toBeVisible()
  await expect(page.getByText('Dispatcher reference', { exact: true })).toBeVisible()
  expect(corrections).toBe(1)
  expect(pdfAttempts).toBe(2)

  await page.getByRole('button', { name: 'Edit details' }).click()
  await expect(page).toHaveURL(/\/workspace\/road-disruptions$/)
  await expect(page.getByLabel('Road or nearby landmark')).toHaveValue('Corrected landmark')
})

test('saving the report opens booking selection and leaves assignment as a separate action', async ({ page, context }) => {
  const api = await prepare(page, 'TOURIST')
  let verified = false
  await page.route('**/api/ag/bookings', route => route.fulfill({ json: [{ ...booking, status: verified ? 'VERIFIED' : 'PENDING' }] }))
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: 8.94917, longitude: 125.54361 })
  await page.goto('/workspace/road-disruptions')
  const save = page.getByRole('button', { name: 'Save report and select bookings' })
  await expect(page.getByRole('button', { name: 'Use sample bus breakdown' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Use my location' }).click()
  await expect(page.getByLabel('Road or nearby landmark')).toHaveValue('8.94917, 125.54361')
  await page.getByRole('button', { name: 'Select an address' }).click()
  await page.getByRole('combobox', { name: 'Region', exact: true }).selectOption('1600000000')
  await page.getByRole('combobox', { name: 'City or municipality' }).selectOption({ label: 'City of Butuan' })
  await page.getByRole('combobox', { name: 'Barangay', exact: true }).selectOption({ label: 'Ampayon' })
  await page.getByLabel('Street or landmark (optional)').fill('Agusan–Butuan Highway')
  await page.getByLabel('How does this affect your arrival?').fill('The bus broke down. We will arrive two hours late.')
  const evidenceInput = page.getByLabel('Add evidence (optional)')
  await expect(evidenceInput).toBeHidden()
  await page.getByRole('button', { name: 'Show private evidence' }).click()
  await evidenceInput.setInputFiles({ name: 'incorrect.png', mimeType: 'image/png', buffer: profilePicture })
  await expect(page.getByRole('img', { name: 'Preview of incorrect.png' })).toBeVisible()
  await page.getByRole('button', { name: 'Remove incorrect.png' }).click()
  await expect(page.getByRole('img', { name: 'Preview of incorrect.png' })).toHaveCount(0)
  await evidenceInput.setInputFiles({ name: 'road.png', mimeType: 'image/png', buffer: profilePicture })
  verified = true
  await save.click()
  await expect(page.getByRole('heading', { name: 'Create coordination case' })).toBeVisible()
  expect(api.report()?.location).toBe('Agusan–Butuan Highway, Ampayon, City of Butuan, Region XIII (Caraga)')
  expect(api.evidence()).toEqual(['road.png'])
  await page.getByRole('button', { name: 'Road disruptions', exact: true }).click()
  await page.getByRole('button', { name: 'Show private evidence' }).click()
  await expect(page.getByRole('img', { name: 'Preview of road.png' })).toBeVisible()
  await page.getByRole('button', { name: 'Remove road.png' }).click()
  await expect(page.getByRole('img', { name: 'Preview of road.png' })).toHaveCount(0)
  await evidenceInput.setInputFiles({ name: 'replacement.png', mimeType: 'image/png', buffer: profilePicture })
  await save.click()
  await expect(page.getByRole('heading', { name: 'Create coordination case' })).toBeVisible()
  expect(api.evidence()).toEqual(['replacement.png'])
  await expect(page.getByRole('checkbox', { name: /Riverside table reservation/ })).toBeEnabled()
  await page.getByRole('checkbox', { name: /Riverside table reservation/ }).check()
  await page.getByLabel('Preferences (optional)').fill('After 5 PM')
  await page.getByRole('button', { name: 'Create coordination case', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Coordination cases', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Show private evidence' }).click()
  await expect(page.getByRole('img', { name: 'Preview of replacement.png' })).toBeVisible()
  expect(api.assigned()).toBe(false)
  await page.getByRole('button', { name: 'Assign coordinator', exact: true }).click()
  await expect(page.getByText('Jules Reyes', { exact: true }).first()).toBeVisible()
  expect(api.assigned()).toBe(true)
  expect(api.items()).toEqual([{ bookingId: booking.id, action: 'LATE_ARRIVAL', instructions: expect.stringContaining('Preferences: After 5 PM') }])
})

test('a tourist sees the exact provider offer only after the coordinator presents it', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('agianbutuan-token', 'workspace-token'))
  const offerId = '58f9f73d-d187-4e83-b0a8-593df24ab575'
  const coordinatorId = 'coordinator-test'
  let presented = false
  const saved = { id: caseId, tourist: { name: account.name }, coordinatorId, coordinator: { name: 'Jules Reyes' },
    status: 'IN_PROGRESS', authorizedAt: '2026-12-15T00:00:00Z', payment: { amountCents: 5000 },
    report: { id: reportId, type: 'FLAT_TIRE', location: 'Butuan City', impact: 'Delayed travel', occurredAt: '2026-12-15T00:00:00Z' },
    items: [{ id: 'a54d6d50-cacf-47aa-9d06-105184db48e0', bookingId: booking.id, booking,
      action: 'LATE_ARRIVAL', status: 'OFFERED', offers: [{ id: offerId, status: 'OPEN',
        terms: 'Hold the original booking for one hour.', expiresAt: '2040-12-17T03:00:00Z' }] }],
  }
  await page.route('**/api/ag/**', route => {
    const path = new URL(route.request().url()).pathname.slice('/api/ag'.length)
    if (path === '/auth/me') return route.fulfill({ json: account })
    if (path === '/providers') return route.fulfill({ json: [provider] })
    if (path === '/bookings') return route.fulfill({ json: [booking] })
    if (path === '/cases') return route.fulfill({ json: [saved] })
    if (path === '/cases/' + caseId || path === '/cases/' + caseId + '/history') return route.fulfill({ json: saved })
    expect(path).not.toContain('/messages/recipient')
    if (path === '/cases/' + caseId + '/messages') return route.fulfill({ json: presented ? [{
      id: 'presentation-event', senderId: coordinatorId, createdAt: '2026-12-15T00:00:00Z',
      body: 'Offer presented to tourist (AgianButuan reference: ' + offerId + ')',
    }] : [] })
    return route.fulfill({ json: [] })
  })
  await page.goto('/workspace/coordination-cases')
  await expect(page.getByRole('heading', { name: 'Booking outcomes' })).toBeVisible()
  const messageAction = page.locator('.message-action').filter({ has: page.getByRole('button', { name: 'Message coordinator', exact: true }) })
  await expect(messageAction.getByText('Jules Reyes', { exact: true })).toBeVisible()
  await expect(messageAction.locator('.portal-avatar')).toHaveText('JR')
  await expect(page.getByRole('button', { name: 'Accept offer', exact: true })).toHaveCount(0)
  presented = true
  await page.reload()
  await expect(page.getByText('Hold the original booking for one hour.', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Accept offer', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Decline offer', exact: true })).toBeVisible()
})

test('registration uses one full name and hands off to the shared verification layout', async ({ page }) => {
  const verificationToken = 'a'.repeat(64)
  const renewedToken = 'b'.repeat(64)
  let verified = false
  await page.route('**/api/ag/**', route => {
    const request = route.request()
    const path = new URL(request.url()).pathname.slice('/api/ag'.length)
    if (path === '/health') return route.fulfill({ json: { demoMode: true, paymentMode: 'simulated' } })
    if (path === '/agreements/current') return route.fulfill({ json: { role: 'TOURIST', version: 'v1.2', terms: { responsibilities: 'Your provider retains the reservation.' } } })
    if (path === '/auth/register') {
      expect(request.postDataJSON()).toEqual({ name: account.name, role: 'TOURIST', email: account.email, password: 'classroom-test-password', acceptedAgreementVersion: 'v1.2' })
      return route.fulfill({ json: { delivered: false, demoVerificationToken: verificationToken } })
    }
    if (path === '/auth/resend') {
      expect(request.postDataJSON()).toEqual({ email: account.email, password: 'classroom-test-password' })
      return route.fulfill({ json: { delivered: false, demoVerificationToken: renewedToken } })
    }
    if (path === '/auth/verify') {
      expect(request.postDataJSON()).toEqual({ email: account.email, token: renewedToken })
      verified = true
      return route.fulfill({ json: account })
    }
    return route.fulfill({ json: [] })
  })
  await page.goto('/verify?email=' + encodeURIComponent(account.email))
  await expect(page).toHaveURL(/\/register$/)
  await expect(page.getByRole('button', { name: 'Verify email', exact: true })).toHaveCount(0)
  await expect(page.getByRole('checkbox', { name: 'I accept the terms and agreement' })).toBeEnabled()
  await expect(page.getByRole('img', { name: 'AgianButuan' })).toHaveAttribute('src', '/agianbutuan-wordmark.png')
  await expect(page.getByRole('button', { name: 'Create account', exact: true })).toHaveCSS('background-color', 'rgb(22, 68, 91)')
  await page.getByLabel('Full name', { exact: true }).fill(account.name)
  await expect(page.getByLabel(/^(first|middle|last) name$/i)).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Review and agree' })).toHaveCount(0)
  const terms = page.getByRole('button', { name: 'terms and agreement' })
  await terms.click()
  await expect(page.getByText('Your provider retains the reservation.')).toBeVisible()
  await terms.click()
  await expect(page.getByText('Your provider retains the reservation.')).toBeHidden()
  const back = page.getByRole('link', { name: 'Back to Sign In' })
  await expect(back.locator('svg')).toBeVisible()
  await expect(back.locator('span')).toBeVisible()
  await expect(back.locator('span')).toHaveCSS('opacity', '1')
  await page.getByLabel('Email address', { exact: true }).fill(account.email)
  await page.getByLabel('Password', { exact: true }).fill('classroom-test-password')
  await page.getByRole('checkbox', { name: 'I accept the terms and agreement' }).check()
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Verify email', exact: true })).toBeVisible()
  await expect(page.locator('.legacy-public .auth-page')).toBeVisible()
  await expect(page.locator('.form-card')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await expect(page.getByRole('button', { name: 'Resend verification email' })).toBeVisible()
  await expect(page.getByLabel('Email address', { exact: true })).toHaveAttribute('readonly', '')
  await page.getByRole('link', { name: 'Back to Sign In' }).click()
  await expect(page.getByRole('heading', { name: 'WELCOME!', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: /verification|email confirmation/i })).toHaveCount(0)
  await page.getByRole('link', { name: 'Create an account' }).click()
  await page.getByRole('link', { name: 'Resume email verification' }).click()
  await expect(page).toHaveURL(/\/verify\?/)
  await page.reload()
  await expect(page.getByRole('button', { name: 'Simulate email verification' })).toBeVisible()
  await expect(page.getByLabel('Verification code')).toHaveCount(0)
  await page.getByRole('button', { name: 'Resend verification email' }).click()
  await page.getByLabel('Account password').fill('classroom-test-password')
  await page.getByRole('button', { name: 'Send a new code' }).click()
  await expect(page.getByText('A new verification code was generated for local testing.')).toBeVisible()
  await page.getByRole('button', { name: 'Simulate email verification' }).click()
  await expect(page).toHaveURL(/\/login\?/)
  await expect(page.getByLabel('Email address', { exact: true })).toHaveValue(account.email)
  await expect(page.getByText('Your account is ready. Sign in to continue.')).toBeVisible()
  expect(verified).toBe(true)
  await page.goto('/verify')
  await expect(page).toHaveURL(/\/register$/)
  await expect(page.getByRole('link', { name: 'Resume email verification' })).toHaveCount(0)
})

test('provider registration can retry loading Butuan barangays', async ({ page }) => {
  let attempts = 0
  await page.route('**/locations/1600000000.json', async route => {
    attempts++
    if (attempts === 1) return route.fulfill({ status: 404 })
    return route.continue()
  })
  await page.route('**/api/ag/agreements/current**', route => {
    const role = new URL(route.request().url()).searchParams.get('role')
    return route.fulfill({ json: { role, version: 'v1', terms: {} } })
  })
  await page.goto('/register')
  await page.getByRole('radio', { name: 'Tourism Service Provider', exact: true }).check()
  await expect(page.getByRole('alert')).toContainText('Butuan barangays could not load')
  await expect(page.getByRole('combobox', { name: 'Barangay', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: 'Retry loading barangays' }).click()
  await expect(page.getByRole('combobox', { name: 'Barangay', exact: true })).toBeEnabled()
  await page.getByRole('combobox', { name: 'Barangay', exact: true }).selectOption('Ampayon')
  await expect(page.getByText('Ampayon, City of Butuan, Agusan del Norte, Region XIII (Caraga)')).toBeVisible()
})

test('coordinator sign up and assessment submit together on one page', async ({ page }) => {
  const assessment = Array.from({ length: 10 }, (_, index) => ({ question: `Question ${index + 1}`, choices: ['First answer', 'Second answer'] }))
  let submitted = false
  await page.route('**/api/ag/**', route => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith('/agreements/current')) {
      return route.fulfill({ json: { role: url.searchParams.get('role'), version: 'v1', terms: {} } })
    }
    if (url.pathname.endsWith('/assessment')) return route.fulfill({ json: assessment })
    if (url.pathname.endsWith('/auth/register')) {
      expect(route.request().postDataJSON()).toMatchObject({
        name: 'Mia Santos', role: 'COORDINATOR', applicationNote: 'Local travel experience', answers: Array(10).fill(1),
      })
      submitted = true
      return route.fulfill({ json: { delivered: true } })
    }
    return route.fulfill({ json: {} })
  })
  await page.goto('/register')
  await page.getByRole('radio', { name: 'Booking Coordinator', exact: true }).check()
  await expect(page.locator('form > section h2')).toHaveText(['Sign up details', 'Coordinator assessment'])
  await page.getByLabel('Full name', { exact: true }).fill('Mia Santos')
  await page.getByLabel('Email address').fill(account.email)
  await page.getByLabel('Password', { exact: true }).fill('classroom-test-password')
  const questions = page.getByRole('region', { name: 'Coordinator assessment' }).getByRole('combobox')
  await expect(questions).toHaveCount(10)
  for (const question of await questions.all()) await question.selectOption({ label: 'Second answer' })
  await page.getByLabel('Application background').fill('Local travel experience')
  await page.getByRole('checkbox', { name: 'I accept the terms and agreement' }).check()
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await expect(page).toHaveURL(/\/verify\?/)
  expect(submitted).toBe(true)
})

test('professional registration submits only the images kept by the applicant', async ({ page }) => {
  let submission: Record<string, unknown> | undefined
  await page.route('**/api/ag/**', route => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith('/agreements/current')) {
      return route.fulfill({ json: { role: url.searchParams.get('role'), version: 'v1.2', terms: { privacy: 'Application images are for review.' } } })
    }
    if (url.pathname.endsWith('/auth/register')) {
      submission = route.request().postDataJSON()
      return route.fulfill({ json: { delivered: true } })
    }
    if (url.pathname.endsWith('/auth/me')) return route.fulfill({ json: { ...account, role: 'ADMIN' } })
    if (url.pathname.endsWith('/admin/applications')) return route.fulfill({ json: [{
      ...account, role: 'PROVIDER', approval: 'PENDING', name: submission?.name, applicationNote: submission?.applicationNote,
      linkedProfessionalApplicationUserId: { status: 'PENDING', attachmentRefs: submission?.attachmentRefs },
    }] })
    return route.fulfill({ json: [] })
  })
  await page.goto('/register')
  await page.getByRole('radio', { name: 'Tourism Service Provider', exact: true }).check()
  await expect(page.locator('form > section h2')).toHaveText(['Sign up details', 'Branch details'])
  await page.getByLabel('Branch name').fill('Sample Branch')
  const location = page.getByRole('group', { name: 'Branch location', exact: true })
  await expect(location.getByRole('button', { name: 'Enter address directly' })).toHaveCount(0)
  await expect(location.getByRole('combobox', { name: 'Region', exact: true })).toHaveCount(0)
  await expect(location.getByRole('combobox', { name: 'City or municipality' })).toHaveCount(0)
  const barangay = location.getByRole('combobox', { name: 'Barangay', exact: true })
  await expect(barangay).toBeEnabled()
  await barangay.selectOption('Doongan')
  await location.getByLabel('Street or landmark (optional)').fill('Main Street')
  await page.getByRole('radio', { name: 'Tourist', exact: true }).check()
  await expect(page.getByLabel('Full name', { exact: true })).toBeVisible()
  await page.getByRole('radio', { name: 'Tourism Service Provider', exact: true }).check()
  await expect(barangay).toHaveValue('Doongan')
  await expect(location.getByLabel('Street or landmark (optional)')).toHaveValue('Main Street')
  await page.getByLabel('Contact', { exact: true }).fill('branch@example.test')
  await page.getByLabel('Support hours', { exact: true }).fill('Monday to Saturday, 8 AM to 5 PM')
  await page.getByLabel('Booking policy', { exact: true }).fill('Rescheduling depends on availability.')
  await page.getByLabel('Application background').fill('Local hosting experience')
  const largeImage = Buffer.from(await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 480
    const context = canvas.getContext('2d')!
    const pixels = context.createImageData(480, 480)
    for (let offset = 0; offset < pixels.data.length; offset += 4) {
      pixels.data[offset] = Math.imul(offset, 123456789) >>> 24
      pixels.data[offset + 1] = Math.imul(offset, 313781717) >>> 24
      pixels.data[offset + 2] = Math.imul(offset, 617981171) >>> 24
      pixels.data[offset + 3] = 255
    }
    context.putImageData(pixels, 0, 0)
    return canvas.toDataURL('image/png').split(',')[1]!
  }), 'base64')
  expect(largeImage.length).toBeGreaterThan(3000)
  await page.getByLabel('Supporting images').setInputFiles([
    { name: 'remove.png', mimeType: 'image/png', buffer: profilePicture },
    { name: 'keep.png', mimeType: 'image/png', buffer: largeImage },
  ])
  await page.getByRole('button', { name: 'Remove remove.png', exact: true }).click()
  await expect(page.getByRole('list', { name: 'Selected supporting images' })).toHaveText('keep.png')
  await expect(page.getByRole('button', { name: 'Continue', exact: true })).toHaveCount(0)
  await expect(page.getByLabel('Last Name', { exact: true })).toHaveCount(0)
  await expect(page.getByLabel('First Name', { exact: true })).toHaveCount(0)
  await page.getByLabel('Provider Representative Full Name', { exact: true }).fill('Mia Santos')
  await page.getByLabel('Email address', { exact: true }).fill(account.email)
  await page.getByLabel('Password', { exact: true }).fill('classroom-test-password')
  await page.getByRole('checkbox', { name: 'I accept the terms and agreement' }).check()
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await expect(page.getByLabel('Verification code')).toBeVisible()
  expect(submission).toMatchObject({
    name: 'Mia Santos', role: 'PROVIDER', applicationNote: 'Local hosting experience',
    branch: {
      name: 'Sample Branch', barangay: 'Doongan', address: 'Main Street, Doongan, City of Butuan, Agusan del Norte, Region XIII (Caraga)', category: 'ACCOMMODATION',
      supportHours: 'Monday to Saturday, 8 AM to 5 PM', policy: 'Rescheduling depends on availability.',
    },
  })
  const images = submission?.attachmentRefs as string[]
  expect(images).toHaveLength(1)
  expect(images[0]).toMatch(/^data:image\/jpeg;base64,/)
  expect(images[0]!.length).toBeLessThanOrEqual(3000)

  await page.addInitScript(() => sessionStorage.setItem('agianbutuan-token', 'test-admin'))
  await page.goto('/workspace/applications')
  await expect(page.getByRole('img', { name: 'Application image 1' })).toHaveAttribute('src', images[0]!)
})

test('provider can update hosted branch contact details', async ({ page }) => {
  await prepare(page, 'PROVIDER')
  let saved: unknown
  let attempts = 0
  await page.route('**/api/ag/provider/branch', route => {
    if (route.request().method() === 'PATCH') {
      if (++attempts === 1) return route.fulfill({ status: 400, json: { message: 'Save failed' } })
      saved = route.request().postDataJSON()
      return route.fulfill({ json: saved })
    }
    return route.fulfill({ json: { contact: 'Old contact', supportHours: 'Morning', bookingUrl: null } })
  })
  await page.goto('/workspace/branch-overview')
  const section = page.getByRole('region', { name: 'Branch details' })
  await section.getByLabel('Contact', { exact: true }).fill('New contact')
  await section.getByLabel('Support hours').fill('Every day')
  await section.getByLabel('Booking URL (optional)').fill('https://example.test/booking')
  await section.getByRole('button', { name: 'Save branch details' }).click()
  await expect(section.getByRole('alert')).toContainText('Save failed')
  await expect(section.getByLabel('Contact', { exact: true })).toHaveValue('New contact')
  await section.getByRole('button', { name: 'Save branch details' }).click()
  await expect(section.getByRole('status')).toHaveText('Branch details saved.')
  expect(saved).toEqual({ contact: 'New contact', supportHours: 'Every day', bookingUrl: 'https://example.test/booking' })
})

test('administrator can manage account status and publish an agreement', async ({ page }) => {
  await prepare(page, 'ADMIN')
  const requests: unknown[] = []
  const tourist = { id: 'member-1', name: 'Test Member', email: 'member@example.test', role: 'TOURIST', deactivatedAt: null as string | null }
  const users = [
    tourist,
    { id: 'member-2', name: 'Test Provider', email: 'provider@example.test', role: 'PROVIDER', deactivatedAt: null },
    ...Array.from({ length: 98 }, (_, index) => ({
      id: `extra-provider-${index}`, name: `Extra provider ${index + 1}`, email: `provider-${index}@example.test`, role: 'PROVIDER', deactivatedAt: null,
    })),
    { id: 'member-3', name: 'Test Coordinator', email: 'coordinator@example.test', role: 'COORDINATOR', deactivatedAt: null },
    { id: 'member-4', name: 'Test Administrator', email: 'admin@example.test', role: 'ADMIN', deactivatedAt: null },
  ]
  let version = 'v1'
  await page.route('**/api/ag/admin/users**', route => {
    const request = route.request()
    const url = new URL(request.url())
    if (request.method() === 'PATCH') {
      expect(url.pathname).toBe(`/api/ag/admin/users/${tourist.id}/status`)
      const body = request.postDataJSON()
      requests.push(body)
      tourist.deactivatedAt = body.active ? null : '2026-12-15T00:00:00Z'
      return route.fulfill({ json: tourist })
    }
    const offset = Number(url.searchParams.get('offset'))
    const limit = Number(url.searchParams.get('limit'))
    return route.fulfill({ json: users.slice(offset, offset + limit) })
  })
  await page.route('**/api/ag/agreements/current**', route => route.fulfill({
    json: { role: new URL(route.request().url()).searchParams.get('role'), version, terms: { Privacy: 'Existing terms' } },
  }))
  await page.route('**/api/ag/admin/agreements', route => {
    requests.push(route.request().postDataJSON())
    version = 'v2'
    return route.fulfill({ json: {} })
  })
  await page.goto('/workspace/accounts')
  const roles = page.getByRole('group', { name: 'Account roles' })
  const accountStatus = page.getByRole('combobox', { name: 'Account status' })
  const search = page.getByRole('searchbox', { name: 'Search accounts' })
  const touristRole = roles.getByRole('button', { name: 'Tourists' })
  const member = page.getByRole('listitem').filter({ hasText: 'Test Member' })
  await expect(member).toBeVisible()
  await expect(member.getByRole('button', { name: 'Reactivate', exact: true })).toHaveCount(0)
  await expect(touristRole).toHaveAttribute('aria-pressed', 'true')
  await expect(accountStatus).toHaveValue('true')
  await expect(page.getByText('Test Provider', { exact: true })).toHaveCount(0)
  await roles.getByRole('button', { name: 'Tourism service providers' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'Test Provider' }).getByRole('button', { name: 'Deactivate', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(page.getByText('Extra provider 98', { exact: true })).toBeVisible()
  await search.fill('  PROVIDER-97@EXAMPLE.TEST  ')
  await expect(page.getByText('Extra provider 98', { exact: true })).toBeVisible()
  await expect(page.getByText('Extra provider 97', { exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Next', exact: true })).toHaveCount(0)
  await accountStatus.selectOption({ label: 'Deactivated' })
  await expect(page.getByText('No accounts match your search.')).toBeVisible()
  await accountStatus.selectOption({ label: 'Active' })
  await search.clear()
  await roles.getByRole('button', { name: 'Booking coordinators' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'Test Coordinator' }).getByRole('button', { name: 'Deactivate', exact: true })).toBeVisible()
  await roles.getByRole('button', { name: 'Administrators' }).click()
  const administrator = page.getByRole('listitem').filter({ hasText: 'Test Administrator' })
  await expect(administrator).toBeVisible()
  await expect(administrator.getByRole('button')).toHaveCount(0)
  await touristRole.click()
  await search.fill('test member')
  await member.getByRole('button', { name: 'Deactivate', exact: true }).click()
  await page.getByRole('button', { name: 'Confirm', exact: true }).click()
  await expect(page.getByText('Test Member: deactivation recorded.')).toBeVisible()
  await expect(member).toHaveCount(0)
  await accountStatus.selectOption({ label: 'Deactivated' })
  await expect(member.getByText('Deactivated', { exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByText('No active accounts in this role.')).toBeVisible()
  await accountStatus.selectOption({ label: 'Deactivated' })
  await member.getByRole('button', { name: 'Reactivate', exact: true }).click()
  await expect(member.getByRole('button', { name: 'Deactivate', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Confirm', exact: true }).click()
  await expect(page.getByText('No deactivated accounts in this role.')).toBeVisible()
  await accountStatus.selectOption({ label: 'Active' })
  await expect(member.getByRole('button', { name: 'Deactivate', exact: true })).toBeVisible()
  await expect(member.getByRole('button', { name: 'Reactivate', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Agreements', exact: true }).click()
  await page.getByRole('button', { name: 'Publish a new version' }).click()
  await page.getByLabel('New version').fill('v2')
  await page.getByLabel('Privacy', { exact: true }).fill('Revised terms')
  await page.getByRole('button', { name: 'Publish agreement', exact: true }).click()
  await expect(page.getByText('Agreement published.')).toBeVisible()
  expect(requests).toEqual([{ active: false }, { active: true }, { role: 'TOURIST', version: 'v2', terms: { Privacy: 'Revised terms' } }])
})

test('admin case monitoring filters by status and searches across cases', async ({ page }) => {
  await prepare(page, 'ADMIN')
  const cases = ['SUBMITTED', 'CANCELLED', 'COMPLETED', 'COMPLETED', 'REJECTED', 'ASSIGNED'].map((status, index) => ({
    id: `${index}0000000-case`, status,
    tourist: { name: index === 5 ? 'Lina Cruz' : 'Mia Santos' },
    report: { id: `report-${index}`, type: 'FLAT_TIRE', location: `Landmark ${index}`, occurredAt: '2026-12-15T00:00:00Z' },
    items: [{ id: `request-${index}`, status: index === 2 ? 'CONFIRMED' : index === 3 ? 'DECLINED' : 'PENDING' }],
  }))
  await page.route('**/api/ag/cases**', route => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (path === '/api/ag/cases') return route.fulfill({ json: cases })
    if (request.method() === 'PATCH' && path.endsWith('/review')) {
      expect(path).toBe('/api/ag/cases/50000000-case/review')
      expect(request.postDataJSON()).toMatchObject({ decision: 'NEEDS_INFORMATION' })
      cases[5]!.status = 'NEEDS_INFORMATION'
      return route.fulfill({ json: cases[5] })
    }
    const entry = cases.find(item => path === `/api/ag/cases/${item.id}`)
    return route.fulfill({ json: entry ?? {} })
  })
  await page.goto('/workspace/cases')
  const filters = page.getByRole('group', { name: 'Case status' })
  const search = page.getByRole('searchbox', { name: 'Search cases' })
  const list = page.getByRole('group', { name: 'Case list' })
  const caseAt = (index: number) => list.getByRole('button', { name: new RegExp(`AB-${index}0000000`) })
  await expect(caseAt(4)).toBeVisible()
  await filters.getByRole('button', { name: 'Pending', exact: true }).click()
  await expect(list.getByRole('button')).toHaveCount(2)
  await expect(caseAt(0)).toBeVisible()
  await expect(caseAt(5)).toBeVisible()
  await filters.getByRole('button', { name: 'Withdrawn', exact: true }).click()
  await expect(list.getByRole('button')).toHaveCount(1)
  await expect(caseAt(1)).toBeVisible()
  await filters.getByRole('button', { name: 'Successful', exact: true }).click()
  await expect(list.getByRole('button')).toHaveCount(1)
  await expect(caseAt(2)).toBeVisible()
  await filters.getByRole('button', { name: 'Completed', exact: true }).click()
  await expect(list.getByRole('button')).toHaveCount(2)
  await expect(caseAt(2)).toBeVisible()
  await expect(caseAt(3)).toBeVisible()
  await search.fill('  ab-30000000  ')
  await expect(list.getByRole('button')).toHaveCount(1)
  await expect(caseAt(3)).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.portal-case-summary')).toContainText('Landmark 3')
  await search.fill('lina cruz')
  await expect(page.getByText('No cases match your search.')).toBeVisible()
  await expect(page.locator('.portal-case-summary')).toHaveCount(0)
  await filters.getByRole('button', { name: 'All cases', exact: true }).click()
  await expect(caseAt(5)).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Needs more information', exact: true }).click()
  await page.getByLabel('What information is needed?').fill('Please clarify the location.')
  await page.getByRole('button', { name: 'Record decision' }).click()
  await expect(caseAt(5)).toContainText('Needs more information')
})

test('admin assignment excludes coordinators affiliated with any branch in the case', async ({ page }) => {
  await prepare(page, 'ADMIN')
  const secondBranch = '46d87baa-3e79-46ca-90be-38c0759aed0e'
  const current = { id: 'current-coordinator', name: 'Alex Cruz' }
  const replacement = { id: 'replacement-coordinator', name: current.name }
  const record = {
    id: caseId, status: 'ASSIGNED', coordinatorId: current.id, coordinator: current,
    report: { id: reportId, type: 'FLAT_TIRE', location: 'Butuan City', occurredAt: '2026-12-15T00:00:00Z' },
    items: [booking, { ...booking, id: `${booking.id}-second`, providerId: secondBranch }]
      .map(row => ({ id: `item-${row.id}`, booking: row, bookingId: row.id, status: 'PENDING', action: 'RESCHEDULE' })),
  }
  let replacementAffiliations = 'another-branch'
  let assigned = false
  await page.route('**/api/ag/admin/coordinators', route => route.fulfill({ json: [
    { userId: current.id, name: current.name, affiliations: '' },
    { userId: 'first-conflict', name: 'First branch conflict', affiliations: booking.providerId },
    { userId: 'second-conflict', name: 'Second branch conflict', affiliations: `another-branch, ${secondBranch} ` },
    { userId: replacement.id, name: replacement.name, affiliations: replacementAffiliations },
  ].map(profile => ({ ...profile, available: true, payoutReady: true, linkUserId: { name: profile.name, approval: 'APPROVED' } })) }))
  await page.route('**/api/ag/cases**', route => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (path === `/api/ag/cases/${caseId}/assign`) {
      expect(request.method()).toBe('PATCH')
      expect(request.postDataJSON()).toEqual({ coordinatorId: replacement.id, reason: 'Administrator reassignment' })
      assigned = true
      Object.assign(record, { coordinatorId: replacement.id, coordinator: replacement })
      return route.fulfill({ json: record })
    }
    return route.fulfill({ json: path === '/api/ag/cases' ? [record] : path.endsWith('/history') ? {} : record })
  })

  await page.goto('/workspace/cases')
  const reassign = page.getByRole('button', { name: 'Reassign coordinator', exact: true })
  const dialog = page.getByRole('dialog', { name: 'Reassign coordinator' })
  const picker = dialog.getByRole('combobox', { name: 'Coordinator' })
  await reassign.click()
  await expect(picker.getByRole('option')).toHaveCount(1)
  await expect(picker).toHaveValue(replacement.id)
  await dialog.getByRole('button', { name: 'Close dialog' }).click()

  replacementAffiliations = secondBranch
  await reassign.click()
  await expect(dialog.getByText(/No approved, available, payout-ready coordinator/)).toBeVisible()
  await expect(picker).toHaveCount(0)
  expect(assigned).toBe(false)
  await dialog.getByRole('button', { name: 'Close dialog' }).click()

  replacementAffiliations = ''
  await reassign.click()
  await expect(picker).toHaveValue(replacement.id)
  await dialog.getByRole('button', { name: 'Save assignment' }).click()
  await expect(page.getByText(`Coordinator assigned: ${replacement.name}. Tourist authorization is required before work resumes.`)).toBeVisible()
  expect(assigned).toBe(true)
})

for (const role of ['PROVIDER', 'COORDINATOR'] as const) {
  test(`pending ${role.toLowerCase()} can check approval but cannot open restricted workspace`, async ({ page }) => {
    await prepare(page, role)
    let approved = false
    const restricted: string[] = []
    await page.route('**/api/ag/**', async (route, request) => {
      const path = new URL(request.url()).pathname.slice('/api/ag'.length)
      if (path === '/auth/me') return route.fulfill({ json: { ...account, role, approval: approved ? 'APPROVED' : 'PENDING', branch: role === 'PROVIDER' ? provider : null } })
      if (path === '/applications/me') return route.fulfill({ json: { status: approved ? 'APPROVED' : 'PENDING' } })
      if (!approved && ['/bookings', '/cases', '/provider/requests', '/coordinator/profile'].includes(path)) {
        restricted.push(path)
        return route.fulfill({ status: 403, json: { message: 'Approval required' } })
      }
      return route.fallback()
    })
    await page.goto('/workspace/messages')
    await expect(page.getByRole('heading', { name: role === 'PROVIDER' ? 'Branch not approved for workspace actions' : 'Coordinator approval required' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Check approval status' })).toBeVisible()
    expect(restricted).toEqual([])
    approved = true
    await page.getByRole('button', { name: 'Check approval status' }).click()
    await expect(page.getByRole('heading', { name: role === 'PROVIDER' ? 'Branch not approved for workspace actions' : 'Coordinator approval required' })).toHaveCount(0)
  })
}

test('a pending application blocks staff actions even if the account approval is stale', async ({ page }) => {
  await prepare(page, 'COORDINATOR')
  const restricted: string[] = []
  await page.route('**/api/ag/**', (route, request) => {
    const path = new URL(request.url()).pathname.slice('/api/ag'.length)
    if (path === '/applications/me') return route.fulfill({ json: { status: 'PENDING' } })
    if (['/cases', '/coordinator/profile'].includes(path)) restricted.push(path)
    return route.fallback()
  })
  await page.goto('/workspace/assigned-cases')
  await expect(page.getByRole('heading', { name: 'Coordinator approval required' })).toBeVisible()
  expect(restricted).toEqual([])
})

test('admin can approve a pending provider that is not yet in the public directory', async ({ page }) => {
  await prepare(page, 'ADMIN')
  let decision: unknown
  await page.route('**/api/ag/admin/applications**', route => {
    if (route.request().method() === 'PATCH') {
      expect(new URL(route.request().url()).pathname).toBe('/api/ag/admin/applications/provider-applicant')
      decision = route.request().postDataJSON()
      return route.fulfill({ json: {} })
    }
    return route.fulfill({ json: [
      { id: 'coordinator-1', name: 'Approved coordinator', role: 'COORDINATOR', approval: 'APPROVED' },
      { id: 'coordinator-2', name: 'Rejected coordinator', role: 'COORDINATOR', approval: 'REJECTED' },
      { id: 'coordinator-3', name: 'Coordinator revision', role: 'COORDINATOR', linkedProfessionalApplicationUserId: { status: 'NEEDS_REVISION' } },
      { id: 'provider-applicant', name: 'New provider', email: 'new@example.test', role: 'PROVIDER',
        approval: 'PENDING', branch: { id: 'not-public-yet', name: 'New branch', barangay: 'Libertad' } },
    ] })
  })
  await page.goto('/workspace/applications')
  const roles = page.getByRole('group', { name: 'Application roles' })
  const filters = page.getByRole('combobox', { name: 'Application status' })
  const list = page.getByRole('list', { name: 'Application list' })
  await expect(list.getByRole('button', { name: /Coordinator revision/ })).toBeVisible()
  await expect(list.getByRole('button', { name: /New provider/ })).toHaveCount(0)
  await filters.selectOption('Approved')
  await expect(list.getByRole('button')).toHaveCount(1)
  await expect(page.getByRole('heading', { name: 'Approved coordinator' })).toBeVisible()
  await filters.selectOption('Rejected')
  await expect(list.getByRole('button')).toHaveCount(1)
  await expect(page.getByRole('heading', { name: 'Rejected coordinator' })).toBeVisible()
  await roles.getByRole('button', { name: 'Provider' }).click()
  await expect(page.getByText('No applications match these filters.')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Rejected coordinator' })).toHaveCount(0)
  await filters.selectOption('Pending')
  await expect(page.getByRole('heading', { name: 'New provider' })).toBeVisible()
  await page.getByRole('button', { name: 'Approve', exact: true }).click()
  await page.getByRole('dialog', { name: 'Approve this application?' }).getByRole('button', { name: 'Approve application' }).click()
  await expect.poll(() => decision).toEqual({ decision: 'APPROVED', reason: 'Approved after administrative review.' })
})

test('tourist can edit and withdraw an unassigned case', async ({ page }) => {
  await prepare(page, 'TOURIST')
  const secondReport = { id: 'report-2', type: 'FLOODING', occurredAt: '2026-12-16T03:00:00Z', location: 'Road', impact: 'Delay' }
  const firstReport = { ...secondReport, id: reportId }
  let currentReport = firstReport
  const secondBooking = { ...booking, id: 'booking-2', serviceName: 'Another reservation' }
  let caseItems = [{ id: 'item-1', bookingId: booking.id, booking, status: 'PENDING', action: 'LATE_ARRIVAL', instructions: 'Original' }]
  let withdrawn = false
  const writes: { method: string; path: string; body: unknown }[] = []
  await page.route('**/api/ag/**', route => {
    const request = route.request()
    const path = new URL(request.url()).pathname.slice('/api/ag'.length)
    if (path === '/auth/me') return route.fulfill({ json: account })
    if (path === '/providers') return route.fulfill({ json: [provider] })
    if (path === '/bookings') return route.fulfill({ json: [booking, secondBooking] })
    if (path === '/disruptions') return route.fulfill({ json: [firstReport, secondReport] })
    if (path === '/cases') return route.fulfill({ json: [{ id: caseId, status: withdrawn ? 'CANCELLED' : 'SUBMITTED', report: currentReport, items: caseItems }] })
    if (path === `/cases/${caseId}/history`) return route.fulfill({ json: {} })
    if (path === `/cases/${caseId}` && request.method() === 'GET') return route.fulfill({ json: { id: caseId, status: withdrawn ? 'CANCELLED' : 'SUBMITTED', report: currentReport, items: caseItems } })
    if (path.startsWith(`/cases/${caseId}`) && request.method() !== 'GET') {
      const body = request.postDataJSON()
      writes.push({ method: request.method(), path, body })
      if (path === `/cases/${caseId}`) currentReport = secondReport
      if (path.endsWith('/items/item-1') && request.method() === 'PATCH') caseItems[0] = { ...caseItems[0]!, ...body }
      if (path.endsWith('/items') && request.method() === 'POST') caseItems.push({ id: 'item-2', ...body, booking: secondBooking, status: 'PENDING' })
      if (path.endsWith('/items/item-2') && request.method() === 'DELETE') caseItems = caseItems.filter(item => item.id !== 'item-2')
      if (path.endsWith('/withdraw')) withdrawn = true
      return route.fulfill({ json: {} })
    }
    return route.fulfill({ json: [] })
  })
  await page.goto('/workspace/coordination-cases')
  const editor = page.getByRole('region', { name: 'Edit unassigned case' })
  await editor.getByLabel('Disruption report').selectOption('report-2')
  await editor.getByRole('button', { name: 'Change report' }).click()
  await expect(editor.getByRole('status')).toHaveText('Case updated.')
  await editor.getByLabel('Instructions', { exact: true }).fill('Updated request')
  await editor.getByRole('button', { name: 'Save reservation changes' }).click()
  await expect(editor.getByRole('button', { name: 'Save reservation changes' })).toBeEnabled()
  await editor.getByLabel('Add verified reservation').selectOption('booking-2')
  await editor.getByLabel('Requested action').last().selectOption('RESCHEDULE')
  await editor.getByRole('button', { name: 'Add reservation' }).click()
  await expect(editor.getByRole('button', { name: 'Remove reservation' })).toHaveCount(2)
  await editor.getByRole('button', { name: 'Remove reservation' }).last().click()
  await editor.getByRole('button', { name: 'Confirm removal' }).click()
  await expect(editor.getByRole('button', { name: 'Remove reservation' })).toHaveCount(1)
  await page.getByRole('button', { name: 'Withdraw case', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Withdraw case', exact: true }).click()
  await expect(page.getByText('Case withdrawn.')).toBeVisible()
  await expect(page.getByText('Withdrawn', { exact: true }).first()).toBeVisible()
  await expect(editor).toHaveCount(0)
  expect(writes.map(write => [write.method, write.path])).toEqual([
    ['PATCH', `/cases/${caseId}`], ['PATCH', `/cases/${caseId}/items/item-1`],
    ['POST', `/cases/${caseId}/items`], ['DELETE', `/cases/${caseId}/items/item-2`], ['POST', `/cases/${caseId}/withdraw`],
  ])
  expect(writes[0]?.body).toEqual({ reportId: 'report-2' })
  expect(writes[1]?.body).toEqual({ action: 'LATE_ARRIVAL', instructions: 'Updated request' })
  expect(writes[2]?.body).toEqual({ bookingId: 'booking-2', action: 'RESCHEDULE', instructions: '' })
})

test('provider can withdraw a pending application', async ({ page }) => {
  await prepare(page, 'PROVIDER')
  let applicationStatus = 'PENDING'
  await page.route('**/api/ag/auth/me', route => route.fulfill({ json: { ...account, role: 'PROVIDER', approval: 'PENDING', branch: provider } }))
  await page.route('**/api/ag/applications/me', route => {
    if (route.request().method() === 'DELETE') applicationStatus = 'WITHDRAWN'
    return route.fulfill({ json: { status: applicationStatus } })
  })
  await page.goto('/workspace/branch-overview')
  await page.getByRole('button', { name: 'Withdraw application', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Withdraw application', exact: true }).click()
  await expect(page.getByText('Application withdrawn.', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Withdraw application', exact: true })).toHaveCount(0)
})

test('tourist can correct or withdraw an open dispute', async ({ page }) => {
  await prepare(page, 'TOURIST')
  let dispute = { id: 'dispute-1', reason: 'Original reason', status: 'OPEN', activeKey: caseId }
  const writes: { method: string; body: unknown }[] = []
  await page.route('**/api/ag/**', route => {
    const request = route.request()
    const path = new URL(request.url()).pathname.slice('/api/ag'.length)
    if (path === '/auth/me') return route.fulfill({ json: account })
    if (path === '/providers') return route.fulfill({ json: [provider] })
    if (path === '/bookings') return route.fulfill({ json: [booking] })
    if (path === '/disruptions') return route.fulfill({ json: [] })
    if (path === '/cases' || path === `/cases/${caseId}`) {
      const entry = { id: caseId, status: 'COMPLETED', report: { type: 'FLOODING', occurredAt: '2026-12-16T03:00:00Z' }, items: [] }
      return route.fulfill({ json: path === '/cases' ? [entry] : entry })
    }
    if (path === `/cases/${caseId}/history`) return route.fulfill({ json: { linkedDisputeCaseId: [dispute] } })
    if (path === '/disputes/dispute-1') {
      const body = request.postDataJSON()
      writes.push({ method: request.method(), body })
      if (request.method() === 'PATCH') dispute = { ...dispute, reason: body.reason }
      else dispute = { ...dispute, status: 'WITHDRAWN', activeKey: '' }
      return route.fulfill({ json: dispute })
    }
    return route.fulfill({ json: [] })
  })
  await page.goto('/workspace/coordination-cases')
  await expect(page.getByRole('button', { name: 'Acknowledge completion' })).toBeDisabled()
  await page.getByRole('button', { name: 'Correct dispute' }).click()
  await page.getByLabel('Updated dispute reason').fill('Corrected reason')
  await page.getByRole('dialog').getByRole('button', { name: 'Record decision' }).click()
  await expect(page.getByText('Corrected reason')).toBeVisible()
  await page.getByRole('button', { name: 'Withdraw dispute', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Withdraw dispute', exact: true }).click()
  await expect(page.getByText('Dispute withdrawn.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Withdraw dispute', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Acknowledge completion' })).toBeEnabled()
  await expect(page.getByRole('button', { name: 'File a dispute' })).toBeEnabled()
  expect(writes).toEqual([{ method: 'PATCH', body: { reason: 'Corrected reason' } }, { method: 'DELETE', body: null }])
})
