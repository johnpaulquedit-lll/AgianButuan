import { randomUUID } from 'node:crypto'
import { createError, getHeader, getMethod, getQuery, readBody, sendNoContent, setResponseHeader, type H3Event } from 'h3'
import { sampleProviders } from '../../data/sample-providers'

type Role = 'TOURIST' | 'PROVIDER' | 'COORDINATOR' | 'ADMIN'
type MemberRole = Exclude<Role, 'ADMIN'>
type Row = Record<string, any>

const now = () => new Date().toISOString()
const future = () => new Date(Date.now() + 48 * 3_600_000).toISOString()
const add = (rows: Row[], fields: Row) => {
  const row: Row = { ...fields, id: randomUUID(), createdAt: now() }
  rows.unshift(row)
  return row
}
function find(rows: Row[], id?: string) {
  const row = rows.find(item => item.id === id)
  if (!row) throw createError({ statusCode: 404, message: 'Mock record not found.' })
  return row
}
function mockAttachment(input: Row) {
  if (!input || typeof input.name !== 'string' || !/^[a-zA-Z0-9._ -]{1,100}$/.test(input.name.trim()) ||
      typeof input.base64 !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(input.base64) ||
      input.base64.length > 4 * Math.ceil(1024 * 1024 / 3)) {
    throw createError({ statusCode: 400, message: 'Choose a supported file up to 1 MiB.' })
  }
  const content = Buffer.from(input.base64, 'base64')
  const matches = input.mimeType === 'image/jpeg' ? content.subarray(0, 3).toString('hex') === 'ffd8ff'
    : input.mimeType === 'image/png' ? content.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'
      : input.mimeType === 'image/webp' ? content.toString('ascii', 0, 4) === 'RIFF' && content.toString('ascii', 8, 12) === 'WEBP'
        : input.mimeType === 'application/pdf' && content.toString('ascii', 0, 5) === '%PDF-'
  if (!matches || content.length > 1024 * 1024) throw createError({ statusCode: 400, message: 'File does not match its type or exceeds 1 MiB.' })
  return { fileName: input.name.trim(), name: input.name.trim(), mimeType: input.mimeType, sizeBytes: content.length, base64: input.base64 }
}

const accounts: Row[] = []
function createAccount(role: Role, email: string, name: string, fields: Row = {}) {
  return add(accounts, { role, email, name, approval: 'APPROVED', verifiedAt: now(), password: 'AgianDemo2026!', ...fields })
}
const tourist = createAccount('TOURIST', 'tourist@agianbutuan.test', 'Mia Santos')
const coordinator = createAccount('COORDINATOR', 'coordinator@agianbutuan.test', 'Jules Reyes')
const coordinatorLeah = createAccount('COORDINATOR', 'leah@example.test', 'Leah Cruz')
const coordinatorNoel = createAccount('COORDINATOR', 'noel@example.test', 'Noel Garcia', { approval: 'PENDING' })
createAccount('ADMIN', 'admin@agianbutuan.test', 'Demo Administrator')

const providers: Row[] = []
const providerNames = ['Paolo Lim', 'Ana Flores', 'Marco Dela Cruz', 'Liza Tan']
const providerEmails = ['provider@agianbutuan.test', 'branch1@example.test', 'branch2@example.test', 'branch3@example.test']
const providerAccounts: Row[] = []
for (const [index, seed] of sampleProviders.entries()) {
  const account = createAccount('PROVIDER', providerEmails[index]!, providerNames[index]!, { branch: null })
  const branch = add(providers, { ...seed, representativeId: account.id, services: [] })
  account.branch = branch
  add(branch.services, { name: seed.service, description: seed.description, category: seed.category, priceCents: seed.priceCents, priceUnit: index === 0 ? 'night' : 'service' })
  providerAccounts.push(account)
}
// Keep the familiar reference-project demo addresses available for the same role accounts.
createAccount('COORDINATOR', 'jules@example.test', 'Jules Reyes')
createAccount('PROVIDER', 'branch0@example.test', 'Paolo Lim', { branch: providerAccounts[0]!.branch })
createAccount('PROVIDER', 'branch1-alt@example.test', 'Ana Flores', { branch: providerAccounts[1]!.branch })
createAccount('PROVIDER', 'branch2-alt@example.test', 'Marco Dela Cruz', { branch: providerAccounts[2]!.branch })
createAccount('PROVIDER', 'branch3-alt@example.test', 'Liza Tan', { branch: providerAccounts[3]!.branch })
createAccount('PROVIDER', 'applicant@agianbutuan.test', 'Dani Cruz', {
  approval: 'PENDING', applicationNote: 'Local transport services.',
})

const bookings: Row[] = []
const reservation = add(bookings, {
  touristId: tourist.id, providerId: providers[1]!.id, status: 'VERIFIED', holder: tourist.name,
  serviceName: 'Riverside table reservation', reference: 'RC-2184', startsAt: future(),
  policy: providers[1]!.policy, actions: ['LATE_ARRIVAL', 'RESCHEDULE'], channel: 'Direct message',
  proof: 'riverside-confirmation.pdf',
})
add(bookings, {
  touristId: tourist.id, providerId: providers[2]!.id, status: 'VERIFIED', holder: tourist.name,
  serviceName: 'Balangay heritage tour', reference: 'BT-3401', startsAt: future(),
  policy: providers[2]!.policy, actions: ['RESCHEDULE', 'CANCEL'], channel: 'Direct website',
  proof: 'butuan-tour-receipt.pdf',
})
add(bookings, {
  touristId: tourist.id, providerId: providers[0]!.id, status: 'PENDING', holder: tourist.name,
  serviceName: 'Deluxe overnight stay', reference: 'BS-1052', startsAt: future(),
  policy: providers[0]!.policy, proof: 'balangay-booking.pdf',
})
const reports: Row[] = []
const report = add(reports, {
  touristId: tourist.id, type: 'PUBLIC_TRANSPORT_BREAKDOWN', location: 'Agusan–Butuan Highway, near Ampayon',
  impact: 'Our bus broke down on the way to Butuan. I may miss my café booking and the start of my heritage tour.', occurredAt: now(), evidence: 'bus-breakdown-demo.jpg',
})
const cases: Row[] = []
const items: Row[] = []
const offers: Row[] = []
function createCase(owner: Row, disruption: Row, selections: Row[]) {
  const record = add(cases, {
    touristId: owner.id, touristName: owner.name, coordinatorId: null, coordinator: null,
    report: disruption, status: 'SUBMITTED', items: [], payment: null, linkedDisputeCaseId: [],
    linkedCaseIncidentUpdateCaseId: [], linkedCoordinationFeeRefundCaseId: [],
  })
  record.items = selections.map(item => add(items, {
    ...item, caseId: record.id, booking: find(bookings, item.bookingId), status: 'PENDING', offers: [],
  }))
  return record
}

const coordinatorProfiles = new Map<string, Row>([coordinator, coordinatorLeah, coordinatorNoel].map(account => [account.id, {
  id: randomUUID(), userId: account.id, available: true, payoutReady: true, affiliations: '',
}]))
createCase(tourist, report, [{ bookingId: reservation.id, action: 'LATE_ARRIVAL', instructions: 'Request later check-in.' }])

