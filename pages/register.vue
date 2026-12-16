<script setup lang="ts">
import { ArrowLeft, ClipboardCheck, Eye, EyeOff, Store, UserRound, X } from '@lucide/vue'
import { imageTypes, label } from '~/utils/forms'
import { applicationImageCount, applicationImageReference } from '~/utils/application-images'
import { api } from '~/utils/http'
import { authQuery } from '~/utils/auth-navigation'
import { currentAgreementPath, memberRoleLabels, type MemberAgreement, type MemberRole } from '~/utils/agreements'

definePageMeta({ layout: 'legacy-public' })

const route = useRoute()
const signupVerification = useSignupVerification()
const pendingSignup = signupVerification.pending
const handoff = computed(() => authQuery(route.query))
const form = reactive({ lastName: '', firstName: '', email: '', password: '', role: 'TOURIST' as MemberRole, applicationNote: '' })
const branch = reactive({ name: '', barangay: '', address: '', contact: '', supportHours: '', policy: '', category: 'ACCOMMODATION' })
const agreed = ref(false)
const terms = ref<MemberAgreement>()
const loadingTerms = ref(true)
const termsError = ref('')
let termsRequest = 0
const questions = ref<{ question: string; choices: string[] }[]>([])
const answers = reactive<number[]>([])
const error = ref('')
const busy = ref(false)
const ready = ref(false)
const showPassword = ref(false)
const showSignup = ref(false)
const showAgreement = ref(false)
const signupHeading = ref<HTMLElement>()
const professionalHeading = ref<HTMLElement>()
const attachments = ref<{ id: number; name: string; reference: string }[]>([])
const preparingImages = ref(false)
const imageError = ref('')
let nextAttachmentId = 0
const categories = ['ACCOMMODATION', 'FOOD_AND_DINING', 'TOURS_AND_ACTIVITIES', 'TRANSPORTATION_AND_RENTALS']
const canContinue = computed(() => {
  if (preparingImages.value || !form.applicationNote.trim()) return false
  if (form.role === 'PROVIDER') return Object.values(branch).every(value => value.trim().length > 0)
  return questions.value.length > 0 && questions.value.every((question, index) =>
    Number.isInteger(answers[index]) && answers[index]! >= 0 && answers[index]! < question.choices.length)
})

async function loadTerms(role = form.role) {
  const request = ++termsRequest
  agreed.value = false
  showAgreement.value = false
  terms.value = undefined
  loadingTerms.value = true
  termsError.value = ''
  try {
    const agreement = await api<MemberAgreement>(currentAgreementPath(role))
    if (request !== termsRequest) return
    if (agreement.role !== role) throw new Error('The backend returned terms for a different account type.')
    terms.value = agreement
  } catch (problem) {
    if (request === termsRequest) termsError.value = (problem as Error).message
  } finally {
    if (request === termsRequest) loadingTerms.value = false
  }
}

onMounted(() => {
  signupVerification.restore()
  ready.value = true
  void loadTerms()
})
watch(() => form.role, role => {
  error.value = ''
  showSignup.value = false
  attachments.value = []
  imageError.value = ''
  void loadTerms(role)
})

watch(() => form.role, async role => {
  if (role !== 'COORDINATOR' || questions.value.length) return
  try { questions.value = await api('/assessment') }
  catch { error.value = 'The coordinator assessment could not load. Choose the coordinator account type again to retry.' }
})

async function selectImages(event: Event) {
  const input = event.currentTarget as HTMLInputElement
  const files = Array.from(input.files || [])
  input.value = ''
  if (!files.length || preparingImages.value || busy.value) return
  if (attachments.value.length + files.length > applicationImageCount) {
    imageError.value = `You can attach up to ${applicationImageCount} images.`
    return
  }

  preparingImages.value = true
  imageError.value = ''
  try {
    const results = await Promise.allSettled(files.map(async file => ({
      id: nextAttachmentId++, name: file.name, reference: await applicationImageReference(file),
    })))
    const failures: string[] = []
    results.forEach((result, index) => {
      if (result.status === 'fulfilled') attachments.value.push(result.value)
      else failures.push(`${files[index]!.name}: ${(result.reason as Error).message}`)
    })
    imageError.value = failures.join(' ')
  } finally { preparingImages.value = false }
}

