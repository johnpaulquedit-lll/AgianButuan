/// <reference types="node" />
import { expect, test } from '@playwright/test'
import { randomUUID } from 'node:crypto'

const fixture = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC'
const testProviders = [
  { id: 'van-provider', name: 'Sample Agusan Van Rentals', category: 'TRANSPORTATION_AND_RENTALS', barangay: 'Bancasi', address: 'Bancasi, Butuan City', contact: 'vans@example.test', supportHours: '6 AM–8 PM', policy: 'Pickup changes depend on vehicle and driver availability.', services: [{ id: 'van-service', name: 'Private van transfer', description: 'Private transfers.', priceCents: 180000, priceUnit: 'service' }] },
  { id: 'hotel-provider', name: 'Sample Balangay Suites', category: 'ACCOMMODATION', barangay: 'Doongan', address: 'Doongan, Butuan City', contact: 'balangay@example.test', supportHours: '8 AM–8 PM', policy: 'Check-in from 2 PM.', services: [] },
]

test('landing page displays and filters providers with booking details', async ({ page }) => {
  await page.route('**/api/ag/providers', route => route.fulfill({ json: testProviders }))
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'Browse providers' })).toHaveAttribute('href', '#providers')
  await expect(page.getByRole('heading', { name: 'Explore approved providers' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Sample Agusan Van Rentals' })).toBeVisible()
  await page.getByLabel('Filter providers by category').selectOption({ label: 'Transportation & Rentals' })
  await expect(page.getByRole('heading', { name: 'Sample Agusan Van Rentals' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Sample Balangay Suites' })).toHaveCount(0)
  await page.getByRole('article').filter({ hasText: 'Sample Agusan Van Rentals' }).getByRole('button', { name: 'View provider' }).click()
  const dialog = page.getByRole('dialog', { name: 'Sample Agusan Van Rentals' })
  await expect(dialog.getByText('vans@example.test')).toBeVisible()
  await expect(dialog.getByText('Private van transfer', { exact: true })).toBeVisible()
  await expect(dialog.getByRole('link', { name: 'Register existing reservation' })).toHaveAttribute('href', '/login?providerId=van-provider')
  await dialog.getByRole('button', { name: 'Close provider details' }).click()
  await page.getByLabel('Filter providers by category').selectOption({ label: 'Accommodation' })
  await expect(page.getByRole('heading', { name: 'Sample Balangay Suites' })).toBeVisible()
})

test('landing page reports provider errors and retries', async ({ page }) => {
  let failed = true
  await page.route('**/api/ag/providers', route => failed
    ? route.fulfill({ status: 503, json: { message: 'Directory unavailable' } })
    : route.fulfill({ json: [] }))
  await page.goto('/')
  await expect(page.getByRole('alert')).toContainText('Directory unavailable')
  failed = false
  await page.getByRole('button', { name: 'Retry' }).click()
  await expect(page.getByRole('status')).toContainText('No approved providers')
})

test('existing reservation link signs in and opens a preselected booking', async ({ page }) => {
  let booking: Record<string, unknown> | undefined
  await page.route('**/api/ag/**', async route => {
    const request = route.request()
    const path = new URL(request.url()).pathname.slice('/api/ag'.length)
    if (path === '/providers') return route.fulfill({ json: testProviders })
    if (path === '/auth/login') return route.fulfill({ json: { accessToken: 'test-token' } })
    if (path === '/auth/me') return route.fulfill({ json: { id: 'tourist', name: 'Test Tourist', email: 'tourist@example.test', role: 'TOURIST', approval: 'APPROVED' } })
    if (path === '/health') return route.fulfill({ json: { demoMode: true } })
    if (path === '/bookings' && request.method() === 'POST') {
      booking = request.postDataJSON()
      return route.fulfill({ json: { ...booking, id: 'booking-1', status: 'PENDING' } })
    }
    if (['/bookings', '/cases', '/disruptions'].includes(path) || path.startsWith('/bookings/')) return route.fulfill({ json: [] })
    return route.fulfill({ status: 404, json: { message: 'Unexpected test request: ' + path } })
  })
  await page.goto('/login?providerId=van-provider')
  await page.waitForFunction(() => {
    const app = document.querySelector('#__nuxt')
    return app !== null && Reflect.has(app, '__vue_app__')
  })
  await expect(page).toHaveURL(/\/login\?providerId=van-provider/)
  await page.getByLabel('Email address').fill('tourist@example.test')
  await page.getByLabel('Password', { exact: true }).fill('test-password-123')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/workspace\/bookings\?providerId=van-provider/, { timeout: 30000 })
  const form = page.getByRole('dialog', { name: 'Register reservation' })
  await expect(form.getByRole('combobox', { name: 'Provider', exact: true })).toHaveValue('van-provider', { timeout: 30000 })
  await form.getByRole('combobox', { name: 'Provider', exact: true }).selectOption('hotel-provider')
  await form.getByLabel('Service name').fill('Independent reservation')
  await form.getByLabel('Holder', { exact: true }).fill('Test Tourist')
  await form.getByLabel('Reference (optional)', { exact: true }).fill('CONF-123')
  await form.getByRole('button', { name: 'Register reservation' }).click()
  await expect.poll(() => booking?.providerId).toBe('hotel-provider')
  expect(booking?.serviceName).toBe('Independent reservation')
  expect(booking).not.toHaveProperty('serviceId')
  expect(booking?.reference).toBe('CONF-123')
  await expect(page.getByText('Reservation proof files')).toBeVisible()
})

test('reservation details use the associated provider even when absent from the directory', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('agianbutuan-token', 'test-token'))
  await page.route('**/api/ag/**', route => {
    const path = new URL(route.request().url()).pathname.slice('/api/ag'.length)
    if (path === '/auth/me') return route.fulfill({ json: { id: 'tourist', name: 'Test Tourist', email: 'tourist@example.test', role: 'TOURIST', approval: 'APPROVED' } })
    if (path === '/bookings') return route.fulfill({ json: [
      { id: 'booking-1', providerId: 'inactive-provider', serviceName: 'Existing reservation', status: 'VERIFIED',
        provider: { name: 'Former provider', address: 'Butuan City', contact: 'provider@example.test', supportHours: null } },
      { id: 'booking-2', providerId: 'missing-provider', serviceName: 'Other reservation', status: 'VERIFIED' },
    ] })
    return route.fulfill({ json: [] })
  })
  await page.goto('/workspace/bookings')
  await page.getByRole('button', { name: /Existing reservation/ }).click()
  const dialog = page.getByRole('dialog', { name: 'Reservation Details' })
  const details = dialog.getByRole('heading', { name: 'Provider details' }).locator('..')
  await expect(details).toContainText('Former provider')
  await expect(details).toContainText('provider@example.test')
  await expect(details).not.toContainText('Support hours')
  await dialog.getByRole('button', { name: 'Close dialog' }).click()
  await page.getByRole('button', { name: /Other reservation/ }).click()
  await expect(dialog.getByText('Provider details are unavailable.')).toBeVisible()
})

test('reservation accepts a receipt and allows pending edits', async ({ page }) => {
  let booking: Record<string, any> | undefined
  let deleted = false
  let fileLoads = 0
  await page.route('**/api/ag/**', async route => {
    const request = route.request()
    const path = new URL(request.url()).pathname.slice('/api/ag'.length)
    if (path === '/providers') return route.fulfill({ json: testProviders })
    if (path === '/auth/login') return route.fulfill({ json: { accessToken: 'test-token' } })
    if (path === '/auth/me') return route.fulfill({ json: { id: 'tourist', name: 'Test Tourist', email: 'tourist@example.test', role: 'TOURIST', approval: 'APPROVED' } })
    if (path === '/health') return route.fulfill({ json: { demoMode: true } })
    if (path === '/bookings' && request.method() === 'POST') {
      const payload = request.postDataJSON()
      booking = { ...payload, proof: '', id: 'ac141f1a-0ce8-4c62-a61b-20a5a816f16b', status: 'PENDING' }
      return route.fulfill({ json: booking })
    }
    if (path.startsWith('/bookings/') && path.endsWith('/files')) {
      fileLoads++
      if (fileLoads === 2) return route.fulfill({ status: 503, json: { message: 'Proof unavailable' } })
      return route.fulfill({ json: [{ id: 'file-1', fileName: 'receipt.png', sizeBytes: 68 }] })
    }
    if (path.startsWith('/bookings/') && request.method() === 'PATCH') {
      booking = { ...booking, ...request.postDataJSON() }
      return route.fulfill({ json: booking })
    }
    if (path.startsWith('/bookings/') && request.method() === 'DELETE') {
      deleted = true
      booking = undefined
      return route.fulfill({ json: { deleted: true } })
    }
    if (path === '/bookings') return route.fulfill({ json: booking ? [booking] : [] })
    if (['/cases', '/disruptions'].includes(path)) return route.fulfill({ json: [] })
    return route.fulfill({ status: 404, json: { message: 'Unexpected test request: ' + path } })
  })
  await page.goto('/login?providerId=van-provider')
  await page.waitForFunction(() => Reflect.has(document.querySelector('#__nuxt')!, '__vue_app__'))
  await page.getByLabel('Email address').fill('tourist@example.test')
  await page.getByLabel('Password', { exact: true }).fill('test-password-123')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('combobox', { name: 'Service', exact: true }).selectOption('van-service')
  await dialog.getByLabel('Reservation holder').fill('Test Tourist')
  const receipt = dialog.getByLabel('Upload receipt')
  const receiptFile = { name: 'receipt.png', mimeType: 'image/png', buffer: Buffer.from(fixture, 'base64') }
  await receipt.setInputFiles(receiptFile)
  await dialog.getByRole('button', { name: 'Remove selected receipt' }).click()
  await expect(receipt).toHaveValue('')
  await dialog.getByRole('button', { name: 'Register reservation' }).click()
  await expect(dialog.getByRole('alert')).toContainText('Enter a booking reference or upload a receipt.')
  await receipt.setInputFiles(receiptFile)
  await dialog.getByRole('button', { name: 'Register reservation' }).click()
  await expect(dialog.getByRole('button', { name: 'Edit reservation' })).toBeVisible()
  expect(booking?.receipt?.base64).toBe(fixture)
  await expect(dialog.getByRole('button', { name: 'Remove reservation' })).toBeVisible()
  await expect(dialog.getByRole('heading', { name: 'Available actions' })).toHaveCount(0)
  await expect(dialog.getByLabel('Choose a proof file')).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Edit reservation' }).click()
  await expect(dialog.getByRole('alert')).toContainText('Proof unavailable')
  await expect(dialog.getByRole('button', { name: 'Save changes' })).toBeDisabled()
  await dialog.getByRole('button', { name: 'Retry loading proof' }).click()
  await expect(dialog.getByText('1 proof file(s) already attached.')).toBeVisible()
  await dialog.getByLabel('Reservation holder').fill('Updated Tourist')
  await dialog.getByRole('button', { name: 'Save changes' }).click()
  await expect.poll(() => booking?.holder).toBe('Updated Tourist')
  await dialog.getByRole('button', { name: 'Remove reservation' }).click()
  await dialog.getByLabel('Confirm this action').check()
  await dialog.getByRole('button', { name: 'Remove reservation', exact: true }).click()
  await expect.poll(() => deleted).toBe(true)
  await expect(dialog.getByRole('button', { name: 'Back to record' })).toHaveCount(0)
})

test('provider can see tourist details and preview image proof in a reservation', async ({ page }) => {
  let photoStatus = 200
  let phone: string | null = '09123456789'
  await page.addInitScript(() => sessionStorage.setItem('agianbutuan-token', 'test-token'))
  await page.route('**/api/ag/**', route => {
    const path = new URL(route.request().url()).pathname.slice('/api/ag'.length)
    if (path === '/auth/me') return route.fulfill({ json: { id: 'provider', name: 'Test Provider', email: 'provider@example.test', role: 'PROVIDER', approval: 'APPROVED' } })
    if (path === '/health') return route.fulfill({ json: {} })
    if (path === '/bookings') return route.fulfill({ json: [{
      id: 'booking-1', status: 'PENDING', serviceName: 'Room reservation', holder: 'Guest',
      tourist: { name: 'Tourist User', email: 'tourist@example.test', phone },
    }] })
    if (path === '/bookings/booking-1/tourist-picture') return photoStatus === 200
      ? route.fulfill({ contentType: 'image/png', body: Buffer.from(fixture, 'base64') })
      : route.fulfill({ status: photoStatus, json: { message: 'Picture unavailable' } })
    if (path === '/bookings/booking-1/files') return route.fulfill({ json: [
      { id: 'image-1', fileName: 'proof.png', mimeType: 'image/png', sizeBytes: 68 },
      { id: 'pdf-1', fileName: 'proof.pdf', mimeType: 'application/pdf', sizeBytes: 10 },
    ] })
    if (path === '/bookings/booking-1/files/image-1') return route.fulfill({ contentType: 'application/octet-stream', body: Buffer.from(fixture, 'base64') })
    return route.fulfill({ json: [] })
  })
  await page.goto('/workspace/bookings')
  await page.getByRole('button', { name: /Room reservation/ }).click()
  const dialog = page.getByRole('dialog', { name: 'Reservation Details' })
  const touristDetails = dialog.getByRole('heading', { name: 'Tourist details' }).locator('..')
  const bookingDetails = dialog.locator('article').first().locator('..')
  await expect(touristDetails).toContainText('Tourist User')
  await expect(touristDetails).toContainText('tourist@example.test')
  await expect(touristDetails).toContainText('09123456789')
  await expect.poll(() => touristDetails.evaluate((element) => Boolean(element.compareDocumentPosition(element.parentElement!.querySelector('article')!) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true)
  const portrait = touristDetails.getByRole('img', { name: 'Tourist User profile picture' })
  await expect(portrait).toBeVisible()
  await expect.poll(() => portrait.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0)).toBe(true)
  await expect(bookingDetails.getByRole('heading', { name: 'Reservation proof files' })).toBeVisible()
  await expect(dialog.getByRole('heading', { name: 'Available actions' })).toHaveCount(0)
  await expect(dialog.getByRole('button', { name: 'Verify booking' })).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Reject booking' })).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'View proof.pdf' })).toHaveCount(0)
  await dialog.getByRole('button', { name: 'View proof.png' }).click()
  const image = dialog.getByRole('img', { name: 'Proof: proof.png' })
  await expect(image).toBeVisible()
  await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0)).toBe(true)
  await dialog.getByRole('button', { name: 'Close preview' }).click()
  await expect(image).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Close dialog' }).click()
  photoStatus = 404
  phone = null
  await page.getByRole('button', { name: 'Refresh records' }).click()
  await page.getByRole('button', { name: /Room reservation/ }).click()
  await expect(dialog.getByText('Not provided')).toBeVisible()
  await expect(dialog.getByRole('img', { name: 'Tourist User profile picture' })).toHaveCount(0)
  await expect(dialog.getByRole('alert')).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Close dialog' }).click()
  photoStatus = 503
  await page.getByRole('button', { name: /Room reservation/ }).click()
  await expect(dialog.getByRole('alert')).toContainText('Tourist profile picture could not load.')
  photoStatus = 200
  await dialog.getByRole('button', { name: 'Retry' }).click()
  await expect(dialog.getByRole('img', { name: 'Tourist User profile picture' })).toBeVisible()
})

