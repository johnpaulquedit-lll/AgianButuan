type CaseRecord = {
  status?: string
  authorizedAt?: string | null
  acknowledgedAt?: string | null
  items?: { bookingId?: string; status?: string; offers?: { status?: string; expiresAt?: string }[] }[]
}

export function caseGuide(record: CaseRecord, role: string, paymentAction?: string) {
  const items = record.items ?? []
  switch (record.status) {
    case 'SUBMITTED':
      return { stage: 0, text: 'The case is saved. No eligible coordinator was assigned yet.',
        action: role === 'TOURIST' ? 'Find a coordinator' : role === 'ADMIN' ? 'Assign or replace coordinator' : undefined }
    case 'ASSIGNED':
      return { stage: 1, text: 'A coordinator has been assigned to review the affected reservations.',
        action: ['COORDINATOR', 'ADMIN'].includes(role) ? 'Review eligibility' : undefined }
    case 'NEEDS_INFORMATION':
      return { stage: 1, text: 'The coordinator needs more information before the case can proceed.',
        action: role === 'TOURIST' ? 'Add incident update' : 'Review eligibility' }
    case 'AWAITING_PAYMENT':
      return record.authorizedAt
        ? { stage: 2, text: 'The coordinator is authorized. The coordination fee must be paid before requests can be sent.',
            action: role === 'TOURIST' ? paymentAction ?? 'Check payment' : undefined }
        : { stage: 2, text: 'The case is eligible. Review the quote and authorize the assigned coordinator.',
            action: role === 'TOURIST' ? 'Authorize coordinator' : undefined }
    case 'IN_PROGRESS':
      if (!record.authorizedAt) return { stage: 3, text: 'The tourist needs to authorize the assigned coordinator before work resumes.',
        action: role === 'TOURIST' ? 'Authorize coordinator' : undefined }
      if (role === 'COORDINATOR' && items.length && items.every(item => ['CONFIRMED', 'DECLINED', 'WITHDRAWN'].includes(item.status ?? ''))) {
        return { stage: 3, text: 'Every reservation has an outcome. Complete the case to record the resolution.', action: 'Complete case' }
      }
      if (role === 'TOURIST' && items.some(item => item.status === 'OFFERED' && item.offers?.some(offer => offer.status === 'OPEN' && (!offer.expiresAt || Date.parse(offer.expiresAt) > Date.now())))) {
        return { stage: 3, text: 'An offer needs your decision. Review it under the affected reservation below.', attention: true }
      }
      if (role === 'COORDINATOR' && items.some(item => item.status === 'PENDING')) {
        return { stage: 3, text: 'Send a request to the provider for each pending reservation below.', attention: true }
      }
      return { stage: 3, text: 'Follow requests, offers, and conversations for each affected reservation.' }
    case 'COMPLETED':
      return { stage: 4, text: record.acknowledgedAt ? 'The case is complete and its outcome was acknowledged.' : 'The case is complete. Review the outcome for each reservation.',
        action: role === 'TOURIST' && !record.acknowledgedAt ? 'Acknowledge completion' : undefined }
    default:
      return { stage: -1, text: 'This case is closed. Its outcome and history are available here.' }
  }
}

export function eligibleReservations<T extends { id: string; status?: string; reservationOutcome?: string; actions?: string[] }>(
  bookings: T[],
  cases: CaseRecord[],
): T[] {
  const active = new Set(cases.filter(entry => !['REJECTED', 'CANCELLED', 'COMPLETED'].includes(entry.status ?? ''))
    .flatMap(entry => (entry.items ?? []).map(item => item.bookingId)))
  return bookings.filter(booking => booking.status === 'VERIFIED' && booking.reservationOutcome !== 'CANCELLED' &&
    booking.actions?.length && !active.has(booking.id))
}
