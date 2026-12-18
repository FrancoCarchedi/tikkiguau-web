import { isServableGalleryPathname } from '@/lib/gallery/blob-paths'
import { isGalleryStorageConfigured, readGalleryBlob } from '@/lib/gallery/blob-storage'
import { NextResponse } from 'next/server'

const IMMUTABLE_CACHE_CONTROL = 'public, max-age=31536000, immutable'

/**
 * Proxy público de lectura: el Blob store es privado. Los nombres llevan sufijo aleatorio,
 * por lo que un archivo nunca cambia de contenido y puede cachearse indefinidamente.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ pathname: string[] }> }
) {
  const { pathname: segments } = await params
  const pathname = segments.join('/')

  if (!isServableGalleryPathname(pathname)) {
    return NextResponse.json({ message: 'Imagen no encontrada' }, { status: 404 })
  }

  if (!isGalleryStorageConfigured()) {
    return NextResponse.json(
      { message: 'El almacenamiento de imágenes no está configurado' },
      { status: 503 }
    )
  }

  try {
    const result = await readGalleryBlob(pathname)
    if (!result || result.statusCode !== 200) {
      return NextResponse.json({ message: 'Imagen no encontrada' }, { status: 404 })
    }

    return new Response(result.stream, {
      headers: {
        'Content-Type': result.blob.contentType,
        'Content-Length': String(result.blob.size),
        'Cache-Control': IMMUTABLE_CACHE_CONTROL,
        ETag: result.blob.etag,
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch {
    return NextResponse.json({ message: 'No se pudo cargar la imagen' }, { status: 502 })
  }
}
