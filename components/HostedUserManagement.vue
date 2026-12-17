<script setup lang="ts">
import type { Role } from '~/stores/session'

type Account = { id: string; name: string; email: string; role: Role; deactivatedAt?: string | null }
type Member = Omit<Account, 'deactivatedAt'> & { active: boolean }

const roleLabels: Record<Role, string> = {
  TOURIST: 'Tourists',
  PROVIDER: 'Tourism service providers',
  COORDINATOR: 'Booking coordinators',
  ADMIN: 'Administrators',
}
const session = useSessionStore()
const members = ref<Member[]>([])
const selectedRole = ref<Role>('TOURIST')
const activeAccounts = ref(true)
const search = ref('')
const offset = ref(0)
const pageSize = 50
const batchSize = 100
const loading = ref(false)
const pending = ref(false)
const loadError = ref('')
const actionError = ref('')
const status = ref('')
const confirmation = ref<string>()
const query = computed(() => search.value.trim().toLowerCase())
const filtered = computed(() => members.value.filter(member =>
  member.role === selectedRole.value && member.active === activeAccounts.value &&
  (member.name.toLowerCase().includes(query.value) || member.email.toLowerCase().includes(query.value))))
const visibleMembers = computed(() => filtered.value.slice(offset.value, offset.value + pageSize))
let mounted = true

async function load() {
  loading.value = true
  loadError.value = ''
  const token = session.token
  const accounts = new Map<string, Member>()
  try {
    for (let batchOffset = 0; ; batchOffset += batchSize) {
      const result = await session.request<unknown>(`/admin/users?offset=${batchOffset}&limit=${batchSize}`)
      if (!mounted || session.token !== token) return
      if (!Array.isArray(result) || !result.every((item: Account) =>
        typeof item?.id === 'string' && typeof item.name === 'string' && typeof item.email === 'string' &&
        typeof item.role === 'string' && Object.hasOwn(roleLabels, item.role) &&
        (item.deactivatedAt == null || typeof item.deactivatedAt === 'string'))) {
        throw new Error('The server returned an unsupported account list.')
      }
      for (const { id, name, email, role, deactivatedAt } of result as Account[]) {
        accounts.set(id, { id, name, email, role, active: !deactivatedAt })
      }
      if (result.length < batchSize) break
    }
    members.value = [...accounts.values()]
  } catch (problem) {
    loadError.value = (problem as Error).message
  } finally { loading.value = false }
}

function selectAccount(id?: string) {
  confirmation.value = id
  actionError.value = ''
}

async function changeStatus(member: Member) {
  if (confirmation.value !== member.id || member.role === 'ADMIN' || pending.value) return
  const active = !member.active
  pending.value = true
  actionError.value = status.value = ''
  try {
    await session.request(`/admin/users/${encodeURIComponent(member.id)}/status`, {
      method: 'PATCH', body: { active },
    })
    member.active = active
    selectAccount()
    status.value = `${member.name}: ${active ? 'reactivation' : 'deactivation'} recorded.`
  } catch (problem) {
    actionError.value = (problem as Error).message
  } finally { pending.value = false }
}

watch([selectedRole, activeAccounts, query], () => {
  offset.value = 0
  selectAccount()
})
watch(() => filtered.value.length, length => {
  const lastOffset = Math.max(0, Math.ceil(length / pageSize) - 1) * pageSize
  offset.value = Math.min(offset.value, lastOffset)
})

function page(delta: number) {
  offset.value += delta * pageSize
  selectAccount()
}

onMounted(load)
onBeforeUnmount(() => { mounted = false })
</script>

