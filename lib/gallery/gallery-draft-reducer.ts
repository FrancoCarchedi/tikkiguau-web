import { arrayMove } from '@dnd-kit/sortable'
import type {
  GalleryImageDto,
  GalleryLayoutEvaluation,
  SaveGalleryPayload,
} from '@/types/gallery'
import { GALLERY_ALT_TEXT_MAX_LENGTH } from './constants'
import { evaluateGalleryLayout } from './gallery-layout'

export type GalleryUploadStatus = 'idle' | 'uploading' | 'failed'

export type GalleryDraftImage = {
  /** Identificador estable para dnd-kit: el `id` de la BD o uno generado para imágenes nuevas. */
  draftId: string
  /** `null` = imagen nueva (todavía no publicada). */
  id: string | null
  blobUrl: string
  pathname: string
  /** Lo que muestra la miniatura: URL local durante/después de la subida, o la ruta pública si ya estaba publicada. */
  previewUrl: string
  /** `URL.createObjectURL` pendiente de liberar, si la imagen se subió en esta sesión. */
  objectUrl: string | null
  altText: string
  isActive: boolean
  uploadStatus: GalleryUploadStatus
  uploadProgress: number
  uploadError: string | null
  /** Archivo en subida (o fallido) para poder reintentar. */
  pendingFile: File | null
}

export type GalleryDraftState = {
  published: GalleryImageDto[]
  images: GalleryDraftImage[]
}

export type GalleryDraftAction =
  | { type: 'loaded'; images: GalleryImageDto[] }
  | { type: 'imagesAdded'; items: Array<{ draftId: string; file: File; objectUrl: string }> }
  | { type: 'uploadStarted'; draftId: string }
  | { type: 'uploadProgressed'; draftId: string; progress: number }
  | { type: 'uploadSucceeded'; draftId: string; blobUrl: string; pathname: string }
  | { type: 'uploadFailed'; draftId: string; message: string }
  | { type: 'replaceStarted'; draftId: string; file: File; objectUrl: string }
  | { type: 'replacementCancelled'; draftId: string }
  | { type: 'imageRemoved'; draftId: string }
  | { type: 'activeToggled'; draftId: string }
  | { type: 'altTextChanged'; draftId: string; altText: string }
  | { type: 'imageMoved'; activeDraftId: string; overDraftId: string }
  | { type: 'reset' }

export const initialGalleryDraftState: GalleryDraftState = { published: [], images: [] }

function toDraftImage(image: GalleryImageDto): GalleryDraftImage {
  return {
    draftId: image.id,
    id: image.id,
    blobUrl: image.blobUrl,
    pathname: image.pathname,
    previewUrl: image.url,
    objectUrl: null,
    altText: image.altText ?? '',
    isActive: image.isActive,
    uploadStatus: 'idle',
    uploadProgress: 100,
    uploadError: null,
    pendingFile: null,
  }
}

function toDraftImages(published: GalleryImageDto[]): GalleryDraftImage[] {
  return published.toSorted((a, b) => a.sortOrder - b.sortOrder).map(toDraftImage)
}

function updateImage(
  state: GalleryDraftState,
  draftId: string,
  update: (image: GalleryDraftImage) => GalleryDraftImage
): GalleryDraftState {
  return {
    ...state,
    images: state.images.map((image) => (image.draftId === draftId ? update(image) : image)),
  }
}

/** Posición donde termina el bloque de activas: justo antes de la primera pausada. */
function findEndOfActiveBlock(images: GalleryDraftImage[]): number {
  const firstPausedIndex = images.findIndex((image) => !image.isActive)
  return firstPausedIndex === -1 ? images.length : firstPausedIndex
}

