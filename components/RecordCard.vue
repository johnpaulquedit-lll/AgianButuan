<script setup lang="ts">
import { label, money } from '~/utils/forms'
const props = defineProps<{ record: Record<string, any> }>()
const recordTitle = computed(() => props.record.name || props.record.serviceName || props.record.booking?.serviceName ||
  props.record.location || props.record.report?.location || props.record.fileName || props.record.linkUserId?.name ||
  (props.record.type ? label(props.record.type) : '') || (props.record.action ? label(props.record.action) : '') ||
  props.record.reference || props.record.email || props.record.version || props.record.linkAgreementId?.version || 'Details')
const stamps = new Set(['occurredAt', 'startsAt', 'proposedStart', 'createdAt', 'expiresAt', 'acceptedAt'])
const dateInManila = new Intl.DateTimeFormat('en-PH', {
  timeZone: 'Asia/Manila', dateStyle: 'medium', timeStyle: 'short',
})
const keys = ['caseStatus', 'email', 'role', 'approval', 'category', 'address', 'barangay', 'contact', 'supportHours', 'description', 'holder', 'reference', 'location', 'impact', 'instructions', 'decision', 'outcome', 'policy', 'reviewNote', 'resultNote', 'reason', 'resolution', 'terms', 'note', 'text', 'evidence', 'mimeType', 'occurredAt', 'startsAt', 'proposedStart', 'createdAt', 'expiresAt', 'acceptedAt', 'priceCents', 'quoteCents', 'amountCents', 'additionalCents', 'refundCents', 'available', 'payoutReady']
const nested = ['services', 'items', 'offers', 'report', 'payment', 'coordinator', 'linkedCoordinatorAssignmentCaseId', 'linkedCaseAuthorizationCaseId', 'linkedCaseIncidentUpdateCaseId', 'linkedCaseQuoteCaseId', 'linkedCaseSettlementCaseId', 'linkedDisruptionEvidenceReportId', 'linkedProfessionalApplicationUserId', 'linkedApplicationReviewApplicationId', 'linkedDisputeCaseId', 'linkedCoordinationFeeRefundCaseId', 'linkedPayoutRecordCaseId', 'linkAgreementId']
const children = computed(() => nested.flatMap(key => {
  const value = props.record[key]
  return (Array.isArray(value) ? value : value && typeof value === 'object' ? [value] : [])
    .map((record, index) => ({ key: key + index, record }))
}))
function display(key: string, value: any) {
  if (typeof value === 'number' && key.endsWith('Cents')) return money(value)
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (stamps.has(key)) {
    const date = new Date(value)
    return Number.isFinite(date.getTime()) ? dateInManila.format(date) + ' PHT' : null
  }
  if (typeof value === 'object') return null
  return value
}
const checkout = computed(() => {
  if (!props.record.checkoutUrl) return ''
  try {
    const url = new URL(props.record.checkoutUrl)
    return url.protocol === 'https:' && ['checkout-staging.xendit.co', 'dev.xen.to'].includes(url.hostname) ? url.href : ''
  } catch { return '' }
})
</script>
<template>
  <article class="rounded-xl border border-[#e2e8f0] bg-white p-4">
    <div class="flex flex-wrap items-start justify-between gap-2"><h3 class="break-words text-sm font-extrabold text-[#172B52]">{{ recordTitle }}</h3><span v-if="record.status" class="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-800">{{ label(record.status) }}</span></div>
    <dl class="mt-2 grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
      <template v-for="key in keys" :key="key"><div v-if="record[key] != null && display(key, record[key]) !== null" class="break-words">
        <dt class="inline font-semibold text-slate-600">{{ label(key) }} </dt><dd class="inline text-slate-700">{{ display(key, record[key]) }}</dd>
      </div></template>
    </dl>
    <dl v-if="record.terms && typeof record.terms === 'object'" class="mt-3 grid gap-2 text-xs">
      <div v-for="(text, key) in record.terms" :key="key"><dt class="font-bold">{{ key }}</dt><dd>{{ text }}</dd></div>
    </dl>
    <a v-if="checkout" :href="checkout" rel="noreferrer" class="mt-3 inline-block rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white">Open Xendit test checkout</a>
    <div v-if="record.attempt" class="mt-3"><RecordCard :record="{ name: 'Checkout attempt', ...record.attempt }" /></div>
    <details v-if="children.length" class="mt-3 text-sm text-[#172B52]"><summary class="cursor-pointer font-semibold">Related records ({{ children.length }})</summary>
      <div class="mt-2 grid gap-2"><RecordCard v-for="child in children" :key="child.key" :record="child.record" /></div>
    </details>
  </article>
</template>
