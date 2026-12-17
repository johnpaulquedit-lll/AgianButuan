<script setup lang="ts">
import { FileText, X } from '@lucide/vue'
import { imageLimit, imageTypes } from '~/utils/forms'

type Evidence = { id: string; fileName: string; mimeType: string }
const props = defineProps<{ reportId?: string; references?: string[]; editable?: boolean; retainFiles?: boolean; busy?: boolean; refresh?: number }>()
const emit = defineEmits<{ removing: [active: boolean] }>()
const drafts = defineModel<File[]>('files', { default: () => [] })
const session = useSessionStore()
const expanded = ref(false)
const evidenceId = useId()
const previewDialog = ref<HTMLDialogElement>()
const preview = shallowRef<{ src: string; name: string }>()
const files = shallowRef<Evidence[]>([])
const previews = shallowRef<Record<string, string>>({})
const draftPreviews = shallowRef<string[]>([])
const loading = ref(false)
const loadFailed = ref(false)
const removing = ref('')
const opening = ref('')
const error = ref('')
const accept = [...imageTypes, 'application/pdf']
const maxFiles = 5
const path = computed(() => `/disruptions/${props.reportId}/files`)
const visibleReferences = computed(() => (props.references || []).filter(reference =>
  reference !== 'Private evidence attached.' && !files.value.some(file => file.fileName === reference)))

function clearPreviews() {
  Object.values(previews.value).forEach(url => URL.revokeObjectURL(url))
  previews.value = {}
}

function withImageType(blob: Blob, mimeType: string) {
  return blob.slice(0, blob.size, mimeType)
}

watch([() => props.reportId, () => props.refresh, expanded], async ([id, , visible], _, onCleanup) => {
  previewDialog.value?.close()
  clearPreviews()
  files.value = []
  error.value = ''
  loadFailed.value = false
  loading.value = false
  if (!id || !visible) return

  let active = true
  const token = session.token
  const endpoint = path.value
  onCleanup(() => { active = false })
  loading.value = true
  try {
    const saved = await session.request<Evidence[]>(endpoint)
    if (!active || token !== session.token) return
    files.value = saved
    for (const file of saved) {
      if (!imageTypes.includes(file.mimeType)) continue
      void session.request<Blob>(`${endpoint}/${file.id}`, { binary: true }).then(blob => {
        if (!active || token !== session.token || !files.value.some(item => item.id === file.id)) return
        previews.value = { ...previews.value, [file.id]: URL.createObjectURL(withImageType(blob, file.mimeType)) }
      }).catch(() => { /* The file remains available through its download button. */ })
    }
  } catch (problem) {
    if (active && token === session.token) {
      loadFailed.value = true
      error.value = (problem as Error).message || 'Evidence could not load.'
    }
  } finally {
    if (active) loading.value = false
  }
}, { immediate: true })

function openPreview(src: string, name: string) {
  preview.value = { src, name }
  previewDialog.value?.showModal()
}

watch(drafts, selected => {
  draftPreviews.value.forEach(url => { if (url) URL.revokeObjectURL(url) })
  draftPreviews.value = selected.map(file => imageTypes.includes(file.type) ? URL.createObjectURL(file) : '')
}, { immediate: true })

function addFiles(event: Event) {
  const input = event.currentTarget as HTMLInputElement
  const added = Array.from(input.files || [])
  input.value = ''
  error.value = ''
  if (files.value.length + drafts.value.length + added.length > maxFiles) {
    error.value = 'Choose up to five evidence files per report.'
    return
  }
  const invalid = added.find(file => !accept.includes(file.type) || !file.size || file.size > imageLimit)
  if (invalid) {
    error.value = `Choose a JPEG, PNG, WebP, or PDF up to 1 MiB for ${invalid.name}.`
    return
  }
  drafts.value = [...drafts.value, ...added]
}

async function download(file: Evidence) {
  if (opening.value) return
  const token = session.token
  const reportId = props.reportId
  opening.value = file.id
  error.value = ''
  try {
    const blob = await session.request<Blob>(`${path.value}/${file.id}`, { binary: true })
    if (token !== session.token || reportId !== props.reportId) return
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = file.fileName
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  } catch (problem) {
    error.value = (problem as Error).message || 'The evidence file could not be downloaded.'
  } finally { opening.value = '' }
}

async function remove(file: Evidence) {
  if (removing.value || props.busy) return
  const token = session.token
  const reportId = props.reportId
  removing.value = file.id
  emit('removing', true)
  error.value = ''
  try {
    await session.request(`${path.value}/${file.id}`, { method: 'DELETE' })
    if (token !== session.token || reportId !== props.reportId) return
    files.value = files.value.filter(entry => entry.id !== file.id)
    if (previews.value[file.id]) URL.revokeObjectURL(previews.value[file.id])
    const remaining = { ...previews.value }
    delete remaining[file.id]
    previews.value = remaining
  } catch (problem) {
    error.value = (problem as Error).message || 'The evidence file could not be removed.'
  } finally {
    removing.value = ''
    emit('removing', false)
  }
}

onBeforeUnmount(() => {
  clearPreviews()
  draftPreviews.value.forEach(url => { if (url) URL.revokeObjectURL(url) })
})
</script>

