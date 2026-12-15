<script setup lang="ts">
import { Button as UiButton } from '~/components/ui/button'

const props = defineProps<{ resource: 'bookings' | 'disruptions'; recordId: string; editable: boolean }>()
const emit = defineEmits<{ removed: [remaining: number] }>()
type ProofFile = { id: string; fileName: string; sizeBytes: number; mimeType: string }
const session = useSessionStore()
const files = ref<ProofFile[]>([])
const removeFile = ref<ProofFile>()
const loading = ref(true)
const busy = ref(false)
const error = ref('')
const status = ref('')
const preview = ref<{ id: string; url: string; fileName: string }>()
let active = true
const path = computed(() => '/' + props.resource + '/' + encodeURIComponent(props.recordId) + '/files')
const isDisruption = computed(() => props.resource === 'disruptions')
const previewable = new Set(['image/jpeg', 'image/png', 'image/webp'])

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
onBeforeUnmount(() => { active = false; closePreview() })

function closePreview() {
  if (preview.value) URL.revokeObjectURL(preview.value.url)
  preview.value = undefined
}

async function view(file: ProofFile) {
  if (busy.value || !previewable.has(file.mimeType)) return
  busy.value = true
  error.value = status.value = ''
  try {
    const blob = await session.request<Blob>(path.value + '/' + encodeURIComponent(file.id), { binary: true })
    if (!active) return
    closePreview()
    preview.value = { id: file.id, url: URL.createObjectURL(new Blob([blob], { type: file.mimeType })), fileName: file.fileName }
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
    emit('removed', files.value.length)
    if (preview.value?.id === file.id) closePreview()
    removeFile.value = undefined
    status.value = isDisruption.value ? 'Evidence file removed.' : 'Proof file removed.'
  } catch (problem) {
    error.value = (problem as Error).message
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section class="mt-4 border-t border-slate-200 pt-4" :aria-labelledby="isDisruption ? 'disruption-evidence-title' : 'booking-proof-title'">
    <h3 :id="isDisruption ? 'disruption-evidence-title' : 'booking-proof-title'" class="work-section-title">{{ isDisruption ? 'Disruption evidence files' : 'Reservation proof files' }}</h3>
    <p v-if="loading" class="work-note mt-2" role="status">{{ isDisruption ? 'Loading evidence files…' : 'Loading proof files…' }}</p>
    <p v-else-if="!files.length && !error" class="work-note mt-2">{{ isDisruption ? 'No evidence files attached.' : 'No proof files attached.' }}</p>
    <ul v-if="files.length" class="mt-2 divide-y divide-slate-200">
      <li v-for="file in files" :key="file.id" class="flex flex-wrap items-center justify-between gap-2 py-2">
        <span class="min-w-0 break-all text-sm text-slate-700">{{ file.fileName }}</span>
        <div class="flex shrink-0 items-center gap-3">
          <button v-if="previewable.has(file.mimeType)" type="button" class="work-link" :aria-label="'View ' + file.fileName" :disabled="busy" @click="view(file)">View</button>
          <button type="button" class="work-link" :aria-label="'Download ' + file.fileName" :disabled="busy" @click="download(file)">Download</button>
          <button v-if="editable" type="button" class="text-xs font-semibold text-red-800" :aria-label="'Remove ' + file.fileName" :disabled="busy" @click="removeFile = file">Remove</button>
        </div>
      </li>
    </ul>

    <figure v-if="preview" class="mt-4 rounded-lg bg-slate-50 p-3">
      <figcaption class="mb-2 flex items-center justify-between gap-2">
        <span class="break-all text-sm font-semibold text-slate-700">{{ preview.fileName }}</span>
        <button type="button" class="work-link shrink-0" @click="closePreview">Close preview</button>
      </figcaption>
      <img :src="preview.url" :alt="'Proof: ' + preview.fileName" class="mx-auto max-h-96 max-w-full rounded-lg object-contain">
    </figure>

    <div v-if="removeFile && editable" class="mt-3 flex flex-wrap items-center gap-3 rounded-lg bg-red-50 p-3 text-sm">
      <span>Remove {{ removeFile.fileName }} from this {{ isDisruption ? 'disruption' : 'reservation' }}?</span>
      <UiButton type="button" variant="destructive" :disabled="busy" @click="remove">Confirm removal</UiButton>
      <UiButton type="button" variant="outline" :disabled="busy" @click="removeFile = undefined">Cancel</UiButton>
    </div>

    <p v-if="error" class="error-text mt-2" role="alert">{{ error }} <button type="button" class="work-link" :disabled="busy" @click="load">Refresh files</button></p>
    <p v-if="status" class="mt-2 text-sm text-blue-800" role="status">{{ status }}</p>
  </section>
</template>
