<script setup lang="ts">
import { Button as UiButton } from '~/components/ui/button'
import { attachmentTypes, encodeAttachment } from '~/utils/forms'

type Booking = {
  id: string
  providerId: string
  serviceId?: string | null
  serviceName?: string
  holder: string
  reference?: string | null
  proof?: string | null
  startsAt: string
  channel?: string
}
type Provider = { id: string; name: string; services: { id: string; name: string; archived?: boolean }[] }
const props = defineProps<{ booking?: Booking; providerId?: string }>()
const emit = defineEmits<{ saved: [booking: Booking]; refresh: [] }>()
const session = useSessionStore()
const records = useRecordsStore()
const providers = computed<Provider[]>(() => records.data['/providers'] ?? [])
const initialTime = props.booking ? new Date(props.booking.startsAt) : new Date(Date.now() + 24 * 3600000)
const localTime = Number.isFinite(initialTime.getTime()) ? new Date(initialTime.getTime() + 8 * 3600000).toISOString().slice(0, 16) : ''
const initialProvider = providers.value.find(provider => provider.id === (props.booking?.providerId ?? props.providerId))
const form = reactive({
  providerId: props.booking ? initialProvider?.id ?? '' : props.providerId ?? '',
  serviceId: props.booking?.serviceId ?? '',
  serviceName: props.booking?.serviceName ?? '',
  holder: props.booking?.holder ?? '',
  reference: props.booking?.reference ?? '',
  proof: props.booking?.proof && props.booking.proof !== props.booking.reference ? props.booking.proof : '',
  channel: props.booking?.channel ?? '',
  date: localTime.slice(0, 10),
  time: localTime.slice(11),
})
const services = computed(() => providers.value.find(provider => provider.id === form.providerId)?.services?.filter(service => !service.archived) ?? [])
const listedService = computed(() => services.value.find(service => service.id === form.serviceId))
const receipt = ref<File>()
const receiptInput = ref<HTMLInputElement>()
const existingFiles = ref(0)
const checkingFiles = ref(Boolean(props.booking))
const fileLoadFailed = ref(false)
const busy = ref(false)
const noLongerPending = ref(false)
const error = ref('')
watch(() => form.providerId, () => { form.serviceId = '' })
defineExpose({ busy })

function removeSelectedReceipt() {
  receipt.value = undefined
  if (receiptInput.value) receiptInput.value.value = ''
}

async function loadFiles() {
  if (!props.booking) return
  checkingFiles.value = true
  fileLoadFailed.value = false
  error.value = ''
  try {
    const files = await session.request<{ id: string }[]>(`/bookings/${encodeURIComponent(props.booking.id)}/files`)
    existingFiles.value = files.length
  } catch (problem) { fileLoadFailed.value = true; error.value = (problem as Error).message }
  finally { checkingFiles.value = false }
}
onMounted(loadFiles)

async function submit() {
  if (busy.value || checkingFiles.value || fileLoadFailed.value || noLongerPending.value) return
  error.value = ''
  const serviceName = listedService.value?.name ?? form.serviceName.trim()
  if (!serviceName) {
    error.value = 'Choose a listed service or enter the name of the booked service.'
    return
  }
  if (!form.reference.trim() && !form.proof.trim() && !receipt.value && !existingFiles.value) {
    error.value = 'Provide a booking reference, written proof, or a receipt.'
    return
  }
  const token = session.token
  busy.value = true
  try {
    const attachments = receipt.value ? [await encodeAttachment(receipt.value)] : undefined
    if (session.token !== token) return
    const selectedTime = `${form.date}T${form.time}`
    const startsAt = props.booking && selectedTime === localTime ? props.booking.startsAt : new Date(`${selectedTime}+08:00`).toISOString()
    const result = await session.request<Booking>(props.booking ? `/bookings/${encodeURIComponent(props.booking.id)}` : '/bookings', {
      method: props.booking ? 'PATCH' : 'POST',
      body: {
        providerId: form.providerId, holder: form.holder.trim(),
        serviceName, startsAt,
        ...(props.booking ? {
          ...(form.channel.trim() !== (props.booking.channel ?? '') ? { channel: form.channel.trim() } : {}),
          serviceId: listedService.value?.id ?? null,
          reference: form.reference.trim() || null,
          proof: form.proof.trim() || null,
        } : {
          channel: form.channel.trim(),
          ...(listedService.value ? { serviceId: listedService.value.id } : {}),
          ...(form.reference.trim() ? { reference: form.reference.trim() } : {}),
          ...(form.proof.trim() ? { proof: form.proof.trim() } : {}),
        }),
        ...(attachments ? { attachments } : {}),
      },
    })
    if (session.token === token) emit('saved', result)
  } catch (problem) {
    error.value = (problem as Error).message
    const status = (problem as { status?: number }).status
    if (props.booking && (status === 404 || status === 409)) {
      noLongerPending.value = /only (?:a )?pending bookings?/i.test(error.value)
      emit('refresh')
    }
  }
  finally { busy.value = false }
}
</script>

