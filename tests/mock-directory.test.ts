import { createApp, eventHandler, getRequestURL, toWebHandler } from 'h3'
import { expect, test } from 'vitest'
import { mockApi } from '../server/utils/mock-api'

test('mock hosted branch and account status controls preserve their updates', async () => {
  const app = createApp()
  app.use(eventHandler(event => mockApi(event, getRequestURL(event).pathname.slice(1))))
  const handle = toWebHandler(app)
  const request = (path: string, init?: RequestInit) => handle(new Request('http://localhost/' + path, init))
  const login = async (email: string) => {
    const response = await request('auth/login', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password: 'AgianDemo2026!' }),
    })
    const { accessToken } = await response.json()
    return { 'content-type': 'application/json', authorization: 'Bearer ' + accessToken }
  }
  const admin = await login('admin@agianbutuan.test')
  const provider = await login('provider@agianbutuan.test')
  const original = await (await request('provider/branch', { headers: provider })).json()
  const listUsers = async () => (await request('admin/users?offset=0&limit=50', { headers: admin })).json()
  const users = await listUsers()
  expect(users).toEqual(expect.arrayContaining([expect.objectContaining({ role: 'ADMIN' })]))
  const member = users.find((user: { email: string }) => user.email === 'provider@agianbutuan.test')
  const updateStatus = (active: boolean) => request(`admin/users/${member.id}/status`, {
    method: 'PATCH', headers: admin, body: JSON.stringify({ active }),
  })
  const updateBranch = (contact: string, supportHours: string, bookingUrl: string | null) => request('provider/branch', {
    method: 'PATCH', headers: provider, body: JSON.stringify({ contact, supportHours, bookingUrl }),
  })
  try {
    expect((await updateBranch('New contact', 'Daily', null)).ok).toBe(true)
    expect(await (await request('provider/branch', { headers: provider })).json()).toMatchObject({ contact: 'New contact', supportHours: 'Daily' })
    expect((await updateStatus(false)).ok).toBe(true)
    expect(await listUsers()).toEqual(expect.arrayContaining([expect.objectContaining({ id: member.id, deactivatedAt: expect.any(String) })]))
    expect((await request('provider/branch', { headers: provider })).status).toBe(401)
  } finally {
    await updateStatus(true)
    await updateBranch(original.contact, original.supportHours, original.bookingUrl ?? null)
  }
})

test('mock tourist reservations include their provider contact details', async () => {
  const app = createApp()
  app.use(eventHandler(event => mockApi(event, getRequestURL(event).pathname.slice(1))))
  const handle = toWebHandler(app)
  const request = (path: string, init?: RequestInit) => handle(new Request('http://localhost/' + path, init))
  const login = await request('auth/login', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'tourist@agianbutuan.test', password: 'AgianDemo2026!' }),
  })
  const { accessToken } = await login.json()
  const response = await request('bookings', { headers: { authorization: 'Bearer ' + accessToken } })
  expect(response.ok).toBe(true)
  const bookings = await response.json()
  expect(bookings.length).toBeGreaterThan(0)
  expect(bookings[0].provider).toMatchObject({
    name: expect.any(String), address: expect.any(String), contact: expect.any(String),
  })
})

test('mock reservations accept freeform services and reject invalid listed services', async () => {
  const app = createApp()
  app.use(eventHandler(event => mockApi(event, getRequestURL(event).pathname.slice(1))))
  const handle = toWebHandler(app)
  const request = (path: string, init?: RequestInit) => handle(new Request('http://localhost/' + path, init))
  const login = await request('auth/login', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'tourist@agianbutuan.test', password: 'AgianDemo2026!' }),
  })
  const { accessToken } = await login.json()
  const headers = { 'content-type': 'application/json', authorization: 'Bearer ' + accessToken }
  const providers = await (await request('providers')).json()
  const input = { providerId: providers[0].id, serviceName: 'Independent tour', holder: 'Tourist',
    startsAt: '2027-01-01T00:00:00Z', reference: 'REF-1' }
  const create = (body: object) => request('bookings', { method: 'POST', headers, body: JSON.stringify(body) })
  const response = await create(input)
  expect(response.ok).toBe(true)
  expect(await response.json()).toMatchObject({ serviceName: 'Independent tour', serviceId: null })
  expect((await create({ ...input, serviceId: 'missing-service' })).status).toBe(404)
  expect((await create({ ...input, serviceName: '' })).status).toBe(400)
})

