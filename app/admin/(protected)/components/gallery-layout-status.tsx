'use client'

import { useRef, type ChangeEvent } from 'react'
import { CircleCheckIcon, PlusIcon, TriangleAlertIcon } from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import {
  GALLERY_ALLOWED_CONTENT_TYPES,
  GALLERY_MAX_IMAGES,
  GALLERY_MAX_TOTAL_IMAGES,
} from '@/lib/gallery/constants'
import { describeGalleryLayoutIssue } from '@/lib/gallery/gallery-layout'
import type { GalleryLayoutEvaluation } from '@/types/gallery'
import { GalleryUploadTips } from './gallery-upload-tips'

const ACCEPTED_FILE_TYPES = GALLERY_ALLOWED_CONTENT_TYPES.join(',')

type GalleryLayoutStatusProps = {
  activeCount: number
  totalCount: number
  evaluation: GalleryLayoutEvaluation
  isDirty: boolean
  hasPendingUploads: boolean
  hasInvalidAltText: boolean
  isSaving: boolean
  onFilesSelected: (files: File[]) => void
  onDiscard: () => void
  onSave: () => void
}

function pluralize(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`
}

function describeWhyCannotAdd(
  evaluation: GalleryLayoutEvaluation,
  counts: { activeCount: number; totalCount: number }
): string | null {
  if (evaluation.canAddMore) return null
  if (counts.totalCount >= GALLERY_MAX_TOTAL_IMAGES) {
    return `Llegaste al máximo de ${GALLERY_MAX_TOTAL_IMAGES} imágenes entre activas y pausadas: quitá alguna (mejor una pausada) para agregar otra`
  }
  if (counts.activeCount >= GALLERY_MAX_IMAGES) {
    return `Llegaste al máximo de ${GALLERY_MAX_IMAGES} imágenes activas: pausá o quitá una para agregar otra`
  }
  return null
}

export function GalleryLayoutStatus({
  activeCount,
  totalCount,
  evaluation,
  isDirty,
  hasPendingUploads,
  hasInvalidAltText,
  isSaving,
  onFilesSelected,
  onDiscard,
  onSave,
}: GalleryLayoutStatusProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const counts = { activeCount, totalCount }
  const issueMessage = describeGalleryLayoutIssue(evaluation, counts)
  const cannotAddReason = describeWhyCannotAdd(evaluation, counts)
  const canSave = isDirty && evaluation.isValid && !hasPendingUploads && !hasInvalidAltText && !isSaving

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (files.length > 0) onFilesSelected(files)
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-medium" aria-live="polite">
          {pluralize(activeCount, 'activa', 'activas')} ·{' '}
          {pluralize(evaluation.completeRows, 'fila completa', 'filas completas')} ·{' '}
          {pluralize(evaluation.pausedCount, 'pausada', 'pausadas')}
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={ACCEPTED_FILE_TYPES}
            className="hidden"
            onChange={handleFileChange}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!evaluation.canAddMore || isSaving}
            onClick={() => fileInputRef.current?.click()}
          >
            <PlusIcon className="mr-1.5 size-4" />
            Agregar imágenes
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={!isDirty || isSaving}
            onClick={onDiscard}
          >
            Descartar cambios
          </Button>
          <Button type="button" size="sm" disabled={!canSave} onClick={onSave}>
            {isSaving && <Spinner className="mr-2 size-4" />}
            Guardar cambios
          </Button>
        </div>
      </div>

      {issueMessage ? (
        <Alert variant="destructive">
          <TriangleAlertIcon />
          <AlertDescription>{issueMessage}</AlertDescription>
        </Alert>
      ) : (
        <Alert>
          <CircleCheckIcon />
          <AlertDescription>
            La galería está completa: se publica con {pluralize(evaluation.completeRows, 'fila', 'filas')} de 3 imágenes.
          </AlertDescription>
        </Alert>
      )}

      {cannotAddReason && <p className="text-xs text-muted-foreground">{cannotAddReason}</p>}

      <GalleryUploadTips />
    </div>
  )
}
