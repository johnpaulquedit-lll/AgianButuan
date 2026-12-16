<script setup lang="ts">
type Member = { id: string; name: string; email: string; role: string }
const session = useSessionStore()
const members = ref<Member[]>([])
const offset = ref(0)
const limit = 50
const loading = ref(false)
const pending = ref('')
const error = ref('')
const status = ref('')
const confirmation = ref<{ member: Member; active: boolean }>()
const groups = computed(() => {
  const labels: Record<string, string> = {
    TOURIST: 'Tourists', PROVIDER: 'Tourism service providers',
    COORDINATOR: 'Booking coordinators', ADMIN: 'Administrators',
  }
  const roles = [...new Set(members.value.map(member => member.role))]
  roles.sort((a, b) => {
    const order = ['TOURIST', 'PROVIDER', 'COORDINATOR', 'ADMIN']
    return (order.indexOf(a) < 0 ? order.length : order.indexOf(a)) -
      (order.indexOf(b) < 0 ? order.length : order.indexOf(b)) || a.localeCompare(b)
  })
  return roles.map(role => ({ role, label: labels[role] ?? role, members: members.value.filter(member => member.role === role) }))
})

async function load() {
  loading.value = true
  error.value = ''
  try {
    const result = await session.request<unknown>(`/admin/users?offset=${offset.value}&limit=${limit}`)
    if (!Array.isArray(result) || !result.every((item: Member) =>
      typeof item?.id === 'string' && typeof item.name === 'string' &&
      typeof item.email === 'string' && typeof item.role === 'string')) {
      throw new Error('The server returned an unsupported account list.')
    }
    members.value = result
  } catch (problem) {
    error.value = (problem as Error).message
  } finally { loading.value = false }
}

async function changeStatus() {
  const choice = confirmation.value
  if (!choice || pending.value) return
  pending.value = choice.member.id
  error.value = status.value = ''
  try {
    await session.request(`/admin/users/${encodeURIComponent(choice.member.id)}/status`, {
      method: 'PATCH', body: { active: choice.active },
    })
    confirmation.value = undefined
    status.value = `${choice.member.name}: ${choice.active ? 'reactivation' : 'deactivation'} recorded.`
    await load()
  } catch (problem) {
    error.value = (problem as Error).message
  } finally { pending.value = '' }
}

function page(delta: number) {
  offset.value = Math.max(0, offset.value + delta * limit)
  void load()
}

onMounted(load)
</script>

<template>
  <section class="portal-card portal-panel border grid gap-3" aria-labelledby="accounts-title">
    <h2 id="accounts-title" class="font-bold">Manage accounts</h2>
    <p v-if="error" role="alert">{{ error }} <button type="button" class="work-link" @click="load">Retry</button></p>
    <p v-if="status" role="status">{{ status }}</p>
    <p v-if="loading" role="status">Loading accounts…</p>
    <p v-else-if="!members.length && !error">No accounts on this page.</p>
    <p v-if="members.length" class="text-sm">Accounts are grouped by role on this page.</p>
    <section v-for="group in groups" :key="group.role" class="grid gap-2">
      <h3 class="font-bold">{{ group.label }}</h3>
      <ul class="grid gap-3">
        <li v-for="member in group.members" :key="member.id" class="rounded-lg border border-line p-3">
          <strong>{{ member.name }}</strong>
          <p>{{ member.email }} · {{ member.role }}</p>
          <div v-if="member.role !== 'ADMIN'" class="mt-2 flex flex-wrap gap-3">
            <button type="button" class="work-link" :disabled="loading || !!pending" @click="confirmation = { member, active: false }">Deactivate</button>
            <button type="button" class="work-link" :disabled="loading || !!pending" @click="confirmation = { member, active: true }">Reactivate</button>
          </div>
        </li>
      </ul>
    </section>
    <div class="flex gap-3">
      <button type="button" class="work-link" :disabled="loading || offset === 0" @click="page(-1)">Previous</button>
      <button type="button" class="work-link" :disabled="loading || members.length < limit" @click="page(1)">Next</button>
    </div>
    <div v-if="confirmation" role="alert" class="grid gap-2 rounded-lg border border-line p-3">
      <p>{{ confirmation.active ? 'Reactivate' : 'Deactivate' }} {{ confirmation.member.name }}?</p>
      <div class="flex gap-3">
        <button type="button" class="portal-settings-save" :disabled="!!pending" @click="changeStatus">Confirm</button>
        <button type="button" class="work-link" :disabled="!!pending" @click="confirmation = undefined">Cancel</button>
      </div>
    </div>
  </section>
</template>
