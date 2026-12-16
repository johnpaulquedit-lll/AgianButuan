<script setup lang="ts">
import { api } from '~/utils/http'
import { authQuery } from '~/utils/auth-navigation'

definePageMeta({ layout: 'legacy-public' })

const route = useRoute()
const signupVerification = useSignupVerification()
const code = ref('')
const showResend = ref(false)
const resendPassword = ref('')
const demo = ref<boolean>()
const busy = ref<'verify' | 'resend'>()
const error = ref('')
const status = ref('')
const signup = computed(() => {
  const pending = signupVerification.pending.value
  const requestedEmail = route.query.email
  if (requestedEmail !== undefined && requestedEmail !== pending?.email) return null
  return pending
})
const deliveryFailed = computed(() => signup.value?.deliveryFailed ?? (route.query.delivery === 'failed'))
const localCode = computed(() => demo.value ? signup.value?.verificationToken : undefined)
const handoff = computed(() => ({ ...authQuery(route.query), email: signup.value?.email }))

onMounted(async () => {
  signupVerification.restore()
  if (!signup.value) {
    await navigateTo({ path: '/register', query: authQuery(route.query) }, { replace: true })
    return
  }
  if (signup.value.verificationToken) {
    const health = await api<{ demoMode: boolean }>('/health').catch(() => undefined)
    demo.value = health?.demoMode === true
  } else demo.value = false
})

async function verify() {
  const registration = signup.value
  if (!registration || busy.value || demo.value === undefined) return
  const token = localCode.value || code.value.trim()
  if (token.length !== 64) {
    error.value = 'Enter the 64-character verification code from your email.'
    return
  }
  busy.value = 'verify'
  error.value = status.value = ''
  try {
    await api('/auth/verify', { method: 'POST', body: { email: registration.email, token } })
    if (signupVerification.pending.value !== registration) return
    const query = { ...authQuery(route.query), email: registration.email, verified: '1' }
    signupVerification.save(null)
    await navigateTo({ path: '/login', query }, { replace: true })
  } catch (problem) {
    error.value = (problem as Error).message || 'Email verification failed.'
  } finally { busy.value = undefined }
}

async function resend() {
  const registration = signup.value
  if (!registration || busy.value || demo.value === undefined) return
  const password = resendPassword.value
  busy.value = 'resend'
  error.value = status.value = ''
  try {
    const result = await api<{ delivered: boolean; demoVerificationToken?: string }>('/auth/resend', { method: 'POST', body: {
      email: registration.email, password,
    } })
    if (signupVerification.pending.value !== registration) return
    code.value = ''
    signupVerification.save({
      ...registration,
      deliveryFailed: !result.delivered && !result.demoVerificationToken,
      verificationToken: demo.value ? result.demoVerificationToken : undefined,
    })
    if (localCode.value) status.value = 'A new verification code was generated for local testing.'
    else if (result.delivered) status.value = 'Check your email for the new verification code.'
    showResend.value = false
  } catch (problem) {
    error.value = (problem as Error).message || 'Could not resend the verification code.'
  } finally {
    resendPassword.value = ''
    busy.value = undefined
  }
}
</script>

<template>
  <AuthShell v-if="signup" title="Verify email" subtitle="Confirm your email address to finish creating your account." :sign-in-query="handoff">
    <form class="form-content" @submit.prevent="verify">
      <div class="field">
        <label for="verify-email">Email address</label>
        <input id="verify-email" :value="signup.email" class="form-input" type="email" autocomplete="email" readonly>
      </div>

      <div v-if="!localCode" class="field">
        <label for="verification-code">Verification code</label>
        <input id="verification-code" v-model="code" class="form-input" autocomplete="one-time-code" autocapitalize="off" spellcheck="false" maxlength="64" :readonly="!!busy" required>
      </div>
      <p v-else class="form-footer">The local test code is ready.</p>

      <p v-if="error" class="error-text" role="alert">{{ error }}</p>
      <p v-else-if="deliveryFailed" class="error-text" role="status">The verification email could not be sent. You can request another below.</p>
      <p v-if="status" class="form-footer" role="status">{{ status }}</p>

      <button type="submit" class="submit-button" :disabled="!!busy || demo === undefined">
        {{ busy === 'verify' ? 'Verifying…' : localCode ? 'Simulate email verification' : 'Verify email' }}
      </button>
    </form>
    <div v-if="!showResend" class="form-footer">
      <button class="work-link" type="button" :disabled="!!busy || demo === undefined" @click="showResend = true">Resend verification email</button>
    </div>
    <form v-else class="form-content" @submit.prevent="resend">
      <div class="field">
        <label for="resend-password">Account password</label>
        <input id="resend-password" v-model="resendPassword" class="form-input" type="password" autocomplete="current-password"
          minlength="12" maxlength="128" :readonly="!!busy" required>
      </div>
      <button class="work-link" type="submit" :disabled="!!busy || demo === undefined">{{ busy === 'resend' ? 'Sending…' : 'Send a new code' }}</button>
    </form>
  </AuthShell>
</template>