test('booking review uses a decision selection and sends the matching fields', async ({ page }) => {
  const bookingId = 'ac141f1a-0ce8-4c62-a61b-20a5a816f16b'
  let review: Record<string, unknown> | undefined
  await page.addInitScript(() => sessionStorage.setItem('agianbutuan-token', 'test-token'))
  await page.route('**/api/ag/**', route => {
    const request = route.request()
    const path = new URL(request.url()).pathname.slice('/api/ag'.length)
    if (path === '/auth/me') return route.fulfill({ json: { id: 'provider', name: 'Test Provider', email: 'provider@example.test', role: 'PROVIDER', approval: 'APPROVED' } })
    if (path === '/bookings') return route.fulfill({ json: [{ id: bookingId, status: 'PENDING', serviceName: 'Room reservation' }] })
    if (path === `/bookings/${bookingId}/review` && request.method() === 'PATCH') {
      review = request.postDataJSON()
      return route.fulfill({ json: { id: bookingId, serviceName: 'Room reservation', status: review?.decision } })
    }
    return route.fulfill({ json: [] })
  })
  await page.goto('/workspace/bookings')
  await page.getByRole('button', { name: /Room reservation/ }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Verify booking' }).click()
  await expect(dialog.getByLabel('Decision')).toHaveValue('VERIFIED')
  await dialog.getByLabel('Message').fill('Your reservation is confirmed.')
  await dialog.getByLabel('Decision').selectOption('REJECTED')
  await expect(dialog.getByLabel('Message')).toHaveCount(0)
  await dialog.getByLabel('Reason').fill('The reference did not match.')
  await dialog.getByRole('button', { name: 'Reject booking' }).click()
  await expect.poll(() => review).toEqual({ decision: 'REJECTED', reason: 'The reference did not match.' })
  await expect(dialog.getByText('Rejected', { exact: true })).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Verify booking' })).toHaveCount(0)
})

test('disruption opens a prefilled case form with verified affected reservations', async ({ page }) => {
  let report: Record<string, any> | undefined
  let savedReport: Record<string, any> | undefined
  let casePayload: Record<string, any> | undefined
  let evidence: Record<string, unknown> | undefined
  const reportId = 'c880f9c8-d6e1-4f24-9d21-658f0d442cb3'
  await page.route('**/api/ag/**', async route => {
    const request = route.request()
    const path = new URL(request.url()).pathname.slice('/api/ag'.length)
    if (path === '/auth/login') return route.fulfill({ json: { accessToken: 'test-token' } })
    if (path === '/auth/me') return route.fulfill({ json: { id: 'tourist', name: 'Test Tourist', email: 'tourist@example.test', role: 'TOURIST', approval: 'APPROVED' } })
    if (path === '/health') return route.fulfill({ json: {} })
    if (path === '/providers') return route.fulfill({ json: testProviders })
    if (path === '/bookings') return route.fulfill({ json: [
      { id: 'booking-1', providerId: 'van-provider', serviceName: 'Private van transfer', holder: 'Test Tourist', status: 'VERIFIED', actions: ['RESCHEDULE'], startsAt: '2027-01-01T00:00:00Z' },
      { id: 'booking-2', providerId: 'hotel-provider', serviceName: 'Hotel stay', holder: 'Test Tourist', status: 'PENDING', startsAt: '2027-01-02T00:00:00Z' },
      { id: 'booking-3', providerId: 'hotel-provider', serviceName: 'Other stay', holder: 'Test Tourist', status: 'VERIFIED', actions: ['CANCEL'], startsAt: '2027-01-03T00:00:00Z' },
    ] })
    if (path === '/disruptions' && request.method() === 'POST') {
      report = request.postDataJSON()
      savedReport = { id: reportId, ...report, affectedBookings: report!.bookingIds.map((bookingId: string, index: number) =>
        ({ ...(index ? { bookingId } : {}), booking: { id: bookingId, serviceName: 'Reservation', provider: testProviders[index ? 1 : 0] } })) }
      return route.fulfill({ json: savedReport })
    }
    if (path === '/disruptions') return route.fulfill({ json: savedReport ? [savedReport] : [] })
    if (path === `/disruptions/${reportId}/evidence` && request.method() === 'PATCH') {
      evidence = request.postDataJSON()
      return route.fulfill({ json: savedReport })
    }
    if (path === '/cases' && request.method() === 'POST') {
      casePayload = request.postDataJSON()
      return route.fulfill({ json: { ...casePayload, id: 'case-1', status: 'ASSIGNED',
        coordinatorId: 'coordinator-1', coordinator: { name: 'Assigned Coordinator' } } })
    }
    return route.fulfill({ json: [] })
  })
  await page.goto('/login')
  await page.waitForFunction(() => Reflect.has(document.querySelector('#__nuxt')!, '__vue_app__'))
  await page.getByLabel('Email address').fill('tourist@example.test')
  await page.getByLabel('Password', { exact: true }).fill('test-password-123')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await page.getByRole('navigation', { name: 'Workspace' }).getByRole('link', { name: 'Disruptions' }).click()
  await page.getByRole('button', { name: 'Report disruption' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Location').fill('Butuan City')
  await dialog.getByLabel('Impact').fill('Delayed travel')
  await dialog.getByRole('button', { name: 'Report disruption' }).click()
  await expect(dialog.getByRole('alert')).toHaveText('Select at least one affected reservation.')
  expect(report).toBeUndefined()
  await dialog.getByRole('checkbox', { name: /Private van transfer/ }).check()
  await expect(dialog.getByRole('alert')).toHaveCount(0)
  await dialog.getByRole('checkbox', { name: /Hotel stay/ }).check()
  await dialog.getByRole('checkbox', { name: /Other stay/ }).check()
  await expect(dialog.getByText('Contact: vans@example.test')).toBeVisible()
  await expect(dialog.getByText('Contact: balangay@example.test')).toHaveCount(2)
  await dialog.getByLabel('Upload evidence image').setInputFiles({ name: 'evidence.png', mimeType: 'image/png', buffer: Buffer.from(fixture, 'base64') })
  await dialog.getByRole('button', { name: 'Report disruption' }).click()
  await expect(page).toHaveURL(/\/workspace\/cases$/)
  const caseForm = page.getByRole('dialog', { name: 'Create case' })
  await expect(caseForm.getByText(/Unverified or cancelled reservations were not added/)).toBeVisible()
  await expect(caseForm.getByLabel('Report', { exact: true })).toHaveValue(reportId)
  const reservations = caseForm.locator('fieldset').filter({ has: page.getByText(/^Reservation \d+$/) })
  await expect(reservations).toHaveCount(2)
  await expect(reservations.nth(0).getByLabel('Booking')).toHaveValue('booking-1')
  await expect(reservations.nth(1).getByLabel('Booking')).toHaveValue('booking-3')
  await expect(reservations.nth(0).getByLabel('Action')).toHaveValue('')
  await expect(reservations.nth(0).getByLabel('Action').locator('option[value="CANCEL"]')).toHaveCount(0)
  await reservations.nth(0).getByLabel('Action').selectOption('RESCHEDULE')
  await reservations.nth(0).getByLabel('Booking').selectOption('booking-3')
  await expect(reservations.nth(0).getByLabel('Action')).toHaveValue('')
  await reservations.nth(0).getByLabel('Booking').selectOption('booking-1')
  await reservations.nth(0).getByLabel('Action').selectOption('RESCHEDULE')
  await reservations.nth(1).getByLabel('Action').selectOption('CANCEL')
  await caseForm.getByLabel('Date', { exact: true }).fill('2027-01-03')
  await caseForm.getByLabel('Time', { exact: true }).fill('10:30')
  await caseForm.getByLabel('Preferences (optional)').fill('Contact by email')
  await caseForm.getByRole('button', { name: 'Create case' }).click()
  await expect.poll(() => casePayload).toEqual({ reportId, deadline: '2027-01-03T02:30:00.000Z', preferences: 'Contact by email', items: [
    { bookingId: 'booking-1', action: 'RESCHEDULE' },
    { bookingId: 'booking-3', action: 'CANCEL' },
  ] })
  expect(report?.image?.base64).toBe(fixture)
  expect(report?.bookingIds).toEqual(['booking-1', 'booking-2', 'booking-3'])
  const caseDetails = page.getByRole('dialog')
  await expect(caseDetails.getByLabel('Conversation participant').getByText('Assigned Coordinator')).toBeVisible()
  await expect(caseDetails.getByText('Contact by email')).toBeVisible()
  await expect(caseDetails.getByText(/PHT/)).toBeVisible()
  await expect(caseDetails.getByRole('button', { name: 'Find a coordinator' })).toHaveCount(0)
  await caseDetails.getByRole('button', { name: 'Close dialog' }).click()
  await expect(caseForm).toHaveCount(0)
  await page.getByRole('navigation', { name: 'Workspace' }).getByRole('link', { name: 'Disruptions' }).click()
  await expect(page.getByRole('heading', { name: 'Reports' })).toBeVisible()
  await page.getByRole('button', { name: /Butuan City/ }).click()
  const disruptionDetails = page.getByRole('dialog', { name: 'Disruption Details' })
  await expect(disruptionDetails.getByRole('heading', { name: 'Available actions' })).toHaveCount(0)
  const actions = disruptionDetails.getByRole('button', { name: 'Attach private evidence' }).locator('..')
  await expect(actions).toHaveCSS('justify-content', 'center')
  for (const name of ['Attach private evidence', 'Mark incident resolved', 'Add an evidence reference']) {
    await expect(actions.getByRole('button', { name, exact: true })).toBeVisible()
  }
  await expect(disruptionDetails.getByRole('button', { name: 'List evidence files' })).toHaveCount(0)
  await expect(disruptionDetails.getByText('No evidence files attached.')).toBeVisible()
  await actions.getByRole('button', { name: 'Add an evidence reference' }).click()
  const evidenceForm = page.getByRole('dialog', { name: 'Add an evidence reference' })
  await evidenceForm.getByLabel('Evidence').fill('Road closure notice')
  await evidenceForm.getByRole('button', { name: 'Add an evidence reference' }).click()
  await expect.poll(() => evidence).toEqual({ evidence: 'Road closure notice' })
})

test('disruption details display and manage evidence files inline', async ({ page }) => {
  const reportId = 'c880f9c8-d6e1-4f24-9d21-658f0d442cb3'
  const fileId = 'b3141f1a-0ce8-4c62-a61b-20a5a816f16b'
  let listFails = true
  let deletionFails = true
  let files = [{ id: fileId, fileName: 'evidence.png', mimeType: 'image/png' }]
  await page.addInitScript(() => sessionStorage.setItem('agianbutuan-token', 'test-token'))
  await page.route('**/api/ag/**', route => {
    const request = route.request()
    const path = new URL(request.url()).pathname.slice('/api/ag'.length)
    if (path === '/auth/me') return route.fulfill({ json: { id: 'tourist', name: 'Test Tourist', email: 'tourist@example.test', role: 'TOURIST', approval: 'APPROVED' } })
    if (path === '/disruptions') return route.fulfill({ json: [{ id: reportId, location: 'Butuan City', evidence: 'Private evidence attached.' }] })
    if (path === `/disruptions/${reportId}/files` && request.method() === 'GET') {
      return listFails ? route.fulfill({ status: 503, json: { message: 'Evidence unavailable' } }) : route.fulfill({ json: files })
    }
    if (path === `/disruptions/${reportId}/files` && request.method() === 'POST') {
      const body = request.postDataJSON()
      files.push({ id: 'new-file', fileName: body.name, mimeType: body.mimeType })
      return route.fulfill({ json: files.at(-1) })
    }
    if (path === `/disruptions/${reportId}/files/${fileId}` && request.method() === 'DELETE') {
      if (deletionFails) return route.fulfill({ status: 409, json: { message: 'Evidence is retained after a coordination case has been created.' } })
      files = files.filter(file => file.id !== fileId)
      return route.fulfill({ json: { id: fileId, deleted: true } })
    }
    if (path === `/disruptions/${reportId}/files/${fileId}`) return route.fulfill({ contentType: 'application/octet-stream', body: Buffer.from(fixture, 'base64') })
    return route.fulfill({ json: [] })
  })
  await page.goto('/workspace/disruptions')
  await page.getByRole('button', { name: /Butuan City/ }).click()
  const details = page.getByRole('dialog', { name: 'Disruption Details' })
  await expect(details.getByRole('alert')).toContainText('Evidence unavailable')
  listFails = false
  await details.getByRole('button', { name: 'Refresh files' }).click()
  await expect(details.getByRole('heading', { name: 'Disruption evidence files' })).toBeVisible()
  await details.getByRole('button', { name: 'View evidence.png' }).click()
  const preview = details.getByRole('img', { name: 'Proof: evidence.png' })
  await expect(preview).toBeVisible()
  await expect.poll(() => preview.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true)
  const download = page.waitForEvent('download')
  await details.getByRole('button', { name: 'Download evidence.png' }).click()
  expect((await download).suggestedFilename()).toBe('evidence.png')
  await details.getByRole('button', { name: 'Remove evidence.png' }).click()
  await details.getByRole('button', { name: 'Confirm removal' }).click()
  await expect(details.getByRole('alert')).toContainText('Evidence is retained')
  await expect(details.getByRole('button', { name: 'Download evidence.png' })).toBeVisible()
  deletionFails = false
  await details.getByRole('button', { name: 'Confirm removal' }).click()
  await expect(details.getByText('No evidence files attached.')).toBeVisible()
  await expect(details.getByText('Private evidence attached.')).toHaveCount(0)
  await expect(preview).toHaveCount(0)
  await details.getByRole('button', { name: 'Attach private evidence' }).click()
  const upload = page.getByRole('dialog', { name: 'Attach private evidence' })
  await upload.getByLabel('Private evidence (up to 1 MiB)').setInputFiles({ name: 'new-evidence.png', mimeType: 'image/png', buffer: Buffer.from(fixture, 'base64') })
  await upload.getByRole('button', { name: 'Attach private evidence' }).click()
  await expect(upload.getByText('Done.', { exact: true })).toBeVisible()
  await upload.getByRole('button', { name: 'Back to record' }).click()
  await expect(details.getByRole('button', { name: 'Download new-evidence.png' })).toBeVisible()
})

test('an unassigned case can retry coordinator assignment', async ({ page }) => {
  const reportId = 'c880f9c8-d6e1-4f24-9d21-658f0d442cb3'
  const bookingId = 'b3141f1a-0ce8-4c62-a61b-20a5a816f16b'
  const caseId = '2d695f1a-0ce8-4c62-a61b-20a5a816f16b'
  let saved: Record<string, any> | undefined
  await page.addInitScript(() => sessionStorage.setItem('agianbutuan-token', 'test-token'))
  await page.route('**/api/ag/**', async route => {
    const request = route.request()
    const path = new URL(request.url()).pathname.slice('/api/ag'.length)
    if (path === '/auth/me') return route.fulfill({ json: { id: 'tourist', name: 'Test Tourist', role: 'TOURIST', approval: 'APPROVED' } })
    if (path === '/disruptions') return route.fulfill({ json: [{ id: reportId, location: 'Butuan', affectedBookings: [{ bookingId }] }] })
    if (path === '/bookings') return route.fulfill({ json: [{ id: bookingId, serviceName: 'Reservation', status: 'VERIFIED', actions: ['RESCHEDULE'] }] })
    if (path === '/cases' && request.method() === 'POST') {
      saved = { id: caseId, status: 'SUBMITTED', coordinatorId: null, ...request.postDataJSON() }
      return route.fulfill({ json: saved })
    }
    if (path === '/cases') return route.fulfill({ json: saved ? [saved] : [] })
    if (path === `/cases/${caseId}/assign`) {
      saved = { ...saved, status: 'ASSIGNED', coordinatorId: 'coordinator', coordinator: { name: 'Available Coordinator' } }
      return route.fulfill({ json: saved })
    }
    return route.fulfill({ json: [] })
  })
  await page.goto(`/workspace/cases?reportId=${reportId}`)
  const form = page.getByRole('dialog', { name: 'Create case' })
  await form.getByLabel('Action').selectOption('RESCHEDULE')
  await form.getByRole('button', { name: 'Create case' }).click()
  const details = page.getByRole('dialog')
  await expect(details.getByText(/No eligible coordinator was assigned/)).toBeVisible()
  await details.getByRole('button', { name: 'Find a coordinator' }).click()
  await page.getByRole('dialog', { name: 'Find a coordinator' }).getByRole('button', { name: 'Find a coordinator' }).click()
  await expect(details.getByLabel('Conversation participant').getByText('Available Coordinator')).toBeVisible()
  await expect(details.getByText(/No eligible coordinator was assigned/)).toHaveCount(0)
  await expect(details.getByRole('button', { name: 'Find a coordinator' })).toHaveCount(0)
})

test('coordinator reviews an assigned case and returns to updated details', async ({ page }) => {
  const caseId = '2d695f1a-0ce8-4c62-a61b-20a5a816f16b'
  let review: Record<string, unknown> | undefined
  let record: Record<string, any> = {
    id: caseId, status: 'ASSIGNED', coordinatorId: 'coordinator',
    report: { location: 'Delayed road trip', evidence: null, occurredAt: '2027-01-01T00:00:00Z' },
    createdAt: '2027-01-03T00:00:00Z', items: [],
  }
  await page.addInitScript(() => sessionStorage.setItem('agianbutuan-token', 'test-token'))
  await page.route('**/api/ag/**', async route => {
    const request = route.request()
    const path = new URL(request.url()).pathname.slice('/api/ag'.length)
    if (path === '/auth/me') return route.fulfill({ json: { id: 'coordinator', name: 'Test Coordinator', role: 'COORDINATOR', approval: 'APPROVED' } })
    if (path === `/cases/${caseId}/review`) {
      review = request.postDataJSON()
      record = { ...record, status: 'AWAITING_PAYMENT', quoteCents: 5000 }
      return route.fulfill({ json: record })
    }
    if (path === '/cases') return route.fulfill({ json: [record] })
    return route.fulfill({ json: [] })
  })
  await page.goto('/workspace/cases')
  await page.getByRole('button', { name: /Delayed road trip/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Review eligibility' }).click()
  const form = page.getByRole('dialog', { name: 'Review eligibility' })
  await form.getByLabel('Decision').selectOption('NEEDS_INFORMATION')
  await form.getByLabel('Decision').selectOption('ELIGIBLE')
  await form.getByLabel('Reason').fill('Reviewed without evidence')
  await form.getByRole('button', { name: 'Review eligibility' }).click()
  await expect.poll(() => review).toEqual({ decision: 'ELIGIBLE', reason: 'Reviewed without evidence' })
  await expect(page.getByRole('dialog').getByText('Awaiting payment')).toBeVisible()
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Review eligibility' })).toHaveCount(0)
})

test('a disruption with no verified reservations opens the case form and explains the requirement', async ({ page }) => {
  let savedReport: Record<string, any> | undefined
  await page.addInitScript(() => sessionStorage.setItem('agianbutuan-token', 'test-token'))
  await page.route('**/api/ag/**', route => {
    const request = route.request()
    const path = new URL(request.url()).pathname.slice('/api/ag'.length)
    if (path === '/auth/me') return route.fulfill({ json: { id: 'tourist', name: 'Test Tourist', email: 'tourist@example.test', role: 'TOURIST', approval: 'APPROVED' } })
    if (path === '/bookings') return route.fulfill({ json: [{ id: 'booking-2', providerId: 'hotel-provider', serviceName: 'Hotel stay', status: 'PENDING' }] })
    if (path === '/providers') return route.fulfill({ json: testProviders })
    if (path === '/disruptions' && request.method() === 'POST') {
      savedReport = { id: 'report-1', location: 'Butuan', affectedBookings: [{ booking: { id: 'booking-2' } }] }
      return route.fulfill({ json: savedReport })
    }
    if (path === '/disruptions') return route.fulfill({ json: savedReport ? [savedReport] : [] })
    return route.fulfill({ json: [] })
  })
  await page.goto('/workspace/disruptions')
  await page.getByRole('button', { name: 'Report disruption' }).click()
  const reportForm = page.getByRole('dialog')
  await reportForm.getByLabel('Location').fill('Butuan')
  await reportForm.getByLabel('Impact').fill('Delayed travel')
  await reportForm.getByRole('checkbox', { name: /Hotel stay/ }).check()
  await reportForm.getByRole('button', { name: 'Report disruption' }).click()
  const caseForm = page.getByRole('dialog', { name: 'Create case' })
  await expect(caseForm.getByText(/reservations must be verified/)).toBeVisible()
  await expect(caseForm.getByLabel('Report', { exact: true })).toHaveValue('report-1')
  await expect(caseForm.getByLabel('Booking')).toHaveValue('')
  await expect(caseForm.getByLabel('Booking')).toContainText('No options available')
})

test('a failed disruption submission stays on the report form', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('agianbutuan-token', 'test-token'))
  await page.route('**/api/ag/**', route => {
    const request = route.request()
    const path = new URL(request.url()).pathname.slice('/api/ag'.length)
    if (path === '/auth/me') return route.fulfill({ json: { id: 'tourist', name: 'Test Tourist', email: 'tourist@example.test', role: 'TOURIST', approval: 'APPROVED' } })
    if (path === '/bookings') return route.fulfill({ json: [{ id: 'booking-1', providerId: 'van-provider', serviceName: 'Private van transfer', status: 'VERIFIED' }] })
    if (path === '/providers') return route.fulfill({ json: testProviders })
    if (path === '/disruptions' && request.method() === 'POST') return route.fulfill({ status: 503, json: { message: 'Report unavailable' } })
    return route.fulfill({ json: [] })
  })
  await page.goto('/workspace/disruptions')
  await page.getByRole('button', { name: 'Report disruption' }).click()
  const form = page.getByRole('dialog', { name: 'Report disruption' })
  await form.getByLabel('Location').fill('Butuan')
  await form.getByLabel('Impact').fill('Delayed travel')
  await form.getByRole('checkbox', { name: /Private van transfer/ }).check()
  await form.getByRole('button', { name: 'Report disruption' }).click()
  await expect(form.getByRole('alert')).toContainText('Report unavailable')
  await expect(form.getByRole('button', { name: 'Report disruption' })).toBeEnabled()
  await expect(page).toHaveURL(/\/workspace\/disruptions$/)
})

test('a case handoff respects the reservation limit and excludes cancellations', async ({ page }) => {
  const bookings = Array.from({ length: 12 }, (_, index) => ({
    id: `booking-${index}`, serviceName: `Reservation ${index}`, status: 'VERIFIED',
    reservationOutcome: index === 11 ? 'CANCELLED' : 'PENDING', actions: ['RESCHEDULE'],
  }))
  await page.addInitScript(() => sessionStorage.setItem('agianbutuan-token', 'test-token'))
  await page.route('**/api/ag/**', route => {
    const path = new URL(route.request().url()).pathname.slice('/api/ag'.length)
    if (path === '/auth/me') return route.fulfill({ json: { id: 'tourist', name: 'Test Tourist', email: 'tourist@example.test', role: 'TOURIST', approval: 'APPROVED' } })
    if (path === '/bookings') return route.fulfill({ json: bookings })
    if (path === '/disruptions') return route.fulfill({ json: [{
      id: 'report-1', location: 'Butuan', affectedBookings: bookings.map(booking => ({ bookingId: booking.id })),
    }] })
    return route.fulfill({ json: [] })
  })
  await page.goto('/workspace/cases?reportId=report-1')
  const form = page.getByRole('dialog', { name: 'Create case' })
  await expect(form.getByText(/Only the first 10 verified reservations/)).toBeVisible()
  await expect(form.getByText(/Unverified or cancelled reservations/)).toBeVisible()
  await expect(form.getByLabel('Booking')).toHaveCount(10)
  await expect(form.getByLabel('Booking').last()).toHaveValue('booking-9')
})

test('service forms omit the price unit while retaining the price', async ({ page }) => {
  let submitted: Record<string, unknown> | undefined
  await page.route('**/api/ag/**', route => {
    const request = route.request()
    const path = new URL(request.url()).pathname.slice('/api/ag'.length)
    if (path === '/auth/login') return route.fulfill({ json: { accessToken: 'test-token' } })
    if (path === '/auth/me') return route.fulfill({ json: { id: 'provider', name: 'Test Provider', email: 'provider@example.test', role: 'PROVIDER', approval: 'APPROVED', branch: { id: 'van-provider' } } })
    if (path === '/providers') return route.fulfill({ json: testProviders })
    if (path === '/health') return route.fulfill({ json: {} })
    if (path === '/services' && request.method() === 'POST') {
      submitted = request.postDataJSON()
      return route.fulfill({ json: { id: 'listing', ...submitted } })
    }
    return route.fulfill({ json: [] })
  })
  await page.goto('/login')
  await page.waitForFunction(() => Reflect.has(document.querySelector('#__nuxt')!, '__vue_app__'))
  await page.getByLabel('Email address').fill('provider@example.test')
  await page.getByLabel('Password', { exact: true }).fill('test-password-123')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await page.getByRole('navigation', { name: 'Workspace' }).getByRole('link', { name: 'My listings' }).click()
  await page.getByRole('button', { name: 'Add service' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('Price unit', { exact: false })).toHaveCount(0)
  await dialog.getByLabel('Name', { exact: true }).fill('Test service')
  await dialog.getByLabel('Description').fill('Description')
  await dialog.getByRole('spinbutton', { name: /Price/ }).fill('500')
  await dialog.getByRole('button', { name: 'Add service' }).click()
  await expect(dialog.getByText('Done.', { exact: true })).toBeVisible()
  expect(submitted?.priceCents).toBe(50000)
  expect(submitted).not.toHaveProperty('priceUnit')
  await dialog.getByRole('button', { name: 'Close dialog' }).click()
  await page.getByRole('button', { name: /Private van transfer/ }).click()
  await expect(dialog.getByRole('heading', { name: 'Available actions' })).toHaveCount(0)
  await expect(dialog.getByRole('button', { name: 'Archive a listing' })).toBeVisible()
  await dialog.getByRole('button', { name: 'Edit a listing' }).click()
  await expect(dialog.getByText('Price unit', { exact: false })).toHaveCount(0)
})

test('reservation provider is retained through account creation and verification', async ({ page }) => {
  await page.route('**/api/ag/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/agreements/current')) return route.fulfill({ json: { role: 'TOURIST', version: 'v1', terms: { General: 'Terms' } } })
    if (path.endsWith('/health')) return route.fulfill({ json: { demoMode: true } })
    if (path.endsWith('/auth/register')) return route.fulfill({ json: { demoVerificationToken: 'a'.repeat(64) } })
    if (path.endsWith('/auth/verify')) return route.fulfill({ json: { verified: true } })
    return route.fulfill({ status: 404, json: { message: 'Unexpected test request: ' + path } })
  })
  await page.goto('/login?providerId=van-provider')
  await expect(page.getByRole('link', { name: 'Back to Homepage' })).toBeVisible()
  await page.getByRole('link', { name: 'Create an account' }).click()
  await expect(page.getByRole('link', { name: 'Back to Homepage' })).toHaveCount(0)
  await expect(page.getByLabel('I accept the terms and agreement')).toBeEnabled()
  await page.getByLabel('First Name', { exact: true }).fill('Test')
  await page.getByLabel('Last Name', { exact: true }).fill('Tourist')
  await page.getByLabel('Email address').fill('tourist@example.test')
  await page.getByLabel('Password', { exact: true }).fill('test-password-123')
  await page.getByLabel('I accept the terms and agreement').check()
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(/\/verify\?.*providerId=van-provider/)
  await expect(page.getByRole('link', { name: 'Back to home' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Simulate email verification' }).click()
  await expect(page).toHaveURL(/\/login\?.*providerId=van-provider/)
})

test('signup password visibility and verification delivery failures', async ({ page }) => {
  let configured = false
  let resendAvailable = false
  let resendBody: unknown
  await page.route('**/api/ag/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/agreements/current')) return route.fulfill({ json: { role: 'TOURIST', version: 'v1', terms: { General: 'Terms' } } })
    if (path.endsWith('/health')) return route.fulfill({ json: { demoMode: true } })
    if (path.endsWith('/auth/register')) {
      return configured
        ? route.fulfill({ json: { delivered: false } })
        : route.fulfill({ status: 401, json: { message: 'Email verification is unavailable.' } })
    }
    if (path.endsWith('/auth/resend')) {
      resendBody = route.request().postDataJSON()
      return resendAvailable
        ? route.fulfill({ json: { demoMode: false } })
        : route.fulfill({ status: 503, json: { message: 'Email verification is unavailable. Please contact the administrator.' } })
    }
    return route.fulfill({ status: 404, json: { message: 'Unexpected test request: ' + path } })
  })
  await page.goto('/register')
  await expect(page.getByLabel('I accept the terms and agreement')).toBeEnabled()
  await page.getByLabel('First Name', { exact: true }).fill('Test')
  await page.getByLabel('Last Name', { exact: true }).fill('Tourist')
  await page.getByLabel('Email address').fill('tourist@example.test')
  const password = page.getByLabel('Password', { exact: true })
  await password.fill('test-password-123')
  await expect(password).toHaveAttribute('type', 'password')
  await expect(page.getByRole('button', { name: 'Show password' }).locator('svg')).toHaveClass(/lucide-eye-off/)
  await page.getByRole('button', { name: 'Show password' }).click()
  await expect(password).toHaveAttribute('type', 'text')
  await expect(password).toHaveValue('test-password-123')
  await expect(page.getByRole('button', { name: 'Hide password' }).locator('svg')).toHaveClass(/(?:^|\s)lucide-eye(?:\s|$)/)
  await page.getByRole('button', { name: 'Hide password' }).click()
  await expect(password).toHaveAttribute('type', 'password')
  await page.getByLabel('I accept the terms and agreement').check()
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByRole('alert')).toContainText('contact the administrator')
  configured = true
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByRole('status')).toContainText('The verification email could not be sent')
  await expect(page.getByLabel('Account password')).toHaveCount(0)
  await page.getByRole('button', { name: 'Resend verification email' }).click()
  expect(resendBody).toEqual({ email: 'tourist@example.test' })
  await expect(page.getByRole('alert')).toContainText('contact the administrator')
  resendAvailable = true
  await page.getByRole('button', { name: 'Resend verification email' }).click()
  await expect(page.getByRole('status')).toContainText('If your account needs verification')
})