function removeImage(id: number) {
  attachments.value = attachments.value.filter(attachment => attachment.id !== id)
  imageError.value = ''
}

async function submit() {
  if (form.role !== 'TOURIST' && !showSignup.value) {
    if (!canContinue.value) return
    showSignup.value = true
    await nextTick()
    signupHeading.value?.focus()
    return
  }
  if (!terms.value || terms.value.role !== form.role || !agreed.value || busy.value) return
  error.value = ''
  const firstName = form.firstName.trim()
  const lastName = form.lastName.trim()
  const name = form.role === 'PROVIDER' ? branch.name.trim() : `${firstName} ${lastName}`
  if ((form.role !== 'PROVIDER' && (!firstName || !lastName)) || !name || name.length > 200) {
    error.value = 'Enter a first and last name with no more than 200 characters in the full name.'
    return
  }
  busy.value = true
  try {
    const email = form.email.trim().toLowerCase()
    const result = await api<{ delivered: boolean; demoVerificationToken?: string }>('/auth/register', { method: 'POST', body: {
      name, email, password: form.password, role: form.role, acceptedAgreementVersion: terms.value.version,
      ...(form.role !== 'TOURIST' ? {
        applicationNote: form.applicationNote,
        ...(attachments.value.length ? { attachmentRefs: attachments.value.map(attachment => attachment.reference) } : {}),
      } : {}),
      ...(form.role === 'COORDINATOR' ? { answers } : {}),
      ...(form.role === 'PROVIDER' ? { branch } : {}),
    } })
    signupVerification.save({
      email,
      deliveryFailed: !result.delivered && !result.demoVerificationToken,
      verificationToken: result.demoVerificationToken,
    })
    await navigateTo({ path: '/verify', query: { email, ...handoff.value } })
  } catch (problem) {
    error.value = (problem as Error).message
    if (error.value === 'Email verification is unavailable.') {
      error.value = 'Email verification is unavailable. Please contact the administrator and try again later.'
    }
    if ((problem as { status?: number }).status === 409 && error.value === 'Review and accept the current agreement.') {
      await loadTerms()
    }
  } finally { busy.value = false }
}

