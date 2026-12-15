<script setup lang="ts">
import { CalendarDays } from '@lucide/vue'

const timeZone = 'Asia/Manila'
const partsFormat = new Intl.DateTimeFormat('en-PH', { timeZone, year: 'numeric', month: 'numeric', day: 'numeric' })
const monthFormat = new Intl.DateTimeFormat('en-PH', { timeZone, month: 'long', year: 'numeric' })
const dayFormat = new Intl.DateTimeFormat('en-PH', { timeZone, dateStyle: 'full' })
const clockFormat = new Intl.DateTimeFormat('en-PH', { timeZone, hour: 'numeric', minute: '2-digit', second: '2-digit' })
const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const now = ref<Date>()
let timer: ReturnType<typeof setInterval> | undefined

const month = computed(() => {
  if (!now.value) return null
  const parts = partsFormat.formatToParts(now.value)
  const year = Number(parts.find(part => part.type === 'year')?.value)
  const monthNumber = Number(parts.find(part => part.type === 'month')?.value)
  const today = Number(parts.find(part => part.type === 'day')?.value)
  const leading = new Date(Date.UTC(year, monthNumber - 1, 1)).getUTCDay()
  const days = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate()
  return { today, dates: Array.from({ length: leading + days }, (_, index) => index - leading + 1) }
})

onMounted(() => {
  const update = () => { now.value = new Date() }
  update()
  timer = setInterval(update, 1000)
})
onBeforeUnmount(() => { if (timer) clearInterval(timer) })
</script>

<template>
  <section class="portal-card portal-detail-card portal-calendar border" aria-labelledby="portal-calendar-title">
    <header class="portal-card-header"><h2 id="portal-calendar-title"><CalendarDays :size="19" aria-hidden="true" /> Calendar</h2></header>
    <div v-if="now && month" class="portal-card-body">
      <div class="portal-calendar-clock">
        <strong>{{ dayFormat.format(now) }}</strong>
        <time :datetime="now.toISOString()">{{ clockFormat.format(now) }} PHT</time>
      </div>
      <div class="portal-calendar-grid" :aria-label="monthFormat.format(now)">
        <span v-for="weekday in weekdays" :key="weekday" class="portal-calendar-weekday">{{ weekday }}</span>
        <span v-for="day in month.dates" :key="day" :aria-current="day === month.today ? 'date' : undefined" :aria-hidden="day <= 0 ? 'true' : undefined">{{ day > 0 ? day : '' }}</span>
      </div>
    </div>
  </section>
</template>
