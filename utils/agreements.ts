export const memberRoleLabels = {
  TOURIST: 'Tourist',
  PROVIDER: 'Tourism service provider',
  COORDINATOR: 'Booking coordinator',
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
