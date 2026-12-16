<script setup lang="ts">
const session = useSessionStore()
const emit = defineEmits<{ saved: [] }>()
const branch = reactive({ contact: '', supportHours: '', bookingUrl: '' })
const loading = ref(true)
const loaded = ref(false)
const saving = ref(false)
const error = ref('')
const status = ref('')

async function load() {
  loading.value = true
  error.value = ''
  try {
    const result = await session.request<{ contact: string; supportHours: string; bookingUrl: string | null }>('/provider/branch')
    if (!result || typeof result.contact !== 'string' || typeof result.supportHours !== 'string' ||
        (result.bookingUrl != null && typeof result.bookingUrl !== 'string')) {
      throw new Error('The branch details returned by the server are invalid.')
    }
    Object.assign(branch, { contact: result.contact, supportHours: result.supportHours, bookingUrl: result.bookingUrl ?? '' })
    loaded.value = true
  } catch (problem) {
    error.value = (problem as Error).message
  } finally { loading.value = false }
}

async function save() {
  if (saving.value) return
  saving.value = true
  error.value = status.value = ''
  try {
    await session.request('/provider/branch', {
      method: 'PATCH',
      body: { contact: branch.contact.trim(), supportHours: branch.supportHours.trim(), bookingUrl: branch.bookingUrl.trim() || null },
    })
    await session.refresh()
    status.value = 'Branch details saved.'
    emit('saved')
  } catch (problem) {
    error.value = (problem as Error).message
  } finally { saving.value = false }
}

onMounted(load)
</script>

<template>
  <section class="portal-card portal-panel border grid gap-3" aria-labelledby="branch-settings-title">
    <h2 id="branch-settings-title" class="font-bold">Branch details</h2>
    <p v-if="loading" role="status">Loading branch details…</p>
    <form v-else-if="loaded" class="grid gap-3" @submit.prevent="save">
      <label class="grid gap-1 text-sm font-bold">Contact
        <input v-model="branch.contact" class="portal-input" maxlength="200" required :disabled="saving">
      </label>
      <label class="grid gap-1 text-sm font-bold">Support hours
        <input v-model="branch.supportHours" class="portal-input" maxlength="200" :disabled="saving">
      </label>
      <label class="grid gap-1 text-sm font-bold">Booking URL (optional)
        <input v-model="branch.bookingUrl" class="portal-input" type="url" maxlength="1000" :disabled="saving">
      </label>
      <div><button type="submit" class="portal-settings-save" :disabled="saving">{{ saving ? 'Saving…' : 'Save branch details' }}</button></div>
    </form>
    <p v-if="error" role="alert">{{ error }} <button type="button" class="work-link" @click="load">Reload</button></p>
    <p v-if="status" role="status">{{ status }}</p>
  </section>
</template>
