/** Imagen de la galería tal como la ve el CMS (activas y pausadas). */
export type GalleryImageDto = {
  id: string
  /** Ruta pública para mostrar la imagen (proxy del Blob privado). */
  url: string
  /** URL real del archivo en Vercel Blob; se reenvía al guardar. */
  blobUrl: string
  pathname: string
  altText: string | null
  isActive: boolean
  sortOrder: number
}

/** Imagen activa lista para renderizar en la home. */
export type PublicGalleryImage = {
  url: string
  altText: string | null
}

export type SaveGalleryImageInput = {
  /** Ausente = imagen nueva. */
  id?: string
  blobUrl: string
  pathname: string
  altText: string | null
  isActive: boolean
}

/** El índice del arreglo es el `sortOrder`. */
export type SaveGalleryPayload = {
  images: SaveGalleryImageInput[]
}

export type GalleryLayoutIssue =
  | 'below-minimum'
  | 'incomplete-row'
  | 'above-active-maximum'
  | 'above-total-maximum'

export type GalleryLayoutEvaluation = {
  isValid: boolean
  issue: GalleryLayoutIssue | null
  completeRows: number
  missingToCompleteRow: number
  extraOverCompleteRow: number
  pausedCount: number
  remainingActiveSlots: number
  remainingTotalSlots: number
  /** Cupo real para agregar imágenes: `min(cupo de activas, cupo total)`. */
  addableCount: number
  canAddMore: boolean
}

export type GalleryAdminResponse = {
  images: GalleryImageDto[]
  uploadPathPrefix: string
}