test('mock disruption uploads appear in the evidence file list', async () => {
  const app = createApp()
  app.use(eventHandler(event => mockApi(event, getRequestURL(event).pathname.slice(1))))
  const handle = toWebHandler(app)
  const request = (path: string, init?: RequestInit) => handle(new Request('http://localhost/' + path, init))
  const login = await request('auth/login', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'tourist@agianbutuan.test', password: 'AgianDemo2026!' }),
  })
  const { accessToken } = await login.json()
  const headers = { 'content-type': 'application/json', authorization: 'Bearer ' + accessToken }
  const bookings = await (await request('bookings', { headers })).json()
  const reportResponse = await request('disruptions', {
    method: 'POST', headers, body: JSON.stringify({
      type: 'FLAT_TIRE', occurredAt: new Date(Date.now() - 60000).toISOString(),
      location: 'Butuan', impact: 'Delayed travel', bookingIds: [bookings[0].id],
    }),
  })
  expect(reportResponse.ok).toBe(true)
  const report = await reportResponse.json()
  const upload = await request(`disruptions/${report.id}/files`, {
    method: 'POST', headers, body: JSON.stringify({
      name: 'evidence.png', mimeType: 'image/png',
      base64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC',
    }),
  })
  expect(upload.ok).toBe(true)
  const files = await (await request(`disruptions/${report.id}/files`, { headers })).json()
  expect(files).toEqual([expect.objectContaining({ fileName: 'evidence.png', mimeType: 'image/png' })])
})

test('mock cases require explicit assignment and can retry when none is available', async () => {
  const app = createApp()
  app.use(eventHandler(event => mockApi(event, getRequestURL(event).pathname.slice(1))))
  const handle = toWebHandler(app)
  const request = (path: string, init?: RequestInit) => handle(new Request('http://localhost/' + path, init))
  const login = async (email: string) => {
    const response = await request('auth/login', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password: 'AgianDemo2026!' }),
    })
    const { accessToken } = await response.json()
    return { 'content-type': 'application/json', authorization: 'Bearer ' + accessToken }
  }
  const tourist = await login('tourist@agianbutuan.test')
  const first = await login('coordinator@agianbutuan.test')
  const second = await login('leah@example.test')
  const admin = await login('admin@agianbutuan.test')
  const setAvailable = (headers: Record<string, string>, available: boolean) => request('coordinator/profile', {
    method: 'PATCH', headers, body: JSON.stringify({ available, payoutReady: true, providerAffiliations: [] }),
  })
  await setAvailable(first, true)
  await setAvailable(second, false)
  try {
    const bookings = await (await request('bookings', { headers: tourist })).json()
    const booking = bookings.find((entry: { serviceName: string }) => entry.serviceName === 'Balangay heritage tour')
    const report = await (await request('disruptions', { method: 'POST', headers: tourist, body: JSON.stringify({
      type: 'FLAT_TIRE', occurredAt: new Date(Date.now() - 3 * 86400000).toISOString(),
      location: 'Butuan', impact: 'Delayed travel',
    }) })).json()
    const response = await request('cases', { method: 'POST', headers: tourist, body: JSON.stringify({
      reportId: report.id, items: [{ bookingId: booking.id, action: 'RESCHEDULE' }],
    }) })
    expect(response.ok).toBe(true)
    const saved = await response.json()
    expect(saved).toMatchObject({ status: 'SUBMITTED', coordinatorId: null })
    await setAvailable(first, false)
    expect((await request(`cases/${saved.id}/assign`, { method: 'PATCH', headers: tourist, body: '{}' })).status).toBe(409)
    await setAvailable(first, true)
    const retry = await request(`cases/${saved.id}/assign`, { method: 'PATCH', headers: tourist, body: '{}' })
    expect(await retry.json()).toMatchObject({ status: 'ASSIGNED', coordinator: { name: 'Jules Reyes' } })
    const reviewAs = (headers: Record<string, string>) => request(`cases/${saved.id}/review`, { method: 'PATCH', headers,
      body: JSON.stringify({ decision: 'ELIGIBLE', reason: 'Reviewed' }) })
    expect((await reviewAs(first)).status).toBe(409)
    const review = await reviewAs(admin)
    expect(await review.json()).toMatchObject({ status: 'AWAITING_PAYMENT', quoteCents: 5000 })
  } finally {
    await setAvailable(first, true)
    await setAvailable(second, true)
  }
})

test('an approved mock provider cannot resubmit a completed application', async () => {
  const app = createApp()
  app.use(eventHandler(event => mockApi(event, getRequestURL(event).pathname.slice(1))))
  const handle = toWebHandler(app)
  const request = (path: string, init?: RequestInit) => handle(new Request('http://localhost/' + path, init))
  const before = await (await request('providers')).json()
  expect(before.some((provider: { name: string }) => provider.name === 'Sample Balangay Suites')).toBe(true)

  const login = await request('auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'provider@agianbutuan.test', password: 'AgianDemo2026!' }),
  })

  expect(login.ok).toBe(true)
  const { accessToken } = await login.json()
  const update = await request('applications/me', {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + accessToken },
    body: JSON.stringify({ background: 'Updated application', attachmentRefs: [] }),
  })
  expect(update.status).toBe(409)
  const after = await (await request('providers')).json()
  expect(after.some((provider: { name: string }) => provider.name === 'Sample Balangay Suites')).toBe(true)
})

