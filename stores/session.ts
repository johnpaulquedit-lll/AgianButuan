import { defineStore } from 'pinia'
import { api } from '~/utils/http'

export type Role = 'TOURIST' | 'PROVIDER' | 'COORDINATOR' | 'ADMIN'
type User = {
  id: string
  name: string
  email: string
  phone?: string
  location?: string
  bio?: string
  avatar?: string
  role: Role
  approval: string
  verifiedAt?: string | null
  reviewNote?: string | null
  applicationNote?: string | null
  agreementVersion?: string | null
  agreementAcceptedAt?: string | null
  branch?: { id: string; name: string; address: string; barangay: string; contact: string; supportHours: string; policy: string; category?: string; bookingUrl?: string | null } | null
}

export const useSessionStore = defineStore('session', () => {
  const token = ref<string | null>(null)
  const user = ref<User | null>(null)
  const ready = ref(false)
  const restoreError = ref('')
  let restoring: Promise<void> | undefined

  function clear() {
    token.value = null
    user.value = null
    restoreError.value = ''
    if (import.meta.client) {
      try { sessionStorage.removeItem('agianbutuan-token') } catch { /* Session storage can be disabled. */ }
    }
  }

  async function refresh() {
    const current = token.value
    if (!current) return
    const profile = await api<User>('/auth/me', { token: current })
    if (token.value === current) user.value = profile
  }

  function restore(retry = false) {
    if (restoring) return restoring
    if (!import.meta.client || (ready.value && !retry)) return Promise.resolve()
    ready.value = false
    restoreError.value = ''
    restoring = restoreStoredSession().finally(() => {
      restoring = undefined
      ready.value = true
    })
    return restoring
  }

  async function restoreStoredSession() {
    try { token.value = sessionStorage.getItem('agianbutuan-token') } catch { return }
    const current = token.value
    try {
      await refresh()
    } catch (error) {
      if (token.value !== current) return
      if ((error as { status?: number }).status === 401) clear()
      else restoreError.value = 'We could not reopen your session. Try again to return to your workspace.'
    }
  }

  async function signIn(body: { email: string; password: string }) {
    const result = await api<{ accessToken: string }>('/auth/login', { method: 'POST', body })
    const profile = await api<User>('/auth/me', { token: result.accessToken })
    token.value = result.accessToken
    user.value = profile
    ready.value = true
    restoreError.value = ''
    try { sessionStorage.setItem('agianbutuan-token', result.accessToken) } catch { /* Keep the current tab signed in. */ }
  }

  async function request<T = any>(path: string, options: Parameters<typeof api>[1] = {}): Promise<T> {
    const current = token.value
    try {
      return await api<T>(path, { ...options, token: current })
    } catch (error) {
      if (current && current === token.value && (error as { status?: number }).status === 401) clear()
      throw error
    }
  }

  async function updateProfile(name: string) {
    const current = token.value
    const updated = await request<Partial<User>>('/users/me', { method: 'PATCH', body: { name } })
    if (current && current === token.value && user.value) user.value = { ...user.value, ...updated }
  }

  return { ready, restoreError, token, user, restore, refresh, signIn, clear, request, updateProfile }
})
