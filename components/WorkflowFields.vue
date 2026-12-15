<script setup lang="ts">
import { label } from '~/utils/forms'
import { actionTypes, incidents } from '~/utils/workflow'
import { memberRoleLabels, type MemberRole } from '~/utils/agreements'

const props = defineProps<{
  fields: Record<string, any>
  options: Record<string, { id: string; name: string; actions?: string[] }[]>
  optional: Set<string>
  dateFields: Set<string>
  path: string
}>()
const enums: Record<string, string[]> = {
  action: actionTypes,
  type: incidents,
  category: ['ACCOMMODATION', 'FOOD_AND_DINING', 'TOURS_AND_ACTIVITIES', 'TRANSPORTATION_AND_RENTALS'],
}
function variants(key: string) {
  if (key === 'role' && props.path === '/admin/agreements') return Object.keys(memberRoleLabels)
  if (key === 'decision' && props.path.startsWith('/admin/applications/')) return ['APPROVED', 'REJECTED', 'NEEDS_REVISION']
  if (key === 'decision' && props.path === '/cases/:caseId/review') return ['ELIGIBLE', 'NEEDS_INFORMATION', 'REJECTED']
  if (key === 'decision' && props.path === '/offers/:offerId/decision') return ['ACCEPTED', 'DECLINED']
  if (key === 'action') {
    const booking = props.options.bookingId?.find(booking => booking.id === props.fields.bookingId)
    return props.path === '/cases' ? booking?.actions ?? [] : actionTypes
  }
  return enums[key]
}
const long = new Set(['terms', 'description', 'reason', 'note', 'policy', 'impact', 'instructions', 'preferences', 'text', 'background', 'resolution', 'general', 'tourist', 'coordinator', 'provider', 'payment'])
const isAgreementTerm = (key: string) => props.path === '/admin/agreements' && !['role', 'version', 'terms'].includes(key)
const text = (key: string) => key === 'role' && props.path === '/admin/agreements' ? 'Agreement role' :
  isAgreementTerm(key) ? key : key === 'accepted' ? 'I authorize this coordinator' :
  key === 'deadline' ? 'Decision deadline' :
  key === 'proof' ? 'Reservation proof or confirmation reference' :
  key.endsWith('Cents') ? label(key.slice(0, -5)) + ' (₱)' :
  key.endsWith('Id') ? label(key.slice(0, -2)) : label(key)
function updateArray(key: string, choice: string, checked: boolean) {
  props.fields[key] = checked ? [...props.fields[key], choice] : props.fields[key].filter((item: string) => item !== choice)
}
watch(() => [props.fields.bookingId, props.options.bookingId], () => {
  if (props.path !== '/cases' || !('action' in props.fields)) return
  const booking = props.options.bookingId?.find(entry => entry.id === props.fields.bookingId)
  if (booking && !booking.actions?.includes(props.fields.action)) props.fields.action = ''
})

