<script setup lang="ts">
import { FileText, X } from '@lucide/vue'
import type { MemberAgreement } from '~/utils/agreements'

const emit = defineEmits<{ saved: [] }>()
const session = useSessionStore()
const name = ref('')
const editing = ref<'personal' | 'payment' | null>(null)
const busy = ref(false)
const error = ref('')
const status = ref('')
const termsDialog = ref<HTMLDialogElement>()
const agreement = shallowRef<MemberAgreement>()
type Acceptance = { id: string; acceptedAt: string; linkAgreementId: MemberAgreement }
const history = shallowRef<Acceptance[]>([])
const termsError = ref('')
const termsBusy = ref(false)
const accepting = ref(false)
const termsStatus = ref('')
const acceptedCurrent = computed(() => !!agreement.value &&
  (session.user?.agreementVersion === agreement.value.version ||
    history.value.some(receipt => receipt.linkAgreementId.version === agreement.value?.version)))

function toggleEditor(section: 'personal' | 'payment') {
  editing.value = editing.value === section ? null : section
}

async function openTerms() {
  termsDialog.value?.showModal()
  await loadTerms()
}

async function loadTerms() {
  if (termsBusy.value || accepting.value) return
  const token = session.token
  termsError.value = ''
  termsStatus.value = ''
  agreement.value = undefined
  history.value = []
  termsBusy.value = true
  try {
    const [current, receipts] = await Promise.allSettled([
      session.request<MemberAgreement>('/agreements/me/current'),
      session.request<Acceptance[]>('/agreements/history'),
    ])
    if (token !== session.token) return
    if (current.status === 'fulfilled') agreement.value = current.value
    if (receipts.status === 'fulfilled' && Array.isArray(receipts.value)) history.value = receipts.value
    if (!agreement.value || receipts.status === 'rejected') termsError.value = 'Some agreement records could not be loaded.'
  } finally { termsBusy.value = false }
}

async function acceptTerms() {
  const current = agreement.value
  const token = session.token
  if (!current || !token || acceptedCurrent.value || accepting.value) return
  accepting.value = true
  termsError.value = termsStatus.value = ''
  try {
    const receipt = await session.request<Omit<Acceptance, 'linkAgreementId'>>('/agreements/accept', {
      method: 'POST', body: { version: current.version },
    })
    if (token !== session.token) return
    history.value = [{ ...receipt, linkAgreementId: current }, ...history.value]
    termsStatus.value = 'Agreement accepted.'
    await session.refresh().catch(() => undefined)
    if (token === session.token) emit('saved')
  } catch (problem) {
    termsError.value = (problem as Error).message || 'The agreement could not be accepted.'
  } finally { accepting.value = false }
}

watch(() => session.user, user => {
  name.value = user?.name ?? ''
}, { immediate: true })

async function save() {
  const accountToken = session.token
  if (busy.value || !accountToken) return
  error.value = status.value = ''
  const displayName = name.value.trim()
  if (!displayName) {
    error.value = 'Enter your full name.'
    return
  }
  busy.value = true
  try {
    await session.updateProfile(displayName)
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
            <label>Full name<input v-model="name" class="portal-input" autocomplete="name" maxlength="200" required></label>
            <label>Email address<input :value="session.user?.email" class="portal-input" type="email" autocomplete="email" readonly></label>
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
          <p v-if="termsError" role="alert">{{ termsError }} <button type="button" class="portal-settings-toggle" @click="loadTerms">Reload terms</button></p>
          <div v-if="agreement" class="grid gap-4 text-sm">
            <p class="text-ink">Version {{ agreement.version }}</p>
            <div v-for="(term, heading) in agreement.terms" :key="heading">
              <h3 class="font-bold">{{ heading }}</h3>
              <p class="whitespace-pre-line text-ink">{{ term }}</p>
            </div>
            <p v-if="termsStatus" role="status">{{ termsStatus }}</p>
            <p v-else-if="acceptedCurrent">You have accepted this version.</p>
            <div v-else><button type="button" class="portal-settings-save" :disabled="accepting" @click="acceptTerms">Accept this agreement</button></div>
          </div>
          <section v-if="!termsBusy" class="mt-4 grid gap-2 text-sm" aria-labelledby="agreement-history-title">
            <h3 id="agreement-history-title" class="font-bold">Acceptance history</h3>
            <p v-if="!history.length">No acceptance records to display.</p>
            <details v-for="receipt in history" :key="receipt.id">
              <summary>{{ receipt.linkAgreementId.version }} · {{ new Date(receipt.acceptedAt).toLocaleDateString('en-PH', { timeZone: 'Asia/Manila' }) }}</summary>
              <dl class="my-2 grid gap-2">
                <div v-for="(term, heading) in receipt.linkAgreementId.terms" :key="heading">
                  <dt class="font-bold">{{ heading }}</dt><dd class="whitespace-pre-line">{{ term }}</dd>
                </div>
              </dl>
            </details>
          </section>
        </dialog>
      </div>
    </div>
  </section>
</template>
