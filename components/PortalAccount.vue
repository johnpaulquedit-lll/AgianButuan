<script setup lang="ts">
import { Camera, UserRound, X } from '@lucide/vue'
import { useSessionStore } from '~/stores/session'
import { encodeFile, imageLimit, imageTypes } from '~/utils/forms'

const props = defineProps<{ name: string; email: string }>()
const session = useSessionStore()
const picturePath = '/users/me/profile-picture'
const dialog = ref<HTMLDialogElement>()
const fileInput = ref<HTMLInputElement>()
const pictureUrl = ref('')
const previewUrl = ref('')
const selected = shallowRef<File>()
const loading = ref(false)
const saving = ref(false)
const loadError = ref('')
const error = ref('')
const status = ref('')
let disposed = false

const initials = computed(() => props.name.trim().split(/\s+/).slice(0, 2)
  .map(word => Array.from(word)[0]).join('').toUpperCase())

defineExpose({ openEditor, pictureUrl, initials })

function setPicture(picture?: Blob) {
  if (pictureUrl.value) URL.revokeObjectURL(pictureUrl.value)
  pictureUrl.value = picture ? URL.createObjectURL(picture) : ''
}

function clearSelection(resetInput = true) {
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
  previewUrl.value = ''
  selected.value = undefined
  if (resetInput && fileInput.value) fileInput.value.value = ''
}

async function loadPicture() {
  if (loading.value) return
  const token = session.token
  loading.value = true
  loadError.value = ''
  try {
    const image = await session.request<Blob>(picturePath, { binary: true })
    if (!disposed && token === session.token && image && imageTypes.includes(image.type)) setPicture(image)
  } catch (problem) {
    if ((problem as { status?: number }).status !== 404) loadError.value = 'Your current picture could not load.'
  } finally {
    loading.value = false
  }
}

function openEditor() {
  status.value = error.value = ''
  if (loadError.value) void loadPicture()
  dialog.value?.showModal()
}

function closeEditor() {
  if (saving.value) return
  clearSelection()
  dialog.value?.close()
}

function selectPicture(event: Event) {
  const input = event.currentTarget as HTMLInputElement
  const file = input.files?.[0]
  clearSelection(false)
  error.value = ''
  if (!file) return
  if (!imageTypes.includes(file.type) || !file.size || file.size > imageLimit) {
    input.value = ''
    error.value = 'Choose a JPEG, PNG, or WebP image up to 1 MiB.'
    return
  }
  selected.value = file
  previewUrl.value = URL.createObjectURL(file)
}

async function updatePicture(method: 'PUT' | 'DELETE') {
  if (loading.value || saving.value) return
  const token = session.token
  const file = selected.value
  if (!token || (method === 'PUT' && !file)) return
  saving.value = true
  error.value = ''
  try {
    const body = method === 'PUT' && file ? { mimeType: file.type, base64: await encodeFile(file, imageTypes) } : undefined
    if (disposed || token !== session.token) return
    await session.request(picturePath, { method, body })
    if (disposed || token !== session.token) return
    setPicture(method === 'PUT' ? file : undefined)
    loadError.value = ''
    status.value = method === 'PUT' ? 'Profile picture updated.' : 'Profile picture removed.'
  } catch (problem) {
    error.value = (problem as Error).message
    return
  } finally {
    saving.value = false
  }
  closeEditor()
}

onMounted(loadPicture)
onBeforeUnmount(() => {
  disposed = true
  dialog.value?.close()
  setPicture()
  clearSelection()
})
</script>

<template>
  <div class="portal-account">
    <div class="portal-account-summary">
      <span class="portal-avatar" aria-hidden="true">
        <img v-if="pictureUrl" :src="pictureUrl" alt="" @error="setPicture()">
        <UserRound v-else :size="32" />
      </span>
      <span class="portal-account-text">
        <strong>{{ name }}</strong>
        <small>{{ email }}</small>
      </span>
    </div>

    <dialog ref="dialog" class="portal-dialog portal-picture-dialog" aria-labelledby="portal-picture-title" @cancel.prevent="closeEditor">
      <div class="flex items-start justify-between gap-3">
        <h2 id="portal-picture-title" class="text-xl font-extrabold">Edit profile picture</h2>
        <button type="button" aria-label="Close dialog" class="portal-dialog-close" :disabled="saving" @click="closeEditor"><X :size="20" aria-hidden="true" /></button>
      </div>
      <form class="mt-4 grid gap-4" :aria-busy="saving" @submit.prevent="updatePicture('PUT')">
        <div class="portal-picture-preview">
          <span class="portal-avatar">
            <img v-if="previewUrl || pictureUrl" :src="previewUrl || pictureUrl" alt="Profile picture preview">
            <span v-else aria-hidden="true">{{ initials }}</span>
          </span>
          <div>
            <p class="font-bold">{{ name }}</p>
            <p class="text-sm text-ink">JPEG, PNG, or WebP up to 1 MiB.</p>
          </div>
        </div>
        <label class="grid gap-2 text-sm font-bold">
          Choose a picture
          <input ref="fileInput" class="portal-picture-file" type="file" :accept="imageTypes.join(',')" :disabled="saving" @change="selectPicture">
        </label>
        <p v-if="loading" class="text-sm text-ink" role="status">Loading your current picture…</p>
        <p v-if="error || loadError" class="text-sm text-red-800" role="alert">{{ error || loadError }}</p>
        <div class="flex flex-wrap items-center justify-end gap-2">
          <button v-if="pictureUrl && !selected" type="button" class="portal-picture-remove" :disabled="loading || saving" @click="updatePicture('DELETE')">Remove picture</button>
          <button type="button" class="portal-button portal-picture-secondary" data-kind="secondary" :disabled="saving" @click="closeEditor">Cancel</button>
          <button type="submit" class="portal-button portal-picture-primary" data-kind="primary" :disabled="loading || saving || !selected">
            <Camera :size="17" aria-hidden="true" /> {{ saving ? 'Saving…' : 'Save picture' }}
          </button>
        </div>
      </form>
    </dialog>
    <p class="sr-only" role="status">{{ status }}</p>
  </div>
</template>
