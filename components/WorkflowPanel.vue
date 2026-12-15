<script setup lang="ts">
import { Button as UiButton } from '~/components/ui/button'
import { dateTime, encodeFile, imageTypes, label } from '~/utils/forms'
import { actionPath, cleanPayload, type Action } from '~/utils/workflow'
import { currentAgreementPath, type MemberAgreement, type MemberRole } from '~/utils/agreements'

const props = defineProps<{ action: Action; initialIds?: Record<string, string> }>()
const emit = defineEmits<{ result: [data: any] }>()
const session = useSessionStore()
const records = useRecordsStore()
const ids = reactive<Record<string, string>>({ ...props.initialIds })
const form = reactive<Record<string, any>>(JSON.parse(JSON.stringify(props.action.body ?? {})))
const idKeys = [...props.action.path.matchAll(/:(\w+)/g)].map(match => match[1]!)
const optional = new Set(['instructions','reference','serviceId','evidence','proposedStart','priceCents','priceUnit','refundReference'])
if (props.action.path === '/bookings' && props.action.method === 'POST') optional.add('proof')
if (props.action.path === '/services/:serviceId' && props.action.method === 'PATCH') {
  for (const field of ['name','description','category']) optional.add(field)
}
if (props.action.path === '/cases/:caseId/assign') optional.add('reason')
if (props.action.path === '/cases/:caseId/demo-payout') optional.delete('reference')
const dateFields = new Set(['startsAt','occurredAt','proposedStart','expiresAt'])
for (const [key, preset] of Object.entries({ startsAt: 24, occurredAt: -1, proposedStart: 24, expiresAt: 4 })) {
  if (key in form) form[key] = dateTime(preset)
}
if ('accepted' in form) form.accepted = false

const status = ref('')
const error = ref('')
const busy = ref(false)
const file = ref<File>()
const didConfirm = ref(false)
const attachmentTypes = [...imageTypes, 'application/pdf']
const presetKeys = new Set(Object.keys(props.initialIds ?? {}))
for (const key of presetKeys) {
  if (key in form) form[key] = ids[key]
}
const autoRead = props.action.method === 'GET' && idKeys.every(key => presetKeys.has(key))
const acceptingAgreement = props.action.path === '/agreements/accept'
const publishingAgreement = props.action.path === '/admin/agreements'
const readingTerms = ref(acceptingAgreement || publishingAgreement)
const ownAgreement = ref<MemberAgreement>()
const acceptedTerms = ref(false)
let termsRequest = 0

async function loadPublishedTerms() {
  const request = ++termsRequest
  const role = form.role as MemberRole | ''
  form.version = ''
  form.terms = {}
  error.value = ''
  readingTerms.value = Boolean(role)
  if (!role) return
  try {
    const current = await session.request<MemberAgreement>(currentAgreementPath(role))
    if (request === termsRequest && current.role === role) form.terms = { ...current.terms }
  } catch {
    if (request === termsRequest) error.value = 'Current terms could not load. Choose the role again to retry.'
  } finally {
    if (request === termsRequest) readingTerms.value = false
  }
}
if (publishingAgreement) watch(() => form.role, loadPublishedTerms)
const uploading = props.action.method === 'POST' && props.action.path.endsWith('/files')

function title(r: any) { return r.name || r.serviceName || r.booking?.serviceName || r.linkUserId?.name ||
  r.location || r.report?.location || r.fileName || r.reference || (r.terms && typeof r.terms === 'string' ? r.terms : null) ||
  r.email || r.id }
function choices(list: any[]) {
  return [...new Map(list.filter(r => r?.id).map(r => [r.id, {
    id: r.id, name: [title(r), r.status ? label(r.status) : ''].filter(Boolean).join(' · '), actions: r.actions,
  }])).values()]
}
const options = computed(() => {
  const data = records.data
  const providers = data['/providers'] ?? []
  const cases = data['/cases'] ?? []
  const items = [...(data['/provider/requests'] ?? []), ...cases.flatMap(r => r.items ?? [])]
  const history = Object.entries(data).filter(([key]) => key.endsWith('/history')).flatMap(([, list]) => list)
  const disruptions = [...(data['/disruptions'] ?? []), ...cases.map(r => r.report).filter(Boolean)]
  const ownedListings = providers.filter(r => r.id === session.user?.branch?.id).flatMap(r => r.services ?? [])
  const scopedFiles = ids.reportId ? data['/disruptions/' + ids.reportId + '/files'] ?? [] : []
  return {
    providerId: choices(providers),
    serviceId: choices(props.action.path.startsWith('/services/') ? ownedListings : providers.filter(r => !form.providerId || r.id === form.providerId).flatMap(r => r.services ?? [])),
    bookingId: choices((data['/bookings'] ?? []).filter(r => props.action.path !== '/cases' || r.status === 'VERIFIED')),
    reportId: choices(disruptions),
    caseId: choices(cases),
    itemId: choices(items),
    offerId: choices(items.flatMap(r => r.offers ?? [])),
    fileId: choices(scopedFiles),
    userId: choices(data['/admin/applications'] ?? []),
    coordinatorId: choices((data['/admin/coordinators'] ?? []).map(r => ({ ...r, id: r.userId }))),
    disputeId: choices(history.flatMap(r => r.linkedDisputeCaseId ?? r.disputes ?? [])),
  } as Record<string, ReturnType<typeof choices>>
})
watch(() => form.providerId, () => { if ('serviceId' in form) form.serviceId = '' })
watch(() => form.serviceId, current => {
  const service = options.value.serviceId?.find(r => r.id === current)
  if (service) form.serviceName = service.name
})
watch(() => ids.reportId, async current => {
  if (!idKeys.includes('fileId')) return
  if (presetKeys.has('fileId')) return
  ids.fileId = ''
  if (!current) return
  try {
    const path = actionPath('/disruptions/:reportId/files', { reportId: current })
    records.save(path, await session.request(path))
  } catch (problem) { error.value = (problem as Error).message }
}, { immediate: true })

