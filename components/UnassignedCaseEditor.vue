<script setup lang="ts">
type CaseItem = { id: string; bookingId?: string; action: string; instructions: string }
type Booking = { id: string; service: string; actions: string[] }
type Report = { id: string; label: string }
const props = defineProps<{ caseId: string; reportId?: string; items: CaseItem[]; bookings: Booking[]; reports: Report[]; refresh: () => Promise<void> }>()
const session = useSessionStore()
const pending = ref(false)
const error = ref('')
const status = ref('')
const removing = ref('')
const reportId = ref(props.reportId ?? '')
const bookingId = ref('')
const action = ref('')
const instructions = ref('')
const selectedBooking = computed(() => props.bookings.find(booking => booking.id === bookingId.value))
function itemActions(item: CaseItem) {
  const available = props.bookings.find(booking => booking.id === item.bookingId)?.actions ?? []
  return available.includes(item.action) ? available : [item.action, ...available]
}

watch(() => props.reportId, value => { reportId.value = value ?? '' })
watch(bookingId, () => { action.value = '' })

async function request(path: string, method: 'POST' | 'PATCH' | 'DELETE', body?: object) {
  if (pending.value) return false
  pending.value = true
  error.value = status.value = ''
  try {
    await session.request(path, { method, ...(body ? { body } : {}) })
    await props.refresh()
    status.value = 'Case updated.'
    return true
  } catch (problem) {
    error.value = (problem as Error).message
    return false
  } finally { pending.value = false }
}

async function saveItem(event: Event, item: CaseItem) {
  const form = new FormData(event.currentTarget as HTMLFormElement)
  await request(`/cases/${encodeURIComponent(props.caseId)}/items/${encodeURIComponent(item.id)}`, 'PATCH', {
    action: String(form.get('action') ?? ''), instructions: String(form.get('instructions') ?? '').trim(),
  })
}

async function addItem() {
  if (await request(`/cases/${encodeURIComponent(props.caseId)}/items`, 'POST', {
    bookingId: bookingId.value, action: action.value, instructions: instructions.value.trim(),
  })) {
    bookingId.value = action.value = instructions.value = ''
  }
}

async function removeItem(item: CaseItem) {
  if (await request(`/cases/${encodeURIComponent(props.caseId)}/items/${encodeURIComponent(item.id)}`, 'DELETE')) removing.value = ''
}
</script>

<template>
  <section class="portal-card portal-panel border grid gap-3" aria-labelledby="edit-case-title">
    <h2 id="edit-case-title" class="font-bold">Edit unassigned case</h2>
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-if="status" role="status">{{ status }}</p>
    <form class="grid gap-2" @submit.prevent="request(`/cases/${encodeURIComponent(caseId)}`, 'PATCH', { reportId })">
      <label class="grid gap-1 text-sm font-bold">Disruption report
        <select v-model="reportId" class="portal-input" required :disabled="pending">
          <option value="" disabled>Select a report</option>
          <option v-for="report in reports" :key="report.id" :value="report.id">{{ report.label }}</option>
        </select>
      </label>
      <div><button class="portal-settings-save" type="submit" :disabled="pending || !reportId || reportId === props.reportId">Change report</button></div>
    </form>
    <div v-for="item in items" :key="item.id" class="grid gap-2 rounded-lg border border-line p-3">
      <form class="grid gap-2" @submit.prevent="saveItem($event, item)">
        <strong>{{ bookings.find(booking => booking.id === item.bookingId)?.service || 'Reservation' }}</strong>
        <label class="grid gap-1 text-sm font-bold">Requested action
          <select name="action" class="portal-input" :value="item.action" required :disabled="pending">
            <option v-for="option in itemActions(item)" :key="option" :value="option">{{ option.replaceAll('_', ' ') }}</option>
          </select>
        </label>
        <label class="grid gap-1 text-sm font-bold">Instructions
          <textarea name="instructions" class="portal-input" maxlength="3000" rows="3" :value="item.instructions" :disabled="pending" />
        </label>
        <div class="flex flex-wrap gap-3">
          <button type="submit" class="portal-settings-save" :disabled="pending">Save reservation changes</button>
          <button type="button" class="work-link" :disabled="pending" @click="removing = item.id">Remove reservation</button>
        </div>
      </form>
      <div v-if="removing === item.id" class="flex flex-wrap gap-3" role="alert">
        <span>Remove this reservation from the case?</span>
        <button type="button" class="work-link" :disabled="pending" @click="removeItem(item)">Confirm removal</button>
        <button type="button" class="work-link" :disabled="pending" @click="removing = ''">Cancel</button>
      </div>
    </div>
    <form v-if="bookings.some(booking => !items.some(item => item.bookingId === booking.id))" class="grid gap-2" @submit.prevent="addItem">
      <label class="grid gap-1 text-sm font-bold">Add verified reservation
        <select v-model="bookingId" class="portal-input" required :disabled="pending">
          <option value="" disabled>Select a reservation</option>
          <option v-for="booking in bookings.filter(entry => !items.some(item => item.bookingId === entry.id))" :key="booking.id" :value="booking.id">{{ booking.service }}</option>
        </select>
      </label>
      <label class="grid gap-1 text-sm font-bold">Requested action
        <select v-model="action" class="portal-input" required :disabled="pending || !selectedBooking">
          <option value="" disabled>Select an action</option>
          <option v-for="option in selectedBooking?.actions" :key="option" :value="option">{{ option.replaceAll('_', ' ') }}</option>
        </select>
      </label>
      <label class="grid gap-1 text-sm font-bold">Instructions (optional)
        <textarea v-model="instructions" class="portal-input" maxlength="3000" rows="3" :disabled="pending" />
      </label>
      <div><button class="portal-settings-save" type="submit" :disabled="pending">Add reservation</button></div>
    </form>
  </section>
</template>