<template>
  <form class="grid gap-5" @submit.prevent="submit">
    <fieldset class="grid min-w-0 gap-3 rounded-md border border-line p-3 sm:grid-cols-2" :disabled="busy || noLongerPending">
      <legend class="px-1 text-sm font-bold">Reservation details</legend>
      <label class="workspace-field">Provider
        <select v-model="form.providerId" required>
          <option value="">Choose provider</option>
          <option v-for="provider in providers" :key="provider.id" :value="provider.id">{{ provider.name }}</option>
        </select>
      </label>
      <label class="workspace-field">Booked service
        <select v-model="form.serviceId" :disabled="!form.providerId || !services.length">
          <option value="">Enter a service name</option>
          <option v-for="service in services" :key="service.id" :value="service.id">{{ service.name }}</option>
        </select>
      </label>
      <label v-if="!listedService" class="workspace-field sm:col-span-2">Service name<input v-model="form.serviceName" maxlength="200" required></label>
      <label class="workspace-field sm:col-span-2">Reservation holder<input v-model="form.holder" maxlength="200" required></label>
      <label class="workspace-field sm:col-span-2">Booking channel<input v-model="form.channel" maxlength="200" :required="!booking || !!booking.channel"></label>
      <label class="workspace-field self-start">Date<input v-model="form.date" type="date" required></label>
      <label class="workspace-field self-start">Time<input v-model="form.time" type="time" required><span class="text-xs text-slate-500">Philippine Time (PHT)</span></label>
    </fieldset>
    <fieldset class="grid min-w-0 gap-3 rounded-md border border-line p-3" :disabled="busy || noLongerPending">
      <legend class="px-1 text-sm font-bold">Reservation proof</legend>
      <p class="text-sm text-ink">{{ booking ? 'Keep your existing proof, update its reference, or attach a receipt.' : 'Provide a booking reference, written proof, or a receipt.' }}</p>
      <label class="workspace-field">Booking reference<input v-model="form.reference" maxlength="200"></label>
      <label class="workspace-field">Proof reference<input v-model="form.proof" maxlength="3000"></label>
      <label class="workspace-field">Upload receipt
        <input ref="receiptInput" type="file" :accept="attachmentTypes.join(',')" :disabled="busy || existingFiles >= 5" @change="receipt = ($event.target as HTMLInputElement).files?.[0]">
        <span class="text-xs text-slate-500">JPEG, PNG, WebP or PDF, up to 1 MiB.</span>
      </label>
      <button v-if="receipt" type="button" class="work-link justify-self-start" :disabled="busy" @click="removeSelectedReceipt">Remove selected receipt</button>
      <p v-if="existingFiles" class="text-xs text-slate-600">{{ existingFiles }} proof file(s) already attached.</p>
    </fieldset>
    <p v-if="error" class="text-sm text-red-800" role="alert">{{ error }} <button v-if="fileLoadFailed" type="button" class="work-link" @click="loadFiles">Retry loading proof</button></p>
    <div><UiButton type="submit" class="portal-button min-h-11 bg-action font-bold text-white hover:bg-pressed" :disabled="busy || checkingFiles || fileLoadFailed || noLongerPending">{{ busy ? 'Saving…' : booking ? 'Save changes' : 'Register reservation' }}</UiButton></div>
  </form>
</template>

<style scoped>
.workspace-field { display: grid; min-width: 0; gap: 6px; color: var(--color-navy, #0d2e3d); font-size: .875rem; font-weight: 700; }
.workspace-field :is(input, select) { width: 100%; min-width: 0; min-height: 42px; border: 1px solid var(--color-line, #dce7ed); border-radius: var(--portal-control-radius, 6px); padding: 7px 10px; background: #fff; font-weight: 400; }
.workspace-field select:disabled { opacity: .6; }
.work-link { color: var(--color-pressed, #236781); font-size: .875rem; font-weight: 700; text-decoration: underline; }
</style>
