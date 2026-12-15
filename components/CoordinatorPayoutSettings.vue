<script setup lang="ts">
import { Wallet, X } from '@lucide/vue'
import { encodeFile, imageTypes } from '~/utils/forms'

const props = defineProps<{ accountId: string; editing: boolean }>()
const emit = defineEmits<{ toggle: [] }>()
const methods = ['GCash', 'Maya (PayMaya)', 'Bank transfer', 'Other'] as const
type Method = typeof methods[number]
const form = reactive({ method: '' as Method | '', service: '', accountName: '', accountNumber: '', qr: '' })
const storageKey = `agianbutuan-payout-draft:${props.accountId}`
const preparing = ref(false)
const error = ref('')
const status = ref('')
const serviceRequired = computed(() => form.method === 'Bank transfer' || form.method === 'Other')
const imagePattern = /^data:image\/(?:jpeg|png|webp);base64,[a-z\d+/]+={0,2}$/i

onMounted(() => {
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey) || 'null')
    if (!saved || !methods.includes(saved.method)) return
    Object.assign(form, {
      method: saved.method,
      service: typeof saved.service === 'string' ? saved.service : '',
      accountName: typeof saved.accountName === 'string' ? saved.accountName : '',
      accountNumber: typeof saved.accountNumber === 'string' ? saved.accountNumber : '',
      qr: typeof saved.qr === 'string' && imagePattern.test(saved.qr) ? saved.qr : '',
    })
  } catch { /* The fields remain available if browser storage cannot be read. */ }
})

async function selectQr(event: Event) {
  const input = event.currentTarget as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file || preparing.value) return
  preparing.value = true
  error.value = status.value = ''
  try {
    form.qr = `data:${file.type};base64,${await encodeFile(file, imageTypes)}`
  } catch (problem) {
    error.value = (problem as Error).message || 'The QR image could not be read.'
  } finally { preparing.value = false }
}

function save() {
  if (preparing.value) return
  error.value = status.value = ''
  const accountName = form.accountName.trim()
  const accountNumber = form.accountNumber.trim()
  const service = serviceRequired.value ? form.service.trim() : ''
  if (!form.method || !accountName || !accountNumber || (serviceRequired.value && !service)) {
    error.value = 'Enter the payout method and account details.'
    return
  }
  try {
    sessionStorage.setItem(storageKey, JSON.stringify({ ...form, accountName, accountNumber, service }))
    Object.assign(form, { accountName, accountNumber, service })
    status.value = 'Payout details saved in this tab.'
  } catch { error.value = 'Browser storage could not save the payout details.' }
}
</script>

<template>
  <section class="portal-profile-group" aria-labelledby="coordinator-payout-title">
    <div class="portal-settings-header">
      <h3 id="coordinator-payout-title"><Wallet :size="19" aria-hidden="true" /> Payment details</h3>
      <button type="button" class="portal-settings-toggle" :aria-expanded="editing" aria-controls="coordinator-payout-editor" @click="emit('toggle')">
        {{ editing ? 'Hide payout details' : 'Edit payout details' }}
      </button>
    </div>
    <form v-show="editing" id="coordinator-payout-editor" class="portal-settings-editor grid gap-4" @submit.prevent="save">
      <p class="text-sm text-ink">Payout details are a draft saved in this browser tab.</p>
      <fieldset class="portal-settings-fields" :disabled="preparing">
        <label>Payout method<select v-model="form.method" class="portal-input" required>
          <option disabled value="">Select a method</option>
          <option v-for="method in methods" :key="method">{{ method }}</option>
        </select></label>
        <label v-if="serviceRequired">{{ form.method === 'Bank transfer' ? 'Bank name' : 'Payment service' }}<input v-model="form.service" class="portal-input" maxlength="100" required></label>
        <label>Account name<input v-model="form.accountName" class="portal-input" maxlength="160" required></label>
        <label>Account number<input v-model="form.accountNumber" class="portal-input" type="text" autocomplete="off" maxlength="80" required></label>
        <label class="portal-settings-wide">QR code (optional)<input class="portal-input portal-picture-file" type="file" :accept="imageTypes.join(',')" @change="selectQr"></label>
        <div v-if="form.qr" class="portal-settings-wide flex flex-wrap items-center gap-3">
          <img :src="form.qr" alt="Payout QR code preview" class="size-24 rounded-lg border border-line bg-white object-contain">
          <button type="button" class="portal-picture-remove" @click="form.qr = ''; status = ''"><X :size="17" aria-hidden="true" /> Remove QR code</button>
        </div>
      </fieldset>
      <p v-if="error" class="text-sm text-red-800" role="alert">{{ error }}</p>
      <p v-if="status" class="text-sm text-green-800" role="status">{{ status }}</p>
      <div><button type="submit" class="portal-settings-save" :disabled="preparing">{{ preparing ? 'Reading image…' : 'Save payout details' }}</button></div>
    </form>
  </section>
</template>
