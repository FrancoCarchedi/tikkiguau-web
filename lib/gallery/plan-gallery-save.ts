import type { SaveGalleryImageInput } from '@/types/gallery'

export type CurrentGalleryRow = {
  id: string
  pathname: string
}

export type GalleryBlobReference = {
  blobUrl: string
  pathname: string
}

export type GalleryRowCreation = GalleryBlobReference & {
  altText: string | null
  isActive: boolean
  sortOrder: number
}

export type GalleryRowUpdate = {
  id: string
  altText: string | null
  isActive: boolean
  sortOrder: number
  /** Solo presente si la imagen fue reemplazada por otro archivo. */
  replacement: GalleryBlobReference | null
}

export type GallerySavePlan = {
  toCreate: GalleryRowCreation[]
  toUpdate: GalleryRowUpdate[]
  toDeleteIds: string[]
  /** Archivos de filas quitadas y de filas reemplazadas (nunca los de filas pausadas). */
  blobPathnamesToDelete: string[]
  /** Archivos que el servidor debe verificar como propios antes de guardarlos. */
  blobsToVerify: GalleryBlobReference[]
}

export type GallerySavePlanResult =
  | { ok: true; plan: GallerySavePlan }
  | { ok: false; message: string }

const MISSING_IMAGE_MESSAGE = 'Una de las imágenes ya no existe. Recargá la página e intentá de nuevo'
const PATHNAME_IN_USE_MESSAGE = 'Uno de los archivos ya está en uso en la galería'

/** Calcula qué crear, actualizar y borrar. La posición de cada imagen es su índice en `incoming`. */
export function planGallerySave(
  current: readonly CurrentGalleryRow[],
  incoming: readonly SaveGalleryImageInput[]
): GallerySavePlanResult {
  const currentById = new Map(current.map((row) => [row.id, row]))
  const currentPathnames = new Set(current.map((row) => row.pathname))

  const toCreate: GalleryRowCreation[] = []
  const toUpdate: GalleryRowUpdate[] = []
  const blobsToVerify: GalleryBlobReference[] = []
  const replacedPathnames: string[] = []
  const keptIds = new Set<string>()

  for (const [sortOrder, image] of incoming.entries()) {
    const reference: GalleryBlobReference = { blobUrl: image.blobUrl, pathname: image.pathname }

    if (image.id === undefined) {
      if (currentPathnames.has(image.pathname)) {
        return { ok: false, message: PATHNAME_IN_USE_MESSAGE }
      }
      toCreate.push({ ...reference, altText: image.altText, isActive: image.isActive, sortOrder })
      blobsToVerify.push(reference)
      continue
    }

    const existing = currentById.get(image.id)
    if (!existing) {
      return { ok: false, message: MISSING_IMAGE_MESSAGE }
    }

    keptIds.add(existing.id)
    const isReplaced = existing.pathname !== image.pathname

    if (isReplaced) {
      if (currentPathnames.has(image.pathname)) {
        return { ok: false, message: PATHNAME_IN_USE_MESSAGE }
      }
      replacedPathnames.push(existing.pathname)
      blobsToVerify.push(reference)
    }

    toUpdate.push({
      id: existing.id,
      altText: image.altText,
      isActive: image.isActive,
      sortOrder,
      replacement: isReplaced ? reference : null,
    })
  }

  const removedRows = current.filter((row) => !keptIds.has(row.id))

  return {
    ok: true,
    plan: {
      toCreate,
      toUpdate,
      toDeleteIds: removedRows.map((row) => row.id),
      blobPathnamesToDelete: [...removedRows.map((row) => row.pathname), ...replacedPathnames],
      blobsToVerify,
    },
  }
}