async function backToProfessionalDetails() {
  error.value = ''
  showSignup.value = false
  await nextTick()
  professionalHeading.value?.focus()
}
</script>
<template>
  <AuthShell title="Create an account" subtitle="Join AgianButuan as a tourist, tourism service provider, or booking coordinator." :sign-in-query="handoff">
    <form class="form-content" @submit.prevent="submit">
      <fieldset class="field role-field" :disabled="!ready || busy || preparingImages">
        <legend>Account type</legend>
        <div class="role-options">
          <label v-for="(name, value) in memberRoleLabels" :key="value" class="role-option" :class="{ selected: form.role === value }">
            <input v-model="form.role" type="radio" name="role" :value="value">
            <span>{{ name }}</span>
          </label>
        </div>
      </fieldset>
      <fieldset v-if="form.role !== 'TOURIST'" v-show="!showSignup" :disabled="showSignup" class="registration-section" aria-labelledby="professional-heading">
        <div class="registration-heading">
          <span class="registration-icon">
            <Store v-if="form.role === 'PROVIDER'" :size="18" aria-hidden="true" />
            <ClipboardCheck v-else :size="18" aria-hidden="true" />
          </span>
          <div v-if="form.role === 'PROVIDER'"><h2 id="professional-heading" ref="professionalHeading" tabindex="-1">Branch details</h2><p>Tell us about the branch you represent.</p></div>
          <div v-else><h2 id="professional-heading" ref="professionalHeading" tabindex="-1">Coordinator assessment</h2><p>Answer each question as part of your application.</p></div>
        </div>
        <div v-if="form.role === 'PROVIDER'" class="branch-grid">
          <div v-for="key in (['name', 'contact'] as const)" :key="key" class="field">
            <label :for="'branch-' + key">{{ key === 'name' ? 'Branch name' : label(key) }}</label>
            <input :id="'branch-' + key" v-model="branch[key]" class="form-input" maxlength="200" required>
          </div>
          <LocationField v-model="branch.address" v-model:barangay="branch.barangay" label="Branch location" placeholder="Address" class="branch-full" initial-mode="select" :max-length="200" separate-barangay butuan-only required />
          <div class="field branch-full branch-category">
            <label for="category">Category</label>
            <select id="category" v-model="branch.category" class="form-input"><option v-for="category in categories" :key="category" :value="category">{{ label(category) }}</option></select>
          </div>
          <div class="field branch-full">
            <label for="support-hours">Support hours</label>
            <input id="support-hours" v-model="branch.supportHours" class="form-input" maxlength="200" required>
          </div>
          <div class="field branch-full">
            <label for="booking-policy">Booking policy</label>
            <textarea id="booking-policy" v-model="branch.policy" class="form-input" rows="3" maxlength="3000" required />
          </div>
        </div>
        <template v-else>
          <p v-if="!questions.length && !error" class="registration-note" role="status">Loading assessment…</p>
          <div v-for="(question, index) in questions" :key="question.question" class="assessment-question">
            <label :for="'question-' + index"><span class="question-number">{{ index + 1 }}</span><span>{{ question.question }}</span></label>
            <select :id="'question-' + index" v-model="answers[index]" class="form-input" required><option :value="undefined" disabled>Select an answer</option><option v-for="(choice, indexChoice) in question.choices" :key="choice" :value="indexChoice">{{ choice }}</option></select>
          </div>
        </template>
        <div class="field application-background">
          <label for="background">Application background</label>
          <textarea id="background" v-model="form.applicationNote" class="form-input" maxlength="3000" required />
        </div>
        <div class="field">
          <label for="application-images">Supporting images</label>
          <input id="application-images" class="form-input application-image-input" type="file" multiple :accept="imageTypes.join(',')" :disabled="preparingImages || busy" aria-describedby="application-image-help" @change="selectImages">
          <p id="application-image-help" class="registration-note">Add up to {{ applicationImageCount }} JPEG, PNG, or WebP images. Images are saved as small previews.</p>
          <p v-if="preparingImages" class="registration-note" role="status">Preparing images…</p>
          <p v-if="imageError" class="error-text mt-2" role="alert">{{ imageError }}</p>
          <ul v-if="attachments.length" class="application-images" aria-label="Selected supporting images">
            <li v-for="image in attachments" :key="image.id">
              <img :src="image.reference" alt="">
              <span>{{ image.name }}</span>
              <button type="button" :aria-label="`Remove ${image.name}`" :disabled="preparingImages || busy" @click="removeImage(image.id)"><X :size="17" aria-hidden="true" /></button>
            </li>
          </ul>
        </div>
      </fieldset>
      <template v-if="form.role === 'TOURIST' || showSignup">
      <section class="registration-section" aria-labelledby="signup-heading">
        <div class="registration-heading">
          <span class="registration-icon"><UserRound :size="18" aria-hidden="true" /></span>
          <div><h2 id="signup-heading" ref="signupHeading" tabindex="-1">Sign up details</h2><p>Set up the details you will use to sign in.</p></div>
        </div>
        <div v-if="form.role !== 'PROVIDER'" class="name-grid">
          <div class="field"><label for="last-name">Last Name</label><input id="last-name" v-model="form.lastName" class="form-input" autocomplete="family-name" maxlength="200" required></div>
          <div class="field"><label for="first-name">First Name</label><input id="first-name" v-model="form.firstName" class="form-input" autocomplete="given-name" maxlength="200" required></div>
        </div>
        <div class="field"><label for="email">Email address</label><input id="email" v-model="form.email" class="form-input" type="email" autocomplete="email" maxlength="254" required></div>
        <div class="field">
          <label for="password">Password</label>
          <div class="password-field">
            <input id="password" v-model="form.password" class="form-input" :type="showPassword ? 'text' : 'password'" autocomplete="new-password" minlength="12" maxlength="128" required>
            <button type="button" :aria-label="showPassword ? 'Hide password' : 'Show password'" aria-controls="password" @click="showPassword = !showPassword">
              <Eye v-if="showPassword" :size="19" aria-hidden="true" />
              <EyeOff v-else :size="19" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>
      <div class="agreement-section">
        <p v-if="loadingTerms" class="text-xs text-slate-600" role="status">Loading agreement…</p>
        <p v-if="termsError" class="error-text" role="alert">
          {{ termsError }} <button type="button" class="work-link" @click="loadTerms()">Retry</button>
        </p>
        <div class="agreement-accept text-sm">
          <input id="accept-agreement" v-model="agreed" type="checkbox" aria-label="I accept the terms and agreement" :disabled="!terms || busy" required>
          <span><label for="accept-agreement">I accept the</label><button type="button" class="agreement-link" :disabled="!terms" :aria-expanded="showAgreement" :aria-controls="terms ? 'agreement-content' : undefined" @click="showAgreement = !showAgreement">terms and agreement</button></span>
        </div>
        <div v-if="terms" id="agreement-content" v-show="showAgreement" class="agreement-details text-xs">
          <dl class="space-y-2">
            <div v-for="(text, key) in terms.terms" :key="key"><dt class="font-bold">{{ key }}</dt><dd>{{ text }}</dd></div>
          </dl>
        </div>
      </div>
      <div v-if="form.role !== 'TOURIST'" class="back-step-wrap">
        <button type="button" class="back-step" :disabled="busy" :aria-label="form.role === 'PROVIDER' ? 'Back to branch details' : 'Back to assessment'" @click="backToProfessionalDetails">
          <ArrowLeft :size="19" aria-hidden="true" />
          <span>Back to {{ form.role === 'PROVIDER' ? 'branch details' : 'assessment' }}</span>
        </button>
      </div>
      </template>
      <p v-if="error" class="error-text mt-3" role="alert">{{ error }}</p>
      <button v-if="form.role !== 'TOURIST' && !showSignup" class="submit-button" :disabled="!canContinue">Continue</button>
      <button v-else class="submit-button" :disabled="busy || !terms || !agreed || (form.role === 'COORDINATOR' && !questions.length)">{{ busy ? 'Submitting…' : 'Create account' }}</button>
    </form>
    <p v-if="pendingSignup" class="form-footer">
      <NuxtLink :to="{ path: '/verify', query: { ...handoff, email: pendingSignup.email } }">Resume email verification</NuxtLink>
    </p>
  </AuthShell>