function datePart(value: unknown) { return typeof value === 'string' ? value.slice(0, 10) : '' }
function timePart(value: unknown) { return typeof value === 'string' ? value.slice(11, 16) : '' }
function updateDate(key: string, value: string) { props.fields[key] = value && timePart(props.fields[key]) ? `${value}T${timePart(props.fields[key])}` : value ? `${value}T00:00` : '' }
function updateTime(key: string, value: string) { props.fields[key] = datePart(props.fields[key]) && value ? `${datePart(props.fields[key])}T${value}` : props.fields[key] }
</script>
<template>
  <div class="grid gap-3 sm:grid-cols-2">
    <template v-for="(value, key) in fields" :key="key">
      <div v-if="key === 'items'" class="space-y-3 sm:col-span-2">
        <fieldset v-for="(item, index) in value" :key="index" class="rounded-xl border border-slate-200 p-3">
          <legend class="px-1 text-sm font-bold text-[#172B52]">Reservation {{ Number(index) + 1 }}</legend>
          <WorkflowFields :fields="item" :options="options" :optional="optional" :date-fields="dateFields" :path="path" />
          <button v-if="value.length > 1" type="button" class="mt-2 text-xs font-semibold text-red-700" @click="value.splice(index, 1)">Remove reservation {{ Number(index) + 1 }}</button>
        </fieldset>
        <button v-if="value.length < 10" type="button" class="text-sm font-semibold text-blue-700" @click="value.push({ bookingId: '', action: '', instructions: '' })">+ Add another reservation</button>
      </div>
      <fieldset v-else-if="key === 'actions' || key === 'providerAffiliations'" class="rounded-lg border border-slate-200 px-3 py-2 sm:col-span-2">
        <legend class="text-sm font-semibold text-[#172B52]">{{ key === 'actions' ? 'Actions the provider can consider' : 'Provider affiliations' }}</legend>
        <div class="flex flex-wrap gap-3">
          <label v-for="choice in (key === 'actions' ? actionTypes.map(id => ({ id, name: label(id) })) : options.providerId ?? [])" :key="choice.id" class="flex items-center gap-2 text-sm">
            <input type="checkbox" :checked="value.includes(choice.id)" @change="updateArray(key, choice.id, ($event.target as HTMLInputElement).checked)"> {{ choice.name }}
          </label>
        </div>
      </fieldset>
      <label v-else-if="key === 'attachmentRefs'" class="workspace-field sm:col-span-2">Supporting reference
        <input :value="value[0] ?? ''" @input="fields[key] = ($event.target as HTMLInputElement).value ? [($event.target as HTMLInputElement).value] : []">
      </label>
      <fieldset v-else-if="value && typeof value === 'object'" class="rounded-lg border border-slate-200 p-3 sm:col-span-2">
        <legend class="text-sm font-semibold text-[#172B52]">{{ text(key) }}</legend>
        <WorkflowFields :fields="value" :options="options" :optional="optional" :date-fields="dateFields" :path="path" />
      </fieldset>
      <label v-else-if="(value !== null || optional.has(key)) && !(key === 'version' && path === '/agreements/accept')" class="workspace-field" :class="(long.has(key) || isAgreementTerm(key)) && 'sm:col-span-2'">
        <span>{{ text(key) }} <span v-if="optional.has(key)" class="font-normal text-slate-500">(optional)</span></span>
        <select v-if="variants(key) || options[key]" v-model="fields[key]" :required="!optional.has(key)" :aria-label="text(key) + (optional.has(key) ? ' (optional)' : '')">
          <option value="">{{ options[key]?.length === 0 ? 'No options available' : 'Choose ' + text(key).toLowerCase() }}</option>
          <option v-for="choice in (variants(key)?.map(id => ({ id, name: key === 'role' ? memberRoleLabels[id as MemberRole] : label(id) })) ?? options[key])" :key="choice.id" :value="choice.id">{{ choice.name }}</option>
        </select>
        <input v-else-if="typeof value === 'boolean'" v-model="fields[key]" type="checkbox" :required="key === 'accepted'">
        <textarea v-else-if="long.has(key) || isAgreementTerm(key)" v-model="fields[key]" :required="!optional.has(key)" maxlength="3000" />
        <div v-else-if="dateFields.has(key)" class="grid gap-2 sm:col-span-2">
          <div class="grid gap-2 sm:grid-cols-2">
            <label class="workspace-field">Date<input type="date" :value="datePart(value)" :required="!optional.has(key)" @input="updateDate(key, ($event.target as HTMLInputElement).value)"></label>
            <label class="workspace-field">Time<input type="time" :value="timePart(value)" :required="!optional.has(key)" @input="updateTime(key, ($event.target as HTMLInputElement).value)"></label>
          </div>
          <p class="text-[11px] text-slate-500">Philippine Time (PHT)</p>
        </div>
        <input v-else-if="key.endsWith('Cents')" :value="value == null || value === '' ? '' : value / 100" type="number" min="0" step="0.01" :required="!optional.has(key)"
          @input="fields[key] = ($event.target as HTMLInputElement).value === '' ? '' : Math.round(($event.target as HTMLInputElement).valueAsNumber * 100)">
        <input v-else-if="typeof value === 'number'" v-model.number="fields[key]" type="number" min="0" step="1" :required="!optional.has(key)">
        <input v-else v-model="fields[key]" type="text" :required="!optional.has(key)">
      </label>
    </template>
  </div>
</template>
