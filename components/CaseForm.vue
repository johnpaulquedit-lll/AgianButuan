<script setup lang="ts">
import { Button as UiButton } from '~/components/ui/button'
import { label } from '~/utils/forms'
import { eligibleReservations } from '~/utils/portal'

const props = defineProps<{ reportId?: string }>()
const emit = defineEmits<{ saved: [record: Record<string, any>] }>()
const session = useSessionStore()
const records = useRecordsStore()
type Booking = { id: string; serviceName: string; reference?: string; status: string; reservationOutcome?: string; actions: string[] }
type Report = { id: string; location: string; type: string; affectedBookings?: { bookingId: string }[]; bookingIds?: string[] }
const reports = computed<Report[]>(() => records.data['/disruptions'] ?? [])
const bookings = computed(() => eligibleReservations<Booking>(records.data['/bookings'] ?? [], records.data['/cases'] ?? []))
const reportId = ref(props.reportId || (reports.value.length === 1 ? reports.value[0]?.id : '') || '')
const busy = ref(false)
const error = ref('')
let sequence = 0
const items = ref<{ key: number; bookingId: string; action: string; instructions: string }[]>([])
function add(bookingId = '') {
  const actions = bookings.value.find(booking => booking.id === bookingId)?.actions
  items.value.push({ key: sequence++, bookingId, action: actions?.length === 1 ? actions[0]! : '', instructions: '' })
}
function resetItems() {
  const report = reports.value.find(entry => entry.id === reportId.value)
  const affected = report?.bookingIds ?? report?.affectedBookings?.map(link => link.bookingId) ?? []
  items.value = []
  for (const booking of bookings.value.filter(entry => affected.includes(entry.id)).slice(0, 10)) add(booking.id)
  if (!items.value.length) add()
}
watch(reportId, resetItems, { immediate: true })
function actionsFor(bookingId: string) {
  return bookings.value.find(booking => booking.id === bookingId)?.actions ?? []
}
function choose(item: typeof items.value[number]) {
  const actions = actionsFor(item.bookingId)
  item.action = actions.length === 1 ? actions[0]! : ''
}
async function submit() {
  if (busy.value || !reportId.value || !bookings.value.length) return
  busy.value = true
  error.value = ''
  try {
    emit('saved', await session.request('/cases', { method: 'POST', body: {
      reportId: reportId.value, items: items.value.map(({ bookingId, action, instructions }) => ({
        bookingId, action, ...(instructions.trim() ? { instructions: instructions.trim() } : {}),
      })),
    } }))
  } catch (problem) { error.value = (problem as Error).message }
  finally { busy.value = false }
}
</script>

<template>
  <form class="grid gap-4" @submit.prevent="submit">
    <p class="text-sm text-slate-600">Choose the disruption and tell your coordinator what help you need for each reservation.</p>
    <label class="workspace-field">Disruption report
      <select v-model="reportId" required>
        <option value="">Choose a disruption report</option>
        <option v-for="report in reports" :key="report.id" :value="report.id">{{ report.location }} · {{ label(report.type || '') }}</option>
      </select>
    </label>
    <p v-if="!bookings.length" class="portal-callout text-sm">Reservations must be verified by the provider and available for coordination before you can add them to a case. <NuxtLink to="/workspace/bookings" class="work-link">View bookings</NuxtLink></p>
    <template v-else>
      <fieldset v-for="(item, index) in items" :key="item.key" class="grid gap-3 rounded-xl border border-slate-200 p-4 sm:grid-cols-2">
        <legend class="px-1 text-sm font-bold text-[#172B52]">Reservation {{ index + 1 }}</legend>
        <label class="workspace-field">Booking
          <select v-model="item.bookingId" required @change="choose(item)">
            <option value="">Choose a verified reservation</option>
            <option v-for="booking in bookings" :key="booking.id" :value="booking.id"
              :disabled="items.some(other => other !== item && other.bookingId === booking.id)">
              {{ booking.serviceName }}{{ booking.reference ? ' · ' + booking.reference : '' }}
            </option>
          </select>
        </label>
        <label class="workspace-field">Requested assistance
          <select v-model="item.action" :disabled="!item.bookingId" required>
            <option value="">Choose assistance</option>
            <option v-for="action in actionsFor(item.bookingId)" :key="action" :value="action">{{ label(action) }}</option>
          </select>
        </label>
        <label class="workspace-field sm:col-span-2">Instructions (optional)<textarea v-model="item.instructions" maxlength="3000" rows="2" /></label>
        <button v-if="items.length > 1" type="button" class="work-link justify-self-start" @click="items.splice(index, 1)">Remove reservation {{ index + 1 }}</button>
      </fieldset>
      <button v-if="items.length < Math.min(bookings.length, 10)" type="button" class="work-link justify-self-start" @click="add()">Add another reservation</button>
    </template>
    <p v-if="error" class="error-text" role="alert">{{ error }}</p>
    <div><UiButton class="work-primary" :disabled="busy || !bookings.length">{{ busy ? 'Creating case…' : 'Create case' }}</UiButton></div>
  </form>
</template>
