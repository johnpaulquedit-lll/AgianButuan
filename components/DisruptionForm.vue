<script setup lang="ts">
import { Button as UiButton } from '~/components/ui/button'
import { encodeFile, imageTypes, label } from '~/utils/forms'
import { incidents } from '~/utils/workflow'

const emit = defineEmits<{ result: [report: Record<string, unknown>] }>()
const session = useSessionStore()
const records = useRecordsStore()
type Reservation = { id: string; providerId: string; serviceName: string; holder: string; status: string; startsAt: string }
type Provider = { id: string; name: string; address: string; contact: string; supportHours?: string }
const reservations = computed<Reservation[]>(() => records.data['/bookings'] ?? [])
const providers = computed<Provider[]>(() => records.data['/providers'] ?? [])
const selectedBookings = ref<string[]>([])
const selectedReservations = computed(() => reservations.value.filter(reservation => selectedBookings.value.includes(reservation.id)))
function providerFor(reservation: Reservation) { return providers.value.find(provider => provider.id === reservation.providerId) }
const localTime = new Date(Date.now() - 3600000 + 8 * 3600000).toISOString().slice(0, 16)
const form = reactive({ type: 'FLAT_TIRE', date: localTime.slice(0, 10), time: localTime.slice(11), location: '', impact: '', evidence: '' })
const image = ref<File>()
const busy = ref(false)
const submitted = ref(false)
const error = ref('')
const status = ref('')

async function submit() {
  if (busy.value || submitted.value) return
  error.value = status.value = ''
  busy.value = true
  try {
    const attachment = image.value ? {
      name: image.value.name, mimeType: image.value.type, base64: await encodeFile(image.value, imageTypes),
    } : undefined
    const report = await session.request<Record<string, unknown>>('/disruptions', {
      method: 'POST',
      body: {
        type: form.type, occurredAt: new Date(`${form.date}T${form.time}:00+08:00`).toISOString(),
        location: form.location.trim(), impact: form.impact.trim(),
        ...(selectedBookings.value.length ? { bookingIds: selectedBookings.value } : {}),
        ...(form.evidence.trim() ? { evidence: form.evidence.trim() } : {}),
        ...(attachment ? { image: attachment } : {}),
      },
    })
    submitted.value = true
    if (typeof report?.id !== 'string' || !report.id) {
      throw new Error('The disruption was submitted, but its details could not be opened. Check your reports before submitting again.')
    }
    status.value = 'Disruption submitted.'
    emit('result', report)
  } catch (problem) { error.value = (problem as Error).message }
  finally { busy.value = false }
}
</script>

<template>
  <form class="grid gap-5" @submit.prevent="submit">
    <fieldset class="grid gap-3 rounded-xl border border-slate-200 p-4 sm:grid-cols-2">
      <legend class="px-1 text-sm font-bold text-[#172B52]">Disruption details</legend>
      <label class="workspace-field sm:col-span-2">Type
        <select v-model="form.type" required><option v-for="incident in incidents" :key="incident" :value="incident">{{ label(incident) }}</option></select>
      </label>
      <label class="workspace-field self-start">Date<input v-model="form.date" type="date" required></label>
      <label class="workspace-field self-start">Time<input v-model="form.time" type="time" required><span class="text-xs text-slate-500">Philippine Time (PHT)</span></label>
      <label class="workspace-field sm:col-span-2">Location<input v-model="form.location" maxlength="200" required></label>
      <label class="workspace-field sm:col-span-2">Impact<textarea v-model="form.impact" maxlength="3000" rows="3" required></textarea></label>
    </fieldset>
    <fieldset class="grid gap-3 rounded-xl border border-slate-200 p-4">
      <legend class="px-1 text-sm font-bold text-[#172B52]">Affected reservations (optional)</legend>
      <p class="text-sm text-slate-600">Select any reservations affected by this disruption to carry them into the case form later.</p>
      <p v-if="!reservations.length" class="text-sm text-slate-600">You can save this report now. To request help later, <NuxtLink to="/workspace/bookings" class="work-link">register a reservation</NuxtLink> and have the provider verify it.</p>
      <label v-for="reservation in reservations" :key="reservation.id" class="flex items-start gap-3 rounded-lg border border-slate-200 p-3 text-sm text-slate-700">
        <input v-model="selectedBookings" type="checkbox" :value="reservation.id" class="mt-1">
        <span><strong class="block text-[#172B52]">{{ reservation.serviceName }}</strong>{{ providerFor(reservation)?.name ?? 'Provider unavailable' }} · {{ label(reservation.status) }}</span>
      </label>
      <div v-if="selectedReservations.length" class="grid gap-2">
        <h3 class="text-sm font-bold text-[#172B52]">Provider details</h3>
        <div v-for="reservation in selectedReservations" :key="reservation.id" class="rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
          <strong class="block text-[#172B52]">{{ reservation.serviceName }} · {{ providerFor(reservation)?.name ?? 'Provider unavailable' }}</strong>
          <template v-if="providerFor(reservation)">
            <p>{{ providerFor(reservation)?.address }}</p>
            <p>Contact: {{ providerFor(reservation)?.contact }}</p>
            <p v-if="providerFor(reservation)?.supportHours">Hours: {{ providerFor(reservation)?.supportHours }}</p>
          </template>
        </div>
      </div>
    </fieldset>
    <fieldset class="grid gap-3 rounded-xl border border-slate-200 p-4">
      <legend class="px-1 text-sm font-bold text-[#172B52]">Evidence (optional)</legend>
      <label class="workspace-field">Evidence reference<input v-model="form.evidence" maxlength="3000"></label>
      <label class="workspace-field">Upload evidence image
        <input type="file" accept="image/jpeg,image/png,image/webp" @change="image = ($event.target as HTMLInputElement).files?.[0]">
        <span class="text-xs text-slate-500">JPEG, PNG or WebP, up to 1 MiB.</span>
      </label>
    </fieldset>
    <p v-if="error" class="error-text" role="alert">{{ error }}</p>
    <div class="flex flex-wrap items-center gap-3">
      <UiButton class="work-primary" :disabled="busy || submitted">{{ busy ? 'Submitting…' : 'Report disruption' }}</UiButton>
      <p v-if="status" class="text-sm text-blue-800" role="status">{{ status }}</p>
    </div>
  </form>
</template>
