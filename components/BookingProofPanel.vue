<script setup lang="ts">
import { Button as UiButton } from '~/components/ui/button'
import { encodeFile, imageTypes } from '~/utils/forms'

const props = defineProps<{ bookingId: string; editable: boolean }>()
type ProofFile = { id: string; fileName: string; sizeBytes: number }
const session = useSessionStore()
const files = ref<ProofFile[]>([])
const chosenFile = ref<File>()
const fileInput = ref<HTMLInputElement>()
const removeFile = ref<ProofFile>()
const loading = ref(true)
const busy = ref(false)
const error = ref('')
const status = ref('')
const path = computed(() => '/bookings/' + encodeURIComponent(props.bookingId) + '/files')
const types = [...imageTypes, 'application/pdf']
const limit = 5

async function load() {
  loading.value = true
  error.value = ''
  try {
    files.value = await session.request<ProofFile[]>(path.value)
  } catch (problem) {
    error.value = (problem as Error).message
  } finally {
    loading.value = false
  }
}

onMounted(load)

async function upload() {
  const file = chosenFile.value
  if (!file || busy.value || !props.editable) return
  busy.value = true
  error.value = status.value = ''
  try {
    const base64 = await encodeFile(file, types)
    const saved = await session.request<ProofFile>(path.value, {
      method: 'POST', body: { name: file.name, mimeType: file.type, base64 },
    })
    files.value = [...files.value, saved]
    chosenFile.value = undefined
    if (fileInput.value) fileInput.value.value = ''
    status.value = 'Proof file attached.'
  } catch (problem) {
    error.value = (problem as Error).message
  } finally {
    busy.value = false
  }
}

async function download(file: ProofFile) {
  if (busy.value) return
  busy.value = true
  error.value = status.value = ''
  try {
    const blob = await session.request<Blob>(path.value + '/' + encodeURIComponent(file.id), { binary: true })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = file.fileName
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  } catch (problem) {
    error.value = (problem as Error).message
  } finally {
    busy.value = false
  }
}

async function remove() {
  const file = removeFile.value
  if (!file || busy.value || !props.editable) return
  busy.value = true
  error.value = status.value = ''
  try {
    await session.request(path.value + '/' + encodeURIComponent(file.id), { method: 'DELETE' })
    files.value = files.value.filter(row => row.id !== file.id)
    removeFile.value = undefined
    status.value = 'Proof file removed.'
  } catch (problem) {
    error.value = (problem as Error).message
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section class="mt-4 rounded-xl border border-slate-200 bg-white p-4" aria-labelledby="booking-proof-title">
    <h3 id="booking-proof-title" class="work-section-title">Reservation proof files</h3>
    <p v-if="loading" class="work-note mt-2" role="status">Loading proof files…</p>
    <p v-else-if="!files.length && !error" class="work-note mt-2">No proof files attached.</p>
    <ul v-if="files.length" class="mt-2 divide-y divide-slate-200">
      <li v-for="file in files" :key="file.id" class="flex flex-wrap items-center justify-between gap-2 py-2">
        <span class="min-w-0 break-all text-sm text-slate-700">{{ file.fileName }}</span>
        <div class="flex shrink-0 items-center gap-3">
          <button type="button" class="work-link" :aria-label="'Download ' + file.fileName" :disabled="busy" @click="download(file)">Download</button>
          <button v-if="editable" type="button" class="text-xs font-semibold text-red-800" :aria-label="'Remove ' + file.fileName" :disabled="busy" @click="removeFile = file">Remove</button>
        </div>
      </li>
    </ul>

    <div v-if="removeFile && editable" class="mt-3 flex flex-wrap items-center gap-3 rounded-lg bg-red-50 p-3 text-sm">
      <span>Remove {{ removeFile.fileName }} from this reservation?</span>
      <UiButton type="button" variant="destructive" :disabled="busy" @click="remove">Confirm removal</UiButton>
      <UiButton type="button" variant="outline" :disabled="busy" @click="removeFile = undefined">Cancel</UiButton>
    </div>

    <form v-if="editable && !loading && files.length < limit" class="mt-3 flex flex-wrap items-end gap-3" @submit.prevent="upload">
      <label class="workspace-field min-w-0">Choose a proof file
        <input ref="fileInput" type="file" :accept="types.join(',')" :disabled="busy"
          @change="chosenFile = ($event.target as HTMLInputElement).files?.[0]">
      </label>
      <UiButton class="work-primary" :disabled="!chosenFile || busy">Attach proof</UiButton>
    </form>
    <p v-if="editable && !loading" class="work-note mt-2">
      {{ files.length }} of {{ limit }} files · JPEG, PNG, WebP or PDF · Up to 1 MiB each
    </p>
    <p v-if="error" class="error-text mt-2" role="alert">{{ error }} <button type="button" class="work-link" :disabled="busy" @click="load">Refresh files</button></p>
    <p v-if="status" class="mt-2 text-sm text-blue-800" role="status">{{ status }}</p>
  </section>
</template>
