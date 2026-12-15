import { encodeFile, imageTypes } from './forms'

export const applicationImageCount = 5
const maxReferenceLength = 3000
const imageReferencePattern = /^data:image\/(?:jpeg|png|webp);base64,[a-z\d+/]+={0,2}$/i

export function isApplicationImageReference(value: unknown): value is string {
  return typeof value === 'string' && value.length <= maxReferenceLength && imageReferencePattern.test(value)
}

export async function applicationImageReference(file: File) {
  if (!imageTypes.includes(file.type) || !file.size) throw new Error('Choose a JPEG, PNG, or WebP image.')
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('This image could not be opened.')
  })

  try {
    // The application endpoint accepts up to 3,000 characters per attachment reference.
    if (file.size <= Math.floor(maxReferenceLength * 3 / 4)) {
      const original = `data:${file.type};base64,${await encodeFile(file, imageTypes)}`
      if (isApplicationImageReference(original)) return original
    }

    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d', { alpha: false })
    if (!context) throw new Error('The image could not be prepared in this browser.')
    for (const size of [320, 224, 160, 112, 80, 56, 32]) {
      const scale = Math.min(1, size / Math.max(bitmap.width, bitmap.height))
      canvas.width = Math.max(1, Math.round(bitmap.width * scale))
      canvas.height = Math.max(1, Math.round(bitmap.height * scale))
      context.fillStyle = '#fff'
      context.fillRect(0, 0, canvas.width, canvas.height)
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      const preview = canvas.toDataURL('image/jpeg', 0.56)
      if (isApplicationImageReference(preview)) return preview
    }
    throw new Error('This image could not fit in an application attachment.')
  } finally { bitmap.close() }
}
