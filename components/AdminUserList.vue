<script setup lang="ts">
import { RefreshCw } from '@lucide/vue'
import { label } from '~/utils/forms'

type MemberRole = 'TOURIST' | 'PROVIDER' | 'COORDINATOR'
type Member = { id: string; name: string; email: string; role: MemberRole }
type Profile = Member & {
  phone: string | null
  location: string | null
  bio: string | null
  branch: { name: string; address: string; barangay: string; contact: string; supportHours: string; policy: string } | null
  linkedCoordinatorProfileUserId: { available: boolean; payoutReady: boolean; affiliations: string | null } | null
}

const session = useSessionStore()
const emit = defineEmits<{ changed: [] }>()
const role = ref<MemberRole>('TOURIST')
const roles: { value: MemberRole; title: string }[] = [
  { value: 'TOURIST', title: 'Tourists' },
  { value: 'PROVIDER', title: 'Providers' },
  { value: 'COORDINATOR', title: 'Coordinators' },
]
const members = ref<Member[]>([])
const loading = ref(false)
const error = ref('')
const selected = ref<Member>()
const profile = ref<Profile>()
const loadingProfile = ref(false)
const profileError = ref('')
const pictureError = ref('')
const coverError = ref('')
const pictureUrl = ref('')
const coverUrl = ref('')
const confirmingRemoval = ref(false)
const removing = ref(false)
const removeError = ref('')
const removalStatus = ref('')
let requestId = 0
const filtered = computed(() => members.value.filter(member => member.role === role.value))

async function load() {
  loading.value = true
  error.value = ''
  try { members.value = await session.request<Member[]>('/admin/users') }
  catch (problem) { error.value = (problem as Error).message }
  finally { loading.value = false }
}

function closeProfile() {
  requestId++
  selected.value = undefined
  profile.value = undefined
  confirmingRemoval.value = false
  removeError.value = ''
  if (pictureUrl.value) URL.revokeObjectURL(pictureUrl.value)
  if (coverUrl.value) URL.revokeObjectURL(coverUrl.value)
  pictureUrl.value = coverUrl.value = ''
}

async function removeUser() {
  if (!selected.value || removing.value) return
  const member = selected.value
  const current = requestId
  removing.value = true
  removeError.value = ''
  try {
    await session.request(`/admin/users/${encodeURIComponent(member.id)}`, { method: 'DELETE' })
    members.value = members.value.filter(row => row.id !== member.id)
    if (selected.value?.id === member.id) closeProfile()
    removalStatus.value = `${member.name}'s account was deactivated.`
    emit('changed')
  } catch (problem) {
    if (requestId === current) removeError.value = (problem as Error).message
    else error.value = `Could not deactivate ${member.name}: ${(problem as Error).message}`
  }
  finally { removing.value = false }
}

async function loadPhoto(member: Member, kind: 'profile' | 'cover', current: number) {
  try {
    const blob = await session.request<Blob>(`/admin/users/${encodeURIComponent(member.id)}/${kind === 'cover' ? 'cover-photo' : 'profile-picture'}`, { binary: true })
    if (requestId !== current) return
    const url = URL.createObjectURL(blob)
    if (kind === 'cover') coverUrl.value = url
    else pictureUrl.value = url
  } catch (problem) {
    if (requestId !== current || (problem as { status?: number }).status === 404) return
    if (kind === 'cover') coverError.value = 'Cover photo could not load.'
    else pictureError.value = 'Profile picture could not load.'
  }
}

async function openProfile(member: Member) {
  closeProfile()
  const current = requestId
  selected.value = member
  loadingProfile.value = true
  profileError.value = pictureError.value = coverError.value = ''
  try {
    const result = await session.request<Profile>(`/admin/users/${encodeURIComponent(member.id)}`)
    if (requestId !== current) return
    profile.value = result
    await Promise.all([
      loadPhoto(result, 'profile', current),
      ...(result.role === 'PROVIDER' ? [loadPhoto(result, 'cover', current)] : []),
    ])
  } catch (problem) {
    if (requestId === current) profileError.value = (problem as Error).message
  } finally { if (requestId === current) loadingProfile.value = false }
}

onMounted(() => { void load() })
onBeforeUnmount(closeProfile)
</script>

