<script setup lang="ts">
import { api } from '~/utils/http'
import { currentAgreementPath, memberRoleLabels, type MemberAgreement, type MemberRole } from '~/utils/agreements'

const role = ref<MemberRole>('TOURIST')
const agreement = ref<MemberAgreement>()
const loading = ref(true)
const session = useSessionStore()
const editing = ref(false)
const saving = ref(false)
const version = ref('')
const terms = ref<Record<string, string>>({})
const publishError = ref('')
const publishStatus = ref('')
let request = 0
async function load() {
  const current = ++request
  const selectedRole = role.value
  agreement.value = undefined
  editing.value = false
  loading.value = true
  try {
    const selected = await api<MemberAgreement>(currentAgreementPath(selectedRole))
    if (current === request && selected?.role === selectedRole) agreement.value = selected
  } catch {
    if (current === request) agreement.value = undefined
  } finally {
    if (current === request) loading.value = false
  }
}
function edit() {
  if (!agreement.value) return
  version.value = ''
  terms.value = { ...agreement.value.terms }
  publishError.value = publishStatus.value = ''
  editing.value = true
}
async function publish() {
  if (saving.value || !agreement.value) return
  saving.value = true
  publishError.value = publishStatus.value = ''
  try {
    await session.request('/admin/agreements', { method: 'POST', body: { role: role.value, version: version.value.trim(), terms: terms.value } })
    await load()
    publishStatus.value = 'Agreement published.'
  } catch (problem) {
    publishError.value = (problem as Error).message
  } finally { saving.value = false }
}
onMounted(load)
watch(role, load)
</script>

<template>
  <div class="flex flex-wrap items-center justify-between gap-3">
    <h2 class="work-section-title">Current terms</h2>
    <label class="workspace-field w-full sm:w-56">Agreement role
      <select v-model="role" :disabled="saving">
        <option v-for="(name, value) in memberRoleLabels" :key="value" :value="value">{{ name }}</option>
      </select>
    </label>
  </div>
  <p v-if="loading" class="work-note mt-2" role="status">Loading terms…</p>
  <p v-else-if="!agreement" class="work-note mt-2" role="alert">
    Current terms could not load. <button type="button" class="work-link" @click="load">Retry</button>
  </p>
  <template v-else>
    <p class="work-note mt-1">Version {{ agreement.version }}</p>
    <dl class="profile-fields">
      <div v-for="(text, topic) in agreement.terms" :key="topic"><dt>{{ topic }}</dt><dd>{{ text }}</dd></div>
    </dl>
    <button v-if="!editing" type="button" class="portal-settings-save justify-self-start" @click="edit">Publish a new version</button>
    <form v-else class="grid gap-3" @submit.prevent="publish">
      <label class="grid gap-1 text-sm font-bold">New version
        <input v-model="version" class="portal-input" maxlength="200" required :disabled="saving">
      </label>
      <label v-for="(_, heading) in terms" :key="heading" class="grid gap-1 text-sm font-bold">{{ heading }}
        <textarea v-model="terms[heading]" class="portal-input" rows="3" required :disabled="saving" />
      </label>
      <div class="flex flex-wrap gap-2">
        <button type="submit" class="portal-settings-save" :disabled="saving">{{ saving ? 'Publishing…' : 'Publish agreement' }}</button>
        <button type="button" class="work-link" :disabled="saving" @click="editing = false">Cancel</button>
      </div>
    </form>
    <p v-if="publishError" role="alert">{{ publishError }}</p>
    <p v-if="publishStatus" role="status">{{ publishStatus }}</p>
  </template>
</template>