test('demo resend uses the signup browser proof without sending a password', async ({ page }) => {
  const requests: unknown[] = []
  await page.route('**/api/ag/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/agreements/current')) return route.fulfill({ json: { role: 'TOURIST', version: 'v1', terms: {} } })
    if (path.endsWith('/health')) return route.fulfill({ json: { demoMode: true } })
    if (path.endsWith('/auth/register')) return route.fulfill({ json: { demoVerificationToken: 'a'.repeat(64), demoResendProof: 'demo-proof' } })
    if (path.endsWith('/auth/resend')) {
      const body = route.request().postDataJSON()
      requests.push(body)
      return route.fulfill({ json: body.demoResendProof ? { demoMode: true, demoVerificationToken: 'b'.repeat(64) } : { demoMode: true } })
    }
    return route.fulfill({ status: 404 })
  })
  await page.goto('/register')
  await expect(page.getByLabel('I accept the terms and agreement')).toBeEnabled()
  await page.getByLabel('First Name', { exact: true }).fill('Test')
  await page.getByLabel('Last Name', { exact: true }).fill('Tourist')
  await page.getByLabel('Email address').fill('tourist@example.test')
  await page.getByLabel('Password', { exact: true }).fill('test-password-123')
  await page.getByLabel('I accept the terms and agreement').check()
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(/\/verify/)
  await page.getByRole('button', { name: 'Resend verification email' }).click()
  expect(requests[0]).toEqual({ email: 'tourist@example.test', demoResendProof: 'demo-proof' })
  await expect(page.getByRole('button', { name: 'Simulate email verification' })).toBeVisible()
  await expect(page.getByLabel('Email address')).toHaveAttribute('readonly', '')
  await page.goto('/verify?email=other%40example.test')
  await expect(page).toHaveURL(/\/register$/)
  await expect(page.getByRole('button', { name: 'Resend verification email' })).toHaveCount(0)
  expect(requests).toHaveLength(1)
  await page.getByRole('link', { name: 'Resume email verification' }).click()
  await expect(page.getByLabel('Email address')).toHaveValue('tourist@example.test')
})

