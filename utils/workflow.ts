import catalog from '../data/actions.json'

export type Action = {
  group: string
  label: string
  roles: string[]
  method: string
  path: string
  body: Record<string, any> | null
  note?: string | null
  binary?: boolean
  confirm?: boolean
}
export const actions = catalog as Action[]
export const groups = ['Overview', 'Account', 'Directory', 'Bookings', 'Disruptions', 'Cases', 'Negotiation', 'Payment', 'Administration', 'Listings', 'Settlements', 'Agreements']
export const actionTypes = ['LATE_ARRIVAL', 'RESCHEDULE', 'CANCEL', 'CANCEL_WITH_REFUND', 'ALTERNATIVE']
export const incidents = ['LANDSLIDE', 'ROAD_FLOODING', 'ROAD_CLOSURE', 'BRIDGE_DAMAGE', 'ACCIDENT_ROAD_OBSTRUCTION', 'UNEXPECTED_ROAD_OBSTRUCTION', 'FLAT_TIRE', 'ENGINE_FAILURE', 'VEHICLE_OVERHEATING', 'MECHANICAL_BREAKDOWN', 'VEHICLE_ACCIDENT', 'PUBLIC_TRANSPORT_BREAKDOWN']

export function actionPath(path: string, ids: Record<string, string>) {
  return path.replace(/:(\w+)/g, (_, key: string) => {
    const id = ids[key]
    if (!id || !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(id)) {
      throw new Error('Select a valid record before continuing.')
    }
    return id
  })
}

export function cleanPayload(
  data: Record<string, any>,
  optional: Set<string>,
  dateFields: Set<string>,
): Record<string, any> {
  const fields: Record<string, any> = {}
  for (const [key, value] of Object.entries(data)) {
    if ((value === '' || value === null) && optional.has(key)) continue
    if (dateFields.has(key) && value) fields[key] = /(?:Z|[+-]\d{2}:?\d{2})$/.test(String(value)) ? new Date(value).toISOString() : new Date(`${value}:00+08:00`).toISOString()
    else if (Array.isArray(value)) fields[key] = value.map(item =>
      item && typeof item === 'object' ? cleanPayload(item, optional, dateFields) : item,
    )
    else if (value && typeof value === 'object') fields[key] = cleanPayload(value, optional, dateFields)
    else fields[key] = value
  }
  return fields
}
