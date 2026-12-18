'use client'

import { useEffect, useRef } from 'react'
import { toast } from 'sonner'
import { Skeleton } from '@/components/ui/skeleton'
import {
  getUnpublishedPathnames,
  toGallerySavePayload,
  type GalleryDraftState,
} from '@/lib/gallery/gallery-draft-reducer'
import { validateGalleryFile } from '@/lib/gallery/schemas'
import { getApiErrorMessage } from '@/lib/get-api-error-message'
import type { GalleryImageDto } from '@/types/gallery'
import { useGalleryDraft } from '../hooks/use-gallery-draft'
import { useGalleryImages, useSaveGallery } from '../hooks/use-gallery-images'
import { useDiscardGalleryUpload, useGalleryUpload } from '../hooks/use-gallery-upload'
import { GalleryLayoutStatus } from './gallery-layout-status'
import { GallerySortableGrid } from './gallery-sortable-grid'

const REMOVE_PUBLISHED_CONFIRMATION =
  '¿Quitar esta imagen? Al guardar se elimina su archivo. Si solo querés ocultarla de la web, pausala con "Visible en la web".'
const DISCARD_CONFIRMATION = '¿Descartar todos los cambios sin guardar?'

function GalleryManager({
  images,
  uploadPathPrefix,
}: {
  images: GalleryImageDto[]
  uploadPathPrefix: string
}) {
  const { state, dispatch, isDirty, hasPendingUploads, hasInvalidAltText, layout } =
    useGalleryDraft(images)
  const { mutateAsync: uploadGalleryFile } = useGalleryUpload()
  const { mutate: discardUpload } = useDiscardGalleryUpload()
  const { mutate: saveGallery, isPending: isSaving } = useSaveGallery()

  // Las subidas terminan de forma asíncrona: se consulta el estado más reciente, no el del cierre.
  const latestStateRef = useRef<GalleryDraftState>(state)
  useEffect(() => {
    latestStateRef.current = state
  }, [state])

  function discardUnpublishedFile(pathname: string) {
    if (pathname === '') return
    const isPublished = latestStateRef.current.published.some((image) => image.pathname === pathname)
    if (!isPublished) discardUpload(pathname)
  }

  async function startUpload(draftId: string, file: File) {
    try {
      const { blobUrl, pathname } = await uploadGalleryFile({
        file,
        uploadPathPrefix,
        onProgress: (progress) => dispatch({ type: 'uploadProgressed', draftId, progress }),
      })

      const stillUploading = latestStateRef.current.images.some(
        (image) => image.draftId === draftId && image.uploadStatus === 'uploading'
      )
      if (!stillUploading) {
        // La imagen se quitó o se descartaron los cambios mientras subía: el archivo quedó huérfano.
        discardUpload(pathname)
        return
      }

      dispatch({ type: 'uploadSucceeded', draftId, blobUrl, pathname })
    } catch (error) {
      dispatch({
        type: 'uploadFailed',
        draftId,
        message: error instanceof Error ? error.message : 'No se pudo subir la imagen',
      })
    }
  }

  function handleFilesSelected(files: File[]) {
    const validFiles = files.filter((file) => {
      const message = validateGalleryFile(file)
      if (message) toast.error(`${file.name}: ${message}`)
      return message === null
    })
    if (validFiles.length === 0) return

    const { addableCount } = layout.evaluation
    if (validFiles.length > addableCount) {
      toast.error(
        addableCount === 1
          ? 'Solo podés agregar 1 imagen más. No se subió ninguna de la selección'
          : `Solo podés agregar ${addableCount} imágenes más. No se subió ninguna de la selección`
      )
      return
    }

    const items = validFiles.map((file) => ({
      draftId: crypto.randomUUID(),
      file,
      objectUrl: URL.createObjectURL(file),
    }))
    dispatch({ type: 'imagesAdded', items })
    for (const { draftId, file } of items) void startUpload(draftId, file)
  }

  function handleReplace(draftId: string, file: File) {
    const message = validateGalleryFile(file)
    if (message) {
      toast.error(message)
      return
    }

    const current = latestStateRef.current.images.find((image) => image.draftId === draftId)
    if (current) discardUnpublishedFile(current.pathname)

    dispatch({ type: 'replaceStarted', draftId, file, objectUrl: URL.createObjectURL(file) })
    void startUpload(draftId, file)
  }

  function handleRetry(draftId: string) {
    const image = state.images.find((candidate) => candidate.draftId === draftId)
    if (!image?.pendingFile) return
    dispatch({ type: 'uploadStarted', draftId })
    void startUpload(draftId, image.pendingFile)
  }

  function handleRemove(draftId: string) {
    const image = state.images.find((candidate) => candidate.draftId === draftId)
    if (!image) return
    if (image.id !== null && !window.confirm(REMOVE_PUBLISHED_CONFIRMATION)) return

    discardUnpublishedFile(image.pathname)
    dispatch({ type: 'imageRemoved', draftId })
  }

  function handleDiscard() {
    if (!window.confirm(DISCARD_CONFIRMATION)) return

    for (const pathname of getUnpublishedPathnames(state)) discardUpload(pathname)
    dispatch({ type: 'reset' })
  }

  function handleSave() {
    const payload = toGallerySavePayload(state)
    if (!payload) return

    saveGallery(payload, {
      onSuccess: () => toast.success('Galería guardada'),
      onError: (error) => toast.error(getApiErrorMessage(error, 'No se pudo guardar la galería')),
    })
  }

  return (
    <div className="flex flex-col gap-6">
      <GalleryLayoutStatus
        activeCount={layout.activeCount}
        totalCount={layout.totalCount}
        evaluation={layout.evaluation}
        isDirty={isDirty}
        hasPendingUploads={hasPendingUploads}
        hasInvalidAltText={hasInvalidAltText}
        isSaving={isSaving}
        onFilesSelected={handleFilesSelected}
        onDiscard={handleDiscard}
        onSave={handleSave}
      />

      <GallerySortableGrid
        state={state}
        isSaving={isSaving}
        onMove={(activeDraftId, overDraftId) =>
          dispatch({ type: 'imageMoved', activeDraftId, overDraftId })
        }
        onToggleActive={(draftId) => dispatch({ type: 'activeToggled', draftId })}
        onAltTextChange={(draftId, altText) =>
          dispatch({ type: 'altTextChanged', draftId, altText })
        }
        onReplace={handleReplace}
        onRemove={handleRemove}
        onRetry={handleRetry}
        onCancelReplacement={(draftId) => dispatch({ type: 'replacementCancelled', draftId })}
      />
    </div>
  )
}

export function GalleryManagerPanel() {
  const { data, isLoading, isError } = useGalleryImages()

  if (isLoading) {
    return (
      <div className="grid grid-cols-[repeat(auto-fit,minmax(22rem,1fr))] gap-3">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-32 w-full rounded-xl" />
        ))}
      </div>
    )
  }

  if (isError || !data) {
    return <p className="text-sm text-destructive">No se pudo cargar la galería.</p>
  }

  return <GalleryManager images={data.images} uploadPathPrefix={data.uploadPathPrefix} />
}
