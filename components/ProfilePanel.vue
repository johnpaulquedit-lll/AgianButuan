<script setup lang="ts">
import { Button as UiButton } from '~/components/ui/button'
import { ShieldCheck, UserRound } from '@lucide/vue'
import type { Action } from '~/utils/workflow'
import { encodeFile, imageTypes, label } from '~/utils/forms'

const props = defineProps<{ actions: Action[] }>()
const emit = defineEmits<{ open: [action: Action] }>()
const session = useSessionStore()
const user = computed(() => session.user!)
const form = reactive({ name: '', email: '', phone: '', location: '', bio: '' })
const password = reactive({ current: '', next: '', confirm: '' })
const file = ref<File>()
const fileInput = ref<HTMLInputElement>()
const pictureUrl = ref('')
let disposed = false
const busy = ref(false)
const savingPassword = ref(false)
const error = ref('')
const status = ref('')
const passwordError = ref('')
const passwordStatus = ref('')
const coordinator = ref<{ available: boolean; payoutReady: boolean; affiliations?: string }>()
const application = ref<{ status: string }>()
const professional = computed(() => ['PROVIDER', 'COORDINATOR'].includes(user.value.role))
const initials = computed(() => user.value.name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase())

watch(user, value => {
  if (!value) return
  Object.assign(form, { name: value.name, email: value.email, phone: value.phone ?? '', location: value.location ?? '', bio: value.bio ?? '' })
}, { immediate: true })

async function loadDetails() {
  try {
    if (professional.value) application.value = await session.request('/applications/me')
    if (user.value.role === 'COORDINATOR') coordinator.value = await session.request('/coordinator/profile')
  } catch { error.value = 'Some account details could not load.' }
}
onMounted(async () => {
  void loadDetails()
  try {
    const picture = await session.request<Blob>('/users/me/profile-picture', { binary: true })
    if (!disposed) pictureUrl.value = URL.createObjectURL(picture)
  } catch (problem) {
    if ((problem as { status?: number }).status !== 404) error.value = 'Profile picture could not load.'
  }
})
onBeforeUnmount(() => {
  disposed = true
  if (pictureUrl.value) URL.revokeObjectURL(pictureUrl.value)
})

async function saveProfile() {
  if (busy.value) return
  busy.value = true; error.value = status.value = ''
  try {
    const payload = { name: form.name, phone: form.phone, location: form.location, bio: form.bio }
    await session.updateProfile(payload)
    status.value = 'Your profile has been updated.'
    if (file.value) {
      try {
        const selected = file.value
        const base64 = await encodeFile(selected, imageTypes)
        await session.request('/users/me/profile-picture', { method: 'PUT', body: { mimeType: selected.type, base64 } })
        if (!disposed) {
          if (pictureUrl.value) URL.revokeObjectURL(pictureUrl.value)
          pictureUrl.value = URL.createObjectURL(selected)
        }
        file.value = undefined
        if (fileInput.value) fileInput.value.value = ''
      } catch (problem) {
        error.value = `Profile details were saved, but the picture was not: ${(problem as Error).message}`
      }
    }
  } catch (problem) { error.value = (problem as Error).message }
  finally { busy.value = false }
}

async function changePassword() {
  if (savingPassword.value) return
  passwordError.value = passwordStatus.value = ''
  if (password.next.length < 12) { passwordError.value = 'Use at least 12 characters for your new password.'; return }
  if (password.next !== password.confirm) { passwordError.value = 'The new passwords do not match.'; return }
  savingPassword.value = true
  try {
    await session.request('/auth/change-password', { method: 'POST', body: { currentPassword: password.current, newPassword: password.next } })
    Object.assign(password, { current: '', next: '', confirm: '' })
    passwordStatus.value = 'Your password has been changed successfully.'
  } catch (problem) { passwordError.value = (problem as Error).message }
  finally { savingPassword.value = false }
}

function actionFor(name: string) { return props.actions.find(action => action.label === name) }
function open(name: string) {
  const action = actionFor(name)
  if (!action) return
  if (name === 'Coordinator availability' && coordinator.value) {
    const { available, payoutReady, affiliations } = coordinator.value
    emit('open', { ...action, body: { available, payoutReady, providerAffiliations: affiliations?.split(',').filter(Boolean) ?? [] } })
  } else emit('open', action)
}
function formatDate(value?: string | null) { return value ? new Date(value).toLocaleDateString('en-PH', { dateStyle: 'medium' }) : 'Unavailable' }
</script>

