<script setup lang="ts">
const session = useSessionStore()
const emit = defineEmits<{ saved: [] }>()
type Branch = { contact: string; supportHours: string; bookingUrl: string | null } &
  Partial<Record<'name' | 'barangay' | 'address' | 'policy' | 'category', string>>
const branch = reactive<Branch>({ contact: '', supportHours: '', bookingUrl: '' })
const original = shallowRef<Branch>()
const categories = {
  ACCOMMODATION: 'Accommodation',
  FOOD_AND_DINING: 'Food & Dining',
  TOURS_AND_ACTIVITIES: 'Tours & Activities',
  TRANSPORTATION_AND_RENTALS: 'Transportation & Rentals',
}
const loading = ref(true)
const loaded = ref(false)
const saving = ref(false)
const error = ref('')
const status = ref('')

async function load() {
  loading.value = true
  error.value = ''
  try {
    const result = await session.request<Branch>('/provider/branch')
    if (!result || typeof result.contact !== 'string' || typeof result.supportHours !== 'string' ||
        (result.bookingUrl != null && typeof result.bookingUrl !== 'string')) {
      throw new Error('The branch details returned by the server are invalid.')
    }
    const { name, barangay, address, policy, category, contact, supportHours, bookingUrl } = result
    original.value = { name, barangay, address, policy, category, contact, supportHours, bookingUrl: bookingUrl ?? null }
    Object.assign(branch, original.value, { bookingUrl: bookingUrl ?? '' })
    loaded.value = true
  } catch (problem) {
    error.value = (problem as Error).message
  } finally { loading.value = false }
}

async function save() {
  if (saving.value || !original.value) return
  error.value = status.value = ''
  const changes = Object.fromEntries(Object.entries(branch).flatMap(([key, value]) => {
    if (typeof value !== 'string') return []
    const cleaned = key === 'bookingUrl' ? value.trim() || null : value.trim()
    return cleaned === original.value?.[key as keyof Branch] ? [] : [[key, cleaned]]
  }))
  if (!Object.keys(changes).length) return
  saving.value = true
  try {
    await session.request('/provider/branch', {
      method: 'PATCH',
      body: changes,
    })
    original.value = { ...original.value, ...changes }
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
      <label v-if="branch.name !== undefined" class="grid gap-1 text-sm font-bold">Branch name
        <input v-model="branch.name" class="portal-input" maxlength="200" required :disabled="saving">
      </label>
      <label v-if="branch.barangay !== undefined" class="grid gap-1 text-sm font-bold">Barangay
        <input v-model="branch.barangay" class="portal-input" maxlength="200" required :disabled="saving">
      </label>
      <label v-if="branch.address !== undefined" class="grid gap-1 text-sm font-bold">Address
        <input v-model="branch.address" class="portal-input" maxlength="200" required :disabled="saving">
      </label>
      <label v-if="branch.category !== undefined" class="grid gap-1 text-sm font-bold">Service category
        <select v-model="branch.category" class="portal-input" required :disabled="saving">
          <option v-for="(label, category) in categories" :key="category" :value="category">{{ label }}</option>
        </select>
      </label>
      <label class="grid gap-1 text-sm font-bold">Contact
        <input v-model="branch.contact" class="portal-input" maxlength="200" required :disabled="saving">
      </label>
      <label class="grid gap-1 text-sm font-bold">Support hours
        <input v-model="branch.supportHours" class="portal-input" maxlength="200" required :disabled="saving">
      </label>
      <label class="grid gap-1 text-sm font-bold">Booking URL (optional)
        <input v-model="branch.bookingUrl" class="portal-input" type="url" maxlength="1000" :disabled="saving">
      </label>
      <label v-if="branch.policy !== undefined" class="grid gap-1 text-sm font-bold">Branch booking policy
        <textarea v-model="branch.policy" class="portal-input" rows="3" maxlength="3000" required />
      </label>
      <div><button type="submit" class="portal-settings-save" :disabled="saving">{{ saving ? 'Saving…' : 'Save branch details' }}</button></div>
    </form>
    <p v-if="error" role="alert">{{ error }} <button type="button" class="work-link" @click="load">Reload</button></p>
    <p v-if="status" role="status">{{ status }}</p>
  </section>
</template>