export function galleryDraftReducer(
  state: GalleryDraftState,
  action: GalleryDraftAction
): GalleryDraftState {
  switch (action.type) {
    case 'loaded':
      return { published: action.images, images: toDraftImages(action.images) }

    case 'reset':
      return { ...state, images: toDraftImages(state.published) }

    case 'imagesAdded': {
      const added: GalleryDraftImage[] = action.items.map(({ draftId, file, objectUrl }) => ({
        draftId,
        id: null,
        blobUrl: '',
        pathname: '',
        previewUrl: objectUrl,
        objectUrl,
        altText: '',
        isActive: true,
        uploadStatus: 'uploading',
        uploadProgress: 0,
        uploadError: null,
        pendingFile: file,
      }))
      const insertAt = findEndOfActiveBlock(state.images)
      return {
        ...state,
        images: [...state.images.slice(0, insertAt), ...added, ...state.images.slice(insertAt)],
      }
    }

    case 'uploadStarted':
      return updateImage(state, action.draftId, (image) => ({
        ...image,
        uploadStatus: 'uploading',
        uploadProgress: 0,
        uploadError: null,
      }))

    case 'uploadProgressed':
      return updateImage(state, action.draftId, (image) => ({
        ...image,
        uploadProgress: action.progress,
      }))

    case 'uploadSucceeded':
      return updateImage(state, action.draftId, (image) => ({
        ...image,
        blobUrl: action.blobUrl,
        pathname: action.pathname,
        uploadStatus: 'idle',
        uploadProgress: 100,
        uploadError: null,
        pendingFile: null,
      }))

    case 'uploadFailed':
      return updateImage(state, action.draftId, (image) => ({
        ...image,
        uploadStatus: 'failed',
        uploadError: action.message,
      }))

    case 'replaceStarted':
      return updateImage(state, action.draftId, (image) => ({
        ...image,
        previewUrl: action.objectUrl,
        objectUrl: action.objectUrl,
        uploadStatus: 'uploading',
        uploadProgress: 0,
        uploadError: null,
        pendingFile: action.file,
      }))

    case 'replacementCancelled': {
      const original = state.published.find((image) => image.id === action.draftId)
      if (!original) return state
      return updateImage(state, action.draftId, (image) => ({
        ...toDraftImage(original),
        altText: image.altText,
        isActive: image.isActive,
      }))
    }

    case 'imageRemoved':
      return { ...state, images: state.images.filter((image) => image.draftId !== action.draftId) }

    case 'activeToggled': {
      const target = state.images.find((image) => image.draftId === action.draftId)
      if (!target) return state

      const remaining = state.images.filter((image) => image.draftId !== action.draftId)

      if (target.isActive) {
        return { ...state, images: [...remaining, { ...target, isActive: false }] }
      }

      const insertAt = findEndOfActiveBlock(remaining)
      return {
        ...state,
        images: [
          ...remaining.slice(0, insertAt),
          { ...target, isActive: true },
          ...remaining.slice(insertAt),
        ],
      }
    }

    case 'altTextChanged':
      return updateImage(state, action.draftId, (image) => ({ ...image, altText: action.altText }))

    case 'imageMoved': {
      const from = state.images.findIndex((image) => image.draftId === action.activeDraftId)
      const to = state.images.findIndex((image) => image.draftId === action.overDraftId)
      if (from === -1 || to === -1 || from === to) return state
      return { ...state, images: arrayMove(state.images, from, to) }
    }
  }
}

function normalizeAltText(altText: string | null): string {
  return (altText ?? '').trim()
}

export function isGalleryDraftDirty(state: GalleryDraftState): boolean {
  const { published, images } = state
  if (published.length !== images.length) return true

  const publishedInOrder = published.toSorted((a, b) => a.sortOrder - b.sortOrder)
  return images.some((image, index) => {
    const original = publishedInOrder[index]
    return (
      image.id !== original.id ||
      image.pathname !== original.pathname ||
      image.isActive !== original.isActive ||
      normalizeAltText(image.altText) !== normalizeAltText(original.altText)
    )
  })
}

/** Subidas en curso o fallidas: bloquean el guardado. */
export function hasPendingGalleryUploads(state: GalleryDraftState): boolean {
  return state.images.some((image) => image.uploadStatus !== 'idle')
}

export function hasInvalidGalleryAltText(state: GalleryDraftState): boolean {
  return state.images.some((image) => image.altText.trim().length > GALLERY_ALT_TEXT_MAX_LENGTH)
}

export function selectGalleryLayout(state: GalleryDraftState): {
  activeCount: number
  totalCount: number
  evaluation: GalleryLayoutEvaluation
} {
  const counts = {
    activeCount: state.images.filter((image) => image.isActive).length,
    totalCount: state.images.length,
  }
  return { ...counts, evaluation: evaluateGalleryLayout(counts) }
}

/** `null` mientras haya subidas sin terminar: todavía no hay archivo que publicar. */
export function toGallerySavePayload(state: GalleryDraftState): SaveGalleryPayload | null {
  if (hasPendingGalleryUploads(state)) return null

  return {
    images: state.images.map((image) => ({
      ...(image.id !== null && { id: image.id }),
      blobUrl: image.blobUrl,
      pathname: image.pathname,
      altText: image.altText.trim() || null,
      isActive: image.isActive,
    })),
  }
}

/** Archivos subidos en esta sesión que todavía no están en la galería publicada. */
export function getUnpublishedPathnames(state: GalleryDraftState): string[] {
  const publishedPathnames = new Set(state.published.map((image) => image.pathname))
  return state.images
    .map((image) => image.pathname)
    .filter((pathname) => pathname !== '' && !publishedPathnames.has(pathname))
}

export function getPublicPosition(state: GalleryDraftState, draftId: string): number | null {
  const activeImages = state.images.filter((image) => image.isActive)
  const index = activeImages.findIndex((image) => image.draftId === draftId)
  return index === -1 ? null : index + 1
}