test('provider and coordinator registration sections preserve application details', async ({ page }) => {
  const submissions: Record<string, unknown>[] = []
  await page.route('**/api/ag/**', route => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.pathname.endsWith('/agreements/current')) {
      const role = url.searchParams.get('role')
      return route.fulfill({ json: { role, version: 'v1', terms: { General: `Terms for ${role}` } } })
    }
    if (url.pathname.endsWith('/assessment')) return route.fulfill({ json: [
      { question: 'First question?', choices: ['First choice', 'Second choice'] },
      { question: 'Second question?', choices: ['First choice', 'Second choice'] },
    ] })
    if (url.pathname.endsWith('/auth/register')) {
      submissions.push(request.postDataJSON())
      return route.fulfill({ json: { delivered: false, demoVerificationToken: 'test-code' } })
    }
    return route.fulfill({ status: 404, json: { message: 'Unexpected test request: ' + url.pathname } })
  })

  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/register')
  await expect(page.getByRole('button', { name: 'terms and agreement' })).toBeEnabled()
  const createAccount = page.getByRole('button', { name: 'Create account' })
  const agreement = page.locator('.agreement-section')
  await expect(page.locator('form > section h2')).toHaveText(['Sign up details'])
  await expect(createAccount).toBeDisabled()
  await agreement.getByRole('button', { name: 'terms and agreement' }).click()
  await expect(agreement.getByText('Terms for TOURIST')).toBeVisible()
  await expect(agreement).not.toContainText('Version v1')
  await expect(page.getByLabel('I accept the terms and agreement')).not.toBeChecked()
  await agreement.getByRole('button', { name: 'terms and agreement' }).click()
  await expect(agreement.getByText('Terms for TOURIST')).toBeHidden()
  await page.getByLabel('I accept the terms and agreement').check()
  await expect(createAccount).toBeEnabled()
  await page.getByRole('radio', { name: 'Tourism service provider' }).check()
  await expect(page.locator('form > section h2')).toHaveText(['Branch details'])
  await expect(page.getByRole('heading', { name: 'Sign up details' })).toHaveCount(0)
  await expect(agreement).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Branch details' }).getByRole('textbox', { name: 'Application background' })).toBeVisible()
  await page.setViewportSize({ width: 1024, height: 768 })
  const contactBox = await page.getByLabel('Contact', { exact: true }).boundingBox()
  const categoryBox = await page.getByLabel('Category').boundingBox()
  expect(contactBox).not.toBeNull()
  expect(categoryBox).not.toBeNull()
  expect(Math.abs(contactBox!.y - categoryBox!.y)).toBeLessThan(1)
  expect(categoryBox!.x).toBeGreaterThan(contactBox!.x + contactBox!.width)
  await page.setViewportSize({ width: 390, height: 844 })
  const continueButton = page.getByRole('button', { name: 'Continue', exact: true })
  await expect(continueButton).toBeDisabled()
  await expect(page.getByLabel('Support hours')).toHaveCount(0)
  await expect(page.getByLabel('Policy', { exact: true })).toHaveCount(0)
  await page.getByRole('textbox', { name: 'Application background' }).fill('Local experience')
  await page.getByLabel('Branch name').fill('Test Branch')
  await page.getByLabel('Barangay').fill('Doongan')
  await page.getByLabel('Address', { exact: true }).fill('Test address')
  await page.getByLabel('Contact', { exact: true }).fill('test@example.test')
  await page.getByLabel('Contact', { exact: true }).fill('   ')
  await expect(continueButton).toBeDisabled()
  await page.getByLabel('Contact', { exact: true }).fill('test@example.test')
  await page.getByLabel('Category').selectOption('FOOD_AND_DINING')
  await expect(continueButton).toBeEnabled()
  await continueButton.click()
  await expect(page.locator('form > section h2')).toHaveText(['Sign up details'])
  await expect(page.getByLabel('I accept the terms and agreement')).not.toBeChecked()
  await expect(createAccount).toBeDisabled()
  await agreement.getByRole('button', { name: 'terms and agreement' }).click()
  await expect(agreement.getByText('Terms for PROVIDER')).toBeVisible()
  await expect(page.getByLabel('I accept the terms and agreement')).not.toBeChecked()
  const backToBranch = page.getByRole('button', { name: 'Back to branch details' })
  await backToBranch.hover()
  await expect(backToBranch.locator('span')).toHaveCSS('opacity', '1')
  const backBox = await backToBranch.boundingBox()
  const formBox = await page.locator('form.form-content').boundingBox()
  expect(backBox).not.toBeNull()
  expect(formBox).not.toBeNull()
  expect(Math.abs(backBox!.x + backBox!.width / 2 - (formBox!.x + formBox!.width / 2))).toBeLessThan(1)
  await page.mouse.move(0, 0)
  await page.keyboard.press('Tab')
  await backToBranch.focus()
  await expect(backToBranch.locator('span')).toHaveCSS('opacity', '1')
  await backToBranch.click()
  await expect(page.getByLabel('Branch name')).toHaveValue('Test Branch')
  await expect(page.getByRole('textbox', { name: 'Application background' })).toHaveValue('Local experience')
  await continueButton.click()
  await page.getByLabel('First Name', { exact: true }).fill('Test')
  await page.getByLabel('Last Name', { exact: true }).fill('Provider')
  await page.getByLabel('Email address').fill('provider@example.test')
  await page.getByLabel('Password', { exact: true }).fill('test-password-123')
  await page.getByLabel('I accept the terms and agreement').check()
  await expect(createAccount).toBeEnabled()
  await page.getByLabel('I accept the terms and agreement').uncheck()
  await expect(createAccount).toBeDisabled()
  await page.getByLabel('I accept the terms and agreement').check()
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(/\/verify/)
  expect(submissions[0]).toMatchObject({
    role: 'PROVIDER',
    acceptedAgreementVersion: 'v1',
    applicationNote: 'Local experience',
    branch: { name: 'Test Branch', category: 'FOOD_AND_DINING' },
  })
  expect(submissions[0]?.branch).not.toHaveProperty('supportHours')
  expect(submissions[0]?.branch).not.toHaveProperty('policy')

  await page.goto('/register')
  await expect(page.getByRole('button', { name: 'terms and agreement' })).toBeEnabled()
  await page.getByRole('radio', { name: 'Booking coordinator' }).check()
  await expect(page.getByRole('heading', { name: 'Coordinator assessment' })).toBeVisible()
  await expect(page.locator('form > section h2')).toHaveText(['Coordinator assessment'])
  await expect(page.getByRole('region', { name: 'Coordinator assessment' }).getByRole('textbox', { name: 'Application background' })).toBeVisible()
  await expect(createAccount).toHaveCount(0)
  await expect(continueButton).toBeDisabled()
  await page.getByRole('textbox', { name: 'Application background' }).fill('Coordination experience')
  await page.getByLabel(/First question/).selectOption({ label: 'First choice' })
  await expect(continueButton).toBeDisabled()
  await page.getByLabel(/Second question/).selectOption({ label: 'First choice' })
  await expect(continueButton).toBeEnabled()
  await continueButton.click()
  await expect(page.locator('form > section h2')).toHaveText(['Sign up details'])
  await expect(createAccount).toBeDisabled()
  await agreement.getByRole('button', { name: 'terms and agreement' }).click()
  await expect(agreement.getByText('Terms for COORDINATOR')).toBeVisible()
  await expect(page.getByLabel('I accept the terms and agreement')).not.toBeChecked()
  await page.getByRole('button', { name: 'Back to assessment' }).click()
  await expect(page.getByLabel(/First question/)).toHaveValue('0')
  await continueButton.click()
  await page.getByLabel('First Name', { exact: true }).fill('Test')
  await page.getByLabel('Last Name', { exact: true }).fill('Coordinator')
  await page.getByLabel('Email address').fill('coordinator@example.test')
  await page.getByLabel('Password', { exact: true }).fill('test-password-123')
  await page.getByLabel('I accept the terms and agreement').check()
  await expect(createAccount).toBeEnabled()
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(/\/verify/)
  expect(submissions[1]).toMatchObject({ role: 'COORDINATOR', acceptedAgreementVersion: 'v1', applicationNote: 'Coordination experience', answers: [0, 0] })
})

