import { describe, expect, it } from 'vitest'
import type { GalleryImageDto } from '@/types/gallery'
import {
  galleryDraftReducer,
  getPublicPosition,
  getUnpublishedPathnames,
  hasInvalidGalleryAltText,
  hasPendingGalleryUploads,
  initialGalleryDraftState,
  isGalleryDraftDirty,
  selectGalleryLayout,
  toGallerySavePayload,
  type GalleryDraftAction,
  type GalleryDraftState,
} from './gallery-draft-reducer'

function publishedImage(index: number, overrides: Partial<GalleryImageDto> = {}): GalleryImageDto {
  return {
    id: `id-${index}`,
    url: `/api/gallery/media/gallery/development/img-${index}.webp`,
    blobUrl: `https://abc.private.blob.vercel-storage.com/gallery/development/img-${index}.webp`,
    pathname: `gallery/development/img-${index}.webp`,
    altText: `Alt ${index}`,
    isActive: true,
    sortOrder: index,
    ...overrides,
  }
}

function loadedState(activeCount: number, pausedCount = 0): GalleryDraftState {
  const images = Array.from({ length: activeCount + pausedCount }, (_, index) =>
    publishedImage(index, { isActive: index < activeCount })
  )
  return galleryDraftReducer(initialGalleryDraftState, { type: 'loaded', images })
}

function apply(state: GalleryDraftState, ...actions: GalleryDraftAction[]): GalleryDraftState {
  return actions.reduce(galleryDraftReducer, state)
}

function fakeFile(name = 'nueva.webp') {
  return new File(['contenido'], name, { type: 'image/webp' })
}

const draftIds = (state: GalleryDraftState) => state.images.map((image) => image.draftId)

describe('carga y reset', () => {
  it('carga las imágenes publicadas ordenadas y sin cambios pendientes', () => {
    const state = loadedState(3)
    expect(draftIds(state)).toEqual(['id-0', 'id-1', 'id-2'])
    expect(isGalleryDraftDirty(state)).toBe(false)
    expect(hasPendingGalleryUploads(state)).toBe(false)
  })

  it('reset vuelve exactamente a lo publicado', () => {
    const state = apply(
      loadedState(6),
      { type: 'imageRemoved', draftId: 'id-1' },
      { type: 'altTextChanged', draftId: 'id-0', altText: 'otro' },
      { type: 'activeToggled', draftId: 'id-2' }
    )
    expect(isGalleryDraftDirty(state)).toBe(true)

    const restored = galleryDraftReducer(state, { type: 'reset' })
    expect(draftIds(restored)).toEqual(draftIds(loadedState(6)))
    expect(isGalleryDraftDirty(restored)).toBe(false)
  })
})

describe('agregar y subir', () => {
  it('las imágenes nuevas entran activas antes de las pausadas, en subida', () => {
    const state = apply(loadedState(6, 2), {
      type: 'imagesAdded',
      items: [{ draftId: 'n1', file: fakeFile(), objectUrl: 'blob:n1' }],
    })

    expect(draftIds(state)).toEqual([
      'id-0', 'id-1', 'id-2', 'id-3', 'id-4', 'id-5', 'n1', 'id-6', 'id-7',
    ])
    const added = state.images[6]
    expect(added).toMatchObject({ id: null, isActive: true, uploadStatus: 'uploading', previewUrl: 'blob:n1' })
    expect(hasPendingGalleryUploads(state)).toBe(true)
    expect(toGallerySavePayload(state)).toBeNull()
  })

  it('registra progreso y éxito de la subida', () => {
    const added = apply(loadedState(3), {
      type: 'imagesAdded',
      items: [{ draftId: 'n1', file: fakeFile(), objectUrl: 'blob:n1' }],
    })
    const progressed = galleryDraftReducer(added, { type: 'uploadProgressed', draftId: 'n1', progress: 40 })
    expect(progressed.images[3].uploadProgress).toBe(40)

    const succeeded = galleryDraftReducer(progressed, {
      type: 'uploadSucceeded',
      draftId: 'n1',
      blobUrl: 'https://abc.private.blob.vercel-storage.com/gallery/development/n1.webp',
      pathname: 'gallery/development/n1.webp',
    })
    expect(succeeded.images[3]).toMatchObject({
      uploadStatus: 'idle',
      pathname: 'gallery/development/n1.webp',
      pendingFile: null,
    })
    expect(hasPendingGalleryUploads(succeeded)).toBe(false)
    expect(getUnpublishedPathnames(succeeded)).toEqual(['gallery/development/n1.webp'])
  })

  it('una subida fallida bloquea el guardado y permite reintentar', () => {
    const added = apply(loadedState(3), {
      type: 'imagesAdded',
      items: [{ draftId: 'n1', file: fakeFile(), objectUrl: 'blob:n1' }],
    })
    const failed = galleryDraftReducer(added, { type: 'uploadFailed', draftId: 'n1', message: 'Sin red' })
    expect(failed.images[3]).toMatchObject({ uploadStatus: 'failed', uploadError: 'Sin red' })
    expect(hasPendingGalleryUploads(failed)).toBe(true)

    const retried = galleryDraftReducer(failed, { type: 'uploadStarted', draftId: 'n1' })
    expect(retried.images[3]).toMatchObject({ uploadStatus: 'uploading', uploadError: null, uploadProgress: 0 })
  })
})

