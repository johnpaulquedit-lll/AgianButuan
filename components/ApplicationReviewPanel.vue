<script setup lang="ts">
import { label } from '~/utils/forms'

type Application = {
  id: string
  name: string
  email: string
  role: 'PROVIDER' | 'COORDINATOR'
  approval: string
  applicationNote?: string | null
  reviewNote?: string | null
  branch?: { name: string; address: string; barangay: string; contact: string; category?: string } | null
  linkedProfessionalApplicationUserId?: { status: string; assessmentScore?: number | null } | null
}

const props = defineProps<{ application: Application }>()
const emit = defineEmits<{ reviewed: [decision: 'APPROVED' | 'REJECTED'] }>()
const session = useSessionStore()
const rejecting = ref(false)
const reason = ref('')
const error = ref('')
const busy = ref(false)
const applicationStatus = computed(() => props.application.linkedProfessionalApplicationUserId?.status)
const canReview = computed(() => props.application.approval === 'PENDING' && applicationStatus.value === 'PENDING')

async function review(decision: 'APPROVED' | 'REJECTED') {
  if (busy.value || !canReview.value) return
  error.value = ''
  if (decision === 'REJECTED' && !reason.value.trim()) {
    error.value = 'Enter a reason for rejection.'
    return
  }
  busy.value = true
  try {
    await session.request(`/admin/applications/${encodeURIComponent(props.application.id)}`, {
      method: 'PATCH',
      body: decision === 'REJECTED' ? { decision, reason: reason.value.trim() } : { decision },
    })
    emit('reviewed', decision)
  } catch (problem) { error.value = (problem as Error).message }
  finally { busy.value = false }
}
</script>

<template>
  <div class="grid gap-4">
    <dl class="grid gap-3 rounded-xl border border-slate-200 p-4 text-sm sm:grid-cols-2">
      <div><dt class="font-semibold text-slate-500">Email</dt><dd class="break-words text-slate-800">{{ application.email }}</dd></div>
      <div><dt class="font-semibold text-slate-500">Applying as</dt><dd class="text-slate-800">{{ label(application.role) }}</dd></div>
      <div><dt class="font-semibold text-slate-500">Application status</dt><dd class="text-slate-800">{{ label(applicationStatus || application.approval) }}</dd></div>
      <div v-if="application.role === 'COORDINATOR'">
        <dt class="font-semibold text-slate-500">Coordinator assessment</dt>
        <dd class="text-slate-800">{{ application.linkedProfessionalApplicationUserId?.assessmentScore != null ? `${application.linkedProfessionalApplicationUserId.assessmentScore} correct answers` : 'Result unavailable' }}</dd>
      </div>
    </dl>
    <section>
      <h3 class="work-section-title">Application background</h3>
      <p class="mt-2 whitespace-pre-line break-words text-sm leading-6 text-slate-700">{{ application.applicationNote || 'No background provided.' }}</p>
    </section>
    <section v-if="application.branch">
      <h3 class="work-section-title">Branch details</h3>
      <dl class="profile-fields">
        <div><dt>Branch name</dt><dd>{{ application.branch.name }}</dd></div>
        <div><dt>Location</dt><dd>{{ [application.branch.address, application.branch.barangay].filter(Boolean).join(', ') }}</dd></div>
        <div><dt>Branch contact</dt><dd>{{ application.branch.contact }}</dd></div>
        <div v-if="application.branch.category"><dt>Category</dt><dd>{{ label(application.branch.category) }}</dd></div>
      </dl>
    </section>
    <p v-if="application.reviewNote && !canReview" class="text-sm text-slate-700"><strong>Review note:</strong> {{ application.reviewNote }}</p>
    <div v-if="canReview" class="border-t border-slate-200 pt-4">
      <div v-if="!rejecting" class="flex flex-wrap gap-3">
        <button type="button" class="admin-reject" :disabled="busy" @click="rejecting = true; error = ''">Reject</button>
        <button type="button" class="admin-approve" :disabled="busy" @click="review('APPROVED')">{{ busy ? 'Approving…' : 'Approve' }}</button>
      </div>
      <form v-else class="grid gap-3" @submit.prevent="review('REJECTED')">
        <label class="workspace-field">Reason for rejection<textarea v-model="reason" maxlength="3000" rows="3" required></textarea></label>
        <div class="flex flex-wrap gap-3">
          <button type="button" class="profile-option" :disabled="busy" @click="rejecting = false; error = ''">Cancel</button>
          <button type="submit" class="admin-reject" :disabled="busy">{{ busy ? 'Rejecting…' : 'Confirm rejection' }}</button>
        </div>
      </form>
      <p v-if="error" class="error-text mt-3" role="alert">{{ error }}</p>
    </div>
  </div>
</template>