</template>

<style scoped>
.registration-section { margin-bottom: 16px; border: 1px solid #cddfe7; border-radius: 12px; padding: clamp(13px, 3vw, 18px); }
.registration-heading { display: flex; align-items: flex-start; gap: 11px; margin-bottom: 17px; }
.registration-icon { display: grid; flex: none; width: 36px; height: 36px; place-items: center; border-radius: 10px; background: #eaf5fa; color: #236781; }
.registration-heading h2 { margin: 0; color: #0d2e3d; font-size: 15px; font-weight: 800; line-height: 1.4; }
.registration-heading p, .registration-note { margin: 3px 0 0; color: #687e89; font-size: 12px; line-height: 1.5; }
.registration-section .field:last-child { margin-bottom: 0; }
.branch-grid, .name-grid { display: grid; gap: 0 12px; }
.branch-category { margin-top: 12px; }
.name-grid .field:last-child { margin-bottom: 16px; }
.application-background { margin-top: 16px; }
.assessment-question { margin-top: 12px; border: 1px solid #dce7ed; border-radius: 9px; padding: 12px; background: rgb(255 255 255 / .23); }
.assessment-question label { display: flex; align-items: flex-start; gap: 9px; margin-bottom: 10px; color: #273449; font-size: 13px; font-weight: 700; line-height: 1.5; }
.question-number { display: grid; flex: none; width: 23px; height: 23px; place-items: center; border-radius: 7px; background: #e3f1f7; color: #16445b; font-size: 11px; }
.agreement-section { margin-block: 2px 14px; }
.agreement-accept { display: flex; align-items: flex-start; gap: 8px; line-height: 1.5; }
.agreement-accept input { flex: none; margin-top: 4px; accent-color: #16445b; }
.agreement-link, .back-step { color: #16445b; font-weight: 700; cursor: pointer; }
.agreement-link { margin-left: .25em; text-decoration: underline; text-underline-offset: 3px; }
.agreement-link:disabled, .back-step:disabled { opacity: .6; cursor: not-allowed; }
.agreement-details { margin: 10px 0 0 22px; color: #3f5967; line-height: 1.6; }
.agreement-details dd { white-space: pre-wrap; }
.application-image-input { font-size: 13px; }
.application-image-input::file-selector-button { margin-right: 8px; border: 0; border-radius: 5px; padding: 5px 8px; background: #e3f1f7; color: #16445b; font-weight: 700; cursor: pointer; }
.application-images { display: grid; gap: 7px; margin-top: 10px; }
.application-images li { display: grid; grid-template-columns: 40px minmax(0, 1fr) 44px; align-items: center; gap: 8px; min-height: 44px; border: 1px solid #cddfe7; border-radius: 8px; padding-left: 5px; background: rgb(255 255 255 / .23); }
.application-images img { width: 40px; height: 34px; border-radius: 5px; object-fit: cover; }
.application-images span { overflow: hidden; color: #273449; font-size: 12px; text-overflow: ellipsis; white-space: nowrap; }
.application-images button { display: grid; height: 44px; place-items: center; border-radius: 8px; color: #16445b; }
.application-images button:hover:not(:disabled) { background: #f9e7e8; color: #a03738; }
.back-step-wrap { display: flex; justify-content: center; margin-bottom: 4px; }
.back-step { display: inline-flex; align-items: center; justify-content: center; min-width: 44px; min-height: 44px; border-radius: 8px; padding: 8px; font-size: 13px; }
.back-step span { overflow: hidden; max-width: 0; opacity: 0; white-space: nowrap; transition: max-width .2s ease, opacity .2s ease, margin .2s ease; }
.back-step:is(:hover, :focus-visible) span { max-width: 180px; margin-left: 7px; opacity: 1; }
.back-step:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }
@media (hover: none) { .back-step span { max-width: 180px; margin-left: 7px; opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .back-step span { transition: none; } }
@media (min-width: 480px) {
  .branch-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .branch-full { grid-column: 1 / -1; }
}
@media (min-width: 350px) { .name-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.password-field { position: relative; }
.password-field input { padding-right: 52px; }
.password-field button { position: absolute; top: 50%; right: 4px; display: grid; width: 44px; height: 44px; place-items: center; transform: translateY(-50%); color: #236781; }
.role-field legend { margin-bottom: 6px; color: #273449; font-size: 13px; font-weight: 700; }
.role-options { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.field .role-option { position: relative; display: flex; align-items: center; justify-content: center; min-height: 52px; margin: 0; border: 1px solid #c5d7e0; border-radius: 8px; padding: 8px; background: rgb(255 255 255 / .44); text-align: center; font-size: 12px; line-height: 1.3; cursor: pointer; }
.field .role-option:hover { border-color: #236781; }
.field .role-option.selected { border-color: #16445b; background: #16445b; color: #fff; }
.role-option:has(input:focus-visible) { outline: 3px solid rgba(99,189,231,.7); outline-offset: 2px; }
.role-option input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: inherit; }
.role-field:disabled .role-option { cursor: not-allowed; opacity: .6; }
</style>