describe('reemplazar', () => {
  it('conserva posición, estado y alt; el archivo cambia recién al terminar la subida', () => {
    const started = apply(loadedState(3), {
      type: 'replaceStarted',
      draftId: 'id-1',
      file: fakeFile(),
      objectUrl: 'blob:r1',
    })
    expect(started.images[1]).toMatchObject({
      id: 'id-1',
      altText: 'Alt 1',
      isActive: true,
      previewUrl: 'blob:r1',
      uploadStatus: 'uploading',
      pathname: 'gallery/development/img-1.webp',
    })

    const done = galleryDraftReducer(started, {
      type: 'uploadSucceeded',
      draftId: 'id-1',
      blobUrl: 'https://abc.private.blob.vercel-storage.com/gallery/development/r1.webp',
      pathname: 'gallery/development/r1.webp',
    })
    expect(done.images[1].pathname).toBe('gallery/development/r1.webp')
    expect(isGalleryDraftDirty(done)).toBe(true)
    expect(toGallerySavePayload(done)?.images[1]).toMatchObject({
      id: 'id-1',
      pathname: 'gallery/development/r1.webp',
      altText: 'Alt 1',
    })
  })

  it('cancelar un reemplazo restaura la imagen publicada', () => {
    const started = apply(loadedState(3), {
      type: 'replaceStarted',
      draftId: 'id-1',
      file: fakeFile(),
      objectUrl: 'blob:r1',
    })
    const edited = galleryDraftReducer(started, { type: 'altTextChanged', draftId: 'id-1', altText: 'Editado' })
    const cancelled = galleryDraftReducer(edited, { type: 'replacementCancelled', draftId: 'id-1' })

    expect(cancelled.images[1]).toMatchObject({
      previewUrl: publishedImage(1).url,
      uploadStatus: 'idle',
      pathname: 'gallery/development/img-1.webp',
      altText: 'Editado',
    })
  })
})

describe('quitar', () => {
  it('quita la imagen del borrador', () => {
    const state = apply(loadedState(6), { type: 'imageRemoved', draftId: 'id-2' })
    expect(draftIds(state)).toEqual(['id-0', 'id-1', 'id-3', 'id-4', 'id-5'])
    expect(isGalleryDraftDirty(state)).toBe(true)
  })
})

describe('pausar y reactivar', () => {
  it('pausar mueve la imagen al final', () => {
    const state = apply(loadedState(9), { type: 'activeToggled', draftId: 'id-2' })
    expect(draftIds(state)).toEqual([
      'id-0', 'id-1', 'id-3', 'id-4', 'id-5', 'id-6', 'id-7', 'id-8', 'id-2',
    ])
    expect(state.images[8].isActive).toBe(false)
    expect(selectGalleryLayout(state).evaluation.isValid).toBe(false)
  })

  it('pausar con otras pausadas la deja última de todas', () => {
    const state = apply(loadedState(6, 2), { type: 'activeToggled', draftId: 'id-0' })
    expect(draftIds(state)).toEqual(['id-1', 'id-2', 'id-3', 'id-4', 'id-5', 'id-6', 'id-7', 'id-0'])
  })

  it('reactivar la deja como última activa, antes de las pausadas', () => {
    const state = apply(loadedState(6, 2), { type: 'activeToggled', draftId: 'id-6' })
    expect(draftIds(state)).toEqual(['id-0', 'id-1', 'id-2', 'id-3', 'id-4', 'id-5', 'id-6', 'id-7'])
    expect(state.images[6].isActive).toBe(true)
    expect(state.images[7].isActive).toBe(false)
    expect(getPublicPosition(state, 'id-6')).toBe(7)
  })

  it('reactivar la segunda pausada la deja al final de las activas', () => {
    const state = apply(loadedState(6, 2), { type: 'activeToggled', draftId: 'id-7' })
    expect(draftIds(state)).toEqual(['id-0', 'id-1', 'id-2', 'id-3', 'id-4', 'id-5', 'id-7', 'id-6'])
  })

  it('pausar y reactivar en seguida deja el mismo orden relativo de activas', () => {
    const state = apply(
      loadedState(9),
      { type: 'activeToggled', draftId: 'id-8' },
      { type: 'activeToggled', draftId: 'id-8' }
    )
    expect(draftIds(state)).toEqual(draftIds(loadedState(9)))
    expect(isGalleryDraftDirty(state)).toBe(false)
  })

  it('las pausadas no tienen posición pública', () => {
    expect(getPublicPosition(loadedState(3, 1), 'id-3')).toBeNull()
  })
})

