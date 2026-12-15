import { label } from './forms'

export function recordTitle(record: Record<string, any>) {
  return record.name || record.serviceName || record.booking?.serviceName || record.report?.location ||
    record.location || record.fileName || record.linkUserId?.name || record.email ||
    record.reference || (record.type ? label(record.type) : '') || (record.action ? label(record.action) : '') || 'Record details'
}

export function recordStatus(record: Record<string, any>) {
  return record.status || record.approval || record.outcome || ''
}

export function statusTone(status: string) {
  if (['APPROVED', 'VERIFIED', 'COMPLETED', 'CONFIRMED', 'ACCEPTED', 'PAID'].includes(status)) return 'bg-emerald-50 text-emerald-800'
  if (['PENDING', 'NEEDS_INFORMATION', 'AWAITING_PAYMENT', 'OPEN'].includes(status)) return 'bg-amber-50 text-amber-800'
  if (['REJECTED', 'CANCELLED', 'DECLINED', 'WITHDRAWN'].includes(status)) return 'bg-red-50 text-red-800'
  return 'bg-blue-50 text-blue-800'
}
