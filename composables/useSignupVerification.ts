type SignupVerification = {
  email: string
  deliveryFailed?: boolean
  verificationToken?: string
  demoResendProof?: string
}

const storageKey = 'agianbutuan-registration'

export function useSignupVerification() {
  const pending = useState<SignupVerification | null>(storageKey, () => null)

  function restore() {
    if (pending.value || !import.meta.client) return
    try {
      const stored = sessionStorage.getItem(storageKey)
      const signup = stored ? JSON.parse(stored) as SignupVerification | null : null
      if (typeof signup?.email === 'string' && signup.email) pending.value = signup
    } catch { /* The current tab can still use its in-memory signup state. */ }
  }

  function save(signup: SignupVerification | null) {
    pending.value = signup
    if (!import.meta.client) return
    try {
      if (signup) sessionStorage.setItem(storageKey, JSON.stringify(signup))
      else sessionStorage.removeItem(storageKey)
    } catch { /* The current signup stays available in memory. */ }
  }

  return { pending, restore, save }
}