<template>
  <section class="portal-card portal-panel border grid gap-3" aria-labelledby="accounts-title">
    <h2 id="accounts-title" class="font-bold">Manage accounts</h2>
    <div class="flex flex-wrap items-end gap-x-3 gap-y-2">
      <div class="flex flex-wrap gap-2" role="group" aria-label="Account roles">
        <button v-for="(label, role) in roleLabels" :key="role" type="button"
          class="portal-filter-button"
          :aria-pressed="selectedRole === role" aria-controls="account-role-list" :disabled="pending"
          @click="selectedRole = role">{{ label }}</button>
      </div>
      <div class="flex w-full min-w-0 items-end gap-2 sm:ms-auto sm:max-w-[19rem]">
        <label class="grid min-w-0 flex-1 gap-1.5 text-sm font-bold">
          Search accounts
          <input v-model="search" type="search" placeholder="Name or email" :disabled="pending"
            class="portal-input portal-filter-input">
        </label>
        <label class="grid w-32 shrink-0 gap-1.5 text-sm font-bold">
          Account status
          <select v-model="activeAccounts" class="portal-input portal-filter-input" aria-controls="account-role-list" :disabled="pending">
            <option :value="true">Active</option>
            <option :value="false">Deactivated</option>
          </select>
        </label>
      </div>
    </div>
    <p v-if="status" role="status" class="text-sm text-emerald-800">{{ status }}</p>
    <section id="account-role-list" class="grid gap-2" aria-labelledby="account-role-title">
      <h3 id="account-role-title" class="font-bold">{{ roleLabels[selectedRole] }}</h3>
      <p v-if="loading" role="status">Loading accounts…</p>
      <p v-else-if="loadError" role="alert">{{ loadError }} <button type="button" class="font-bold underline" @click="load">Retry</button></p>
      <p v-else-if="!visibleMembers.length" role="status" class="text-sm text-ink">
        {{ query ? 'No accounts match your search.' : activeAccounts ? 'No active accounts in this role.' : 'No deactivated accounts in this role.' }}
      </p>
      <ul v-else class="grid gap-2">
        <li v-for="member in visibleMembers" :key="member.id" class="rounded-lg border border-line p-3">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <strong>{{ member.name }}</strong>
                <span v-if="!member.active" class="rounded-full bg-slate-100 px-2 py-1 text-xs font-bold text-slate-700">Deactivated</span>
              </div>
              <p class="text-sm text-ink">{{ member.email }}</p>
            </div>
            <button v-if="member.role !== 'ADMIN'" type="button" :disabled="pending" @click="selectAccount(member.id)"
              class="portal-button min-h-11 rounded-lg border border-line bg-white px-3 py-2 text-sm font-bold disabled:opacity-55"
              :class="member.active ? 'text-red-700 hover:bg-red-50' : 'text-action hover:bg-blue-50'">
              {{ member.active ? 'Deactivate' : 'Reactivate' }}
            </button>
          </div>
          <div v-if="confirmation === member.id" class="mt-3 grid gap-2 border-t border-line pt-3">
            <p role="status">{{ member.active ? 'Deactivate' : 'Reactivate' }} {{ member.name }}?</p>
            <p v-if="actionError" role="alert" class="text-sm text-red-800">{{ actionError }}</p>
            <div class="flex flex-wrap items-center gap-3">
              <button type="button" class="portal-settings-save" :disabled="pending" @click="changeStatus(member)">Confirm</button>
              <button type="button" class="portal-settings-toggle disabled:opacity-55" :disabled="pending" @click="selectAccount()">Cancel</button>
            </div>
          </div>
        </li>
      </ul>
      <div v-if="filtered.length > pageSize" class="flex flex-wrap items-center gap-2">
        <button type="button" class="portal-settings-toggle disabled:opacity-55" :disabled="pending || offset === 0" @click="page(-1)">Previous</button>
        <button type="button" class="portal-settings-toggle disabled:opacity-55" :disabled="pending || offset + pageSize >= filtered.length" @click="page(1)">Next</button>
        <p class="text-sm text-ink">{{ offset + 1 }}–{{ Math.min(offset + pageSize, filtered.length) }} of {{ filtered.length }}</p>
      </div>
    </section>
  </section>
</template>