test('provider can save and reload business details in their profile', async ({ page }) => {
  const provider = {
    id: 'provider-1', name: 'Test Provider', email: 'provider@example.test', role: 'PROVIDER', approval: 'PENDING',
    location: 'Saved personal location', phone: '09876543210', bio: '',
    branch: { id: 'branch-1', name: 'Test Branch', address: 'Test address', barangay: 'Doongan', contact: 'test@example.test', supportHours: '', policy: '' },
  }
  let failBusinessSave = true
  let profileUpdates = 0
  await page.addInitScript(() => sessionStorage.setItem('agianbutuan-token', 'test-token'))
  await page.route('**/api/ag/**', async route => {
    const request = route.request()
    const path = new URL(request.url()).pathname.slice('/api/ag'.length)
    if (path === '/auth/me') return route.fulfill({ json: provider })
    if (path === '/health') return route.fulfill({ json: { demoMode: true } })
    if (path === '/applications/me') return route.fulfill({ json: { status: 'PENDING' } })
    if (path === '/users/me/profile-picture') return route.fulfill({ status: 404 })
    if (path === '/users/me/cover-photo') return route.fulfill({ status: 404 })
    if (path === '/users/me/profile' && request.method() === 'PATCH') {
      profileUpdates++
      Object.assign(provider, request.postDataJSON())
      return route.fulfill({ json: provider })
    }
    if (path === '/users/me/branch-details' && request.method() === 'PATCH') {
      if (failBusinessSave) {
        failBusinessSave = false
        return route.fulfill({ status: 503, json: { message: 'Business update failed.' } })
      }
      const { bio, ...branch } = request.postDataJSON()
      Object.assign(provider.branch, branch)
      provider.bio = bio
      return route.fulfill({ json: provider })
    }
    return route.fulfill({ json: [] })
  })
  await page.goto('/workspace/account')
  await expect(page.getByRole('heading', { name: 'Business details' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Profile details' })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Personal information' })).toHaveCount(0)
  await expect(page.locator('.profile-summary')).toBeVisible()
  const businessBox = await page.getByRole('heading', { name: 'Business details' }).locator('..').locator('..').boundingBox()
  const termsBox = await page.getByRole('button', { name: 'Terms and agreement' }).boundingBox()
  expect(termsBox!.y).toBeGreaterThanOrEqual(businessBox!.y + businessBox!.height)
  await expect(page.getByLabel('Branch name')).toHaveValue('Test Branch')
  await expect(page.getByLabel('Location', { exact: true })).toHaveValue('Test address')
  await expect(page.getByLabel('Barangay')).toHaveValue('Doongan')
  await expect(page.getByLabel('Branch contact number')).toHaveValue('test@example.test')
  await expect(page.getByLabel('Contact number', { exact: true })).toHaveCount(0)
  await expect(page.getByLabel('Email address')).toHaveValue('provider@example.test')
  await expect(page.getByLabel('Email address')).toHaveAttribute('readonly', '')
  await expect(page.getByRole('button', { name: 'Save about me' })).toHaveCount(0)
  await expect(page.getByLabel('About me').locator('xpath=ancestor::form')).toContainText('Save business details')
  await expect(page.getByLabel('Email address').locator('xpath=ancestor::form')).toContainText('Save business details')
  await page.getByLabel('Branch name').fill('Updated Branch')
  await page.getByLabel('Location', { exact: true }).fill('Updated Avenue')
  await page.getByLabel('Barangay').fill('Bancasi')
  await page.getByLabel('Branch contact number').fill('09123456789')
  await page.getByLabel('About me').fill('Local travel provider')
  await page.getByRole('button', { name: 'Password & security' }).click()
  await page.getByRole('button', { name: 'Business details' }).click()
  await expect(page.getByLabel('Branch contact number')).toHaveValue('09123456789')
  await expect(page.getByLabel('About me')).toHaveValue('Local travel provider')
  await page.getByLabel('Support hours').fill('9 AM to 5 PM')
  await page.getByLabel('Booking policy').fill('Contact the branch for changes.')
  await page.getByRole('button', { name: 'Save business details' }).click()
  await expect(page.getByRole('alert')).toContainText('Business update failed.')
  expect(provider.bio).toBe('')
  expect(provider.branch.name).toBe('Test Branch')
  await expect(page.getByLabel('About me')).toHaveValue('Local travel provider')
  await page.getByRole('button', { name: 'Save business details' }).click()
  await expect(page.getByText('Your business details have been updated.')).toBeVisible()
  expect(profileUpdates).toBe(0)
  expect(provider.name).toBe('Test Provider')
  expect(provider.location).toBe('Saved personal location')
  expect(provider.phone).toBe('09876543210')
  await page.reload()
  await expect(page.getByLabel('Branch name')).toHaveValue('Updated Branch')
  await expect(page.getByLabel('Location', { exact: true })).toHaveValue('Updated Avenue')
  await expect(page.getByLabel('Barangay')).toHaveValue('Bancasi')
  await expect(page.getByLabel('Support hours')).toHaveValue('9 AM to 5 PM')
  await expect(page.getByLabel('Booking policy')).toHaveValue('Contact the branch for changes.')
  await expect(page.getByLabel('Branch contact number')).toHaveValue('09123456789')
  await expect(page.getByLabel('About me')).toHaveValue('Local travel provider')
})

