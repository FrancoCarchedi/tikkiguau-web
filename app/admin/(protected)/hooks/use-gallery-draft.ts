import { useEffect, useMemo, useReducer, useRef } from 'react'
import {
  galleryDraftReducer,
  hasInvalidGalleryAltText,
  hasPendingGalleryUploads,
  initialGalleryDraftState,
  isGalleryDraftDirty,
  selectGalleryLayout,
  type GalleryDraftState,
} from '@/lib/gallery/gallery-draft-reducer'
import type { GalleryImageDto } from '@/types/gallery'

function createInitialState(published: GalleryImageDto[]): GalleryDraftState {
  return galleryDraftReducer(initialGalleryDraftState, { type: 'loaded', images: published })
}

function collectObjectUrls(state: GalleryDraftState): Set<string> {
  return new Set(state.images.flatMap((image) => (image.objectUrl ? [image.objectUrl] : [])))
}

/** Borrador local de la galería, sincronizado con lo publicado. */
export function useGalleryDraft(published: GalleryImageDto[]) {
  const [state, dispatch] = useReducer(galleryDraftReducer, published, createInitialState)

  const isFirstRender = useRef(true)
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false
      return
    }
    dispatch({ type: 'loaded', images: published })
  }, [published])

  const isDirty = isGalleryDraftDirty(state)
  const hasPendingUploads = hasPendingGalleryUploads(state)
  const hasInvalidAltText = hasInvalidGalleryAltText(state)
  const layout = useMemo(() => selectGalleryLayout(state), [state])

  const knownObjectUrls = useRef(new Set<string>())
  useEffect(() => {
    const currentObjectUrls = collectObjectUrls(state)
    for (const objectUrl of knownObjectUrls.current) {
      if (!currentObjectUrls.has(objectUrl)) URL.revokeObjectURL(objectUrl)
    }
    knownObjectUrls.current = currentObjectUrls
  }, [state])

  useEffect(() => {
    const trackedObjectUrls = knownObjectUrls
    return () => {
      for (const objectUrl of trackedObjectUrls.current) URL.revokeObjectURL(objectUrl)
    }
  }, [])

  useEffect(() => {
    if (!isDirty) return

    function warnBeforeLeaving(event: BeforeUnloadEvent) {
      event.preventDefault()
    }

    window.addEventListener('beforeunload', warnBeforeLeaving)
    return () => window.removeEventListener('beforeunload', warnBeforeLeaving)
  }, [isDirty])

  return { state, dispatch, isDirty, hasPendingUploads, hasInvalidAltText, layout }
}
