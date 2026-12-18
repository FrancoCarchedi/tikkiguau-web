import { z } from 'zod'
import { evaluateGalleryLayout, describeGalleryLayoutIssue } from './gallery-layout'
import {
  GALLERY_ALLOWED_CONTENT_TYPES,
  GALLERY_ALT_TEXT_MAX_LENGTH,
  GALLERY_MAX_FILE_SIZE_BYTES,
  GALLERY_MAX_FILE_SIZE_MB,
} from './constants'

const altTextSchema = z
  .string({ error: 'El texto alternativo no es válido' })
  .trim()
  .max(
    GALLERY_ALT_TEXT_MAX_LENGTH,
    `El texto alternativo no puede superar los ${GALLERY_ALT_TEXT_MAX_LENGTH} caracteres`
  )
  .nullish()
  .transform((value) => (value ? value : null))

const saveGalleryImageSchema = z.object({
  id: z.string().min(1, 'Datos inválidos').optional(),
  blobUrl: z.url('La URL de la imagen no es válida'),
  pathname: z.string().min(1, 'La imagen no es válida'),
  altText: altTextSchema,
  isActive: z.boolean({ error: 'El estado de la imagen no es válido' }),
})

function findDuplicate(values: readonly string[]): string | undefined {
  const seen = new Set<string>()
  return values.find((value) => {
    if (seen.has(value)) return true
    seen.add(value)
    return false
  })
}

export const saveGallerySchema = z
  .object({
    images: z.array(saveGalleryImageSchema),
  })
  .superRefine(({ images }, context) => {
    if (findDuplicate(images.flatMap((image) => (image.id ? [image.id] : []))) !== undefined) {
      context.addIssue({ code: 'custom', message: 'Hay imágenes repetidas en la galería' })
    }

    if (findDuplicate(images.map((image) => image.pathname)) !== undefined) {
      context.addIssue({ code: 'custom', message: 'Hay archivos repetidos en la galería' })
    }

    const counts = {
      activeCount: images.filter((image) => image.isActive).length,
      totalCount: images.length,
    }
    const message = describeGalleryLayoutIssue(evaluateGalleryLayout(counts), counts)
    if (message) {
      context.addIssue({ code: 'custom', message })
    }
  })

export const discardGalleryUploadSchema = z.object({
  pathname: z.string().min(1, 'Datos inválidos'),
})

export type SaveGalleryInput = z.infer<typeof saveGallerySchema>
export type DiscardGalleryUploadInput = z.infer<typeof discardGalleryUploadSchema>

const ALLOWED_CONTENT_TYPES: readonly string[] = GALLERY_ALLOWED_CONTENT_TYPES

/** Validación previa a la subida; el token de subida impone las mismas reglas en el servidor. */
export function validateGalleryFile(file: Pick<File, 'type' | 'size'>): string | null {
  if (!ALLOWED_CONTENT_TYPES.includes(file.type)) {
    return 'Formato no permitido: usá JPG, PNG o WebP'
  }
  if (file.size > GALLERY_MAX_FILE_SIZE_BYTES) {
    return `La imagen supera los ${GALLERY_MAX_FILE_SIZE_MB} MB`
  }
  return null
}
