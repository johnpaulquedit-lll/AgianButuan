export const memberRoleLabels = {
  TOURIST: 'Tourist',
  PROVIDER: 'Tourism Service Provider',
  COORDINATOR: 'Booking Coordinator',
} as const

export type MemberRole = keyof typeof memberRoleLabels
export type MemberAgreement = {
  role: MemberRole
  version: string
  terms: Record<string, string>
}

export function currentAgreementPath(role: MemberRole) {
  return '/agreements/current?role=' + encodeURIComponent(role)
}
