<script setup lang="ts">
import { ChevronRight, ClipboardList, Search } from '@lucide/vue'
import { label } from '~/utils/forms'
import { recordStatus, recordTitle, statusTone } from '~/utils/record-display'

const props = withDefaults(defineProps<{
  title: string
  description?: string
  entries: Record<string, any>[]
  empty: string
  searchable?: boolean
  busy?: boolean
}>(), { searchable: false, busy: false })
const emit = defineEmits<{ open: [record: Record<string, any>] }>()
const search = ref('')
const status = ref('')
const statuses = computed(() => [...new Set(props.entries.map(recordStatus).filter(Boolean))])
const filtered = computed(() => {
  const query = search.value.trim().toLowerCase()
  return props.entries.filter(record => {
    const text = [recordTitle(record), record.reference, record.email, record.address, record.category, record.holder].filter(Boolean).join(' ').toLowerCase()
    return (!status.value || recordStatus(record) === status.value) && (!query || text.includes(query))
  })
})
function summary(r: Record<string, any>) {
  const value = r.createdAt || r.startsAt || r.occurredAt
  const date = value && new Date(value).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })
  return [r.reference || r.email || r.address || (r.category ? label(r.category) : ''), date].filter(Boolean).join(' · ')
}
</script>

<template>
  <section class="work-panel" :aria-busy="busy">
    <header class="work-panel-heading">
      <div><h2 class="work-section-title">{{ title }}</h2><p v-if="description" class="work-note mt-1">{{ description }}</p></div>
      <slot name="header" />
    </header>
    <div v-if="searchable && entries.length" class="work-filters">
      <label class="work-search">
        <Search :size="16" aria-hidden="true" /><span class="sr-only">Search {{ title }}</span>
        <input v-model="search" type="search" placeholder="Search records">
      </label>
      <label v-if="statuses.length > 1" class="work-filter">
        <span class="sr-only">Filter by status</span>
        <select v-model="status"><option value="">All statuses</option><option v-for="option in statuses" :key="option" :value="option">{{ label(option) }}</option></select>
      </label>
    </div>
    <p v-if="busy && !entries.length" class="work-loading" role="status">Loading records…</p>
    <div v-else-if="!filtered.length" class="work-empty">
      <span class="work-empty-icon"><ClipboardList :size="22" aria-hidden="true" /></span>
      <p class="mt-2 text-sm font-bold text-[#172B52]">{{ entries.length ? 'No matching records' : empty }}</p>
      <button v-if="entries.length" type="button" class="work-link mt-2" @click="search = ''; status = ''">Clear filters</button>
    </div>
    <ul v-else class="work-records">
      <li v-for="(record, index) in filtered" :key="record.id ?? index">
        <button class="work-record" type="button" @click="emit('open', record)">
          <span class="min-w-0">
            <span class="block truncate text-sm font-bold text-[#172B52]">{{ recordTitle(record) }}</span>
            <span v-if="summary(record)" class="mt-1 block truncate text-xs text-slate-600">{{ summary(record) }}</span>
          </span>
          <span class="flex shrink-0 items-center gap-2">
            <span v-if="recordStatus(record)" class="work-status" :class="statusTone(recordStatus(record))">{{ label(recordStatus(record)) }}</span>
            <ChevronRight :size="16" class="text-slate-400" aria-hidden="true" />
          </span>
        </button>
      </li>
    </ul>
  </section>
</template>