function assignCoordinator(record: Row, requestedId?: string) {
  const active = ['ASSIGNED', 'NEEDS_INFORMATION', 'AWAITING_PAYMENT', 'IN_PROGRESS']
  const load = (id: string) => cases.filter(entry => entry.coordinatorId === id && active.includes(entry.status)).length
  const candidates = [...coordinatorProfiles.values()].filter(profile => {
    const account = accounts.find(entry => entry.id === profile.userId)
    return (!requestedId || profile.userId === requestedId) && profile.userId !== record.coordinatorId &&
      profile.available && profile.payoutReady && account?.approval === 'APPROVED' && account.verifiedAt && !account.deactivatedAt &&
      load(profile.userId) < 3 && !record.items.some((item: Row) =>
        profile.affiliations?.split(',').map((value: string) => value.trim()).includes(item.booking.providerId))
  }).sort((a, b) => load(a.userId) - load(b.userId))
  const profile = candidates[0]
  if (!profile) return false
  const assigned = find(accounts, profile.userId)
  Object.assign(record, { status: record.status === 'IN_PROGRESS' ? 'IN_PROGRESS' : 'ASSIGNED',
    coordinatorId: assigned.id, coordinatorName: assigned.name, coordinator: { id: assigned.id, name: assigned.name }, authorizedAt: null })
  return true
}
const agreements = new Map<string, Row>(['TOURIST', 'PROVIDER', 'COORDINATOR'].map(role => [role, {
  role, version: 'mock-' + role.toLowerCase() + '-v1', terms: { 'Demo terms': 'Sample terms for the frontend design preview.' },
}]))
const agreementReceipts = new Map<string, Row[]>()
function recordAgreement(account: Row, agreement: Row) {
  const receipts = agreementReceipts.get(account.id) ?? []
  const receipt = receipts.find(row => row.linkAgreementId.version === agreement.version) ??
    add(receipts, { acceptedAt: now(), linkAgreementId: agreement })
  agreementReceipts.set(account.id, receipts)
  Object.assign(account, { agreementVersion: agreement.version, agreementAcceptedAt: receipt.acceptedAt })
  return receipt
}
for (const account of accounts) {
  const agreement = agreements.get(account.role)
  if (agreement) recordAgreement(account, agreement)
}
const sessions = new Map<string, Row>()
const messages = new Map<string, Row[]>()
const disputes: Row[] = []
const bookingFiles = new Map<string, Row[]>()
const disruptionFiles = new Map<string, Row[]>()
const demoCode = 'a'.repeat(64)
const profilePictures = new Map<string, { mimeType: string; content: Buffer }>()
const coverPhotos = new Map<string, { mimeType: string; content: Buffer }>()

function publicAccount(account: Row) {
  const { password: _password, demoResendProof: _demoResendProof, verificationIssuedAt: _verificationIssuedAt, ...safe } = account
  return safe
}