test('provider without a branch can still save their about me', async ({ page }) => {
  const provider = {
    id: 'provider-1', name: 'Test Provider', email: 'provider@example.test', role: 'PROVIDER',
    approval: 'PENDING', phone: '09876543210', location: 'Saved location', bio: '',
  }
  await page.addInitScript(() => sessionStorage.setItem('agianbutuan-token', 'test-token'))
  await page.route('**/api/ag/**', route => {
    const request = route.request()
    const path = new URL(request.url()).pathname.slice('/api/ag'.length)
    if (path === '/auth/me') return route.fulfill({ json: provider })
    if (path === '/health') return route.fulfill({ json: { demoMode: true } })
    if (path === '/applications/me') return route.fulfill({ json: { status: 'PENDING' } })
    if (path === '/users/me/profile-picture' || path === '/users/me/cover-photo') return route.fulfill({ status: 404 })
    if (path === '/users/me/profile' && request.method() === 'PATCH') {
      Object.assign(provider, request.postDataJSON())
      return route.fulfill({ json: provider })
    }
    return route.fulfill({ json: [] })
  })
  await page.goto('/workspace/account')
  await expect(page.getByText('No registered branch is available for this account.')).toBeVisible()
  await page.getByLabel('About me').fill('About the provider')
  await page.getByRole('button', { name: 'Save business details' }).click()
  await expect(page.getByText('Your profile has been updated.')).toBeVisible()
  expect(provider).toMatchObject({ bio: 'About the provider', phone: '09876543210', location: 'Saved location' })
})

