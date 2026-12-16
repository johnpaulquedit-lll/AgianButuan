<script setup lang="ts">
import { loginSchema } from '~/utils/forms'
import { authQuery } from '~/utils/auth-navigation'
import { portalSections } from '~/utils/portal-navigation'

definePageMeta({ layout: 'legacy-public' })

const session = useSessionStore()
const route = useRoute()
const email = ref(typeof route.query.email === 'string' ? route.query.email : '')
const password = ref('')
const showPassword = ref(false)
const error = ref('')
const busy = ref(false)
const formReady = ref(false)
onMounted(() => { formReady.value = true })
const handoff = computed(() => authQuery(route.query))

function destination() {
  const { providerId, next } = handoff.value
  if (session.user?.role === 'TOURIST' && providerId) {
    return { path: '/workspace/register-reservation', query: { providerId } }
  }
  const section = session.user ? portalSections[session.user.role][0] : 'overview'
  return next ?? '/workspace/' + section
}

async function submit() {
  if (busy.value || !formReady.value) return
  error.value = ''

  const input = loginSchema.safeParse({
    email: email.value.trim().toLowerCase(),
    password: password.value,
  })

  if (!input.success) {
    error.value = input.error.issues[0]!.message
    return
  }

  busy.value = true

  try {
    await session.signIn(input.data)
    await navigateTo(destination(), { replace: true })
  } catch (problem) {
    error.value = (problem as { status?: number }).status === 401
      ? 'Sign-in failed. Check your email and password and confirm your email is verified.'
      : 'Sign-in is unavailable right now. Try again in a moment.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <AuthShell title="WELCOME!" subtitle="Sign in to your AgianButuan workspace." show-home-link>
    <form class="form-content" @submit.prevent="submit">
      <div class="field">
        <label for="email">Email address</label>
        <input
          id="email"
          v-model="email"
          class="form-input"
          autocomplete="email"
          :readonly="!formReady"
          type="email"
          maxlength="254"
          placeholder="Enter your email address"
          required
        >
      </div>

      <div class="field">
        <label for="password">Password</label>
        <div class="password-field">
          <input
            id="password"
            v-model="password"
            class="form-input"
            autocomplete="current-password"
            :readonly="!formReady"
            :type="showPassword ? 'text' : 'password'"
            maxlength="128"
            placeholder="Enter your password"
            required
          >
          <button type="button" class="work-link" @click="showPassword = !showPassword">
            {{ showPassword ? 'Hide password' : 'Show password' }}
          </button>
        </div>
      </div>

      <p v-if="error" class="error-text" role="alert">{{ error }}</p>
      <button type="submit" class="submit-button" :disabled="busy || !formReady">
        {{ busy ? 'Signing in…' : 'Sign in' }}
      </button>
    </form>

    <p v-if="!error && route.query.verified === '1'" class="form-footer" role="status">
      Your account is ready. Sign in to continue.
    </p>

    <p class="form-footer">
      New to AgianButuan? <NuxtLink :to="{ path: '/register', query: handoff }">Create an account</NuxtLink>
    </p>
  </AuthShell>
</template>

<style scoped>
.form-input,
.submit-button {
  min-height: 46px;
}

.password-field {
  position: relative;
}

.password-field input {
  padding-right: 112px;
}

.password-field button {
  position: absolute;
  inset: 0 12px 0 auto;
}
</style>
