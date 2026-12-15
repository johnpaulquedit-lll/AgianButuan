export const offerPresentation = /^Offer presented to tourist \(AgianButuan reference: ([\da-f-]{36})\)$/i

export type PortalThread = {
  key: string
  name: string
  context: string
  path?: `/cases/${string}/messages` | `/items/${string}/messages`
  canSend?: boolean
  notice?: string
  action?: { label: string; run: () => Promise<void> }
}