for (const role of ['TOURIST', 'PROVIDER', 'COORDINATOR', 'ADMIN'] as const) {
  test(`${role.toLowerCase()} profile picture and sidebar branding`, async ({ page }) => {
    let picture: Buffer | undefined
    let cover: Buffer | undefined
    let failCoverUpload = role === 'PROVIDER'
    let uploads = 0
    let personalUpdates = 0
    let historyRequests = 0
    let pictureRequests = 0
    let passwordPayload: Record<string, unknown> | undefined
    let failUpload = role === 'TOURIST'
    let profilePayload: Record<string, unknown> | undefined
    const user = {
      id: 'user-1', name: 'Test User', email: 'user@example.test', role, approval: 'APPROVED', location: 'Saved location',
      ...(role === 'PROVIDER' ? { branch: { id: 'branch-1', name: 'Test Branch', address: 'Test address', barangay: 'Doongan', contact: 'Contact', supportHours: '', policy: '' } } : {}),
    }
    await page.addInitScript(() => sessionStorage.setItem('agianbutuan-token', 'test-token'))
    await page.route('**/api/ag/**', async route => {
      const request = route.request()
      const path = new URL(request.url()).pathname.slice('/api/ag'.length)
      if (path === '/auth/me') return route.fulfill({ json: user })
      if (path === '/health') return route.fulfill({ json: { demoMode: true } })
      if (path === '/applications/me') return route.fulfill({ json: { status: 'NEEDS_REVISION' } })
      if (path === '/coordinator/profile') return route.fulfill({ json: { available: true, payoutReady: true } })
      if (path === '/agreements/history') {
        historyRequests++
        return route.fulfill({ json: [{ id: 'acceptance-1', acceptedAt: '2026-01-01T00:00:00Z', linkAgreementId: { version: 'history-v1', role, createdAt: '2025-12-01T00:00:00Z', terms: { General: 'Accepted terms', Privacy: 'Protect personal information.' } } }] })
      }
      if (path === '/users/me/profile' && request.method() === 'PATCH') {
        personalUpdates++
        profilePayload = request.postDataJSON()
        return route.fulfill({ json: user })
      }
      if (path === '/users/me/branch-details' && request.method() === 'PATCH') return route.fulfill({ json: user })
      if (path === '/auth/change-password' && request.method() === 'POST') {
        passwordPayload = request.postDataJSON()
        return route.fulfill({ json: { ok: true } })
      }
      if (path === '/users/me/profile-picture' && request.method() === 'GET') {
        pictureRequests++
        return picture ? route.fulfill({ status: 200, contentType: 'image/png', body: picture }) : route.fulfill({ status: 404 })
      }
      if (path === '/users/me/cover-photo' && request.method() === 'GET') {
        return cover ? route.fulfill({ status: 200, contentType: 'image/png', body: cover }) : route.fulfill({ status: 404 })
      }
      if (path === '/users/me/cover-photo' && request.method() === 'PUT') {
        if (failCoverUpload) {
          failCoverUpload = false
          return route.fulfill({ status: 503, json: { message: 'Cover upload failed.' } })
        }
        const body = request.postDataJSON()
        cover = Buffer.from(body.base64, 'base64')
        return route.fulfill({ json: { mimeType: body.mimeType } })
      }
      if (path === '/users/me/profile-picture' && request.method() === 'PUT') {
        if (failUpload) {
          failUpload = false
          return route.fulfill({ status: 503, json: { message: 'Picture upload failed.' } })
        }
        const body = request.postDataJSON()
        expect(body.mimeType).toBe('image/png')
        picture = Buffer.from(body.base64, 'base64')
        uploads++
        return route.fulfill({ json: { mimeType: 'image/png' } })
      }
      return route.fulfill({ json: [] })
    })
    await page.goto('/workspace/overview')
    await expect(page.getByRole('heading', { name: 'Quick actions' })).toHaveCount(0)
    await expect(page.getByRole('heading', { name: /^Recent / })).toBeVisible()
    const navigation = page.getByRole('navigation', { name: 'Workspace' })
    if (role === 'ADMIN') {
      await navigation.getByRole('link', { name: 'Provider directory' }).click()
      await expect(page.getByRole('heading', { name: 'Participating providers' })).toBeVisible()
    } else {
      await expect(navigation.getByRole('link', { name: 'Provider directory' })).toHaveCount(0)
      await page.goto('/workspace/directory')
      await expect(page.getByRole('heading', { name: 'This page is unavailable for your account' })).toBeVisible()
    }
    await page.goto('/workspace/overview')
    const destination = { TOURIST: 'Bookings', PROVIDER: 'My listings', COORDINATOR: 'Coordination cases', ADMIN: 'Agreements' }[role]
    await navigation.getByRole('link', { name: destination, exact: true }).click()
    const destinationAction = { TOURIST: 'Register reservation', PROVIDER: 'Add service', COORDINATOR: undefined, ADMIN: 'Publish agreement' }[role]
    if (destinationAction) await expect(page.getByRole('button', { name: destinationAction })).toBeVisible()
    const brand = page.locator('.work-brand')
    await expect(brand).toBeVisible()
    await expect(brand).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
    const brandColor = await brand.evaluate(element => getComputedStyle(element).color)
    await expect(page.locator('.work-brand-icon')).toHaveCSS('background-color', brandColor)
    await page.goto('/workspace/account')
    await expect(brand).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
    await expect(brand).toHaveCSS('color', brandColor)
    if (role === 'ADMIN') {
      await expect(page.getByLabel('Email address')).toHaveValue(user.email)
      await expect(page.getByLabel('Email address')).toHaveAttribute('readonly')
      await expect(page.getByRole('heading', { name: 'Password and account security' })).toBeVisible()
      await expect(page.getByRole('heading', { name: 'Personal information' })).toHaveCount(0)
      await expect(page.getByRole('group', { name: 'Profile sections' })).toHaveCount(0)
      await expect(page.getByRole('button', { name: 'Terms and agreement' })).toHaveCount(0)
      const upload = page.getByRole('button', { name: 'Upload profile' })
      await expect(upload).toBeEnabled()
      expect(pictureRequests).toBe(1)
      const chooser = page.waitForEvent('filechooser')
      await upload.click()
      await (await chooser).setFiles({ name: 'avatar.png', mimeType: 'image/png', buffer: Buffer.from(fixture, 'base64') })
      await expect(page.getByRole('img', { name: 'Your profile picture' })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Edit profile' })).toBeVisible()
      await page.reload()
      await expect(page.getByRole('button', { name: 'Edit profile' })).toBeEnabled()
      await page.getByLabel('Current password').fill('current-password')
      await page.getByLabel('New password', { exact: true }).fill('new-password-123')
      await page.getByLabel('Confirm new password').fill('different-password')
      await page.getByRole('button', { name: 'Change password' }).click()
      await expect(page.getByRole('alert')).toContainText('The new passwords do not match.')
      expect(passwordPayload).toBeUndefined()
      await page.getByLabel('Confirm new password').fill('new-password-123')
      await page.getByRole('button', { name: 'Change password' }).click()
      await expect(page.getByRole('status')).toContainText('Your password has been changed successfully.')
      expect(passwordPayload).toEqual({ currentPassword: 'current-password', newPassword: 'new-password-123' })
      return
    }
    if (role === 'TOURIST') await page.setViewportSize({ width: 390, height: 844 })
    const summary = page.locator('.profile-summary')
    const header = page.locator('.profile-header')
    await expect(header.getByRole('button', { name: 'Upload profile' }).locator('svg')).toHaveClass(/lucide-pencil/)
    await expect(header.getByText('JPEG, PNG or WebP · max 1 MiB')).toHaveCount(0)
    if (role === 'PROVIDER') {
      await expect(header.locator('.profile-cover')).toBeVisible()
      await expect(header.getByRole('button', { name: 'Upload cover photo' }).locator('svg')).toHaveClass(/lucide-pencil/)
      const coverBox = await header.locator('.profile-cover').boundingBox()
      const avatarBox = await header.locator('.profile-portrait').boundingBox()
      expect(avatarBox!.y).toBeLessThan(coverBox!.y + coverBox!.height)
      expect(avatarBox!.y + avatarBox!.height).toBeGreaterThan(coverBox!.y + coverBox!.height)
    }
    const choices = page.getByRole('group', { name: 'Profile sections' })
    const summaryBox = await summary.boundingBox()
    const choicesBox = await choices.boundingBox()
    expect(choicesBox!.y).toBeGreaterThanOrEqual(summaryBox!.y + summaryBox!.height)
    const sectionName = role === 'PROVIDER' ? 'Business details' : 'Personal information'
    const profileCard = page.locator('section').filter({ has: page.getByRole('heading', { name: sectionName }) })
    const termsButton = page.getByRole('button', { name: 'Terms and agreement' })
    const profileBox = await profileCard.boundingBox()
    const termsBox = await termsButton.boundingBox()
    expect(termsBox!.y).toBeGreaterThanOrEqual(profileBox!.y + profileBox!.height)
    const firstChoice = role === 'PROVIDER' ? 'Business details' : 'Profile details'
    await expect(choices.getByRole('button').first()).toHaveText(firstChoice)
    await expect(choices.getByRole('button', { name: firstChoice })).toHaveAttribute('aria-pressed', 'true')
    await expect(choices).toHaveCSS('justify-content', 'center')
    await expect(page.getByRole('heading', { name: 'Account and agreements' })).toHaveCount(0)
    if (role !== 'PROVIDER') {
      await expect(page.getByLabel('Location', { exact: true })).toHaveCount(0)
      await expect(page.getByRole('button', { name: 'Business details' })).toHaveCount(0)
    }
    else await expect(page.getByRole('button', { name: 'Profile details' })).toHaveCount(0)
    if (role === 'PROVIDER' || role === 'COORDINATOR') {
      await expect(page.getByRole('button', { name: 'View application' })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Revise application' })).toBeVisible()
      await page.getByRole('button', { name: 'View application' }).click()
      await expect(page.getByRole('dialog', { name: 'My application' })).toBeVisible()
      await page.getByRole('button', { name: 'Close dialog' }).click()
    }
    if (role === 'COORDINATOR') {
      await page.getByRole('button', { name: 'Edit availability' }).click()
      await expect(page.getByRole('dialog', { name: 'Coordinator availability' })).toBeVisible()
      await page.getByRole('button', { name: 'Close dialog' }).click()
    }
    await page.getByRole('button', { name: 'Password & security' }).click()
    await expect(summary).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Password and account security' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Personal information' })).toBeHidden()
    await expect(page.getByRole('button', { name: 'Password & security' })).toHaveAttribute('aria-pressed', 'true')
    const securityBox = await page.getByRole('heading', { name: 'Password and account security' }).locator('..').locator('..').boundingBox()
    const securityTermsBox = await termsButton.boundingBox()
    expect(securityTermsBox!.y).toBeGreaterThanOrEqual(securityBox!.y + securityBox!.height)
    await termsButton.click()
    const historyDialog = page.getByRole('dialog', { name: 'Agreement history' })
    await expect(historyDialog).toContainText('history-v1')
    await expect(historyDialog.getByText('Accepted terms')).toBeVisible()
    await expect(historyDialog.getByText('Protect personal information.')).toBeVisible()
    await expect(historyDialog.getByText(/Related records/)).toHaveCount(0)
    await expect(historyDialog.getByRole('button')).toHaveCount(1)
    await expect(historyDialog.getByText(role, { exact: true })).toHaveCSS('margin-left', '4px')
    expect(historyRequests).toBe(1)
    await page.getByRole('button', { name: 'Close dialog' }).click()
    await page.getByRole('button', { name: firstChoice }).click()
    await expect(profileCard.locator('input[type=file]')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Upload profile' })).toBeEnabled()
    const file = { name: 'avatar.png', mimeType: 'image/png', buffer: Buffer.from(fixture, 'base64') }
    const chooseFile = async (buttonName: string) => {
      const chooser = page.waitForEvent('filechooser')
      await page.getByRole('button', { name: buttonName }).click()
      await (await chooser).setFiles(file)
    }
    if (role === 'PROVIDER') {
      await chooseFile('Upload cover photo')
      await expect(page.getByRole('alert')).toContainText('Cover upload failed.')
      await expect(page.getByRole('button', { name: 'Upload cover photo' })).toBeEnabled()
      await chooseFile('Upload cover photo')
      await expect(page.getByRole('img', { name: 'Your cover photo' })).toBeVisible()
      await expect(page.getByText('Your cover photo has been updated.')).toBeVisible()
      await page.reload()
      await expect(page.getByRole('button', { name: 'Edit cover photo' })).toBeEnabled()
      await chooseFile('Edit cover photo')
      await expect(page.getByText('Your cover photo has been updated.')).toBeVisible()
    } else {
      await expect(page.getByRole('button', { name: /cover photo/i })).toHaveCount(0)
    }
    if (failUpload) {
      await chooseFile('Upload profile')
      await expect(page.getByRole('alert')).toContainText('Picture upload failed.')
      await expect(page.getByRole('button', { name: 'Upload profile' })).toBeEnabled()
    }
    await chooseFile('Upload profile')
    await expect(page.getByText('Your profile picture has been updated.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Edit profile' })).toBeVisible()
    await expect(page.getByRole('img', { name: 'Your profile picture' })).toBeVisible()
    expect(uploads).toBe(1)
    expect(personalUpdates).toBe(0)
    await page.reload()
    await expect(page.getByRole('button', { name: 'Edit profile' })).toBeEnabled()
    await chooseFile('Edit profile')
    await expect(page.getByText('Your profile picture has been updated.')).toBeVisible()
    expect(uploads).toBe(2)
    await page.getByRole('button', { name: role === 'PROVIDER' ? 'Save business details' : 'Save profile' }).click()
    await expect(page.getByText(role === 'PROVIDER' ? 'Your business details have been updated.' : 'Your profile has been updated.')).toBeVisible()
    if (role !== 'PROVIDER') expect(profilePayload?.location).toBe('Saved location')
  })
}