export async function mockApi(event: H3Event, path: string) {
  const method = getMethod(event)
  const body = ['POST', 'PATCH', 'PUT'].includes(method) ? (await readBody(event)) ?? {} : {}
  const [resource, id, action] = path.split('/')
  const key = method + ' ' + path
  const token = getHeader(event, 'authorization')?.replace(/^Bearer /i, '') ?? ''
  const actor = sessions.get(token)

  if (key === 'GET health') return { status: 'ok', demoMode: true, paymentMode: 'simulated', mock: true }
  if (key === 'GET providers') return providers.filter(branch => {
    const representative = accounts.find(account => account.id === branch.representativeId)
    return representative?.approval === 'APPROVED' && representative.verifiedAt && !representative.deactivatedAt
  }).map(({ representativeId: _representativeId, ...branch }) => ({
    ...branch, services: branch.services.filter((service: Row) => !service.archived),
  }))
  if (key === 'GET assessment') return [
    'What should you do before contacting a provider?', 'Who confirms a reservation change?',
    'When should you accept a case?', 'How should evidence be handled?',
    'Who approves an offer?', 'What should you do when a provider is unavailable?',
    'When is the coordination fee shown?', 'How should disputes be handled?',
    'What should you do after an incident update?', 'When should a case be marked complete?',
  ].map(question => ({ question, choices: ['Check the case details', 'Ask a team member', 'Review the workflow'] }))
  if (key === 'GET agreements/current') {
    const role = String(getQuery(event).role ?? 'TOURIST')
    const agreement = agreements.get(role)
    if (!agreement) throw createError({ statusCode: 400, message: 'Choose a valid agreement role.' })
    return agreement
  }
  if (key === 'POST auth/register') {
    const email = String(body.email).trim().toLowerCase()
    const agreement = agreements.get(body.role as MemberRole)
    if (!agreement || body.acceptedAgreementVersion !== agreement.version) {
      throw createError({ statusCode: 409, message: 'Review and accept the current agreement.' })
    }
    if (accounts.some(account => account.email === email)) throw createError({ statusCode: 409, message: 'This demo email is already registered.' })
    const account = createAccount(body.role, email, body.name, {
      password: body.password, verifiedAt: null, approval: 'PENDING', agreementVersion: agreement.version,
      applicationNote: body.applicationNote, attachmentRefs: body.attachmentRefs ?? [],
      demoResendProof: randomUUID(), verificationIssuedAt: Date.now(),
      branch: body.branch && { supportHours: '', policy: '', ...body.branch, id: randomUUID(), services: [] },
    })
    recordAgreement(account, agreement)
    if (account.branch) account.branch.representativeId = account.id
    return { user: publicAccount(account), delivered: false, demoVerificationToken: demoCode, demoResendProof: account.demoResendProof }
  }
  if (key === 'POST auth/resend') {
    if (typeof body.email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim())) {
      throw createError({ statusCode: 400, message: 'Enter a valid email address.' })
    }
    const account = accounts.find(entry => entry.email === body.email.trim().toLowerCase())
    if (typeof body.password === 'string') {
      if (!account || account.verifiedAt || account.password !== body.password) {
        throw createError({ statusCode: 401, message: 'Invalid credentials or account already verified.' })
      }
      return { delivered: false, demoVerificationToken: demoCode }
    }
    if (account && !account.verifiedAt && body.demoResendProof &&
        account.demoResendProof === body.demoResendProof && Date.now() - account.verificationIssuedAt >= 60000) {
      account.verificationIssuedAt = Date.now()
      return { demoMode: true, demoVerificationToken: demoCode }
    }
    return { demoMode: true }
  }
  if (['POST auth/login', 'POST auth/verify'].includes(key)) {
    const account = accounts.find(entry => entry.email === String(body.email).trim().toLowerCase())
    const valid = account && (id === 'verify' ? body.token === demoCode : body.password === account.password)
    if (!valid || account.deactivatedAt) throw createError({ statusCode: 401, message: 'Check your mock account credentials or verification code.' })
    if (id === 'verify') {
      account.verifiedAt = now()
      if (account.role === 'TOURIST') account.approval = 'APPROVED'
      return publicAccount(account)
    }
    if (!account.verifiedAt) throw createError({ statusCode: 401, message: 'Confirm your email first.' })
    const accessToken = randomUUID()
    sessions.set(accessToken, account)
    return { accessToken }
  }
  if (!actor || actor.deactivatedAt) throw createError({ statusCode: 401, message: 'Sign in to a mock account first.' })

  if (key === 'GET auth/me') return publicAccount(actor)
  if (key === 'GET users/me/profile') return publicAccount(actor)
  if (key === 'PATCH users/me' || key === 'PATCH users/me/profile') {
    const allowed = key === 'PATCH users/me' ? ['name'] : ['name', 'email', 'phone', 'location', 'bio', 'avatar']
    if (key === 'PATCH users/me' && (Object.keys(body).length !== 1 || typeof body.name !== 'string' || !body.name.trim() || body.name.trim().length > 200)) {
      throw createError({ statusCode: 400, message: 'Enter a valid name.' })
    }
    for (const field of allowed) if (field in body) actor[field] = body[field]
    if (actor.role === 'TOURIST') for (const record of cases) if (record.touristId === actor.id) record.touristName = actor.name
    if (actor.role === 'COORDINATOR') for (const record of cases) if (record.coordinatorId === actor.id) record.coordinatorName = actor.name
    return publicAccount(actor)
  }
  if (key === 'GET notifications') return []
  if (key === 'GET notifications/unread-count') return { unreadCount: 0 }
  if (key === 'PATCH users/me/branch-details') {
    if (actor.role !== 'PROVIDER' || !actor.verifiedAt) throw createError({ statusCode: 403, message: 'A verified provider account is required.' })
    if (!actor.branch || actor.branch.representativeId !== actor.id) throw createError({ statusCode: 404, message: 'Branch not found.' })
    const branchFields = ['name', 'address', 'barangay', 'contact']
    if (Object.keys(body).some(field => ![...branchFields, 'supportHours', 'policy', 'bio'].includes(field)) ||
        branchFields.some(field => field in body &&
          (typeof body[field] !== 'string' || !body[field].trim() || body[field].trim().length > 200)) ||
        typeof body.supportHours !== 'string' || body.supportHours.trim().length > 200 ||
        typeof body.policy !== 'string' || body.policy.trim().length > 3000 ||
        ('bio' in body && (typeof body.bio !== 'string' || body.bio.trim().length > 1000))) {
      throw createError({ statusCode: 400, message: 'Enter valid branch details, support hours and booking policy.' })
    }
    for (const field of branchFields) if (field in body) actor.branch[field] = body[field].trim()
    Object.assign(actor.branch, { supportHours: body.supportHours.trim(), policy: body.policy.trim() })
    if ('bio' in body) actor.bio = body.bio.trim()
    return publicAccount(actor)
  }
  if (key === 'POST auth/change-password') {
    if (body.currentPassword !== actor.password) throw createError({ statusCode: 400, message: 'Current password is incorrect.' })
    if (typeof body.newPassword !== 'string' || body.newPassword.length < 12) throw createError({ statusCode: 400, message: 'New password must be at least 12 characters.' })
    actor.password = body.newPassword
    return { changed: true }
  }
  if (key === 'DELETE users/me/profile-picture') {
    profilePictures.delete(actor.id)
    return sendNoContent(event)
  }
  const isCoverPhoto = path === 'users/me/cover-photo'
  if ((isCoverPhoto || path === 'users/me/profile-picture') && ['GET', 'PUT'].includes(method)) {
    if (isCoverPhoto && (actor.role !== 'PROVIDER' || !actor.verifiedAt)) {
      throw createError({ statusCode: 403, message: 'A verified provider account is required.' })
    }
    const pictures = isCoverPhoto ? coverPhotos : profilePictures
    if (method === 'GET') {
      const picture = pictures.get(actor.id)
      if (!picture) throw createError({ statusCode: 404, message: 'Picture not found.' })
      setResponseHeader(event, 'Content-Type', picture.mimeType)
      setResponseHeader(event, 'Cache-Control', 'private, no-store')
      return picture.content
    }
    if (typeof body.base64 !== 'string' || body.base64.length > 4 * Math.ceil(1024 * 1024 / 3) ||
        typeof body.mimeType !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(body.base64)) {
      throw createError({ statusCode: 400, message: 'Choose a supported profile picture.' })
    }
    const content = Buffer.from(body.base64, 'base64')
    const matchesType = body.mimeType === 'image/jpeg' ? content.subarray(0, 3).toString('hex') === 'ffd8ff'
      : body.mimeType === 'image/png' ? content.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'
        : body.mimeType === 'image/webp' && content.toString('ascii', 0, 4) === 'RIFF' && content.toString('ascii', 8, 12) === 'WEBP'
    if (!matchesType || content.length > 1024 * 1024) {
      throw createError({ statusCode: 400, message: 'Picture exceeds 1 MiB or does not match its image type.' })
    }
    pictures.set(actor.id, { mimeType: body.mimeType, content })
    return { mimeType: body.mimeType }
  }
  if (key === 'GET bookings') return bookings.filter(row => actor.role === 'PROVIDER' ? row.providerId === actor.branch?.id : row.touristId === actor.id).map(row => {
    if (actor.role !== 'PROVIDER') {
      const { name, address, contact, supportHours } = find(providers, row.providerId)
      return { ...row, provider: { name, address, contact, supportHours } }
    }
    const tourist = find(accounts, row.touristId)
    return { ...row, tourist: { name: tourist.name, email: tourist.email, phone: tourist.phone ?? null } }
  })
  if (key === 'GET disruptions') return reports.filter(row => row.touristId === actor.id)
  if (key === 'GET cases') return cases.filter(row =>
    actor.role === 'ADMIN' || row.touristId === actor.id || row.coordinatorId === actor.id).map(row => ({
      ...row,
      touristAvatar: accounts.find(account => account.id === row.touristId)?.avatar ?? '',
      coordinatorAvatar: accounts.find(account => account.id === row.coordinatorId)?.avatar ?? '',
      touristName: accounts.find(account => account.id === row.touristId)?.name ?? row.touristName,
      coordinatorName: accounts.find(account => account.id === row.coordinatorId)?.name ?? row.coordinatorName,
    }))
  if (key === 'GET provider/requests') return items.filter(row =>
    row.booking.providerId === actor.branch?.id && row.status !== 'PENDING')
  if (key === 'GET admin/applications') {
    if (actor.role !== 'ADMIN' || !actor.verifiedAt || actor.approval !== 'APPROVED') throw createError({ statusCode: 403, message: 'An active administrator account is required.' })
    return accounts.filter(row => ['PROVIDER', 'COORDINATOR'].includes(row.role) && row.verifiedAt && !row.deactivatedAt)
      .map(row => ({ ...publicAccount(row), linkedProfessionalApplicationUserId: { status: row.applicationStatus ?? row.approval, assessmentScore: row.assessmentScore ?? null } }))
  }
  if (resource === 'admin' && id === 'users' && method === 'GET') {
    if (actor.role !== 'ADMIN' || !actor.verifiedAt || actor.approval !== 'APPROVED') throw createError({ statusCode: 403, message: 'An active administrator account is required.' })
    if (!action && getQuery(event).limit !== undefined) {
      const offset = Number(getQuery(event).offset ?? 0)
      const limit = Number(getQuery(event).limit)
      if (!Number.isInteger(offset) || offset < 0 || !Number.isInteger(limit) || limit < 1 || limit > 100) throw createError({ statusCode: 400, message: 'Invalid account page.' })
      return accounts.slice(offset, offset + limit).map(({ id, name, email, role, deactivatedAt }) => ({
        id, name, email, role, deactivatedAt: deactivatedAt ?? null,
      }))
    }
    const members = accounts.filter(row => ['TOURIST', 'PROVIDER', 'COORDINATOR'].includes(row.role) && row.verifiedAt && row.approval === 'APPROVED' && !row.deactivatedAt)
    if (!action) return members.map(({ id, name, email, role }) => ({ id, name, email, role })).sort((a, b) => a.name.localeCompare(b.name))
    const member = members.find(row => row.id === action)
    if (!member) throw createError({ statusCode: 404, message: 'User not found.' })
    const photo = path.split('/')[3]
    if (photo) {
      if (!['profile-picture', 'cover-photo'].includes(photo) || (photo === 'cover-photo' && member.role !== 'PROVIDER')) throw createError({ statusCode: 404, message: 'Picture not found.' })
      const picture = (photo === 'cover-photo' ? coverPhotos : profilePictures).get(member.id)
      if (!picture) throw createError({ statusCode: 404, message: 'Picture not found.' })
      setResponseHeader(event, 'Content-Type', picture.mimeType)
      setResponseHeader(event, 'Cache-Control', 'private, no-store')
      return picture.content
    }
    const { id: userId, name, email, role, phone, location, bio, branch } = member
    const coordinator = coordinatorProfiles.get(member.id)
    return { id: userId, name, email, role, phone, location, bio, branch: branch ? {
      name: branch.name, address: branch.address, barangay: branch.barangay, contact: branch.contact,
      supportHours: branch.supportHours, policy: branch.policy,
    } : null, linkedCoordinatorProfileUserId: coordinator ? {
      available: coordinator.available, payoutReady: coordinator.payoutReady, affiliations: coordinator.affiliations,
    } : null }
  }
  if (resource === 'admin' && id === 'users' && action && path.split('/')[3] === 'status' && method === 'PATCH') {
    if (actor.role !== 'ADMIN' || !actor.verifiedAt || actor.approval !== 'APPROVED') throw createError({ statusCode: 403, message: 'An active administrator account is required.' })
    const member = find(accounts, action)
    if (member.role === 'ADMIN' || typeof body.active !== 'boolean') throw createError({ statusCode: 400, message: 'Choose a non-administrator account and valid status.' })
    member.deactivatedAt = body.active ? null : now()
    return { id: member.id, active: body.active }
  }
  if (resource === 'admin' && id === 'users' && method === 'DELETE' && action && !path.split('/')[3]) {
    if (actor.role !== 'ADMIN' || !actor.verifiedAt || actor.approval !== 'APPROVED') throw createError({ statusCode: 403, message: 'An active administrator account is required.' })
    const member = accounts.find(row => row.id === action && ['TOURIST', 'PROVIDER', 'COORDINATOR'].includes(row.role) && row.verifiedAt && row.approval === 'APPROVED' && !row.deactivatedAt)
    if (!member) throw createError({ statusCode: 404, message: 'User not found.' })
    member.deactivatedAt = now()
    member.deactivatedBy = actor.id
    return { deactivated: true }
  }
  if (key === 'GET admin/coordinators') return [...coordinatorProfiles.values()].filter(row => !find(accounts, row.userId).deactivatedAt).map(row => ({
    ...row, linkUserId: { name: find(accounts, row.userId).name, approval: find(accounts, row.userId).approval },
  }))
  if (key === 'GET applications/me') return {
    status: actor.applicationStatus ?? actor.approval, background: actor.applicationNote, attachmentRefs: actor.attachmentRefs ?? [],
  }
  if (key === 'DELETE applications/me') {
    if (!['PROVIDER', 'COORDINATOR'].includes(actor.role) || actor.approval !== 'PENDING' || actor.applicationStatus === 'WITHDRAWN') throw createError({ statusCode: 409, message: 'Only a pending application can be withdrawn.' })
    actor.applicationStatus = 'WITHDRAWN'
    return { status: 'WITHDRAWN' }
  }
  if (key === 'PATCH applications/me') {
    if (!['NEEDS_REVISION', 'REJECTED', 'WITHDRAWN'].includes(actor.applicationStatus ?? actor.approval)) {
      throw createError({ statusCode: 409, message: 'Application is not open for revision.' })
    }
    if (typeof body.background !== 'string' || !body.background.trim() ||
        !Array.isArray(body.attachmentRefs) || body.attachmentRefs.length > 5) {
      throw createError({ statusCode: 400, message: 'Enter revised application details.' })
    }
    Object.assign(actor, { applicationNote: body.background, attachmentRefs: body.attachmentRefs, approval: 'PENDING', applicationStatus: 'PENDING' })
    return { status: actor.approval, background: actor.applicationNote, attachmentRefs: actor.attachmentRefs }
  }
  if (key === 'GET agreements/me/current') return agreements.get(actor.role)
  if (key === 'GET agreements/history') return agreementReceipts.get(actor.id) ?? []
  if (key === 'POST agreements/accept') {
    const agreement = agreements.get(actor.role)
    if (!agreement || body.version !== agreement.version) throw createError({ statusCode: 409, message: 'Accept the current agreement version for your role.' })
    return recordAgreement(actor, agreement)
  }
  if (key === 'POST admin/agreements') {
    if (actor.role !== 'ADMIN') throw createError({ statusCode: 403, message: 'Administrator access required.' })
    agreements.set(body.role, body)
    return body
  }
  if (method === 'PATCH' && resource === 'admin' && id === 'applications' && action) {
    if (actor.role !== 'ADMIN' || !actor.verifiedAt || actor.approval !== 'APPROVED') throw createError({ statusCode: 403, message: 'An active administrator account is required.' })
    const target = find(accounts, action)
    if (!['PROVIDER', 'COORDINATOR'].includes(target.role) || !target.verifiedAt) throw createError({ statusCode: 404, message: 'Application not found.' })
    if (!['APPROVED', 'REJECTED', 'NEEDS_REVISION'].includes(body.decision) ||
        (body.reason !== undefined && (typeof body.reason !== 'string' || body.reason.trim().length > 3000)) ||
        (body.decision !== 'APPROVED' && !body.reason?.trim())) throw createError({ statusCode: 400, message: 'A valid decision and rejection reason are required.' })
    if (target.approval !== 'PENDING' || (target.applicationStatus ?? 'PENDING') !== 'PENDING') throw createError({ statusCode: 409, message: 'This application has already been reviewed.' })
    target.approval = body.decision === 'NEEDS_REVISION' ? 'PENDING' : body.decision
    target.applicationStatus = body.decision
    target.reviewNote = body.reason?.trim() || 'Approved'
    if (body.decision === 'APPROVED' && target.branch && !providers.some(row => row.id === target.branch.id)) providers.push(target.branch)
    return publicAccount(target)
  }
  if (path === 'coordinator/profile') {
    if (actor.role !== 'COORDINATOR') throw createError({ statusCode: 403, message: 'Coordinator access required.' })
    const profile = coordinatorProfiles.get(actor.id) ?? {
      id: randomUUID(), userId: actor.id, available: true, payoutReady: false, affiliations: '',
    }
    if (method === 'PATCH') {
      if (typeof body.available !== 'boolean' || typeof body.payoutReady !== 'boolean' ||
          (body.providerAffiliations && (!Array.isArray(body.providerAffiliations) || body.providerAffiliations.length > 25))) {
        throw createError({ statusCode: 400, message: 'Enter valid coordinator settings.' })
      }
      Object.assign(profile, { available: body.available, payoutReady: body.payoutReady, affiliations: (body.providerAffiliations ?? []).join(',') })
      coordinatorProfiles.set(actor.id, profile)
    }
    return profile
  }
  if (path === 'provider/branch' && ['GET', 'PATCH'].includes(method)) {
    if (actor.role !== 'PROVIDER' || !actor.branch) throw createError({ statusCode: 403, message: 'A provider branch is required.' })
    if (method === 'PATCH') {
      const fields = ['name', 'barangay', 'address', 'contact', 'supportHours', 'bookingUrl', 'policy', 'category']
      const changes = Object.entries(body)
      if (!changes.length || changes.some(([key, value]) => !fields.includes(key) ||
          (key === 'bookingUrl' ? value !== null && (typeof value !== 'string' || !/^https?:\/\//i.test(value))
            : typeof value !== 'string' || !value.trim()))) {
        throw createError({ statusCode: 400, message: 'Enter valid branch details.' })
      }
      Object.assign(actor.branch, body)
    }
    return actor.branch
  }

  if ((key === 'POST bookings') || (resource === 'bookings' && id && !action && method === 'PATCH')) {
    if (actor.role !== 'TOURIST' || actor.approval !== 'APPROVED') throw createError({ statusCode: 403, message: 'An active tourist account is required.' })
    const booking = id ? find(bookings, id) : undefined
    if (booking && booking.touristId !== actor.id) throw createError({ statusCode: 404, message: 'Booking not found.' })
    if (booking && booking.status !== 'PENDING') throw createError({ statusCode: 409, message: 'Only a pending booking can be edited.' })
    const branch = providers.find(row => row.id === (body.providerId ?? booking?.providerId))
    const representative = branch && accounts.find(row => row.id === branch.representativeId)
    const serviceId = body.serviceId === undefined && branch?.id === booking?.providerId ? booking?.serviceId : body.serviceId
    const service = branch?.services.find((row: Row) => row.id === serviceId && !row.archived)
    if (!branch || !representative || representative.approval !== 'APPROVED' || !representative.verifiedAt || representative.deactivatedAt ||
        (serviceId && !service)) throw createError({ statusCode: 404, message: 'Service not found.' })
    const serviceName = service?.name ?? (typeof body.serviceName === 'string' ? body.serviceName.trim() : booking?.serviceName)
    if (!serviceName) throw createError({ statusCode: 400, message: 'Enter a service name or select a listed service.' })
    if ((body.reference != null && typeof body.reference !== 'string') ||
        (body.proof != null && typeof body.proof !== 'string')) throw createError({ statusCode: 400, message: 'Enter valid reservation proof.' })
    const reference = body.reference === undefined ? booking?.reference ?? null : body.reference?.trim() || null
    const proof = body.proof === undefined ? booking?.proof ?? '' : body.proof?.trim() || ''
    const attachments = body.attachments ?? (body.receipt ? [body.receipt] : [])
    if (!Array.isArray(attachments) || attachments.length > 5) throw createError({ statusCode: 400, message: 'Provide up to five proof files.' })
    const files = attachments.map(mockAttachment)
    const list = booking ? bookingFiles.get(booking.id) ?? [] : []
    if (!reference && !proof && !files.length && !list.length) throw createError({ statusCode: 400, message: 'Provide a booking reference, written proof, or at least one proof file.' })
    if (list.length + files.length > 5) throw createError({ statusCode: 409, message: 'A maximum of five proof files is allowed.' })
    const holder = body.holder ?? booking?.holder
    const startsAt = body.startsAt ?? booking?.startsAt
    if (typeof holder !== 'string' || !holder.trim() || !startsAt || Number.isNaN(Date.parse(startsAt))) throw createError({ statusCode: 400, message: 'Enter valid reservation details.' })
    const values = { providerId: branch.id, serviceId: service?.id ?? null, serviceName, holder: holder.trim(), reference, proof, startsAt, channel: body.channel ?? booking?.channel ?? 'Direct' }
    const saved = booking ? Object.assign(booking, values) : add(bookings, { ...values, touristId: actor.id, status: 'PENDING' })
    for (const file of files) add(list, file)
    if (files.length) bookingFiles.set(saved.id, list)
    const { name, address, contact, supportHours } = branch
    return { ...saved, provider: { name, address, contact, supportHours } }
  }
  if (resource === 'disruptions' && id && ((!action && ['PATCH', 'DELETE'].includes(method)) ||
      (method === 'PATCH' && ['evidence', 'resolved'].includes(action ?? '')))) {
    const report = find(reports, id)
    if (actor.role !== 'TOURIST' || report.touristId !== actor.id) throw createError({ statusCode: 404, message: 'Report not found.' })
    const linkedCases = cases.filter(record => record.report?.id === id)
    if (action === 'resolved') {
      report.resolvedAt ??= now()
      return report
    }
    if (action === 'evidence') {
      if (typeof body.evidence !== 'string' || !body.evidence.trim() || body.evidence.length > 3000) {
        throw createError({ statusCode: 400, message: 'Enter written evidence.' })
      }
      if (linkedCases.some(record => ['AWAITING_PAYMENT', 'IN_PROGRESS', 'COMPLETED'].includes(record.status))) {
        throw createError({ statusCode: 409, message: 'Reviewed evidence is locked.' })
      }
      for (const record of linkedCases) if (record.status === 'NEEDS_INFORMATION') record.status = 'ASSIGNED'
      return Object.assign(report, { evidence: body.evidence.trim() })
    }
    if (linkedCases.length) throw createError({ statusCode: 409, message: 'Reports linked to a case must be retained. Add a case incident update for corrections.' })
    if (method === 'DELETE') {
      reports.splice(reports.indexOf(report), 1)
      disruptionFiles.delete(id)
      return { id, deleted: true }
    }
    const fields = Object.keys(body)
    if (!fields.length || fields.some(field => !['type', 'occurredAt', 'location', 'impact'].includes(field)) ||
        (body.occurredAt && (Number.isNaN(Date.parse(body.occurredAt)) || Date.parse(body.occurredAt) > Date.now()))) {
      throw createError({ statusCode: 400, message: 'Enter valid incident details.' })
    }
    return Object.assign(report, body)
  }
  if (key === 'POST disruptions') {
    if (actor.role !== 'TOURIST' || actor.approval !== 'APPROVED' || !actor.verifiedAt || actor.deactivatedAt) throw createError({ statusCode: 403, message: 'An active tourist account is required.' })
    if (!body.occurredAt || Number.isNaN(Date.parse(body.occurredAt)) || Date.parse(body.occurredAt) > Date.now()) throw createError({ statusCode: 400, message: 'Enter a valid incident time in the past.' })
    const image = body.image ? mockAttachment(body.image) : undefined
    if (image && !image.mimeType.startsWith('image/')) throw createError({ statusCode: 400, message: 'Choose an image for disruption evidence.' })
    const bookingIds = body.bookingIds ?? []
    if (!Array.isArray(bookingIds)) throw createError({ statusCode: 400, message: 'Select valid affected reservations.' })
    if (new Set(bookingIds).size !== bookingIds.length) throw createError({ statusCode: 400, message: 'Select distinct affected reservations.' })
    const selected = bookingIds.map((bookingId: string) => {
      const booking = bookings.find(row => row.id === bookingId && row.touristId === actor.id)
      if (!booking) throw createError({ statusCode: 409, message: 'Select only your own reservations.' })
      return booking
    })
    const affectedBookings = selected.map((booking: Row) => {
      const branch = find(providers, booking.providerId)
      return { booking: { id: booking.id, serviceName: booking.serviceName, holder: booking.holder, reference: booking.reference, status: booking.status,
        startsAt: booking.startsAt, provider: { name: branch.name, address: branch.address, contact: branch.contact, supportHours: branch.supportHours } } }
    })
    const { image: _image, bookingIds: _bookingIds, ...data } = body
    const report = add(reports, { ...data, affectedBookings, evidence: data.evidence || (image ? 'Private evidence attached.' : undefined), touristId: actor.id })
    if (image) { const list: Row[] = []; add(list, image); disruptionFiles.set(report.id, list) }
    return report
  }
  if (key === 'POST cases') {
    const disruption = find(reports, body.reportId)
    if (actor.role !== 'TOURIST' || disruption.touristId !== actor.id) throw createError({ statusCode: 404, message: 'Report not found.' })
    if (Object.keys(body).some(key => !['reportId', 'items'].includes(key))) throw createError({ statusCode: 400, message: 'Invalid case fields.' })
    if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 10 ||
      new Set(body.items.map((item: Row) => item.bookingId)).size !== body.items.length ||
      body.items.some((item: Row) => {
        const booking = bookings.find(entry => entry.id === item.bookingId)
        const branch = providers.find(entry => entry.id === booking?.providerId)
        const representative = accounts.find(entry => entry.id === branch?.representativeId)
        return !booking || booking.touristId !== actor.id || booking.status !== 'VERIFIED' ||
          booking.reservationOutcome === 'CANCELLED' || !booking.actions?.includes(item.action) ||
          representative?.approval !== 'APPROVED' || representative.deactivatedAt ||
          items.some(entry => entry.bookingId === item.bookingId &&
            !['CANCELLED', 'REJECTED', 'COMPLETED'].includes(cases.find(c => c.id === entry.caseId)?.status))
      })) {
      throw createError({ statusCode: 409, message: 'Select distinct verified bookings and provider-supported actions.' })
    }
    return createCase(actor, disruption, body.items)
  }
  if (resource === 'services' && actor.role === 'PROVIDER' && actor.branch) {
    if (!id && method === 'GET') return actor.branch.services
    if (!id && method === 'POST') return add(actor.branch.services, { archived: false, ...body })
    const listing = find(actor.branch.services, id)
    if (method === 'GET') return listing
    if (method === 'PATCH') return Object.assign(listing, body)
    if (method === 'DELETE') {
      listing.archived = true
      return { id, archived: true }
    }
  }

  if (resource === 'bookings' && id && action === 'tourist-picture' && method === 'GET' && !path.split('/')[3]) {
    const booking = find(bookings, id)
    if (actor.role !== 'PROVIDER' || booking.providerId !== actor.branch?.id) throw createError({ statusCode: 404, message: 'Picture not found.' })
    const picture = profilePictures.get(booking.touristId)
    if (!picture) throw createError({ statusCode: 404, message: 'Picture not found.' })
    setResponseHeader(event, 'Content-Type', picture.mimeType)
    setResponseHeader(event, 'Cache-Control', 'private, no-store')
    setResponseHeader(event, 'X-Content-Type-Options', 'nosniff')
    return picture.content
  }
  if (resource === 'bookings' && id && action === 'files') {
    const booking = find(bookings, id)
    const fileId = path.split('/')[3]
    const list = bookingFiles.get(id) ?? []
    if (!['TOURIST', 'PROVIDER'].includes(actor.role)) throw createError({ statusCode: 403, message: 'Only authorized participants can access this proof.' })
    if (actor.role === 'TOURIST' && booking.touristId !== actor.id) throw createError({ statusCode: 403, message: 'This booking is not yours.' })
    if (actor.role === 'PROVIDER' && booking.providerId !== actor.branch?.id) throw createError({ statusCode: 403, message: 'This booking belongs to another provider.' })
    if (method === 'GET' && !fileId) return list.map(({ base64: _base64, ...file }) => file)
    if (method === 'POST' && !fileId && actor.role === 'TOURIST') {
      if (booking.status !== 'PENDING') throw createError({ statusCode: 409, message: 'Proof can only be changed while the booking is pending.' })
      if (list.length >= 5) throw createError({ statusCode: 400, message: 'A maximum of five files is allowed.' })
      const file = add(list, mockAttachment(body))
      bookingFiles.set(id, list)
      const { base64: _base64, ...safe } = file
      return safe
    }
    if (fileId && method === 'GET') {
      const file = find(list, fileId)
      setResponseHeader(event, 'Content-Type', file.mimeType || 'application/octet-stream')
      setResponseHeader(event, 'Content-Disposition', `attachment; filename="${String(file.fileName).replace(/[^a-zA-Z0-9._-]/g, '_')}"`)
      return Buffer.from(file.base64, 'base64')
    }
    if (fileId && method === 'DELETE' && actor.role === 'TOURIST') {
      if (booking.status !== 'PENDING') throw createError({ statusCode: 409, message: 'Proof can only be changed while the booking is pending.' })
      const index = list.findIndex(file => file.id === fileId)
      if (index < 0) throw createError({ statusCode: 404, message: 'File not found.' })
      if (!booking.reference && !booking.proof && list.length <= 1) throw createError({ statusCode: 409, message: 'Add a booking reference or another receipt before removing the last proof file.' })
      list.splice(index, 1)
      return { id: fileId, deleted: true }
    }
  }
  if (resource === 'bookings' && id && !action && method === 'DELETE') {
    const booking = find(bookings, id)
    if (actor.role !== 'TOURIST' || booking.touristId !== actor.id) throw createError({ statusCode: 404, message: 'Booking not found.' })
    if (booking.status !== 'PENDING' || items.some(item => item.bookingId === id)) throw createError({ statusCode: 409, message: 'Only pending bookings without case history can be deleted.' })
    bookings.splice(bookings.indexOf(booking), 1)
    for (const report of reports) if (report.affectedBookings) report.affectedBookings = report.affectedBookings.filter((entry: Row) => entry.booking.id !== id)
    bookingFiles.delete(id)
    return { id, deleted: true }
  }
  if (resource === 'bookings' && id && method === 'PATCH' && ['review', 'policy'].includes(action ?? '')) {
    const booking = find(bookings, id)
    if (actor.role !== 'PROVIDER' || booking.providerId !== actor.branch?.id) throw createError({ statusCode: 404, message: 'Booking not found.' })
    if (action === 'policy' && (booking.status !== 'VERIFIED' || items.some(item => item.bookingId === id &&
        !['CANCELLED', 'REJECTED', 'COMPLETED'].includes(find(cases, item.caseId).status)))) {
      throw createError({ statusCode: 409, message: 'Only a verified booking outside an active case can have its policy updated.' })
    }
    return Object.assign(booking, body, { status: body.decision ?? booking.status })
  }
  if (resource === 'disruptions' && id && action === 'files') {
    const disruption = find(reports, id)
    const fileId = path.split('/')[3]
    const list = disruptionFiles.get(id) ?? []
    const isParticipant = actor.role === 'ADMIN' || (actor.role === 'TOURIST' && disruption.touristId === actor.id) ||
      (actor.role === 'COORDINATOR' && cases.some(record => record.report?.id === id && record.coordinatorId === actor.id))
    if (!isParticipant) throw createError({ statusCode: 403, message: 'Only authorized case participants can access this evidence.' })
    if (method === 'GET' && !fileId) return list.map(({ base64: _base64, ...file }) => file)
    if (method === 'POST' && !fileId && actor.role === 'TOURIST') {
      if (list.length >= 5) throw createError({ statusCode: 409, message: 'Five files per incident.' })
      const file = add(list, mockAttachment(body))
      disruptionFiles.set(id, list)
      disruption.evidence ||= 'Private evidence attached.'
      for (const record of cases) if (record.report?.id === id && record.status === 'NEEDS_INFORMATION') record.status = 'ASSIGNED'
      const { base64: _base64, ...safe } = file
      return safe
    }
    if (fileId && method === 'GET') {
      const file = find(list, fileId)
      setResponseHeader(event, 'Content-Type', file.mimeType || 'application/octet-stream')
      setResponseHeader(event, 'Content-Disposition', `attachment; filename="${String(file.name).replace(/[^a-zA-Z0-9._-]/g, '_')}"`)
      return Buffer.from(file.base64, 'base64')
    }
    if (fileId && method === 'DELETE' && actor.role === 'TOURIST') {
      const index = list.findIndex(file => file.id === fileId)
      if (index < 0) throw createError({ statusCode: 404, message: 'File not found.' })
      if (cases.some(record => record.report?.id === id)) throw createError({ statusCode: 409, message: 'Evidence is retained after a coordination case has been created.' })
      list.splice(index, 1)
      if (!list.length && disruption.evidence === 'Private evidence attached.') disruption.evidence = null
      return { id: fileId, deleted: true }
    }
  }

  if (resource === 'cases' && id) {
    const record = find(cases, id)
    if (method === 'GET' && (!action || action === 'history')) return record
    if (actor.role === 'TOURIST' && record.touristId === actor.id && record.status === 'SUBMITTED' && !record.coordinatorId) {
      if (!action && method === 'PATCH') {
        const disruption = find(reports, body.reportId)
        if (disruption.touristId !== actor.id) throw createError({ statusCode: 404, message: 'Report not found.' })
        record.report = disruption
        return record
      }
      if (action === 'items') {
        const itemId = path.split('/')[3]
        if (!itemId && method === 'POST') {
          const booking = find(bookings, body.bookingId)
          if (booking.touristId !== actor.id || booking.status !== 'VERIFIED' || !booking.actions?.includes(body.action) ||
              items.some(item => item.bookingId === booking.id && !['CANCELLED', 'REJECTED', 'COMPLETED'].includes(cases.find(entry => entry.id === item.caseId)?.status))) {
            throw createError({ statusCode: 409, message: 'Select an available verified booking and supported action.' })
          }
          const item = add(items, { ...body, caseId: id, booking, status: 'PENDING', offers: [] })
          record.items.push(item)
          return item
        }
        const item = record.items.find((entry: Row) => entry.id === itemId)
        if (!item) throw createError({ statusCode: 404, message: 'Case item not found.' })
        if (method === 'PATCH') {
          if (!item.booking.actions?.includes(body.action) || typeof body.instructions !== 'string') throw createError({ statusCode: 400, message: 'Choose a supported action and valid instructions.' })
          return Object.assign(item, { action: body.action, instructions: body.instructions })
        }
        if (method === 'DELETE') {
          if (record.items.length <= 1) throw createError({ statusCode: 409, message: 'The case must retain a reservation.' })
          record.items = record.items.filter((entry: Row) => entry.id !== itemId)
          items.splice(items.indexOf(item), 1)
          return { id: itemId, deleted: true }
        }
      }
    }
    if (action === 'assign' && method === 'PATCH') {
      if ((actor.role !== 'TOURIST' && actor.role !== 'ADMIN') || (actor.role === 'TOURIST' && record.touristId !== actor.id)) {
        throw createError({ statusCode: 404, message: 'Case not found.' })
      }
      if (actor.role === 'TOURIST' && body.coordinatorId) throw createError({ statusCode: 409, message: 'Specific assignments require an administrator.' })
      if (record.status !== 'SUBMITTED' && (actor.role !== 'ADMIN' ||
        !['ASSIGNED', 'NEEDS_INFORMATION', 'AWAITING_PAYMENT', 'IN_PROGRESS'].includes(record.status))) {
        throw createError({ statusCode: 409, message: 'This case cannot be assigned.' })
      }
      if (!assignCoordinator(record, body.coordinatorId)) throw createError({ statusCode: 409, message: 'No eligible coordinator is available.' })
      return record
    }
    if (action === 'review' && method === 'PATCH') {
      if (actor.role !== 'ADMIN' && (actor.role !== 'COORDINATOR' || record.coordinatorId !== actor.id)) {
        throw createError({ statusCode: 403, message: 'Case review is restricted to the assigned coordinator or an administrator.' })
      }
      if (!['ASSIGNED', 'NEEDS_INFORMATION'].includes(record.status)) throw createError({ statusCode: 409, message: 'This case is not awaiting review.' })
      if (body.decision === 'ELIGIBLE' && actor.role !== 'ADMIN' &&
          (!record.report.evidence || Date.parse(record.createdAt) - Date.parse(record.report.occurredAt) > 86_400_000)) {
        throw createError({ statusCode: 409, message: 'Missing evidence or delayed submission requires administrator review.' })
      }
      return Object.assign(record, {
        status: body.decision === 'ELIGIBLE' ? 'AWAITING_PAYMENT' : body.decision,
        quoteCents: body.decision === 'ELIGIBLE' ? 5000 + Math.max(0, record.items.length - 1) * 3000 : null,
        reviewNote: body.reason,
      })
    }
    if (action === 'authorize' && method === 'POST') return Object.assign(record, { authorizedAt: now() })
    if (action === 'demo-payment' && method === 'POST') {
      record.status = 'IN_PROGRESS'
      const amountCents = record.quoteCents ?? 5000
      const commissionCents = Math.round(amountCents * 0.1)
      return record.payment = { id: randomUUID(), amountCents, commissionCents, earningsCents: amountCents - commissionCents, status: 'PAID' }
    }
    if (action === 'payment' && method === 'GET') return { payment: record.payment, caseStatus: record.status, attempt: null }
    if (action === 'complete' && method === 'POST') {
      if (actor.role !== 'COORDINATOR' || record.coordinatorId !== actor.id) throw createError({ statusCode: 404, message: 'Case not found.' })
      if (record.status !== 'IN_PROGRESS' || !record.authorizedAt || !record.payment ||
          record.items.some((item: Row) => !['CONFIRMED', 'DECLINED', 'WITHDRAWN'].includes(item.status))) {
        throw createError({ statusCode: 409, message: 'Record a final outcome for every booking before completion.' })
      }
      record.linkedCaseSettlementCaseId = {
        coordinatorId: actor.id, commissionCents: record.payment.commissionCents,
        earningsCents: record.payment.earningsCents, refundedCents: 0,
      }
      const confirmed = record.items.filter((item: Row) => item.status === 'CONFIRMED').length
      return Object.assign(record, {
        status: 'COMPLETED', completedAt: now(),
        outcome: confirmed === record.items.length ? 'SUCCESSFUL' : confirmed ? 'PARTIALLY_SUCCESSFUL' : 'UNSUCCESSFUL',
      })
    }
    if (action === 'incident-updates' && method === 'POST') {
      if (actor.role !== 'TOURIST' || record.touristId !== actor.id) throw createError({ statusCode: 404, message: 'Case not found.' })
      if (['COMPLETED', 'CANCELLED', 'REJECTED'].includes(record.status)) throw createError({ statusCode: 409, message: 'This case is closed.' })
      if (typeof body.note !== 'string' || !body.note.trim()) throw createError({ statusCode: 400, message: 'Enter an incident update.' })
      return add(record.linkedCaseIncidentUpdateCaseId, { note: body.note, reference: body.reference })
    }
    if (action === 'withdraw' && method === 'POST') return Object.assign(record, { status: 'CANCELLED' })
    if (action === 'acknowledge' && method === 'POST') return Object.assign(record, { acknowledgedAt: now() })
    if (action === 'disputes' && method === 'POST') {
      if (actor.role !== 'TOURIST' || record.touristId !== actor.id) throw createError({ statusCode: 404, message: 'Case not found.' })
      if (record.status !== 'COMPLETED' || !record.payment || record.payment.paidOutAt ||
          record.linkedDisputeCaseId.some((entry: Row) => entry.status === 'OPEN')) {
        throw createError({ statusCode: 409, message: 'This case cannot enter payout review.' })
      }
      const dispute = add(disputes, { ...body, caseId: id, status: 'OPEN', activeKey: id })
      record.linkedDisputeCaseId.push(dispute)
      return dispute
    }
    if (action === 'payout-hold' && method === 'PATCH') {
      if (actor.role !== 'ADMIN') throw createError({ statusCode: 403, message: 'Administrator access required.' })
      if (!record.payment || record.payment.paidOutAt) throw createError({ statusCode: 409, message: 'A confirmed payment without a recorded payout is required.' })
      if (body.reason !== null && (typeof body.reason !== 'string' || !body.reason.trim())) {
        throw createError({ statusCode: 400, message: 'Provide a hold reason or clear the hold.' })
      }
      return Object.assign(record.payment, { holdReason: body.reason })
    }
    if (action === 'demo-payout' && method === 'POST') {
      if (actor.role !== 'ADMIN') throw createError({ statusCode: 403, message: 'Administrator access required.' })
      if (typeof body.reference !== 'string' || !body.reference.trim()) throw createError({ statusCode: 400, message: 'Enter a payout reference.' })
      if (record.payment?.payoutReference === body.reference) return record.payment
      const amountCents = record.linkedCaseSettlementCaseId?.earningsCents
      const reviewOpen = !record.acknowledgedAt && Date.now() - Date.parse(record.completedAt) < 172_800_000
      if (!record.payment || record.payment.paidOutAt || record.payment.holdReason || record.status !== 'COMPLETED' ||
          reviewOpen || !amountCents || record.linkedDisputeCaseId.some((entry: Row) => entry.status === 'OPEN')) {
        throw createError({ statusCode: 409, message: 'This case is not eligible for payout.' })
      }
      record.linkedPayoutRecordCaseId = { reference: body.reference, amountCents }
      return Object.assign(record.payment, { payoutReference: body.reference, paidOutAt: now() })
    }
  }
  if (resource === 'disputes' && action === 'resolve' && method === 'PATCH') {
    if (actor.role !== 'ADMIN') throw createError({ statusCode: 403, message: 'Administrator access required.' })
    const dispute = find(disputes, id)
    const record = find(cases, dispute.caseId)
    if (dispute.status !== 'OPEN' || !record.payment || record.payment.paidOutAt) {
      throw createError({ statusCode: 409, message: 'The dispute cannot be resolved.' })
    }
    const { refundCents = 0, refundReference } = body
    if (refundCents) {
      const settlement = record.linkedCaseSettlementCaseId
      const refundedCents = settlement.refundedCents + refundCents
      if (!Number.isInteger(refundCents) || refundCents < 0 || typeof refundReference !== 'string' ||
          !refundReference.trim() || refundedCents > record.payment.amountCents) {
        throw createError({ statusCode: 409, message: 'Provide an external refund reference and a refund within the remaining fee.' })
      }
      const remaining = record.payment.amountCents - refundedCents
      const commissionCents = Math.round(remaining * 0.1)
      Object.assign(settlement, { refundedCents, commissionCents, earningsCents: remaining - commissionCents })
      add(record.linkedCoordinationFeeRefundCaseId, { amountCents: refundCents, reference: refundReference })
    }
    return Object.assign(dispute, { resolution: body.resolution, status: 'RESOLVED', activeKey: null })
  }
  if (resource === 'disputes' && id && !action && ['PATCH', 'DELETE'].includes(method)) {
    const dispute = find(disputes, id)
    const record = find(cases, dispute.caseId)
    if (actor.role !== 'TOURIST' || record.touristId !== actor.id) throw createError({ statusCode: 404, message: 'Dispute not found.' })
    if (dispute.status !== 'OPEN') throw createError({ statusCode: 409, message: 'Only an open dispute can be changed.' })
    if (method === 'PATCH') {
      if (typeof body.reason !== 'string' || !body.reason.trim()) throw createError({ statusCode: 400, message: 'Enter a dispute reason.' })
      dispute.reason = body.reason.trim()
    } else Object.assign(dispute, { status: 'WITHDRAWN', activeKey: null })
    return dispute
  }
  if (resource === 'items' && id && action !== 'messages') {
    const item = find(items, id)
    if (action === 'send' && method === 'POST') return Object.assign(item, { status: 'SENT' })
    if (action === 'offers' && method === 'POST') {
      const offer = add(offers, { ...body, itemId: id, status: 'OPEN' })
      for (const old of item.offers) if (old.status === 'OPEN') old.status = 'DECLINED'
      item.offers.unshift(offer)
      item.status = 'OFFERED'
      return offer
    }
    if (action === 'close' && method === 'POST') {
      const record = find(cases, item.caseId)
      const withdrawing = body.outcome === 'WITHDRAWN' && actor.role === 'TOURIST' && record.touristId === actor.id
      const unreachable = body.outcome === 'UNREACHABLE' && actor.role === 'COORDINATOR' && record.coordinatorId === actor.id
      if (!withdrawing && !unreachable) throw createError({ statusCode: 403, message: 'This account cannot close the request.' })
      if (record.status !== 'IN_PROGRESS' || !record.authorizedAt || !record.payment ||
          !['PENDING', 'SENT', 'OFFERED'].includes(item.status) || (unreachable && item.status !== 'SENT')) {
        throw createError({ statusCode: 409, message: 'This request cannot be closed using that outcome.' })
      }
      for (const offer of item.offers) if (offer.status === 'OPEN') offer.status = 'DECLINED'
      return Object.assign(item, { status: withdrawing ? 'WITHDRAWN' : 'DECLINED', resultNote: body.reason })
    }
    if (action === 'decline' && method === 'PATCH') return Object.assign(item, { status: 'DECLINED', resultNote: body.reason })
  }
  if (resource === 'offers' && id && ['decision', 'confirm'].includes(action ?? '')) {
    const offer = find(offers, id)
    offer.status = action === 'confirm' ? 'CONFIRMED' : body.decision
    find(items, offer.itemId).status = action === 'decision' && body.decision === 'DECLINED' ? 'SENT' : offer.status
    return offer
  }
  if (action === 'messages' && id && ['cases', 'items'].includes(resource ?? '')) {
    if (method === 'GET' && path === `${resource}/${id}/messages/recipient`) {
      const roles = resource === 'cases' ? ['TOURIST', 'COORDINATOR'] : ['PROVIDER', 'COORDINATOR']
      if (!roles.includes(actor.role)) throw createError({ statusCode: 403, message: 'Access denied.' })

      let recipientId: string | undefined
      if (resource === 'cases') {
        const record = find(cases, id)
        if (actor.role === 'TOURIST' && record.touristId === actor.id) recipientId = record.coordinatorId
        if (actor.role === 'COORDINATOR' && record.coordinatorId === actor.id) recipientId = record.touristId
      } else {
        const item = find(items, id)
        const record = find(cases, item.caseId)
        const branch = find(providers, item.booking.providerId)
        if (!['PENDING', 'WITHDRAWN'].includes(item.status)) {
          if (actor.role === 'PROVIDER' && branch.representativeId === actor.id) recipientId = record.coordinatorId
          if (actor.role === 'COORDINATOR' && record.coordinatorId === actor.id) recipientId = branch.representativeId
        }
      }
      const recipient = find(accounts, recipientId)
      const picture = profilePictures.get(recipient.id)
      setResponseHeader(event, 'Cache-Control', 'private, no-store')
      return { name: recipient.name, photo: picture ? `data:${picture.mimeType};base64,${picture.content.toString('base64')}` : null }
    }
    const thread = messages.get(path) ?? []
    if (method === 'GET') return thread
    if (method === 'POST') {
      messages.set(path, thread)
      return add(thread, { ...body, authorId: actor.id })
    }
  }
  throw createError({ statusCode: 501, message: 'This action is not simulated in the frontend mock.' })
}
