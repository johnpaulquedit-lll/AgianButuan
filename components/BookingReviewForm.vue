<script setup lang="ts">
import { Button as UiButton } from '~/components/ui/button'
import { label } from '~/utils/forms'
import { actionPath, actionTypes } from '~/utils/workflow'

const props = defineProps<{ bookingId: string; initialDecision: 'VERIFIED' | 'REJECTED' }>()
const emit = defineEmits<{ saved: [booking: Record<string, unknown>] }>()
const session = useSessionStore()
const decision = ref(props.initialDecision)
const message = ref('')
const reason = ref('')
const actions = ref([...actionTypes])
const busy = ref(false)
const error = ref('')

async function submit() {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    const body = decision.value === 'VERIFIED'
      ? { decision: decision.value, policy: message.value.trim(), actions: actions.value }
      : { decision: decision.value, reason: reason.value.trim() }
    const booking = await session.request<Record<string, unknown>>(actionPath('/bookings/:bookingId/review', { bookingId: props.bookingId }), { method: 'PATCH', body })
    emit('saved', booking)
  } catch (problem) { error.value = (problem as Error).message }
  finally { busy.value = false }
}
</script>

<template>
  <form class="grid gap-4" @submit.prevent="submit">
    <label class="workspace-field">Decision
      <select v-model="decision" required>
        <option value="VERIFIED">Verified</option>
        <option value="REJECTED">Rejected</option>
      </select>
    </label>
    <label v-if="decision === 'VERIFIED'" class="workspace-field">Message
      <textarea v-model="message" maxlength="3000" required></textarea>
    </label>
    <label v-else class="workspace-field">Reason
      <textarea v-model="reason" maxlength="3000" required></textarea>
    </label>
    <fieldset v-if="decision === 'VERIFIED'" class="rounded-lg border border-slate-200 px-3 py-2">
      <legend class="px-1 text-sm font-semibold text-[#172B52]">Actions the provider can consider</legend>
      <div class="flex flex-wrap gap-3">
        <label v-for="action in actionTypes" :key="action" class="flex items-center gap-2 text-sm">
          <input v-model="actions" type="checkbox" :value="action"> {{ label(action) }}
        </label>
      </div>
    </fieldset>
    <p v-if="error" class="error-text" role="alert">{{ error }}</p>
    <div><UiButton class="work-primary" :disabled="busy">{{ busy ? 'Saving…' : decision === 'VERIFIED' ? 'Verify booking' : 'Reject booking' }}</UiButton></div>
  </form>
</template>
