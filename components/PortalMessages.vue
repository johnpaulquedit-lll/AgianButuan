<script setup lang="ts">
import { MessageCircle, Search, Send } from '@lucide/vue'
import { offerPresentation, type PortalThread } from '~/utils/portal-messages'

type Message = { id: string; senderId: string; body: string; createdAt: string }

const props = defineProps<{ threads: PortalThread[] }>()
const session = useSessionStore()
const route = useRoute()
const router = useRouter()
const filter = ref('')
const messages = ref<Record<string, Message[]>>({})
const drafts = ref<Record<string, string>>({})
const errors = ref<Record<string, string>>({})
const pending = ref('')
const history = ref<HTMLDivElement>()
const reading = reactive(new Set<string>())
const selected = computed(() => props.threads.find(thread => thread.key === route.query.thread) || props.threads[0])
const visible = computed(() => {
  const query = filter.value.toLowerCase().trim()
  return props.threads.filter(thread => `${thread.name} ${thread.context}`.toLowerCase().includes(query))
})
const time = new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', dateStyle: 'medium', timeStyle: 'short' })
let timer: ReturnType<typeof setInterval> | undefined
let stopped = false

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase()
}

function timestamp(value: string) {
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? `${time.format(date)} PHT` : ''
}

function choose(thread: PortalThread) {
  void router.replace({ query: { ...route.query, thread: thread.key } })
}

async function scrollToLatest() {
  await nextTick()
  if (history.value) history.value.scrollTop = history.value.scrollHeight
}

async function loadMessages(silent = false) {
  const thread = selected.value
  if (!thread?.path || reading.has(thread.key) || !session.token) return
  const token = session.token
  if (!silent) errors.value[thread.key] = ''
  reading.add(thread.key)
  try {
    const rows = await session.request<Message[]>(thread.path)
    if (stopped || token !== session.token) return
    const current = messages.value[thread.key] || []
    const visibleRows = thread.path.startsWith('/cases/') ? rows.filter(row => !offerPresentation.test(row.body)) : rows
    const combined = new Map([...current, ...visibleRows].map(row => [row.id, row]))
    const atBottom = !history.value || history.value.scrollHeight - history.value.scrollTop - history.value.clientHeight < 55
    messages.value[thread.key] = [...combined.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    if (selected.value?.key === thread.key && (atBottom || !silent)) void scrollToLatest()
  } catch (problem) {
    if (!silent && token === session.token) errors.value[thread.key] = (problem as Error).message || 'Could not load this conversation.'
  } finally { reading.delete(thread.key) }
}

async function sendMessage() {
  const thread = selected.value
  if (!thread?.path || !thread.canSend || pending.value) return
  const text = drafts.value[thread.key]?.trim()
  if (!text) return
  const token = session.token
  pending.value = thread.key
  errors.value[thread.key] = ''
  try {
    const sent = await session.request<Message>(thread.path, { method: 'POST', body: { text } })
    if (stopped || token !== session.token) return
    const rows = messages.value[thread.key] || []
    if (!rows.some(row => row.id === sent.id)) messages.value[thread.key] = [...rows, sent]
    drafts.value[thread.key] = ''
    if (selected.value?.key === thread.key) void scrollToLatest()
  } catch (problem) {
    if (token === session.token) errors.value[thread.key] = (problem as Error).message || 'Could not send this message.'
  } finally { pending.value = '' }
}

async function startExistingThread() {
  const thread = selected.value
  if (!thread?.action || pending.value) return
  pending.value = thread.key
  errors.value[thread.key] = ''
  try { await thread.action.run() }
  catch (problem) { errors.value[thread.key] = (problem as Error).message || 'Could not update this case.' }
  finally { pending.value = '' }
}

watch([() => selected.value?.key, () => selected.value?.path], () => { void loadMessages(); void scrollToLatest() })
onMounted(() => {
  void loadMessages()
  timer = setInterval(() => { if (!document.hidden) void loadMessages(true) }, 12000)
})
onBeforeUnmount(() => {
  stopped = true
  if (timer) clearInterval(timer)
})
</script>

<template>
  <section class="portal-stack" aria-label="Private conversations">
    <header class="portal-page-heading"><h1>Messages</h1></header>
    <div class="portal-record-layout">
      <aside class="portal-inbox-list portal-card border" aria-label="Conversation list">
        <label v-if="threads.length" class="portal-inbox-search"><Search :size="16" aria-hidden="true" />
          <input v-model="filter" type="search" aria-label="Search conversations" placeholder="Search conversations">
        </label>
        <ul v-if="visible.length" class="portal-inbox-threads portal-record-list">
          <li v-for="thread in visible" :key="thread.key">
            <button type="button" class="portal-record-row" :aria-current="thread.key === selected?.key ? 'true' : undefined" @click="choose(thread)">
              <span class="portal-message-avatar" aria-hidden="true">{{ initials(thread.name) }}</span>
              <span class="portal-thread-preview">
                <strong>{{ thread.name }}</strong><small>{{ thread.context }}</small>
                <span v-if="messages[thread.key]?.length">{{ messages[thread.key]?.at(-1)?.body }}</span>
              </span>
            </button>
          </li>
        </ul>
        <p v-else class="portal-inbox-note">{{ threads.length ? 'No conversations match your search.' : 'Case and provider-request conversations appear here when available.' }}</p>
      </aside>

      <section v-if="selected" class="portal-inbox-conversation portal-detail-card portal-card border" :aria-label="`Conversation with ${selected.name}`">
        <header class="portal-message-header portal-card-header">
          <span class="portal-message-avatar" aria-hidden="true">{{ initials(selected.name) }}</span>
          <div><h2>{{ selected.name }}</h2><p>{{ selected.context }}</p></div>
        </header>

        <div v-if="selected.path" ref="history" class="portal-message-history" role="log" aria-label="Messages" tabindex="0">
          <p v-if="reading.has(selected.key) && !messages[selected.key]" class="portal-inbox-note">Loading messages…</p>
          <p v-else-if="!messages[selected.key]?.length && !errors[selected.key]" class="portal-inbox-note">No messages in this conversation yet.</p>
          <article v-for="message in messages[selected.key]" :key="message.id" class="portal-message" :class="{ 'portal-message-own': message.senderId === session.user?.id }">
            <p>{{ message.body }}</p>
            <time :datetime="message.createdAt">{{ timestamp(message.createdAt) }}</time>
          </article>
        </div>

        <div v-if="!selected.path || !selected.canSend" class="portal-message-notice">
          <p>{{ selected.notice || 'This conversation is read-only.' }}</p>
          <button v-if="selected.action" type="button" class="portal-settings-save" :disabled="!!pending" @click="startExistingThread">{{ pending === selected.key ? 'Updating…' : selected.action.label }}</button>
        </div>
        <p v-if="errors[selected.key]" class="portal-message-error" role="alert">{{ errors[selected.key] }}</p>
        <form v-if="selected.path && selected.canSend" class="portal-message-compose" @submit.prevent="sendMessage">
          <textarea v-model="drafts[selected.key]" class="portal-input" aria-label="Message" placeholder="Write a message" rows="2" maxlength="3000" required :disabled="pending === selected.key" />
          <button class="portal-settings-save" type="submit" :disabled="!!pending || !drafts[selected.key]?.trim()"><Send :size="16" aria-hidden="true" /> Send</button>
        </form>
      </section>
      <div v-else class="portal-inbox-empty portal-card border bg-white"><MessageCircle :size="25" aria-hidden="true" /><p>Select a conversation to view its messages.</p></div>
    </div>
  </section>
</template>
