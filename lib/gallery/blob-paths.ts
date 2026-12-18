import {
  GALLERY_ALLOWED_EXTENSIONS,
  GALLERY_MEDIA_ROUTE_PREFIX,
  GALLERY_PATH_ROOT,
} from './constants'

export type GalleryStorageEnvironment = 'production' | 'development'

const PRIVATE_BLOB_HOST_SUFFIX = '.private.blob.vercel-storage.com'
const STORE_ID_PREFIX = /^store_/i

/** Producción solo si lo indica `GALLERY_STORAGE_ENV` o el deploy de producción; local y Preview usan desarrollo. */
export function resolveGalleryStorageEnvironment(options: {
  override?: GalleryStorageEnvironment
  vercelEnvironment?: string
}): GalleryStorageEnvironment {
  if (options.override) return options.override
  return options.vercelEnvironment === 'production' ? 'production' : 'development'
}

export function buildGalleryPathPrefix(environment: GalleryStorageEnvironment): string {
  return `${GALLERY_PATH_ROOT}${environment}/`
}

/** `store_Ziz6Uj3oNSRC4wah` → `ziz6uj3onsrc4wah.private.blob.vercel-storage.com` */
export function deriveGalleryStoreHost(storeId: string | undefined): string | null {
  if (!storeId) return null
  return `${storeId.replace(STORE_ID_PREFIX, '').toLowerCase()}${PRIVATE_BLOB_HOST_SUFFIX}`
}

function hasPathTraversal(pathname: string): boolean {
  return pathname.split('/').some((segment) => segment === '..' || segment === '.' || segment === '')
}

/** Un `pathname` es propio del entorno si está dentro de su prefijo y no intenta salir de él. */
export function isPathnameInPrefix(pathname: string, prefix: string): boolean {
  return pathname.startsWith(prefix) && pathname.length > prefix.length && !hasPathTraversal(pathname)
}

export function filterPathnamesInPrefix(pathnames: readonly string[], prefix: string): string[] {
  return [...new Set(pathnames)].filter((pathname) => isPathnameInPrefix(pathname, prefix))
}

/** Verifica host del store, coherencia URL ↔ pathname y prefijo del entorno. */
export function isOwnedGalleryBlobUrl(options: {
  url: string
  pathname: string
  prefix: string
  storeHost: string | null
}): boolean {
  const { url, pathname, prefix, storeHost } = options
  if (!isPathnameInPrefix(pathname, prefix)) return false

  let parsedUrl: URL
  try {
    parsedUrl = new URL(url)
  } catch {
    return false
  }

  if (parsedUrl.protocol !== 'https:') return false

  const hostMatches = storeHost
    ? parsedUrl.hostname === storeHost
    : parsedUrl.hostname.endsWith(PRIVATE_BLOB_HOST_SUFFIX)
  if (!hostMatches) return false

  return decodeURIComponent(parsedUrl.pathname) === `/${pathname}`
}

export function getGalleryImagePublicUrl(pathname: string): string {
  return `${GALLERY_MEDIA_ROUTE_PREFIX}${pathname.split('/').map(encodeURIComponent).join('/')}`
}

/** Lo que el proxy público puede servir: solo archivos de imagen bajo `gallery/`. */
export function isServableGalleryPathname(pathname: string): boolean {
  if (!pathname.startsWith(GALLERY_PATH_ROOT) || hasPathTraversal(pathname)) return false
  const extension = pathname.split('.').pop()?.toLowerCase()
  return GALLERY_ALLOWED_EXTENSIONS.some((allowed) => allowed === extension)
}

/** Nombre de archivo seguro para el `pathname` de subida (el sufijo aleatorio lo agrega Vercel Blob). */
export function sanitizeGalleryFileName(fileName: string): string {
  const lastDot = fileName.lastIndexOf('.')
  const baseName = lastDot > 0 ? fileName.slice(0, lastDot) : fileName
  const extension = lastDot > 0 ? fileName.slice(lastDot + 1).toLowerCase() : ''

  const safeBaseName =
    baseName
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'imagen'

  return extension ? `${safeBaseName}.${extension}` : safeBaseName
}