<template>
  <div class="grid gap-3">
    <section class="work-panel profile-summary">
      <div class="profile-portrait">
        <img v-if="pictureUrl" :src="pictureUrl" alt="Your profile picture" class="size-full object-cover">
        <span v-else aria-hidden="true">{{ initials }}</span>
      </div>
      <div class="min-w-0 flex-1">
        <h2 class="break-words text-xl font-extrabold text-[#0D2E3D]">{{ user.name }}</h2>
        <p class="mt-1 text-sm text-slate-600">{{ label(user.role) }} · {{ label(user.approval) }}</p>
        <p v-if="user.bio" class="mt-2 max-w-2xl text-sm text-slate-600">{{ user.bio }}</p>
      </div>
    </section>

    <div class="profile-grid">
      <section class="work-panel profile-card">
        <header class="mb-3 flex items-center gap-2"><UserRound :size="18" class="text-[#236781]"/><h2 class="work-section-title">Personal information</h2></header>
        <form class="grid gap-3" @submit.prevent="saveProfile">
          <label class="workspace-field">Full name<input v-model="form.name" autocomplete="name" required></label>
          <label class="workspace-field">Email address<input :value="form.email" type="email" autocomplete="email" readonly><span class="text-xs text-slate-500">Email changes require a separate verification process.</span></label>
          <label class="workspace-field">Phone number<input v-model="form.phone" autocomplete="tel" placeholder="+63 9xx xxx xxxx"></label>
          <label class="workspace-field">Location<input v-model="form.location" placeholder="City or municipality"></label>
          <label class="workspace-field">About me<textarea v-model="form.bio" rows="3" placeholder="A short introduction"></textarea></label>
          <label class="workspace-field">Profile picture (JPEG, PNG or WebP · max 1 MiB)
            <input id="profile-picture" ref="fileInput" type="file" accept="image/jpeg,image/png,image/webp" @change="file = ($event.target as HTMLInputElement).files?.[0]">
          </label>
          <div class="flex flex-wrap items-center gap-2">
            <UiButton class="work-primary" :disabled="busy">{{ busy ? 'Saving…' : 'Save profile' }}</UiButton>
            <span v-if="file" class="text-xs text-slate-500">{{ file.name }}</span>
          </div>
          <p v-if="error" class="error-text" role="alert">{{ error }}</p>
          <p v-if="status" class="text-sm text-emerald-700" role="status">{{ status }}</p>
        </form>
      </section>

      <section class="work-panel profile-card">
        <header class="mb-3 flex items-center gap-2"><ShieldCheck :size="18" class="text-[#236781]"/><h2 class="work-section-title">Password and account security</h2></header>
        <form class="grid gap-3" @submit.prevent="changePassword">
          <label class="workspace-field">Current password<input v-model="password.current" type="password" autocomplete="current-password" required></label>
          <label class="workspace-field">New password<input v-model="password.next" type="password" autocomplete="new-password" minlength="12" required></label>
          <label class="workspace-field">Confirm new password<input v-model="password.confirm" type="password" autocomplete="new-password" minlength="12" required></label>
          <div><UiButton class="work-primary" :disabled="savingPassword">{{ savingPassword ? 'Updating…' : 'Change password' }}</UiButton></div>
          <p v-if="passwordError" class="error-text" role="alert">{{ passwordError }}</p>
          <p v-if="passwordStatus" class="text-sm text-emerald-700" role="status">{{ passwordStatus }}</p>
        </form>
      </section>

      <section class="work-panel profile-card">
        <h2 class="work-section-title">Account and agreements</h2>
        <dl class="profile-fields">
          <div><dt>Account type</dt><dd>{{ label(user.role) }}</dd></div>
          <div><dt>Account status</dt><dd>{{ label(application?.status || user.approval) }}</dd></div>
          <div><dt>Email verified</dt><dd>{{ formatDate(user.verifiedAt) }}</dd></div>
          <div><dt>Accepted terms</dt><dd>{{ user.agreementVersion || 'Unavailable' }}</dd></div>
          <div v-if="user.reviewNote"><dt>Reviewer feedback</dt><dd>{{ user.reviewNote }}</dd></div>
        </dl>
        <div class="mt-4 flex flex-wrap gap-3">
          <button type="button" class="work-link" @click="open('Agreement history')">Agreement history</button>
          <button v-if="actionFor('Accept new terms')" type="button" class="work-link" @click="open('Accept new terms')">Review current terms</button>
          <button v-if="professional" type="button" class="work-link" @click="open('My application')">View application</button>
          <button v-if="application && ['NEEDS_REVISION', 'REJECTED'].includes(application.status)" type="button" class="work-link" @click="open('Revise application')">Revise application</button>
        </div>
      </section>

      <section v-if="user.branch" class="work-panel profile-card">
        <h2 class="work-section-title">Business details</h2>
        <dl class="profile-fields">
          <div><dt>Branch name</dt><dd>{{ user.branch.name }}</dd></div>
          <div><dt>Address</dt><dd>{{ [user.branch.address, user.branch.barangay].filter(Boolean).join(', ') }}</dd></div>
          <div><dt>Contact</dt><dd>{{ user.branch.contact }}</dd></div>
          <div><dt>Support hours</dt><dd>{{ user.branch.supportHours }}</dd></div>
        </dl>
        <NuxtLink class="work-link mt-4" to="/workspace/listings">Manage my listings</NuxtLink>
      </section>

      <section v-if="coordinator" class="work-panel profile-card">
        <h2 class="work-section-title">Coordinator settings</h2>
        <dl class="profile-fields"><div><dt>Assignments</dt><dd>{{ coordinator.available ? 'Available' : 'Unavailable' }}</dd></div><div><dt>Payout readiness</dt><dd>{{ coordinator.payoutReady ? 'Ready' : 'Pending' }}</dd></div></dl>
        <button type="button" class="work-link mt-4" @click="open('Coordinator availability')">Edit availability</button>
      </section>
    </div>
  </div>
</template>
