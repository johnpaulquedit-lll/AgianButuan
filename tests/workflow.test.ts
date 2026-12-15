import { describe, expect, it } from 'vitest'
import { actionPath, cleanPayload } from '../utils/workflow'
import { loginSchema } from '../utils/forms'

describe('workflow requests', () => {
  it('requires a valid record ID', () => {
    expect(() => actionPath('/cases/:caseId', { caseId: '../auth' })).toThrow()
    const caseId = 'c880f9c8-d6e1-4f24-9d21-658f0d442cb3'
    expect(actionPath('/cases/:caseId', { caseId })).toBe('/cases/' + caseId)
  })
  it('normalizes nested fields and keeps explicit nulls required by the API', () => {
    const data = { reason: null, items: [{ instructions: '', startsAt: '2026-12-10T01:15:00Z' }] }
    expect(cleanPayload(data, new Set(['instructions']), new Set(['startsAt']))).toEqual({
      reason: null, items: [{ startsAt: '2026-12-10T01:15:00.000Z' }],
    })
  })
  it('rejects incomplete login credentials', () => {
    expect(loginSchema.safeParse({ email: 'wrong', password: 'short' }).success).toBe(false)
  })
})