test('mock profile picture upload is available after reloading the account', async () => {
  const app = createApp()
  app.use(eventHandler(event => mockApi(event, getRequestURL(event).pathname.slice(1))))
  const handle = toWebHandler(app)
  const request = (path: string, init?: RequestInit) => handle(new Request('http://localhost/' + path, init))
  const login = await request('auth/login', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'tourist@agianbutuan.test', password: 'AgianDemo2026!' }),
  })
  const { accessToken } = await login.json()
  const headers = { 'content-type': 'application/json', authorization: 'Bearer ' + accessToken }
  const image = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC'
  expect((await request('users/me/profile-picture', { headers })).status).toBe(404)
  const upload = await request('users/me/profile-picture', {
    method: 'PUT', headers, body: JSON.stringify({ mimeType: 'image/png', base64: image }),
  })
  expect(upload.ok).toBe(true)
  const loaded = await request('users/me/profile-picture', { headers })
  expect(loaded.headers.get('content-type')).toContain('image/png')
  expect(Buffer.from(await loaded.arrayBuffer()).toString('base64')).toBe(image)
})

test('mock branch edits are validated, scoped to the owner, and reflected in the directory', async () => {
  const app = createApp()
  app.use(eventHandler(event => mockApi(event, getRequestURL(event).pathname.slice(1))))
  const handle = toWebHandler(app)
  const request = (path: string, init?: RequestInit) => handle(new Request('http://localhost/' + path, init))
  const login = async (email: string) => {
    const response = await request('auth/login', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password: 'AgianDemo2026!' }),
    })

    const { accessToken } = await response.json()
    return { 'content-type': 'application/json', authorization: 'Bearer ' + accessToken }
  }
  const providerHeaders = await login('branch1@example.test')
  const touristHeaders = await login('tourist@agianbutuan.test')
  const branch = { name: ' New branch ', address: ' New location ', barangay: ' Bancasi ', contact: ' 09123456789 ', supportHours: '9 AM', policy: 'Changes allowed', bio: ' Local provider ' }
  const update = (headers: Record<string, string>, body: unknown) =>
    request('users/me/branch-details', { method: 'PATCH', headers, body: JSON.stringify(body) })
  expect((await update(touristHeaders, branch)).status).toBe(403)
  expect((await update(providerHeaders, { ...branch, name: '  ' })).status).toBe(400)
  expect((await update(providerHeaders, { ...branch, bio: 'x'.repeat(1001) })).status).toBe(400)
  const response = await update(providerHeaders, branch)
  expect(response.ok).toBe(true)
  const { branch: saved, bio } = await response.json()
  expect(bio).toBe('Local provider')
  expect(saved).toMatchObject({ name: 'New branch', address: 'New location', barangay: 'Bancasi', contact: '09123456789' })
  const directory = await (await request('providers')).json()
  expect(directory.find((provider: { id: string }) => provider.id === saved.id)).toMatchObject({
    name: 'New branch', address: 'New location', barangay: 'Bancasi', contact: '09123456789',
  })
})

test('provider cover photos are private, validated, and persist independently of profile pictures', async () => {
  const app = createApp()
  app.use(eventHandler(event => mockApi(event, getRequestURL(event).pathname.slice(1))))
  const handle = toWebHandler(app)
  const request = (path: string, init?: RequestInit) => handle(new Request('http://localhost/' + path, init))
  const login = async (email: string) => {
    const response = await request('auth/login', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password: 'AgianDemo2026!' }),
    })
    const { accessToken } = await response.json()
    return { 'content-type': 'application/json', authorization: 'Bearer ' + accessToken }
  }
  const provider = await login('branch1@example.test')
  const otherProvider = await login('branch2@example.test')
  const tourist = await login('tourist@agianbutuan.test')
  const image = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC'
  const upload = (headers: Record<string, string>, base64: string) => request('users/me/cover-photo', {
    method: 'PUT', headers, body: JSON.stringify({ mimeType: 'image/png', base64 }),
  })
  expect((await request('users/me/cover-photo', { headers: provider })).status).toBe(404)
  expect((await upload(tourist, image)).status).toBe(403)
  expect((await upload(provider, 'YWJj')).status).toBe(400)
  expect((await upload(provider, image)).ok).toBe(true)
  expect((await request('users/me/cover-photo', { headers: tourist })).status).toBe(403)
  expect((await request('users/me/cover-photo', { headers: otherProvider })).status).toBe(404)
  expect((await request('users/me/profile-picture', { headers: provider })).status).toBe(404)
  const loaded = await request('users/me/cover-photo', { headers: provider })
  expect(loaded.headers.get('cache-control')).toBe('private, no-store')
  expect(Buffer.from(await loaded.arrayBuffer()).toString('base64')).toBe(image)
})

