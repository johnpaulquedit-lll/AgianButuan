<script setup lang="ts">
import { FileText, X } from '@lucide/vue'
import type { MemberAgreement } from '~/utils/agreements'

const emit = defineEmits<{ saved: [] }>()
const session = useSessionStore()
const form = reactive({ name: '', phone: '', location: '', bio: '' })
const editing = ref<'personal' | 'payment' | null>(null)
const busy = ref(false)
const error = ref('')
const status = ref('')
const termsDialog = ref<HTMLDialogElement>()
const agreement = shallowRef<MemberAgreement>()
const termsError = ref('')
const termsBusy = ref(false)

function toggleEditor(section: 'personal' | 'payment') {
  editing.value = editing.value === section ? null : section
}

async function openTerms() {
  termsDialog.value?.showModal()
  if (termsBusy.value) return
  termsError.value = ''
  agreement.value = undefined
  termsBusy.value = true
  try {
    agreement.value = await session.request<MemberAgreement>('/agreements/me/current')
  } catch (problem) {
    termsError.value = (problem as Error).message || 'The agreement could not be loaded.'
  } finally { termsBusy.value = false }
}

watch(() => session.user, user => {
  if (user) Object.assign(form, { name: user.name, phone: user.phone ?? '', location: user.location ?? '', bio: user.bio ?? '' })
}, { immediate: true })

async function save() {
  const accountToken = session.token
  if (busy.value || !accountToken) return
  error.value = status.value = ''
  if (!form.name.trim()) {
    error.value = 'Enter your full name.'
    return
  }
  busy.value = true
  try {
    await session.updateProfile({ ...form, name: form.name.trim() })
    if (accountToken === session.token) {
      status.value = 'Profile settings saved.'
      emit('saved')
    }
  } catch (problem) {
    error.value = (problem as Error).message || 'Could not save profile settings.'
  } finally { busy.value = false }
}
</script>

<template>
  <section id="portal-profile" class="portal-stack" aria-labelledby="portal-profile-title" tabindex="-1">
    <header class="portal-page-heading"><h1 id="portal-profile-title">Profile</h1></header>
    <div class="portal-card portal-panel portal-settings border">
      <section class="portal-profile-picture-section" aria-label="Profile picture">
        <slot name="picture" />
      </section>
      <section class="portal-profile-group" aria-labelledby="portal-personal-title">
        <div class="portal-settings-header">
          <h3 id="portal-personal-title">Personal details</h3>
          <button type="button" class="portal-settings-toggle" :aria-expanded="editing === 'personal'" aria-controls="portal-profile-editor" @click="toggleEditor('personal')">
            {{ editing === 'personal' ? 'Hide personal details' : 'Edit personal details' }}
          </button>
        </div>
        <form v-show="editing === 'personal'" id="portal-profile-editor" class="portal-settings-editor grid gap-4" @submit.prevent="save">
          <fieldset class="portal-settings-fields" :disabled="busy">
            <label>Full name<input v-model="form.name" class="portal-input" autocomplete="name" maxlength="200" required></label>
            <label>Email address<input :value="session.user?.email" class="portal-input" type="email" autocomplete="email" readonly></label>
            <label>Phone number<input v-model="form.phone" class="portal-input" type="tel" autocomplete="tel" maxlength="40"></label>
            <LocationField v-model="form.location" class="portal-settings-wide" label="Location" :max-length="160" />
            <label class="portal-settings-wide">About me<textarea v-model="form.bio" class="portal-input" rows="3" maxlength="1000" /></label>
          </fieldset>
          <p v-if="error" class="text-sm text-red-800" role="alert">{{ error }}</p>
          <p v-if="status" class="text-sm text-green-800" role="status">{{ status }}</p>
          <div><button type="submit" class="portal-settings-save" :disabled="busy">{{ busy ? 'Saving…' : 'Save profile' }}</button></div>
        </form>
      </section>
      <CoordinatorPayoutSettings v-if="session.user?.role === 'COORDINATOR'" :account-id="session.user.id" :editing="editing === 'payment'" @toggle="toggleEditor('payment')" />
      <div v-if="session.user?.role !== 'ADMIN'" class="portal-profile-terms">
        <button type="button" class="portal-settings-toggle" aria-haspopup="dialog" @click="openTerms">
          <FileText :size="17" aria-hidden="true" /> Terms and Agreement
        </button>
        <dialog ref="termsDialog" class="portal-dialog portal-terms-dialog" aria-labelledby="portal-terms-title">
          <div class="flex items-start justify-between gap-3">
            <h2 id="portal-terms-title">Terms and Agreement</h2>
            <button type="button" class="portal-dialog-close" aria-label="Close agreement" @click="termsDialog?.close()"><X :size="20" aria-hidden="true" /></button>
          </div>
          <p v-if="termsBusy" role="status">Loading agreement…</p>
          <p v-else-if="termsError" role="alert">{{ termsError }}</p>
          <div v-else-if="agreement" class="grid gap-4 text-sm">
            <p class="text-ink">Version {{ agreement.version }}</p>
            <div v-for="(term, heading) in agreement.terms" :key="heading">
              <h3 class="font-bold">{{ heading }}</h3>
              <p class="whitespace-pre-line text-ink">{{ term }}</p>
            </div>
          </div>
        </dialog>
      </div>
    </div>
  </section>
</template>