test('tourist registration, mobile navigation, disruption requirements and profile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const email = 'tourist-' + randomUUID() + '@agianbutuan.test'
  const password = 'demo-' + randomUUID()
  await page.goto('/register')
  await page.getByLabel('First Name', { exact: true }).fill('Mia')
  await page.getByLabel('Last Name', { exact: true }).fill('Test')
  await page.getByLabel('Email address').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  const agreementBox = page.getByLabel('I accept the terms and agreement')
  await agreementBox.check()
  await page.getByRole('radio', { name: 'Booking coordinator' }).check()
  await expect(page.getByRole('heading', { name: 'Coordinator assessment' })).toBeVisible()
  await expect(page.getByLabel(/Who can approve new charges/)).toBeVisible()
  await page.getByRole('textbox', { name: 'Application background' }).fill('Coordinator experience')
  for (const select of await page.getByRole('region', { name: 'Coordinator assessment' }).locator('select').all()) {
    await select.selectOption({ index: 1 })
  }
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await page.getByRole('button', { name: 'terms and agreement' }).click()
  await expect(page.getByText(/retains 10% of the coordination fee/)).toBeVisible()
  await expect(agreementBox).not.toBeChecked()
  await page.getByRole('radio', { name: 'Tourism service provider' }).check()
  await expect(page.getByRole('heading', { name: 'Branch details' })).toBeVisible()
  for (const name of ['Branch name', 'Barangay', 'Address', 'Contact']) {
    await page.getByLabel(name, { exact: true }).fill('Test details')
  }
  await page.getByRole('textbox', { name: 'Application background' }).fill('Provider experience')
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await page.getByRole('button', { name: 'terms and agreement' }).click()
  await expect(page.getByText(/record the applicable booking policy/i)).toBeVisible()
  await expect(page.getByText(/retains 10%/)).toHaveCount(0)
  await page.getByRole('radio', { name: 'Tourist', exact: true }).check()
  await expect(page.getByRole('button', { name: 'terms and agreement' })).toBeEnabled()
  await expect(agreementBox).not.toBeChecked()
  await page.getByLabel('I accept the terms and agreement').check()
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(/\/verify/)
  await page.getByRole('button', { name: 'Simulate email verification' }).click()
  await expect(page).toHaveURL(/\/login/)
  await expect(page.getByText('Your account is ready. Sign in to continue.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Verify email' })).toHaveCount(0)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Welcome back, Mia!' })).toBeVisible()
  await page.getByRole('button', { name: 'Open menu' }).click()
  const navigation = page.getByRole('navigation', { name: 'Workspace' })
  await page.getByRole('button', { name: 'Close navigation' }).click()
  await expect(navigation).toBeHidden()
  await page.getByRole('button', { name: 'Open menu' }).click()
  await expect(navigation.getByRole('link', { name: 'Payments' })).toBeVisible()
  await expect(navigation.getByRole('link', { name: 'Requests & messages' })).toBeVisible()
  await navigation.getByRole('link', { name: 'Disruptions' }).click()
  await page.getByRole('button', { name: 'Report disruption' }).click()
  await page.getByLabel('Location', { exact: true }).fill('Butuan City')
  await page.getByLabel('Impact', { exact: true }).fill('Vehicle breakdown delayed the reservation.')
  await page.locator('form').getByRole('button', { name: 'Report disruption' }).click()
  await expect(page.getByRole('alert')).toHaveText('Select at least one affected reservation.')
  await page.getByRole('button', { name: 'Close dialog' }).click()
  await page.getByRole('link', { name: 'Account settings' }).click()
  await expect(page.getByRole('heading', { name: 'Personal information' })).toBeVisible()
  await expect(page.getByLabel('Email address')).toHaveValue(email)
  await page.getByLabel('Full name').fill('Mia Profile Test')
  await page.getByLabel('Profile picture (JPEG, PNG or WebP · max 1 MiB)').setInputFiles({ name: 'avatar.png', mimeType: 'image/png', buffer: Buffer.from(fixture, 'base64') })
  await expect(page.getByText('Your profile picture has been updated.')).toBeVisible()
  await page.getByRole('button', { name: 'Save profile' }).click()
  await expect(page.getByText('Your profile has been updated.')).toBeVisible()
  await expect(page.getByRole('img', { name: 'Your profile picture' })).toBeVisible()
  await page.getByRole('button', { name: 'Password & security' }).click()
  await page.getByLabel('Current password').fill(password)
  const newPassword = 'Changed-' + randomUUID()
  await page.getByLabel('New password').fill(newPassword)
  await page.getByLabel('Confirm new password').fill(newPassword)
  await page.getByRole('button', { name: 'Change password' }).click()
  await expect(page.getByText('Your password has been changed for this demo account.')).toBeVisible()
})

test('administrator can sign in and load the real review queue', async ({ page }) => {
  const email = process.env.E2E_ADMIN_EMAIL
  const password = process.env.E2E_ADMIN_PASSWORD
  test.skip(!email || !password, 'Set the demo administrator credentials to run this test.')
  await page.goto('/login')
  await page.getByLabel('Email address').fill(email!)
  await page.getByLabel('Password').fill(password!)
  const fetchQueue = page.waitForResponse(response => response.url().endsWith('/api/ag/admin/applications'))
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  const navigation = page.getByRole('navigation', { name: 'Workspace' })
  await navigation.getByRole('link', { name: 'Applications' }).click()
  expect((await fetchQueue).ok()).toBe(true)
  await expect(page.getByRole('heading', { name: 'Provider applications' })).toBeVisible()
  await navigation.getByRole('link', { name: 'Agreements' }).click()
  await expect(page.getByRole('heading', { name: 'Current terms' })).toBeVisible()
  await page.getByLabel('Agreement role').selectOption('COORDINATOR')
  await expect(page.getByText(/retains 10% of the coordination fee/)).toBeVisible()
  await page.getByRole('button', { name: 'Publish agreement' }).click()
  const publish = page.getByRole('dialog')
  await publish.getByLabel('Agreement role').selectOption('PROVIDER')
  await expect(publish.getByLabel('Reservation verification')).toHaveValue(/verify that each reservation/i)
})

test('provider can publish a service and review private proof from a tourist', async ({ page, request, browser }) => {
  const adminEmail = process.env.E2E_ADMIN_EMAIL
  const adminPassword = process.env.E2E_ADMIN_PASSWORD
  test.skip(!adminEmail || !adminPassword, 'Set the demo administrator credentials to approve the test provider.')

  const email = 'provider-' + randomUUID() + '@agianbutuan.test'
  const password = 'demo-' + randomUUID()
  const terms = await request.get('/api/ag/agreements/current?role=PROVIDER')
  expect(terms.ok()).toBe(true)
  const registration = await request.post('/api/ag/auth/register', { data: {
    email, password, name: 'Test Provider', role: 'PROVIDER',
    acceptedAgreementVersion: (await terms.json()).version, applicationNote: 'Local tours in Butuan City.',
    branch: {
      name: 'Butuan Test Tours', address: 'Test Avenue', barangay: 'Bayanihan',
      contact: 'test@example.test', supportHours: '9 AM to 5 PM',
      policy: 'Contact the branch for changes.', category: 'TOURS_AND_ACTIVITIES',
    },
  } })
  expect(registration.ok()).toBe(true)
  const { user, demoVerificationToken } = await registration.json()
  const verification = await request.post('/api/ag/auth/verify', { data: { email, token: demoVerificationToken } })
  expect(verification.ok()).toBe(true)
  const admin = await request.post('/api/ag/auth/login', { data: { email: adminEmail, password: adminPassword } })
  expect(admin.ok()).toBe(true)
  const approved = await request.patch('/api/ag/admin/applications/' + user.id, {
    headers: { Authorization: 'Bearer ' + (await admin.json()).accessToken },
    data: { decision: 'APPROVED', reason: 'Test fixture approval.' },
  })
  expect(approved.ok()).toBe(true)

  await page.goto('/login')
  await page.getByLabel('Email address').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  const navigation = page.getByRole('navigation', { name: 'Workspace' })
  await navigation.getByRole('link', { name: 'My listings' }).click()
  await page.getByRole('button', { name: 'Add service' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Name', { exact: true }).fill('Historic Butuan Tour')
  await dialog.getByLabel('Description').fill('A walk through Butuan City.')
  await dialog.getByLabel('Category').selectOption('TOURS_AND_ACTIVITIES')
  await dialog.getByRole('button', { name: 'Add service' }).click()
  await expect(dialog.getByText('Done.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Close dialog' }).click()
  await page.getByRole('button', { name: /Historic Butuan Tour/ }).click()
  await dialog.getByRole('button', { name: 'Edit a listing' }).click()
  await expect(dialog.getByLabel('Name (optional)', { exact: true })).toHaveValue('Historic Butuan Tour')
  await dialog.getByRole('button', { name: 'Close dialog' }).click()
  await navigation.getByRole('link', { name: 'My profile' }).click()
  await page.getByRole('button', { name: 'Business details' }).click()
  await expect(page.getByRole('heading', { name: 'Business details' })).toBeVisible()
  await expect(page.getByLabel('Branch name')).toHaveValue('Butuan Test Tours')
  const touristEmail = 'tourist-proof-' + randomUUID() + '@agianbutuan.test'
  const touristTerms = await request.get('/api/ag/agreements/current?role=TOURIST')
  expect(touristTerms.ok()).toBe(true)
  const tourist = await request.post('/api/ag/auth/register', { data: {
    email: touristEmail, password, name: 'Proof Test Tourist', role: 'TOURIST',
    acceptedAgreementVersion: (await touristTerms.json()).version,
  } })
  expect(tourist.ok()).toBe(true)
  const { demoVerificationToken: touristCode } = await tourist.json()
  expect((await request.post('/api/ag/auth/verify', { data: { email: touristEmail, token: touristCode } })).ok()).toBe(true)

  const touristPage = await browser.newPage({ baseURL: process.env.E2E_FRONTEND_URL || 'http://127.0.0.1:3000' })
  try {
    await touristPage.goto('/login')
    await touristPage.getByLabel('Email address').fill(touristEmail)
    await touristPage.getByLabel('Password').fill(password)
    await touristPage.getByRole('button', { name: 'Sign in', exact: true }).click()
    const touristNav = touristPage.getByRole('navigation', { name: 'Workspace' })
    await touristNav.getByRole('link', { name: 'Bookings' }).click()
    await touristPage.getByRole('button', { name: 'Register reservation' }).click()
    const touristDialog = touristPage.getByRole('dialog')
    await touristDialog.getByRole('combobox', { name: 'Provider', exact: true }).selectOption({ label: 'Butuan Test Tours' })
    await touristDialog.getByRole('combobox', { name: 'Service', exact: true }).selectOption({ label: 'Historic Butuan Tour' })
    await touristDialog.getByLabel('Reservation holder').fill('Proof Test Tourist')
    await touristDialog.getByLabel('Booking reference').fill('Confirmed by the test branch.')
    const proofFile = { name: 'confirmation.png', mimeType: 'image/png', buffer: Buffer.from(fixture, 'base64') }
    await touristDialog.getByLabel('Upload receipt').setInputFiles(proofFile)
    await touristDialog.getByRole('button', { name: 'Register reservation' }).click()
    await expect(touristDialog.getByRole('heading', { name: 'Reservation proof files' })).toBeVisible()
    await touristDialog.getByRole('button', { name: 'Remove confirmation.png' }).click()
    await touristDialog.getByRole('button', { name: 'Confirm removal' }).click()
    await expect(touristDialog.getByText('Proof file removed.')).toBeVisible()
    await touristDialog.getByRole('button', { name: 'Edit reservation' }).click()
    await touristDialog.getByLabel('Upload receipt').setInputFiles(proofFile)
    await touristDialog.getByRole('button', { name: 'Save changes' }).click()
    await expect(touristDialog.getByRole('button', { name: 'Download confirmation.png' })).toBeVisible()

    await navigation.getByRole('link', { name: 'Bookings' }).click()
    await page.getByRole('button', { name: /Historic Butuan Tour/ }).click()
    const download = page.waitForEvent('download')
    await dialog.getByRole('button', { name: 'Download confirmation.png' }).click()
    expect((await download).suggestedFilename()).toBe('confirmation.png')
    await expect(dialog.getByRole('button', { name: 'Remove confirmation.png' })).toHaveCount(0)
    await dialog.getByRole('button', { name: 'Verify booking', exact: true }).click()
    await dialog.getByLabel('Message', { exact: true }).fill('Rescheduling depends on availability.')
    await dialog.getByLabel('Reschedule', { exact: true }).check()
    await dialog.getByRole('button', { name: 'Verify booking', exact: true }).click()
    await expect(dialog.getByText('Verified', { exact: true })).toBeVisible()

    await touristDialog.getByRole('button', { name: 'Close dialog' }).click()
    await touristPage.getByRole('button', { name: 'Refresh records' }).click()
    await touristPage.getByRole('button', { name: /Historic Butuan Tour.*Verified/ }).click()
    await expect(touristDialog.getByRole('button', { name: 'Download confirmation.png' })).toBeVisible()
    await expect(touristDialog.getByRole('button', { name: 'Edit reservation' })).toHaveCount(0)
  } finally {
    await touristPage.close()
  }

})
