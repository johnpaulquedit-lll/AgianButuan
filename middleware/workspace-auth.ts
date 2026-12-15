import { portalProfileHash, portalSection } from '~/utils/portal-navigation'

export default defineNuxtRouteMiddleware(async (to) => {
  if (import.meta.server) return
  const session = useSessionStore()
  await session.restore()
  if (session.restoreError) return
  if (!session.user) return navigateTo({ path: '/login', query: { next: to.fullPath } }, { replace: true })

  const current = String(to.params.section || '')
  if (to.hash === portalProfileHash) {
    return navigateTo({ path: '/workspace/profile', query: to.query }, { replace: true })
  }
  const section = portalSection(session.user.role, current)
  if (section !== current) {
    return navigateTo({ path: '/workspace/' + section, query: to.query }, { replace: true })
  }
})
