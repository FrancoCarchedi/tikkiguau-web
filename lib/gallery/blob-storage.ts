import { del, get } from '@vercel/blob'
import { env } from '@/lib/env'
import {
  buildGalleryPathPrefix,
  deriveGalleryStoreHost,
  filterPathnamesInPrefix,
  isOwnedGalleryBlobUrl,
  resolveGalleryStorageEnvironment,
} from './blob-paths'

export function isGalleryStorageConfigured(): boolean {
  return Boolean(env.BLOB_READ_WRITE_TOKEN)
}

/** Único punto que decide el prefijo del entorno: el store es compartido y el prefijo es la única barrera. */
export function getGalleryPathPrefix(): string {
  return buildGalleryPathPrefix(
    resolveGalleryStorageEnvironment({
      override: env.GALLERY_STORAGE_ENV,
      vercelEnvironment: process.env.VERCEL_ENV,
    })
  )
}

export function isOwnedGalleryBlob(url: string, pathname: string): boolean {
  return isOwnedGalleryBlobUrl({
    url,
    pathname,
    prefix: getGalleryPathPrefix(),
    storeHost: deriveGalleryStoreHost(env.BLOB_STORE_ID),
  })
}

/** Mejor esfuerzo: nunca lanza y nunca borra fuera del prefijo del entorno actual. */
export async function deleteGalleryBlobs(pathnames: readonly string[]): Promise<void> {
  const ownedPathnames = filterPathnamesInPrefix(pathnames, getGalleryPathPrefix())
  if (ownedPathnames.length === 0 || !isGalleryStorageConfigured()) return

  try {
    await del(ownedPathnames)
  } catch (error) {
    console.error('No se pudieron eliminar archivos de la galería en Vercel Blob:', error)
  }
}

export async function readGalleryBlob(pathname: string) {
  return get(pathname, { access: 'private' })
}
