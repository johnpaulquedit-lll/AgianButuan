export const portalSections = {
  TOURIST: ['overview', 'my-bookings', 'road-disruptions', 'coordination-cases', 'messages', 'register-reservation', 'create-coordination-case', 'profile'],
  COORDINATOR: ['overview', 'assigned-cases', 'availability', 'messages', 'profile'],
  PROVIDER: ['branch-overview', 'service-listings', 'booking-verification', 'requests', 'messages', 'profile'],
  ADMIN: ['overview', 'applications', 'accounts', 'cases', 'disputes', 'settlements', 'agreements', 'profile'],
} as const

const compatibility: Record<string, Record<string, string>> = {
  TOURIST: { bookings: 'my-bookings', disruptions: 'road-disruptions', cases: 'coordination-cases', negotiation: 'coordination-cases', payment: 'coordination-cases' },
  COORDINATOR: { cases: 'assigned-cases', negotiation: 'assigned-cases' },
  PROVIDER: { 'branch-profile': 'branch-overview', bookings: 'booking-verification', listings: 'service-listings', negotiation: 'requests' },
  ADMIN: { administration: 'applications', payment: 'settlements' },
}

export const portalProfileHash = '#portal-profile'
export const portalProfileAliases = ['profile-and-agreements', 'account', 'my-profile']

export function portalSection(role: keyof typeof portalSections, current: string) {
  const sections: readonly string[] = portalSections[role]
  if (portalProfileAliases.includes(current)) return 'profile'
  return sections.includes(current) ? current : compatibility[role]?.[current] ?? sections[0]!
}
