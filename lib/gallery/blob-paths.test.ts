import { describe, expect, it } from 'vitest'
import {
  buildGalleryPathPrefix,
  deriveGalleryStoreHost,
  filterPathnamesInPrefix,
  getGalleryImagePublicUrl,
  isOwnedGalleryBlobUrl,
  isPathnameInPrefix,
  isServableGalleryPathname,
  resolveGalleryStorageEnvironment,
  sanitizeGalleryFileName,
} from './blob-paths'

const STORE_HOST = 'ziz6uj3onsrc4wah.private.blob.vercel-storage.com'
const DEVELOPMENT_PREFIX = 'gallery/development/'

describe('resolveGalleryStorageEnvironment', () => {
  it('usa producción solo en el deploy de producción', () => {
    expect(resolveGalleryStorageEnvironment({ vercelEnvironment: 'production' })).toBe('production')
  })

  it('usa desarrollo en local y en Preview', () => {
    expect(resolveGalleryStorageEnvironment({})).toBe('development')
    expect(resolveGalleryStorageEnvironment({ vercelEnvironment: 'preview' })).toBe('development')
    expect(resolveGalleryStorageEnvironment({ vercelEnvironment: 'development' })).toBe('development')
  })

  it('el override tiene prioridad', () => {
    expect(
      resolveGalleryStorageEnvironment({ override: 'production', vercelEnvironment: 'preview' })
    ).toBe('production')
    expect(
      resolveGalleryStorageEnvironment({ override: 'development', vercelEnvironment: 'production' })
    ).toBe('development')
  })
})

describe('buildGalleryPathPrefix / deriveGalleryStoreHost', () => {
  it('construye el prefijo por entorno', () => {
    expect(buildGalleryPathPrefix('production')).toBe('gallery/production/')
    expect(buildGalleryPathPrefix('development')).toBe('gallery/development/')
  })

  it('deriva el host del store privado desde BLOB_STORE_ID', () => {
    expect(deriveGalleryStoreHost('store_Ziz6Uj3oNSRC4wah')).toBe(STORE_HOST)
    expect(deriveGalleryStoreHost(undefined)).toBeNull()
  })
})

describe('isPathnameInPrefix / filterPathnamesInPrefix', () => {
  it('acepta solo pathnames dentro del prefijo', () => {
    expect(isPathnameInPrefix('gallery/development/a.webp', DEVELOPMENT_PREFIX)).toBe(true)
    expect(isPathnameInPrefix('gallery/production/a.webp', DEVELOPMENT_PREFIX)).toBe(false)
    expect(isPathnameInPrefix('otra/gallery/development/a.webp', DEVELOPMENT_PREFIX)).toBe(false)
    expect(isPathnameInPrefix(DEVELOPMENT_PREFIX, DEVELOPMENT_PREFIX)).toBe(false)
  })

  it('rechaza intentos de salir del prefijo', () => {
    expect(isPathnameInPrefix('gallery/development/../production/a.webp', DEVELOPMENT_PREFIX)).toBe(false)
    expect(isPathnameInPrefix('gallery/development//a.webp', DEVELOPMENT_PREFIX)).toBe(false)
  })

  it('nunca devuelve pathnames fuera del prefijo y elimina duplicados', () => {
    expect(
      filterPathnamesInPrefix(
        [
          'gallery/development/a.webp',
          'gallery/development/a.webp',
          'gallery/production/b.webp',
          'otro/c.webp',
        ],
        DEVELOPMENT_PREFIX
      )
    ).toEqual(['gallery/development/a.webp'])
  })
})

describe('isOwnedGalleryBlobUrl', () => {
  const pathname = 'gallery/development/oreo-abc123.webp'
  const base = { prefix: DEVELOPMENT_PREFIX, storeHost: STORE_HOST }

  it('acepta una URL del store con pathname coherente', () => {
    expect(isOwnedGalleryBlobUrl({ ...base, pathname, url: `https://${STORE_HOST}/${pathname}` })).toBe(true)
  })

  it('rechaza URLs externas', () => {
    expect(isOwnedGalleryBlobUrl({ ...base, pathname, url: `https://ejemplo.com/${pathname}` })).toBe(false)
  })

  it('rechaza http', () => {
    expect(isOwnedGalleryBlobUrl({ ...base, pathname, url: `http://${STORE_HOST}/${pathname}` })).toBe(false)
  })

  it('rechaza el prefijo de otro entorno', () => {
    const productionPathname = 'gallery/production/oreo-abc123.webp'
    expect(
      isOwnedGalleryBlobUrl({
        ...base,
        pathname: productionPathname,
        url: `https://${STORE_HOST}/${productionPathname}`,
      })
    ).toBe(false)
  })

  it('rechaza una URL incoherente con el pathname', () => {
    expect(
      isOwnedGalleryBlobUrl({
        ...base,
        pathname,
        url: `https://${STORE_HOST}/gallery/development/otra.webp`,
      })
    ).toBe(false)
  })

  it('rechaza URLs inválidas', () => {
    expect(isOwnedGalleryBlobUrl({ ...base, pathname, url: 'no-es-una-url' })).toBe(false)
  })

  it('sin BLOB_STORE_ID exige al menos el dominio de Blob privado', () => {
    const withoutStoreId = { prefix: DEVELOPMENT_PREFIX, storeHost: null, pathname }
    expect(isOwnedGalleryBlobUrl({ ...withoutStoreId, url: `https://otro.private.blob.vercel-storage.com/${pathname}` })).toBe(true)
    expect(isOwnedGalleryBlobUrl({ ...withoutStoreId, url: `https://ejemplo.com/${pathname}` })).toBe(false)
  })
})

describe('getGalleryImagePublicUrl / isServableGalleryPathname', () => {
  it('construye la ruta del proxy', () => {
    expect(getGalleryImagePublicUrl('gallery/production/oreo-abc.webp')).toBe(
      '/api/gallery/media/gallery/production/oreo-abc.webp'
    )
  })

  it('el proxy sirve solo imágenes bajo gallery/', () => {
    expect(isServableGalleryPathname('gallery/production/oreo.webp')).toBe(true)
    expect(isServableGalleryPathname('gallery/development/foto.JPG')).toBe(true)
    expect(isServableGalleryPathname('otra/oreo.webp')).toBe(false)
    expect(isServableGalleryPathname('gallery/production/notas.txt')).toBe(false)
    expect(isServableGalleryPathname('gallery/../secreto.webp')).toBe(false)
  })
})

describe('sanitizeGalleryFileName', () => {
  it('normaliza nombres con espacios, tildes y símbolos', () => {
    expect(sanitizeGalleryFileName('Foto de Lola (1).WEBP')).toBe('Foto-de-Lola-1.webp')
    expect(sanitizeGalleryFileName('canción.png')).toBe('cancion.png')
  })

  it('usa un nombre por defecto si queda vacío', () => {
    expect(sanitizeGalleryFileName('###.jpg')).toBe('imagen.jpg')
  })
})
