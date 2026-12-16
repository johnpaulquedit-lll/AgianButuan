<script setup lang="ts">
import { api } from '~/utils/http'
import { currentAgreementPath, memberRoleLabels, type MemberAgreement, type MemberRole } from '~/utils/agreements'

const role = ref<MemberRole>('TOURIST')
const agreement = ref<MemberAgreement>()
const loading = ref(true)
let request = 0
async function load() {
  const current = ++request
  const selectedRole = role.value
  agreement.value = undefined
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
onMounted(load)
watch(role, load)
</script>

<template>
  <div class="flex flex-wrap items-center justify-between gap-3">
    <h2 class="work-section-title">Current terms</h2>
    <label class="workspace-field w-full sm:w-56">Agreement role
      <select v-model="role">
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
  </template>
</template>
