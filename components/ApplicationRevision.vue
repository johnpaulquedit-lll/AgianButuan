<script setup lang="ts">
import { applicationImageCount, applicationImageReference, isApplicationImageReference } from '~/utils/application-images'
import { imageTypes } from '~/utils/forms'

const props = defineProps<{ background: string; references: string[] }>()
const emit = defineEmits<{ saved: [] }>()
const session = useSessionStore()
const background = ref(props.background)
const attachments = ref(props.references.map((reference, index) => ({ reference, name: `Attachment ${index + 1}` })))
const preparing = ref(false)
const saving = ref(false)
const error = ref('')

async function addImages(event: Event) {
  const input = event.currentTarget as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''
  if (!files.length) return
  error.value = ''
  if (attachments.value.length + files.length > applicationImageCount) {
    error.value = 'Choose up to five application attachments.'
    return
  }
  preparing.value = true
  try {
    const images = await Promise.all(files.map(async file => ({
      name: file.name, reference: await applicationImageReference(file),
    })))
    attachments.value.push(...images)
  } catch (problem) {
    error.value = (problem as Error).message
  } finally { preparing.value = false }
}

async function save() {
  if (preparing.value || saving.value || !background.value.trim()) return
  const token = session.token
  saving.value = true
  error.value = ''
  try {
    await session.request('/applications/me', {
      method: 'PATCH',
      body: { background: background.value.trim(), attachmentRefs: attachments.value.map(file => file.reference) },
    })
    await session.refresh()
    if (token === session.token) emit('saved')
  } catch (problem) {
    error.value = (problem as Error).message || 'Could not resubmit the application.'
  } finally { saving.value = false }
}
</script>

<template>
  <form class="grid gap-3" @submit.prevent="save">
    <label class="grid gap-1 text-sm font-bold">Revised details or document reference
      <textarea v-model="background" class="portal-input" rows="3" maxlength="3000" required :disabled="saving" />
    </label>
    <label class="grid gap-1 text-sm font-bold">Add application images
      <input type="file" multiple :accept="imageTypes.join(',')" :disabled="saving || preparing || attachments.length >= applicationImageCount" @change="addImages">
    </label>
    <ul v-if="attachments.length" class="grid gap-2">
      <li v-for="(file, index) in attachments" :key="index" class="flex items-center gap-3 text-sm">
        <img v-if="isApplicationImageReference(file.reference)" :src="file.reference" :alt="file.name" class="size-12 rounded object-cover">
        <span>{{ file.name }}</span>
        <button type="button" class="work-link" :disabled="saving || preparing" :aria-label="`Remove ${file.name}`" @click="attachments.splice(index, 1)">Remove</button>
      </li>
    </ul>
    <p v-if="error" role="alert">{{ error }}</p>
    <div><button type="submit" class="portal-settings-save" :disabled="saving || preparing">Resubmit application</button></div>
  </form>
</template>
