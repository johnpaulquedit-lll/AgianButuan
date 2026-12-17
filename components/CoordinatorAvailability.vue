<script setup lang="ts">
type Profile = { available: boolean; payoutReady: boolean; affiliations?: string | null }
const props = defineProps<{
  profile: Profile
  providers: { id: string; name: string }[]
}>()
const emit = defineEmits<{ saved: [profile: Profile] }>()
const session = useSessionStore()
const form = reactive({ available: false, payoutReady: false, providerAffiliations: [] as string[] })
const busy = ref(false)
const error = ref('')
const status = ref('')
const choices = computed(() => {
  const inactive = form.providerAffiliations.filter(id => !props.providers.some(provider => provider.id === id))
  return [...props.providers, ...inactive.map(id => ({ id, name: `Unlisted branch (${id})` }))]
})
watch(() => props.profile, profile => Object.assign(form, {
  available: profile.available,
  payoutReady: profile.payoutReady,
  providerAffiliations: profile.affiliations?.split(',').map(id => id.trim()).filter(Boolean) ?? [],
}), { immediate: true })

async function save() {
  if (busy.value) return
  error.value = status.value = ''
  if (form.providerAffiliations.length > 25) {
    error.value = 'Select up to 25 provider affiliations.'
    return
  }
  const token = session.token
  busy.value = true
  try {
    const profile = await session.request<Profile>('/coordinator/profile', { method: 'PATCH', body: form })
    if (session.token !== token) return
    emit('saved', profile)
    status.value = 'Availability, payout readiness, and affiliations saved.'
  } catch (problem) {
    error.value = (problem as Error).message || 'Could not save your availability.'
  } finally { busy.value = false }
}
</script>

<template>
  <form class="grid gap-4 text-sm" @submit.prevent="save">
    <fieldset class="grid gap-3" :disabled="busy">
      <label class="flex items-center gap-2 font-bold"><input v-model="form.available" type="checkbox"> Available for new coordination cases</label>
      <label class="flex items-center gap-2 font-bold"><input v-model="form.payoutReady" type="checkbox"> Ready to receive test payouts</label>
    </fieldset>
    <fieldset class="grid gap-2" :disabled="busy">
      <legend class="mb-2 font-bold">Provider affiliations</legend>
      <p class="text-ink">Select the branches you are affiliated with. To avoid conflicts of interest, cases involving any of these branches are excluded from your assignments.</p>
      <p v-if="!choices.length">There are no branches to select.</p>
      <label v-for="provider in choices" :key="provider.id" class="flex items-center gap-2">
        <input v-model="form.providerAffiliations" type="checkbox" :value="provider.id"> {{ provider.name }}
      </label>
    </fieldset>
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-if="status" role="status">{{ status }}</p>
    <div><button class="portal-settings-save" type="submit" :disabled="busy">Save availability</button></div>
  </form>
</template>