describe('alt', () => {
  it('actualiza el alt y detecta cambios y textos demasiado largos', () => {
    const state = apply(loadedState(3), { type: 'altTextChanged', draftId: 'id-0', altText: 'Nuevo' })
    expect(isGalleryDraftDirty(state)).toBe(true)
    expect(hasInvalidGalleryAltText(state)).toBe(false)

    const tooLong = galleryDraftReducer(state, {
      type: 'altTextChanged',
      draftId: 'id-0',
      altText: 'a'.repeat(151),
    })
    expect(hasInvalidGalleryAltText(tooLong)).toBe(true)
  })

  it('ignora espacios al comparar con lo publicado y al guardar', () => {
    const untouched = apply(loadedState(3), { type: 'altTextChanged', draftId: 'id-0', altText: '  Alt 0  ' })
    expect(isGalleryDraftDirty(untouched)).toBe(false)

    const cleared = apply(loadedState(3), { type: 'altTextChanged', draftId: 'id-0', altText: '   ' })
    expect(toGallerySavePayload(cleared)?.images[0].altText).toBeNull()
  })
})

describe('mover', () => {
  it('reordena con arrayMove', () => {
    const state = apply(loadedState(6), { type: 'imageMoved', activeDraftId: 'id-5', overDraftId: 'id-0' })
    expect(draftIds(state)).toEqual(['id-5', 'id-0', 'id-1', 'id-2', 'id-3', 'id-4'])
    expect(isGalleryDraftDirty(state)).toBe(true)
  })

  it('volver al orden original deja de ser un cambio', () => {
    const state = apply(
      loadedState(3),
      { type: 'imageMoved', activeDraftId: 'id-2', overDraftId: 'id-0' },
      { type: 'imageMoved', activeDraftId: 'id-2', overDraftId: 'id-1' }
    )
    expect(draftIds(state)).toEqual(['id-0', 'id-1', 'id-2'])
    expect(isGalleryDraftDirty(state)).toBe(false)
  })

  it('ignora ids inexistentes', () => {
    const state = loadedState(3)
    expect(galleryDraftReducer(state, { type: 'imageMoved', activeDraftId: 'x', overDraftId: 'id-0' })).toBe(state)
  })
})

describe('selectores', () => {
  it('selectGalleryLayout cuenta activas y total', () => {
    const layout = selectGalleryLayout(loadedState(9, 2))
    expect(layout).toMatchObject({ activeCount: 9, totalCount: 11 })
    expect(layout.evaluation.isValid).toBe(true)
    expect(layout.evaluation.pausedCount).toBe(2)
  })

  it('toSavePayload usa el índice como orden e incluye id solo en imágenes publicadas', () => {
    const state = apply(loadedState(3), {
      type: 'imagesAdded',
      items: [{ draftId: 'n1', file: fakeFile(), objectUrl: 'blob:n1' }],
    })
    const done = galleryDraftReducer(state, {
      type: 'uploadSucceeded',
      draftId: 'n1',
      blobUrl: 'https://abc.private.blob.vercel-storage.com/gallery/development/n1.webp',
      pathname: 'gallery/development/n1.webp',
    })
    const payload = toGallerySavePayload(done)

    expect(payload?.images).toHaveLength(4)
    expect(payload?.images[0]).toMatchObject({ id: 'id-0', isActive: true })
    expect(payload?.images[3]).not.toHaveProperty('id')
  })

  it('getUnpublishedPathnames devuelve solo archivos subidos y no publicados', () => {
    expect(getUnpublishedPathnames(loadedState(6))).toEqual([])
  })
})