<template>
  <div class="grid gap-3">
    <p v-if="removalStatus" class="work-panel p-4 text-sm text-emerald-700" role="status">{{ removalStatus }}</p>
    <div class="profile-selection" role="group" aria-label="User categories">
      <button v-for="option in roles" :key="option.value" type="button" class="profile-option"
        :class="{ 'is-selected': role === option.value }" :aria-pressed="role === option.value"
        @click="role = option.value">{{ option.title }}</button>
    </div>
    <section class="work-panel" :aria-busy="loading">
      <header class="work-panel-heading">
        <h2 class="work-section-title">{{ roles.find(option => option.value === role)?.title }}</h2>
        <button type="button" class="work-icon-button" aria-label="Refresh user list" :disabled="loading" @click="load"><RefreshCw :size="17" /></button>
      </header>
      <p v-if="error" class="error-text p-4" role="alert">{{ error }} <button type="button" class="work-link" @click="load">Retry</button></p>
      <p v-else-if="loading && !members.length" class="work-loading" role="status">Loading users…</p>
      <p v-else-if="!filtered.length" class="p-5 text-sm text-slate-600">No approved users in this category.</p>
      <ul v-else class="work-records">
        <li v-for="member in filtered" :key="member.id" class="admin-user-row">
          <div class="min-w-0"><strong class="block break-words text-sm text-[#172B52]">{{ member.name }}</strong><span class="break-words text-xs text-slate-600">{{ member.email }}</span></div>
          <button type="button" class="profile-option" :aria-label="`View profile of ${member.name}`" @click="openProfile(member)">View profile</button>
        </li>
      </ul>
    </section>

    <WorkspaceDialog v-if="selected" :title="selected.name" @close="closeProfile">
      <p v-if="loadingProfile && !profile" class="text-sm text-slate-600" role="status">Loading profile…</p>
      <p v-if="profileError" class="error-text" role="alert">{{ profileError }}</p>
      <template v-if="profile">
        <div v-if="profile.role === 'PROVIDER'" class="admin-cover">
          <img v-if="coverUrl" :src="coverUrl" :alt="`Cover photo of ${profile.name}`" class="profile-cover-image">
        </div>
        <div class="mt-3 flex items-center gap-3">
          <div class="profile-portrait">
            <img v-if="pictureUrl" :src="pictureUrl" :alt="`Profile picture of ${profile.name}`" class="size-full object-cover">
            <span v-else aria-hidden="true">{{ profile.name.trim().charAt(0).toUpperCase() }}</span>
          </div>
          <div><h3 class="work-section-title">{{ profile.name }}</h3><p class="mt-1 text-sm text-slate-600">{{ label(profile.role) }}</p></div>
        </div>
        <p v-if="pictureError" class="error-text mt-2" role="alert">{{ pictureError }}</p>
        <p v-if="coverError" class="error-text mt-2" role="alert">{{ coverError }}</p>
        <dl class="profile-fields">
          <div><dt>Email address</dt><dd>{{ profile.email }}</dd></div>
          <div v-if="profile.role !== 'PROVIDER' && profile.phone"><dt>Phone number</dt><dd>{{ profile.phone }}</dd></div>
          <div v-if="profile.role !== 'PROVIDER' && profile.location"><dt>Location</dt><dd>{{ profile.location }}</dd></div>
          <div v-if="profile.bio"><dt>About me</dt><dd class="whitespace-pre-line">{{ profile.bio }}</dd></div>
        </dl>
        <section v-if="profile.branch" class="mt-5">
          <h3 class="work-section-title">Business details</h3>
          <dl class="profile-fields">
            <div><dt>Branch name</dt><dd>{{ profile.branch.name }}</dd></div>
            <div><dt>Location</dt><dd>{{ [profile.branch.address, profile.branch.barangay].filter(Boolean).join(', ') }}</dd></div>
            <div><dt>Branch contact</dt><dd>{{ profile.branch.contact }}</dd></div>
            <div v-if="profile.branch.supportHours"><dt>Support hours</dt><dd>{{ profile.branch.supportHours }}</dd></div>
            <div v-if="profile.branch.policy"><dt>Booking policy</dt><dd class="whitespace-pre-line">{{ profile.branch.policy }}</dd></div>
          </dl>
        </section>
        <section v-if="profile.linkedCoordinatorProfileUserId" class="mt-5">
          <h3 class="work-section-title">Coordinator settings</h3>
          <dl class="profile-fields">
            <div><dt>Availability</dt><dd>{{ profile.linkedCoordinatorProfileUserId.available ? 'Available' : 'Unavailable' }}</dd></div>
            <div><dt>Payout readiness</dt><dd>{{ profile.linkedCoordinatorProfileUserId.payoutReady ? 'Ready' : 'Pending' }}</dd></div>
            <div v-if="profile.linkedCoordinatorProfileUserId.affiliations"><dt>Affiliations</dt><dd>{{ profile.linkedCoordinatorProfileUserId.affiliations }}</dd></div>
          </dl>
        </section>
        <div class="mt-5 border-t border-slate-200 pt-4">
          <button v-if="!confirmingRemoval" type="button" class="admin-reject" @click="confirmingRemoval = true">Delete account</button>
          <div v-else class="grid gap-3">
            <p class="font-semibold text-slate-800">Are you sure to delete these Account?</p>
            <p class="text-sm text-slate-600">This deactivates the account and prevents sign-in. Existing records remain, but ongoing work may be affected.</p>
            <p v-if="removeError" class="error-text" role="alert">{{ removeError }}</p>
            <div class="flex flex-wrap gap-3">
              <button type="button" class="profile-option" :disabled="removing" @click="confirmingRemoval = false; removeError = ''">Cancel</button>
              <button type="button" class="admin-reject" :disabled="removing" @click="removeUser">{{ removing ? 'Deactivating…' : 'Confirm deletion' }}</button>
            </div>
          </div>
        </div>
      </template>
    </WorkspaceDialog>
  </div>
</template>
