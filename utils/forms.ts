import { z } from 'zod'

export const loginSchema = z.object({
  email: z.email('Enter a valid email address.').max(254),
  password: z.string().min(12, 'Enter your password (at least 12 characters).').max(128),
})

export const imageLimit = 1024 * 1024
export const imageTypes = ['image/jpeg', 'image/png', 'image/webp']
export const attachmentTypes = [...imageTypes, 'application/pdf']
export const money = (value: number) => new Intl.NumberFormat('en-PH', {
  style: 'currency', currency: 'PHP',
}).format(value / 100)

export function label(key: string) {
  return key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ')
    .toLowerCase().replace(/^./, first => first.toUpperCase())
}

export function dateTime(offsetHours = 0) {
  return new Date(Date.now() + (offsetHours + 8) * 3600000).toISOString().slice(0, 16)
}

export async function encodeFile(file: File, allowedTypes: string[]) {
  if (!allowedTypes.includes(file.type)) throw new Error('Choose a supported file type.')
  if (file.size > imageLimit) throw new Error('The file must be 1 MiB or smaller.')
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('The file could not be read.'))
    reader.onload = () => resolve(String(reader.result).split(',')[1]!)
    reader.readAsDataURL(file)
  })
}

export async function encodeAttachment(file: File) {
  return {
    name: file.name.trim().replace(/[^a-zA-Z0-9._ -]/g, '_').slice(0, 100),
    mimeType: file.type,
    base64: await encodeFile(file, attachmentTypes),
  }
}
