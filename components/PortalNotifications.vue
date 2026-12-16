<script setup lang="ts">
import { Bell } from '@lucide/vue'

type Notice = { id: string; message: string; createdAt: string; readAt: string | null }

const session = useSessionStore()
const button = ref<HTMLButtonElement>()
const open = ref(false)
const unread = ref(0)
const notices = ref<Notice[]>([])
const hasMore = ref(false)
const pageSize = 100
const loading = ref(false)
const pending = ref('')
const error = ref('')
let countRequest = 0
const dateFormat = new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', dateStyle: 'medium', timeStyle: 'short' })

async function loadUnread() {
  const token = session.token
  const request = ++countRequest
  if (!token) return
  try {
    const result = await session.request<{ unreadCount: number }>('/notifications/unread-count')
    if (token === session.token && request === countRequest) unread.value = result.unreadCount ?? 0
  } catch {
    // The inbox can still be opened to retry fetching notifications.
  }
}

async function loadNotices(append = false) {
  const token = session.token
  if (!token || loading.value || pending.value) return
  loading.value = true
  error.value = ''
  try {
    const offset = append ? notices.value.length : 0
    const result = await session.request<Notice[]>(`/notifications?limit=${pageSize}${offset ? '&offset=' + offset : ''}`)
    if (token === session.token) {
      notices.value = append
        ? [...new Map([...notices.value, ...result].map(notice => [notice.id, notice])).values()]
        : result
      hasMore.value = result.length === pageSize
    }
  } catch (problem) {
    if (token === session.token) error.value = (problem as Error).message
  } finally {
    loading.value = false
  }
}

function toggle() {
  open.value = !open.value
  if (open.value) {
    void loadNotices()
    void loadUnread()
  }
}

function close() {
  if (!open.value) return
  open.value = false
  button.value?.focus()
}

async function update(notice: Notice, action: 'read' | 'dismiss') {
  const token = session.token
  if (!token || loading.value || pending.value) return
  pending.value = notice.id
  error.value = ''
  const path = `/notifications/${encodeURIComponent(notice.id)}`
  try {
    if (action === 'read') {
      const updated = await session.request<Notice>(path + '/read', { method: 'PATCH' })
      if (token === session.token) notices.value = notices.value.map(entry => entry.id === notice.id ? updated : entry)
    } else {
      await session.request(path, { method: 'DELETE' })
      if (token === session.token) notices.value = notices.value.filter(entry => entry.id !== notice.id)
    }
    if (token === session.token) await loadUnread()
  } catch (problem) {
    if (token === session.token) error.value = (problem as Error).message
  } finally {
    pending.value = ''
  }
}

onMounted(() => void loadUnread())
</script>

<template>
  <div class="portal-notifications" @keydown.esc.stop="close">
    <button ref="button" type="button" class="portal-notifications-trigger" :aria-expanded="open"
      :aria-controls="open ? 'portal-notification-inbox' : undefined"
      :aria-label="unread ? `Notifications, ${unread} unread` : 'Notifications'" @click="toggle">
      <Bell :size="18" aria-hidden="true" />
      <span v-if="unread" class="portal-notification-count" aria-hidden="true">{{ unread > 99 ? '99+' : unread }}</span>
    </button>
    <section v-if="open" id="portal-notification-inbox" class="portal-card portal-notification-inbox border" aria-label="Notifications">
      <h2>Notifications</h2>
      <p v-if="loading" role="status">Loading notifications…</p>
      <p v-if="error" role="alert" class="text-red-800">{{ error }} <button type="button" class="work-link" @click="loadNotices()">Reload notifications</button></p>
      <p v-if="!loading && !error && !notices.length">You have no notifications.</p>
      <ul v-if="notices.length">
        <li v-for="notice in notices" :key="notice.id" :class="{ 'portal-notice-unread': !notice.readAt }">
          <p>{{ notice.message }}</p>
          <time :datetime="notice.createdAt">{{ dateFormat.format(new Date(notice.createdAt)) }} PHT</time>
          <div class="portal-notice-actions">
            <button v-if="!notice.readAt" type="button" :disabled="Boolean(pending) || loading" @click="update(notice, 'read')">Mark as read</button>
            <button type="button" :disabled="Boolean(pending) || loading" @click="update(notice, 'dismiss')">Dismiss</button>
          </div>
        </li>
      </ul>
      <p v-if="hasMore"><button type="button" class="work-link" :disabled="loading || !!pending" @click="loadNotices(true)">Load older notifications</button></p>
    </section>
  </div>
</template>

<style scoped>
.portal-notifications { position: relative; }
.portal-notifications-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-width: 44px;
  min-height: 44px;
  padding-inline: 8px;
  border: 1px solid var(--color-line);
  border-radius: var(--portal-control-radius);
  background: var(--portal-surface);
}
.portal-notifications-trigger:hover { background: var(--color-blue-50); }
.portal-notification-count { padding: 1px 5px; border-radius: 4px; background: var(--color-action); color: white; font-size: .6875rem; font-weight: 700; }
.portal-notification-inbox { position: absolute; z-index: 30; top: calc(100% + 6px); right: 0; width: min(340px, calc(100vw - 24px)); }
.portal-notification-inbox h2, .portal-notification-inbox > p { padding: 10px 12px; }
.portal-notification-inbox h2 { border-bottom: 1px solid var(--color-line); font: 800 1rem var(--font-display); }
.portal-notification-inbox p { font-size: .875rem; }
.portal-notification-inbox ul { max-height: min(410px, 58dvh); overflow: auto; }
.portal-notification-inbox li { display: grid; gap: 4px; padding: 10px 12px; }
.portal-notification-inbox li + li { border-top: 1px solid var(--color-line); }
.portal-notice-unread { background: var(--color-blue-50); }
.portal-notification-inbox time { color: var(--color-ink); font-size: .75rem; }
.portal-notice-actions { display: flex; flex-wrap: wrap; gap: 10px; }
.portal-notice-actions button { min-height: 36px; color: var(--color-action); font-size: .75rem; font-weight: 700; }
.portal-notice-actions button:hover:not(:disabled) { text-decoration: underline; }
.portal-notice-actions button:disabled { opacity: .6; }
@media (max-width: 540px) {
  .portal-notification-inbox { position: fixed; top: auto; right: 12px; margin-top: 6px; }
}
</style>