<template>
  <section class="disruption-evidence" aria-label="Private evidence">
    <button type="button" class="portal-settings-toggle evidence-toggle" :aria-expanded="expanded" :aria-controls="evidenceId" @click="expanded = !expanded">
      {{ expanded ? 'Hide private evidence' : 'Show private evidence' }}
    </button>
    <div :id="evidenceId" v-show="expanded" class="disruption-evidence">
    <label v-if="editable" class="grid gap-2 text-sm font-bold">
      Add evidence (optional)
      <input class="portal-input portal-picture-file" type="file" multiple :accept="accept.join(',')"
        :disabled="busy || loading || loadFailed || !!removing || files.length + drafts.length >= maxFiles" @change="addFiles">
      <span class="text-xs font-normal text-ink">Up to five JPEG, PNG, WebP, or PDF files, 1 MiB each.</span>
    </label>
    <p v-if="loading" class="text-sm text-ink" role="status">Loading evidence…</p>
    <p v-if="error" class="text-sm text-red-800" role="alert">{{ error }}</p>
    <ul v-if="files.length || drafts.length || visibleReferences.length" class="evidence-list">
      <li v-for="file in files" :key="file.id">
        <button v-if="previews[file.id]" type="button" class="evidence-thumbnail" :aria-label="`Open preview of ${file.fileName}`" @click="openPreview(previews[file.id]!, file.fileName)">
          <img :src="previews[file.id]" :alt="`Preview of ${file.fileName}`">
        </button>
        <div class="evidence-info">
          <FileText :size="17" aria-hidden="true" />
          <button type="button" class="evidence-download" :disabled="!!opening" :aria-label="`Download ${file.fileName}`" @click="download(file)">{{ file.fileName }}</button>
          <button v-if="editable && !retainFiles" type="button" class="evidence-remove" :aria-label="`Remove ${file.fileName}`" :disabled="busy || !!removing" @click="remove(file)"><X :size="17" aria-hidden="true" /></button>
        </div>
      </li>
      <li v-for="(file, index) in drafts" :key="`${file.name}-${index}`">
        <button v-if="draftPreviews[index]" type="button" class="evidence-thumbnail" :aria-label="`Open preview of ${file.name}`" @click="openPreview(draftPreviews[index]!, file.name)">
          <img :src="draftPreviews[index]" :alt="`Preview of ${file.name}`">
        </button>
        <div class="evidence-info">
          <FileText :size="17" aria-hidden="true" /><span>{{ file.name }}</span>
          <button type="button" class="evidence-remove" :aria-label="`Remove ${file.name}`" :disabled="busy" @click="drafts = drafts.filter((_, i) => i !== index); error = ''"><X :size="17" aria-hidden="true" /></button>
        </div>
      </li>
      <li v-for="(reference, index) in visibleReferences" :key="`reference-${index}`" class="evidence-info"><FileText :size="17" aria-hidden="true" /><span>{{ reference }}</span></li>
    </ul>
    <p v-else-if="!loading && !loadFailed" class="text-sm text-ink">No evidence attached.</p>
    </div>
    <dialog ref="previewDialog" class="portal-dialog evidence-preview" :aria-label="preview?.name || 'Evidence preview'" @close="preview = undefined">
      <div v-if="preview" class="grid gap-3">
        <div class="flex items-start justify-between gap-3">
          <h3>{{ preview.name }}</h3>
          <button type="button" class="portal-dialog-close" aria-label="Close image preview" @click="previewDialog?.close()"><X :size="20" aria-hidden="true" /></button>
        </div>
        <img :src="preview.src" :alt="preview.name">
      </div>
    </dialog>
  </section>
</template>

<style scoped>
.disruption-evidence { display: grid; gap: 12px; min-width: 0; }
.disruption-evidence h3 { font-weight: 800; }
.evidence-toggle { justify-self: start; }
.evidence-thumbnail { display: block; width: 100%; cursor: zoom-in; }
.evidence-preview { width: min(92vw, 900px); }
.evidence-preview img { display: block; width: 100%; max-height: 72dvh; object-fit: contain; }
.evidence-list { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(190px, 100%), 1fr)); gap: 9px; }
.evidence-list li { min-width: 0; overflow: hidden; border: 1px solid #dce7ed; border-radius: var(--portal-control-radius, 6px); background: rgb(255 255 255 / .65); color: #16445b; }
.evidence-list img { display: block; width: 100%; max-height: 190px; object-fit: contain; background: #eaf5fa; }
.evidence-info { display: flex; min-height: 44px; min-width: 0; align-items: center; gap: 8px; padding: 6px 10px; font-size: .84rem; overflow-wrap: anywhere; }
.evidence-info svg { flex: none; }
.evidence-download { min-width: 0; min-height: 32px; text-align: left; text-decoration: underline; text-underline-offset: 3px; }
.evidence-remove { display: grid; flex: none; width: 36px; height: 36px; margin-left: auto; place-items: center; border-radius: var(--portal-control-radius, 6px); }
.evidence-remove:hover:not(:disabled) { background: #f9e7e8; color: #952328; }
</style>
