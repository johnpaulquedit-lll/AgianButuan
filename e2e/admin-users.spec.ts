import { expect, test } from '@playwright/test'

test('administrator reviews applications and browses current member profiles', async ({ page }) => {
  const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC', 'base64')
  const applications = [
    { id: 'coordinator-1', name: 'Coordinator Applicant', email: 'coordinator@example.test', role: 'COORDINATOR', approval: 'PENDING', applicationNote: 'Local guiding experience', linkedProfessionalApplicationUserId: { status: 'PENDING', assessmentScore: 9 } },
    { id: 'provider-1', name: 'Provider Applicant', email: 'provider@example.test', role: 'PROVIDER', approval: 'PENDING', applicationNote: 'Transport experience', linkedProfessionalApplicationUserId: { status: 'PENDING', assessmentScore: null } },
  ]
  const members = [
    { id: 'tourist-1', name: 'Tourist Member', email: 'tourist@example.test', role: 'TOURIST' },
    { id: 'business-1', name: 'Provider Member', email: 'business@example.test', role: 'PROVIDER' },
  ]
  const reviews: unknown[] = []
  let deactivationRequests = 0
  let rejectDeactivation = true
  let latestBranch = 'Updated branch'
  await page.addInitScript(() => sessionStorage.setItem('agianbutuan-token', 'test-token'))
  await page.route('**/api/ag/**', async route => {
    const request = route.request()
    const path = new URL(request.url()).pathname.slice('/api/ag'.length)
    if (path === '/auth/me') return route.fulfill({ json: { id: 'admin', name: 'Admin', email: 'admin@example.test', role: 'ADMIN', approval: 'APPROVED' } })
    if (path === '/health') return route.fulfill({ json: { demoMode: true } })
    if (path === '/admin/applications') return route.fulfill({ json: applications })
    if (path.startsWith('/admin/applications/') && request.method() === 'PATCH') {
      const application = applications.find(row => path.endsWith(row.id))!
      const body = request.postDataJSON()
      reviews.push(body)
      application.approval = body.decision
      application.linkedProfessionalApplicationUserId.status = body.decision
      if (body.decision === 'APPROVED') members.push({ id: application.id, name: application.name, email: application.email, role: application.role })
      return route.fulfill({ json: application })
    }
    if (path === '/admin/users') return route.fulfill({ json: members })
    if (path === '/admin/users/business-1' && request.method() === 'DELETE') {
      deactivationRequests++
      if (rejectDeactivation) return route.fulfill({ status: 503, json: { message: 'Cannot deactivate right now' } })
      members.splice(members.findIndex(member => member.id === 'business-1'), 1)
      return route.fulfill({ json: { deactivated: true } })
    }
    if (path === '/admin/users/tourist-1') return route.fulfill({ json: {
      ...members[0], location: 'Updated location', bio: null, branch: null, linkedCoordinatorProfileUserId: null,
    } })
    if (path === '/admin/users/coordinator-1') return route.fulfill({ status: 503, json: { message: 'Profile temporarily unavailable' } })
    if (path === '/admin/users/business-1') return route.fulfill({ json: {
      ...members[1], bio: 'Current introduction', branch: { name: latestBranch, address: 'New address', barangay: 'Bancasi', contact: '09123456789', supportHours: '', policy: '' },
      linkedCoordinatorProfileUserId: null,
    } })
    if (path === '/admin/users/business-1/profile-picture' || path === '/admin/users/business-1/cover-photo') return route.fulfill({ contentType: 'image/png', body: image })
    if (path.startsWith('/admin/users/')) return route.fulfill({ status: 404, json: { message: 'Not found' } })
    return route.fulfill({ json: [] })
  })

  await page.goto('/workspace/overview')
  await page.getByRole('button', { name: /Coordinator Applicant/ }).click()
  let dialog = page.getByRole('dialog', { name: 'Coordinator Applicant' })
  await expect(dialog.getByText('9 correct answers')).toBeVisible()
  await expect(dialog.getByText('Local guiding experience')).toBeVisible()
  await expect(dialog.getByText('Available actions')).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Approve', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByText('Application approved. The user is now in the User List.', { exact: true })).toHaveCount(0)
  expect(reviews[0]).toEqual({ decision: 'APPROVED' })
  await page.getByRole('navigation', { name: 'Workspace' }).getByRole('link', { name: 'Applications' }).click()
  const categories = page.getByRole('group', { name: 'Application categories' })
  await expect(categories.getByRole('button', { name: 'Providers' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: /Provider Applicant/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /Coordinator Applicant/ })).toHaveCount(0)
  await categories.getByRole('button', { name: 'Coordinators' }).click()
  await expect(page.getByRole('heading', { name: 'Coordinator applications' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Coordinator Applicant/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /Provider Applicant/ })).toHaveCount(0)
  await categories.getByRole('button', { name: 'Providers' }).click()
  await page.getByRole('button', { name: /Provider Applicant/ }).click()
  dialog = page.getByRole('dialog', { name: 'Provider Applicant' })
  await dialog.getByRole('button', { name: 'Reject', exact: true }).click()
  await dialog.getByRole('button', { name: 'Confirm rejection' }).click()
  expect(reviews).toHaveLength(1)
  await dialog.getByLabel('Reason for rejection').fill('Missing business documents')
  await dialog.getByRole('button', { name: 'Confirm rejection' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByText('Application rejected.', { exact: true })).toHaveCount(0)
  expect(reviews[1]).toEqual({ decision: 'REJECTED', reason: 'Missing business documents' })
  await page.getByRole('navigation', { name: 'Workspace' }).getByRole('link', { name: 'User List' }).click()
  await expect(page.getByText('Browse verified tourists and approved providers and coordinators.')).toHaveCount(0)
  await expect(page.getByText('Tourist Member')).toBeVisible()
  await page.getByRole('button', { name: 'Coordinators', exact: true }).click()
  await expect(page.getByText('Coordinator Applicant')).toBeVisible()
  await page.getByRole('button', { name: 'View profile of Coordinator Applicant' }).click()
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('Profile temporarily unavailable')
  await page.getByRole('dialog').getByRole('button', { name: 'Close dialog' }).click()
  await page.getByRole('button', { name: 'Tourists', exact: true }).click()
  await page.getByRole('button', { name: 'View profile of Tourist Member' }).click()
  await expect(page.getByRole('dialog').getByText('Updated location')).toBeVisible()
  await expect(page.getByRole('dialog').getByRole('alert')).toHaveCount(0)
  await page.getByRole('dialog').getByRole('button', { name: 'Close dialog' }).click()
  await page.getByRole('button', { name: 'Providers', exact: true }).click()
  await page.getByRole('button', { name: 'View profile of Provider Member' }).click()
  dialog = page.getByRole('dialog', { name: 'Provider Member' })
  await expect(dialog.getByText('Updated branch')).toBeVisible()
  await expect(dialog.getByText('Current introduction')).toBeVisible()
  await expect(dialog.getByRole('img', { name: 'Profile picture of Provider Member' })).toBeVisible()
  await expect(dialog.getByRole('img', { name: 'Cover photo of Provider Member' })).toBeVisible()
  await dialog.getByRole('button', { name: 'Close dialog' }).click()
  latestBranch = 'Newly changed branch'
  await page.getByRole('button', { name: 'View profile of Provider Member' }).click()
  dialog = page.getByRole('dialog')
  await expect(dialog.getByText('Newly changed branch')).toBeVisible()
  await dialog.getByRole('button', { name: 'Delete account' }).click()
  await expect(dialog.getByText('Are you sure to delete these Account?')).toBeVisible()
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  expect(deactivationRequests).toBe(0)
  await dialog.getByRole('button', { name: 'Delete account' }).click()
  await dialog.getByRole('button', { name: 'Confirm deletion' }).click()
  await expect(dialog.getByRole('alert')).toContainText('Cannot deactivate right now')
  rejectDeactivation = false
  await dialog.getByRole('button', { name: 'Confirm deletion' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByText("Provider Member's account was deactivated.")).toBeVisible()
  await expect(page.getByRole('button', { name: 'View profile of Provider Member' })).toHaveCount(0)
  expect(deactivationRequests).toBe(2)
})
