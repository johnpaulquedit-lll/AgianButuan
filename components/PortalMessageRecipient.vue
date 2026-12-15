<script setup lang="ts">
import { imageLimit } from '~/utils/forms'

type Recipient = { name: string; photo: string | null }
const props = defineProps<{
  name: string
  path: `/cases/${string}/messages/recipient` | `/items/${string}/messages/recipient`
}>()
const session = useSessionStore()
const recipient = shallowRef<Recipient>()
const photoFailed = ref(false)
const name = computed(() => recipient.value?.name || props.name)
const initials = computed(() => name.value.trim().split(/\s+/).slice(0, 2)
  .map(word => Array.from(word)[0]).join('').toUpperCase())
const photo = computed(() => {
  const value = recipient.value?.photo
  return !photoFailed.value && typeof value === 'string' && value.length <= 4 * Math.ceil(imageLimit / 3) + 24 &&
    /^data:image\/(?:jpeg|png|webp);base64,[a-z\d+/]+={0,2}$/i.test(value) ? value : ''
})

watch([() => props.path, () => session.token], async ([path, token], _, onCleanup) => {
  recipient.value = undefined
  photoFailed.value = false
  if (!import.meta.client || !token) return
  let active = true
  onCleanup(() => { active = false })
  try {
    const result = await session.request<Recipient>(path)
    if (active && token === session.token && typeof result?.name === 'string') recipient.value = result
  } catch {
    // The name from the case and its initials remain available.
  }
}, { immediate: true })
</script>

<template>
  <div class="message-action">
    <div class="message-recipient">
      <span class="portal-avatar" aria-hidden="true">
        <img v-if="photo" :src="photo" alt="" @error="photoFailed = true">
        <span v-else>{{ initials }}</span>
      </span>
      <strong>{{ name }}</strong>
    </div>
    <slot />
  </div>
</template>

<style scoped>
.message-action { display: flex; max-width: 100%; min-width: 0; flex-wrap: wrap; align-items: center; gap: 8px 12px; }
.message-recipient { display: flex; min-width: 0; align-items: center; gap: 8px; color: var(--color-navy); font-size: .875rem; overflow-wrap: anywhere; }
.message-recipient .portal-avatar { width: 34px; height: 34px; font-size: .75rem; }
</style>
