import { describe, expect, it } from 'vitest'
import type { SaveGalleryImageInput } from '@/types/gallery'
import { planGallerySave, type CurrentGalleryRow } from './plan-gallery-save'

const current: CurrentGalleryRow[] = [
  { id: 'a', pathname: 'gallery/development/a.webp' },
  { id: 'b', pathname: 'gallery/development/b.webp' },
  { id: 'c', pathname: 'gallery/development/c.webp' },
]

function existingImage(
  row: CurrentGalleryRow,
  overrides: Partial<SaveGalleryImageInput> = {}
): SaveGalleryImageInput {
  return {
    id: row.id,
    blobUrl: `https://abc.private.blob.vercel-storage.com/${row.pathname}`,
    pathname: row.pathname,
    altText: null,
    isActive: true,
    ...overrides,
  }
}

function newImage(name: string, overrides: Partial<SaveGalleryImageInput> = {}): SaveGalleryImageInput {
  return {
    blobUrl: `https://abc.private.blob.vercel-storage.com/gallery/development/${name}.webp`,
    pathname: `gallery/development/${name}.webp`,
    altText: null,
    isActive: true,
    ...overrides,
  }
}

function planOf(incoming: SaveGalleryImageInput[]) {
  const result = planGallerySave(current, incoming)
  if (!result.ok) throw new Error(result.message)
  return result.plan
}

describe('planGallerySave', () => {
  it('solo reorden: actualiza posiciones 0..n-1 sin crear ni borrar', () => {
    const plan = planOf([existingImage(current[2]), existingImage(current[0]), existingImage(current[1])])

    expect(plan.toUpdate.map((update) => [update.id, update.sortOrder])).toEqual([
      ['c', 0],
      ['a', 1],
      ['b', 2],
    ])
    expect(plan.toCreate).toEqual([])
    expect(plan.toDeleteIds).toEqual([])
    expect(plan.blobPathnamesToDelete).toEqual([])
    expect(plan.blobsToVerify).toEqual([])
  })

  it('alta: crea la imagen nueva con su posición y la marca para verificar', () => {
    const plan = planOf([...current.map((row) => existingImage(row)), newImage('d')])

    expect(plan.toCreate).toHaveLength(1)
    expect(plan.toCreate[0]).toMatchObject({ pathname: 'gallery/development/d.webp', sortOrder: 3, isActive: true })
    expect(plan.blobsToVerify.map((blob) => blob.pathname)).toEqual(['gallery/development/d.webp'])
  })

  it('baja: borra la fila y su archivo', () => {
    const plan = planOf([existingImage(current[0]), existingImage(current[2])])

    expect(plan.toDeleteIds).toEqual(['b'])
    expect(plan.blobPathnamesToDelete).toEqual(['gallery/development/b.webp'])
    expect(plan.toUpdate.map((update) => update.sortOrder)).toEqual([0, 1])
  })

  it('reemplazo: conserva la fila, cambia el archivo y borra el anterior', () => {
    const replacement = newImage('nuevo')
    const plan = planOf([
      existingImage(current[0]),
      { ...replacement, id: 'b', altText: 'Collar' },
      existingImage(current[2]),
    ])

    const update = plan.toUpdate.find((item) => item.id === 'b')
    expect(update?.replacement?.pathname).toBe('gallery/development/nuevo.webp')
    expect(update?.altText).toBe('Collar')
    expect(update?.sortOrder).toBe(1)
    expect(plan.blobPathnamesToDelete).toEqual(['gallery/development/b.webp'])
    expect(plan.blobsToVerify.map((blob) => blob.pathname)).toEqual(['gallery/development/nuevo.webp'])
    expect(plan.toDeleteIds).toEqual([])
  })

  it('alt editado: actualiza el texto sin tocar archivos', () => {
    const plan = planOf([
      existingImage(current[0], { altText: 'Nuevo alt' }),
      existingImage(current[1]),
      existingImage(current[2]),
    ])

    expect(plan.toUpdate[0].altText).toBe('Nuevo alt')
    expect(plan.toUpdate[0].replacement).toBeNull()
    expect(plan.blobPathnamesToDelete).toEqual([])
  })

  it('pausa y reactivación: cambia isActive sin borrar el archivo', () => {
    const paused = planOf([
      existingImage(current[0]),
      existingImage(current[2]),
      existingImage(current[1], { isActive: false }),
    ])

    expect(paused.toUpdate.find((update) => update.id === 'b')).toMatchObject({
      isActive: false,
      sortOrder: 2,
    })
    expect(paused.blobPathnamesToDelete).toEqual([])
    expect(paused.toDeleteIds).toEqual([])
  })

  it('rechaza un id inexistente', () => {
    const result = planGallerySave(current, [existingImage({ id: 'zzz', pathname: 'gallery/development/z.webp' })])
    expect(result).toEqual({
      ok: false,
      message: 'Una de las imágenes ya no existe. Recargá la página e intentá de nuevo',
    })
  })

  it('rechaza una imagen nueva cuyo archivo ya está en la galería', () => {
    const result = planGallerySave(current, [
      ...current.map((row) => existingImage(row)),
      { ...newImage('x'), pathname: current[0].pathname },
    ])
    expect(result.ok).toBe(false)
  })

  it('rechaza reemplazar por un archivo que ya usa otra fila', () => {
    const result = planGallerySave(current, [
      existingImage(current[0], { pathname: current[1].pathname }),
      existingImage(current[1]),
      existingImage(current[2]),
    ])
    expect(result.ok).toBe(false)
  })

  it('quitar todo y reemplazar: borra todos los archivos anteriores', () => {
    const plan = planOf([newImage('x'), newImage('y'), newImage('z')])
    expect(plan.toDeleteIds).toEqual(['a', 'b', 'c'])
    expect(plan.blobPathnamesToDelete).toEqual([
      'gallery/development/a.webp',
      'gallery/development/b.webp',
      'gallery/development/c.webp',
    ])
    expect(plan.toCreate.map((row) => row.sortOrder)).toEqual([0, 1, 2])
  })
})
