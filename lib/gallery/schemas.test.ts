import { describe, expect, it } from 'vitest'
import { discardGalleryUploadSchema, saveGallerySchema, validateGalleryFile } from './schemas'

function buildImages(activeCount: number, pausedCount = 0) {
  return Array.from({ length: activeCount + pausedCount }, (_, index) => ({
    id: `id-${index}`,
    blobUrl: `https://abc.private.blob.vercel-storage.com/gallery/development/img-${index}.webp`,
    pathname: `gallery/development/img-${index}.webp`,
    altText: `Imagen ${index}`,
    isActive: index < activeCount,
  }))
}

function firstIssueMessage(payload: unknown): string | undefined {
  const parsed = saveGallerySchema.safeParse(payload)
  return parsed.success ? undefined : parsed.error.issues[0]?.message
}

describe('saveGallerySchema', () => {
  it.each([3, 6, 9, 12])('acepta %s imágenes activas', (activeCount) => {
    expect(saveGallerySchema.safeParse({ images: buildImages(activeCount) }).success).toBe(true)
  })

  it('acepta pausadas que no cuentan para la fila', () => {
    expect(saveGallerySchema.safeParse({ images: buildImages(9, 2) }).success).toBe(true)
  })

  it('rechaza 5 activas con un mensaje en español', () => {
    expect(firstIssueMessage({ images: buildImages(5) })).toContain('para completar la fila')
  })

  it('rechaza menos de 3 y más de 12 activas', () => {
    expect(firstIssueMessage({ images: buildImages(0) })).toContain('al menos 3')
    expect(firstIssueMessage({ images: buildImages(13) })).toContain('máximo de 12')
  })

  it('rechaza más de 18 imágenes en total', () => {
    expect(firstIssueMessage({ images: buildImages(9, 10) })).toContain('máximo es de 18')
  })

  it('acepta 18 imágenes en total', () => {
    expect(saveGallerySchema.safeParse({ images: buildImages(9, 9) }).success).toBe(true)
  })

  it('exige que isActive sea booleano', () => {
    const images = buildImages(3).map((image) => ({ ...image, isActive: 'si' }))
    expect(saveGallerySchema.safeParse({ images }).success).toBe(false)
  })

  it('recorta el alt y convierte vacío en null', () => {
    const images = buildImages(3)
    images[0].altText = '  Collar de Oreo  '
    images[1].altText = '   '
    const parsed = saveGallerySchema.parse({ images })
    expect(parsed.images[0].altText).toBe('Collar de Oreo')
    expect(parsed.images[1].altText).toBeNull()
  })

  it('acepta alt nulo o ausente', () => {
    const images = buildImages(3).map((image) => ({
      id: image.id,
      blobUrl: image.blobUrl,
      pathname: image.pathname,
      isActive: image.isActive,
    }))
    const parsed = saveGallerySchema.parse({ images })
    expect(parsed.images.every((image) => image.altText === null)).toBe(true)
  })

  it('rechaza un alt de más de 150 caracteres', () => {
    const images = buildImages(3)
    images[0].altText = 'a'.repeat(151)
    expect(firstIssueMessage({ images })).toContain('150 caracteres')
  })

  it('acepta un alt de exactamente 150 caracteres', () => {
    const images = buildImages(3)
    images[0].altText = 'a'.repeat(150)
    expect(saveGallerySchema.safeParse({ images }).success).toBe(true)
  })

  it('rechaza ids y pathnames repetidos', () => {
    const duplicatedId = buildImages(3)
    duplicatedId[1].id = duplicatedId[0].id
    expect(firstIssueMessage({ images: duplicatedId })).toBe('Hay imágenes repetidas en la galería')

    const duplicatedPathname = buildImages(3)
    duplicatedPathname[1].pathname = duplicatedPathname[0].pathname
    expect(firstIssueMessage({ images: duplicatedPathname })).toBe(
      'Hay archivos repetidos en la galería'
    )
  })

  it('permite varias imágenes nuevas sin id', () => {
    const images = buildImages(3).map((image) => ({
      blobUrl: image.blobUrl,
      pathname: image.pathname,
      altText: image.altText,
      isActive: image.isActive,
    }))
    expect(saveGallerySchema.safeParse({ images }).success).toBe(true)
  })

  it('rechaza una URL inválida', () => {
    const images = buildImages(3)
    images[0].blobUrl = 'no-es-una-url'
    expect(saveGallerySchema.safeParse({ images }).success).toBe(false)
  })
})

describe('discardGalleryUploadSchema', () => {
  it('exige un pathname', () => {
    expect(discardGalleryUploadSchema.safeParse({ pathname: 'gallery/development/a.webp' }).success).toBe(true)
    expect(discardGalleryUploadSchema.safeParse({ pathname: '' }).success).toBe(false)
    expect(discardGalleryUploadSchema.safeParse({}).success).toBe(false)
  })
})

describe('validateGalleryFile', () => {
  it.each(['image/jpeg', 'image/png', 'image/webp'])('acepta %s', (type) => {
    expect(validateGalleryFile({ type, size: 1024 })).toBeNull()
  })

  it.each(['image/heic', 'image/gif', 'application/pdf'])('rechaza %s', (type) => {
    expect(validateGalleryFile({ type, size: 1024 })).toBe('Formato no permitido: usá JPG, PNG o WebP')
  })

  it('rechaza archivos de más de 10 MB y acepta exactamente 10 MB', () => {
    expect(validateGalleryFile({ type: 'image/webp', size: 10 * 1024 * 1024 })).toBeNull()
    expect(validateGalleryFile({ type: 'image/webp', size: 15 * 1024 * 1024 })).toBe(
      'La imagen supera los 10 MB'
    )
  })
})