test('admin reviews and member profiles enforce eligibility and show current details', async () => {
  const app = createApp()
  app.use(eventHandler(event => mockApi(event, getRequestURL(event).pathname.slice(1))))
  const handle = toWebHandler(app)
  const request = (path: string, init?: RequestInit) => handle(new Request('http://localhost/' + path, init))
  const login = async (email: string) => {
    const response = await request('auth/login', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password: 'AgianDemo2026!' }),
    })
    const { accessToken } = await response.json()
    return { 'content-type': 'application/json', authorization: 'Bearer ' + accessToken }
  }
  const admin = await login('admin@agianbutuan.test')
  const tourist = await login('tourist@agianbutuan.test')
  const provider = await login('branch1@example.test')
  const applicants = await (await request('admin/applications', { headers: admin })).json()
  const pending = applicants.find((row: { email: string }) => row.email === 'applicant@agianbutuan.test')
  const rejected = applicants.find((row: { email: string }) => row.email === 'noel@example.test')
  const members = await (await request('admin/users', { headers: admin })).json()
  const member = members.find((row: { email: string }) => row.email === 'branch1@example.test')
  expect(new Set(members.map((row: { role: string }) => row.role))).toEqual(new Set(['TOURIST', 'PROVIDER', 'COORDINATOR']))
  expect(members.some((row: { id: string }) => row.id === pending.id || row.id === rejected.id)).toBe(false)
  expect(Object.keys(member).sort()).toEqual(['email', 'id', 'name', 'role'])
  expect((await request('admin/users', { headers: tourist })).status).toBe(403)
  expect((await request(`admin/users/${member.id}`, { headers: tourist })).status).toBe(403)
  expect((await request(`admin/users/${member.id}/profile-picture`, { headers: tourist })).status).toBe(403)
  expect((await request(`admin/users/${pending.id}`, { headers: admin })).status).toBe(404)
  expect((await request(`admin/users/${pending.id}/profile-picture`, { headers: admin })).status).toBe(404)
  const changed = await request('users/me/branch-details', {
    method: 'PATCH', headers: provider, body: JSON.stringify({ name: 'Updated business', bio: 'Updated introduction', supportHours: '', policy: '' }),
  })
  expect(changed.ok).toBe(true)
  const fresh = await (await request(`admin/users/${member.id}`, { headers: admin })).json()
  expect(fresh.branch.name).toBe('Updated business')
  expect(fresh.bio).toBe('Updated introduction')
  const cover = await request(`admin/users/${member.id}/cover-photo`, { headers: admin })
  expect(cover.status).toBe(200)
  expect(cover.headers.get('cache-control')).toBe('private, no-store')
  const review = (id: string, body: unknown) => request(`admin/applications/${id}`, {
    method: 'PATCH', headers: admin, body: JSON.stringify(body),
  })
  expect((await review(rejected.id, { decision: 'REJECTED', reason: ' ' })).status).toBe(400)
  expect((await review(rejected.id, { decision: 'REJECTED', reason: 'Missing details' })).ok).toBe(true)
  expect((await request(`admin/users/${rejected.id}`, { headers: admin })).status).toBe(404)
  expect((await review(pending.id, { decision: 'APPROVED' })).ok).toBe(true)
  expect((await review(pending.id, { decision: 'APPROVED' })).status).toBe(409)
  expect((await (await request('admin/users', { headers: admin })).json()).some((row: { id: string }) => row.id === pending.id)).toBe(true)
  expect((await request(`admin/users/${member.id}`, { method: 'DELETE', headers: tourist })).status).toBe(403)
  expect((await request(`admin/users/${pending.id}`, { method: 'DELETE', headers: admin })).ok).toBe(true)
  expect((await request(`admin/users/${member.id}`, { method: 'DELETE', headers: admin })).ok).toBe(true)
  expect((await request('auth/me', { headers: provider })).status).toBe(401)
  expect((await request(`admin/users/${member.id}`, { headers: admin })).status).toBe(404)
  expect((await request(`admin/users/${member.id}`, { method: 'DELETE', headers: admin })).status).toBe(404)
  expect((await (await request('providers')).json()).some((branch: { name: string }) => branch.name === 'Updated business')).toBe(false)
  const loginAgain = await request('auth/login', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'branch1@example.test', password: 'AgianDemo2026!' }),
  })
  expect(loginAgain.status).toBe(401)
})