onMounted(async () => {
  if (acceptingAgreement) {
    try {
      ownAgreement.value = await session.request<MemberAgreement>('/agreements/me/current')
      form.version = ownAgreement.value.version
    } catch { error.value = 'Current terms could not load.' }
    finally { readingTerms.value = false }
  }
  if (publishingAgreement) await loadPublishedTerms()
  if (autoRead) await submit()
})

async function submit() {
  if (busy.value || readingTerms.value || (acceptingAgreement && (!acceptedTerms.value || !ownAgreement.value))) return
  error.value = status.value = ''
  busy.value = true
  try {
    if (props.action.path === '/bookings' && props.action.method === 'POST' &&
        !String(form.reference ?? '').trim() && !String(form.proof ?? '').trim()) {
      throw new Error('Enter a booking reference or reservation proof.')
    }
    const path = actionPath(props.action.path, ids)
    let body = props.action.body ? cleanPayload(form, optional, dateFields) : undefined
    if (uploading) {
      if (!file.value) throw new Error('Choose an evidence file.')
      body = { name: file.value.name, mimeType: file.value.type, base64: await encodeFile(file.value, attachmentTypes) }
    }
    const result = await session.request(path, { method: props.action.method, body, binary: props.action.binary })
    if (result instanceof Blob) {
      const url = URL.createObjectURL(result)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = options.value.fileId?.find(r => r.id === ids.fileId)?.name ?? 'evidence'
      anchor.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } else if (props.action.method === 'GET') records.save(path, result)
    emit('result', result instanceof Blob ? undefined : result)
    didConfirm.value = false
    status.value = 'Done.'
  } catch (problem) { error.value = (problem as Error).message }
  finally { busy.value = false }
}
</script>

<template>
  <form class="space-y-4" @submit.prevent="submit">
    <p v-if="action.note" class="text-sm text-slate-600">{{ action.note }}</p>
    <div v-if="ownAgreement" class="space-y-3">
      <RecordCard :record="ownAgreement" />
      <label class="flex items-center gap-2 text-sm">
        <input v-model="acceptedTerms" type="checkbox" required> I have read and accept these terms
      </label>
    </div>
    <p v-if="readingTerms" class="text-sm text-slate-600" role="status">Loading agreement…</p>
    <div v-if="idKeys.some(key => !presetKeys.has(key))" class="grid gap-3 sm:grid-cols-2">
      <label v-for="key in idKeys" v-show="!presetKeys.has(key)" :key="key" class="workspace-field">{{ label(key.slice(0, -2)) }}
        <select v-model="ids[key]" required>
          <option value="">{{ options[key]?.length ? 'Select a record' : 'No records available' }}</option>
          <option v-for="choice in options[key]" :key="choice.id" :value="choice.id">{{ choice.name }}</option>
        </select>
      </label>
    </div>
    <WorkflowFields :fields="form" :options="options" :optional="optional" :date-fields="dateFields" :path="action.path" />
    <label v-if="uploading" class="workspace-field">Private evidence (up to 1 MiB)
      <input type="file" :accept="attachmentTypes.join(',')" required @change="file = ($event.target as HTMLInputElement).files?.[0]">
    </label>
    <label v-if="action.confirm" class="flex items-center gap-2 text-sm text-slate-700"><input v-model="didConfirm" type="checkbox" required> Confirm this action</label>
    <div v-if="!autoRead" class="flex flex-wrap items-center gap-3">
      <UiButton class="work-primary" :disabled="busy || readingTerms || (acceptingAgreement && (!acceptedTerms || !ownAgreement)) || (publishingAgreement && !Object.keys(form.terms).length)">{{ busy ? 'Working…' : action.label }}</UiButton>
      <p v-if="status" class="text-sm text-blue-800" role="status">{{ status }}</p>
    </div>
    <p v-if="autoRead && busy" class="text-sm text-slate-600" role="status">Loading…</p>
    <p v-if="error" class="error-text" role="alert">{{ error }}</p>
  </form>
</template>
