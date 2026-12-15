export async function api<T = any>(path: string, options: {
  method?: string
  token?: string | null
  body?: unknown
  binary?: boolean
} = {}): Promise<T> {
  const headers: Record<string, string> = {}
  if (options.token) headers.Authorization = 'Bearer ' + options.token
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  let response: Response
  try {
    response = await fetch('/api/ag' + path, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    })
  } catch {
    throw Object.assign(new Error('Could not connect. Check your connection and try again.'), { status: 0 })
  }
  if (response.status === 204) return undefined as T
  if (options.binary && response.ok) return await response.blob() as T
  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    const message = payload?.data?.message ?? payload?.message
    throw Object.assign(new Error(Array.isArray(message) ? message.join(' · ') :
      typeof message === 'string' ? message : (response.status >= 500 ? 'AgianButuan is temporarily unavailable. Please try again.' : 'The request could not be completed.')), { status: response.status })
  }
  return payload
}
