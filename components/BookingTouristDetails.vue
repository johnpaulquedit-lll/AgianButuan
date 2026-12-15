<script setup lang="ts">
const props = defineProps<{ bookingId: string; tourist: { name: string; email: string; phone?: string | null } }>()
const session = useSessionStore()
const pictureUrl = ref('')
const error = ref('')
const loading = ref(false)
const initials = computed(() => props.tourist.name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase())
let disposed = false

async function loadPicture() {
  loading.value = true
  error.value = ''
  try {
    const picture = await session.request<Blob>(`/bookings/${encodeURIComponent(props.bookingId)}/tourist-picture`, { binary: true })
    if (!disposed) pictureUrl.value = URL.createObjectURL(picture)
  } catch (problem) {
    if ((problem as { status?: number }).status !== 404) error.value = 'Tourist profile picture could not load.'
  } finally { loading.value = false }
}

onMounted(loadPicture)
onBeforeUnmount(() => {
  disposed = true
  if (pictureUrl.value) URL.revokeObjectURL(pictureUrl.value)
})
</script>

<template>
  <section class="mb-4 rounded-xl border border-[#e2e8f0] bg-white p-4">
    <h3 class="work-section-title">Tourist details</h3>
    <div class="mt-3 flex items-start gap-3">
      <div class="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-full bg-sky-100 font-bold text-sky-900">
        <img v-if="pictureUrl" :src="pictureUrl" :alt="tourist.name + ' profile picture'" class="h-full w-full object-cover">
        <span v-else aria-hidden="true">{{ initials }}</span>
      </div>
      <dl class="grid min-w-0 flex-1 gap-x-4 gap-y-1 text-xs text-slate-700 sm:grid-cols-2">
        <div><dt class="inline font-semibold text-slate-600">Name</dt><dd class="ml-1 inline">{{ tourist.name }}</dd></div>
        <div><dt class="inline font-semibold text-slate-600">Email</dt><dd class="ml-1 inline break-all">{{ tourist.email }}</dd></div>
        <div><dt class="inline font-semibold text-slate-600">Contact number</dt><dd class="ml-1 inline">{{ tourist.phone || 'Not provided' }}</dd></div>
      </dl>
    </div>
    <p v-if="error" class="error-text mt-2" role="alert">{{ error }} <button type="button" class="work-link" :disabled="loading" @click="loadPicture">Retry</button></p>
  </section>
</template>
