'use client'

import { useRef, useState, type ChangeEvent } from 'react'
import Image from 'next/image'
import type { DraggableAttributes } from '@dnd-kit/core'
import type { useSortable } from '@dnd-kit/sortable'
import {
  GripVerticalIcon,
  RefreshCwIcon,
  RotateCcwIcon,
  Trash2Icon,
  UploadIcon,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import {
  GALLERY_ALLOWED_CONTENT_TYPES,
  GALLERY_ALT_TEXT_MAX_LENGTH,
} from '@/lib/gallery/constants'
import type { GalleryDraftImage } from '@/lib/gallery/gallery-draft-reducer'
import { cn } from '@/lib/utils'
import { GalleryUploadTips } from './gallery-upload-tips'

const ACCEPTED_FILE_TYPES = GALLERY_ALLOWED_CONTENT_TYPES.join(',')

type SortableListeners = ReturnType<typeof useSortable>['listeners']

export type GalleryImageOrigin = 'published' | 'new' | 'replaced'

export type GalleryImageCardProps = {
  image: GalleryDraftImage
  /** Posición pública (solo imágenes activas). */
  position: number | null
  origin: GalleryImageOrigin
  isSaving: boolean
  dragHandleAttributes?: DraggableAttributes
  dragHandleListeners?: SortableListeners
  onToggleActive?: (draftId: string) => void
  onAltTextChange?: (draftId: string, altText: string) => void
  onReplace?: (draftId: string, file: File) => void
  onRemove?: (draftId: string) => void
  onRetry?: (draftId: string) => void
  onCancelReplacement?: (draftId: string) => void
}

function ReplaceDialog({
  open,
  onOpenChange,
  onFileSelected,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onFileSelected: (file: File) => void
}) {
  const fileInputRef = useRef<HTMLInputElement>(null)

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    onOpenChange(false)
    onFileSelected(file)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reemplazar imagen</DialogTitle>
        </DialogHeader>
        <p className="text-xs text-muted-foreground">
          Se conservan la posición, el estado y el texto alternativo. El cambio se publica al guardar.
        </p>
        <GalleryUploadTips />
        <input
          ref={fileInputRef}
          type="file"
          accept={ACCEPTED_FILE_TYPES}
          className="hidden"
          onChange={handleFileChange}
        />
        <DialogFooter showCloseButton>
          <Button type="button" onClick={() => fileInputRef.current?.click()}>
            <UploadIcon className="mr-1.5 size-4" />
            Elegir imagen
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function GalleryImageCard({
  image,
  position,
  origin,
  isSaving,
  dragHandleAttributes,
  dragHandleListeners,
  onToggleActive,
  onAltTextChange,
  onReplace,
  onRemove,
  onRetry,
  onCancelReplacement,
}: GalleryImageCardProps) {
  const [isReplaceOpen, setIsReplaceOpen] = useState(false)
  const isUploading = image.uploadStatus === 'uploading'
  const isFailed = image.uploadStatus === 'failed'
  const isReplacement = origin !== 'new' && image.pendingFile !== null
  const altTextLength = image.altText.length
  const isAltTextTooLong = image.altText.trim().length > GALLERY_ALT_TEXT_MAX_LENGTH
  const switchId = `gallery-active-${image.draftId}`
  const altTextId = `gallery-alt-${image.draftId}`
  const isInteractive = Boolean(onToggleActive)

  return (
    <div className={cn('flex gap-3 rounded-xl border bg-card p-3', !image.isActive && 'opacity-70')}>
      <div className="relative aspect-[4/5] w-24 shrink-0 overflow-hidden rounded-lg bg-muted">
        <Image
          src={image.previewUrl}
          alt={image.altText.trim() || 'Vista previa de la imagen'}
          fill
          unoptimized
          sizes="96px"
          className="object-cover object-center"
        />

        <div className="absolute inset-x-1 top-1 flex items-start justify-between gap-1">
          {position !== null ? (
            <Badge className="tabular-nums" aria-label={`Posición ${position} en la web`}>
              {position}
            </Badge>
          ) : (
            <span />
          )}

          {isInteractive && (
            <button
              type="button"
              aria-label="Arrastrar para reordenar"
              className="flex size-6 cursor-grab touch-none items-center justify-center rounded-md bg-background/90 text-foreground shadow-sm active:cursor-grabbing"
              {...dragHandleAttributes}
              {...dragHandleListeners}
            >
              <GripVerticalIcon className="size-3.5" />
            </button>
          )}
        </div>

        {isUploading && (
          <div className="absolute inset-x-0 bottom-0 bg-background/90 p-1.5">
            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={image.uploadProgress}
              aria-label={`Subiendo ${image.uploadProgress}%`}
              className="h-1.5 overflow-hidden rounded-full bg-muted"
            >
              <div
                className="h-full bg-primary transition-[width]"
                style={{ width: `${image.uploadProgress}%` }}
              />
            </div>
          </div>
        )}

        {isFailed && <div className="absolute inset-0 bg-destructive/15" />}
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Switch
            id={switchId}
            checked={image.isActive}
            disabled={!isInteractive || isUploading || isSaving}
            onCheckedChange={() => onToggleActive?.(image.draftId)}
          />
          <Label htmlFor={switchId} className="text-xs">
            Visible en la web
          </Label>
          {!image.isActive && <Badge variant="secondary">Pausada</Badge>}
          {origin === 'new' && <Badge variant="outline">Nueva</Badge>}
          {origin === 'replaced' && <Badge variant="outline">Reemplazada</Badge>}
          {isUploading && (
            <span className="text-xs text-muted-foreground">Subiendo… {image.uploadProgress}%</span>
          )}
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor={altTextId} className="text-xs">
              Texto alternativo
            </Label>
            <span
              className={cn(
                'shrink-0 tabular-nums text-xs text-muted-foreground',
                isAltTextTooLong && 'text-destructive'
              )}
            >
              {altTextLength}/{GALLERY_ALT_TEXT_MAX_LENGTH}
            </span>
          </div>
          <Input
            id={altTextId}
            value={image.altText}
            disabled={!isInteractive || isSaving}
            placeholder="Describí la foto (opcional)"
            aria-invalid={isAltTextTooLong}
            onChange={(event) => onAltTextChange?.(image.draftId, event.target.value)}
          />
          {isAltTextTooLong && (
            <span className="text-xs text-destructive">
              Máximo {GALLERY_ALT_TEXT_MAX_LENGTH} caracteres
            </span>
          )}
        </div>

        {isFailed && (
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs text-destructive">{image.uploadError ?? 'No se pudo subir la imagen'}</p>
            <Button type="button" size="xs" onClick={() => onRetry?.(image.draftId)}>
              <RotateCcwIcon className="mr-1 size-3" />
              Reintentar
            </Button>
            {isReplacement && (
              <Button
                type="button"
                size="xs"
                variant="outline"
                onClick={() => onCancelReplacement?.(image.draftId)}
              >
                Cancelar reemplazo
              </Button>
            )}
          </div>
        )}

        {isInteractive && (
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isUploading || isSaving}
              onClick={() => setIsReplaceOpen(true)}
            >
              <RefreshCwIcon className="mr-1.5 size-3.5" />
              Reemplazar
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={isSaving}
              aria-label="Quitar imagen"
              onClick={() => onRemove?.(image.draftId)}
            >
              <Trash2Icon className="size-4" />
            </Button>
          </div>
        )}
      </div>

      {isInteractive && (
        <ReplaceDialog
          open={isReplaceOpen}
          onOpenChange={setIsReplaceOpen}
          onFileSelected={(file) => onReplace?.(image.draftId, file)}
        />
      )}
    </div>
  )
}
