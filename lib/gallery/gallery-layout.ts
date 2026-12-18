import type { GalleryLayoutEvaluation, GalleryLayoutIssue } from '@/types/gallery'
import {
  GALLERY_COLUMNS,
  GALLERY_MAX_IMAGES,
  GALLERY_MAX_TOTAL_IMAGES,
  GALLERY_MIN_IMAGES,
} from './constants'

type GalleryCounts = {
  activeCount: number
  totalCount: number
}

function resolveIssue({ activeCount, totalCount }: GalleryCounts): GalleryLayoutIssue | null {
  if (activeCount > GALLERY_MAX_IMAGES) return 'above-active-maximum'
  if (totalCount > GALLERY_MAX_TOTAL_IMAGES) return 'above-total-maximum'
  if (activeCount < GALLERY_MIN_IMAGES) return 'below-minimum'
  if (activeCount % GALLERY_COLUMNS !== 0) return 'incomplete-row'
  return null
}

/** Regla única de la grilla; la comparten el CMS y la validación del servidor. */
export function evaluateGalleryLayout(counts: GalleryCounts): GalleryLayoutEvaluation {
  const { activeCount, totalCount } = counts
  const issue = resolveIssue(counts)
  const extraOverCompleteRow = activeCount % GALLERY_COLUMNS
  const remainingActiveSlots = Math.max(GALLERY_MAX_IMAGES - activeCount, 0)
  const remainingTotalSlots = Math.max(GALLERY_MAX_TOTAL_IMAGES - totalCount, 0)
  const addableCount = Math.min(remainingActiveSlots, remainingTotalSlots)

  return {
    isValid: issue === null,
    issue,
    completeRows: Math.floor(activeCount / GALLERY_COLUMNS),
    missingToCompleteRow: extraOverCompleteRow === 0 ? 0 : GALLERY_COLUMNS - extraOverCompleteRow,
    extraOverCompleteRow,
    pausedCount: Math.max(totalCount - activeCount, 0),
    remainingActiveSlots,
    remainingTotalSlots,
    addableCount,
    canAddMore: addableCount > 0,
  }
}

function pluralizeImages(count: number): string {
  return count === 1 ? '1 imagen' : `${count} imágenes`
}

/** Mensaje en español para el problema de la grilla, o `null` si es válida. */
export function describeGalleryLayoutIssue(
  evaluation: GalleryLayoutEvaluation,
  counts: GalleryCounts
): string | null {
  const { activeCount, totalCount } = counts

  switch (evaluation.issue) {
    case 'above-active-maximum':
      return `Llegaste al máximo de ${GALLERY_MAX_IMAGES} imágenes activas: pausá o quitá ${pluralizeImages(activeCount - GALLERY_MAX_IMAGES)}`
    case 'above-total-maximum':
      return `El máximo es de ${GALLERY_MAX_TOTAL_IMAGES} imágenes entre activas y pausadas: quitá ${pluralizeImages(totalCount - GALLERY_MAX_TOTAL_IMAGES)}`
    case 'below-minimum':
      return `Necesitás al menos ${GALLERY_MIN_IMAGES} imágenes activas`
    case 'incomplete-row':
      return `${activeCount} imágenes activas · agregá ${evaluation.missingToCompleteRow} más o quitá/pausá ${evaluation.extraOverCompleteRow} para completar la fila`
    case null:
      return null
  }
}
