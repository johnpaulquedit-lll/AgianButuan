import { mockApi } from '../../utils/mock-api'

export default defineEventHandler((event) => {
  const config = useRuntimeConfig(event)
  const path = getRouterParam(event, 'path') ?? ''
  const segments = path.split('/')
  if (segments.some(segment => !/^[A-Za-z0-9_-]+$/.test(segment))) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid API path' })
  }
  if (import.meta.dev && String(config.mockApi) === 'true') {
    setResponseHeader(event, 'X-AgianButuan-API', 'mock')
    return mockApi(event, path)
  }

  const base = new URL(config.apiBase)
  base.pathname = base.pathname.replace(/\/$/, '') + '/' + segments.join('/')
  base.search = getRequestURL(event).search
  return proxyRequest(event, base.toString())
})
