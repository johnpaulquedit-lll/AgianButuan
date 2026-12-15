import { groups } from './workflow'
import { portalProfileAliases, portalSections } from './portal-navigation'

const sections = new Set([...groups.map(group => group.toLowerCase()), ...Object.values(portalSections).flat(), ...portalProfileAliases, 'branch-profile'])

export function workspaceReturn(value: unknown) {
  if (typeof value !== 'string') return undefined
  const [path] = value.split(/[?#]/, 1)
  const section = path?.match(/^\/workspace\/([a-z-]+)$/)?.[1]
  return section && sections.has(section) ? value : undefined
}

export function authQuery(query: Record<string, unknown>) {
  const providerId = typeof query.providerId === 'string' ? query.providerId : undefined
  const next = workspaceReturn(query.next)
  return { ...(providerId ? { providerId } : {}), ...(next ? { next } : {}) }
}
