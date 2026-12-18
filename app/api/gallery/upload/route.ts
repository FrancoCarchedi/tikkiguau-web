import { handleUpload, type HandleUploadBody } from '@vercel/blob/client'
import { isPathnameInPrefix } from '@/lib/gallery/blob-paths'
import {
  deleteGalleryBlobs,
  getGalleryPathPrefix,
  isGalleryStorageConfigured,
} from '@/lib/gallery/blob-storage'
import {
  GALLERY_ALLOWED_CONTENT_TYPES,
  GALLERY_MAX_FILE_SIZE_BYTES,
} from '@/lib/gallery/constants'
import { discardGalleryUploadSchema } from '@/lib/gallery/schemas'
import { requireAdminSession } from '@/lib/catalog/require-admin'
import { prisma } from '@/lib/prisma'
import { NextRequest, NextResponse } from 'next/server'

const STORAGE_NOT_CONFIGURED_MESSAGE = 'El almacenamiento de imágenes no está configurado'

class GalleryUploadRejectedError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 401
  ) {
    super(message)
  }
}

function storageNotConfiguredResponse() {
  return NextResponse.json({ message: STORAGE_NOT_CONFIGURED_MESSAGE }, { status: 503 })
}

/** Genera el token de subida de cliente: el archivo viaja directo del navegador a Vercel Blob. */
export async function POST(req: NextRequest) {
  if (!isGalleryStorageConfigured()) return storageNotConfiguredResponse()

  let body: HandleUploadBody
  try {
    body = (await req.json()) as HandleUploadBody
  } catch {
    return NextResponse.json({ message: 'Datos inválidos' }, { status: 400 })
  }

  try {
    const result = await handleUpload({
      body,
      request: req,
      onBeforeGenerateToken: async (pathname) => {
        const { error } = await requireAdminSession()
        if (error) throw new GalleryUploadRejectedError('No autorizado', 401)

        if (!isPathnameInPrefix(pathname, getGalleryPathPrefix())) {
          throw new GalleryUploadRejectedError('Ruta de archivo no permitida', 400)
        }

        return {
          allowedContentTypes: [...GALLERY_ALLOWED_CONTENT_TYPES],
          maximumSizeInBytes: GALLERY_MAX_FILE_SIZE_BYTES,
          addRandomSuffix: true,
        }
      },
    })

    return NextResponse.json(result)
  } catch (error) {
    if (error instanceof GalleryUploadRejectedError) {
      return NextResponse.json({ message: error.message }, { status: error.status })
    }
    return NextResponse.json({ message: 'No se pudo preparar la subida' }, { status: 400 })
  }
}

/** Descarta una subida que todavía no fue publicada (quitada, reemplazada o descartada en el borrador). */
export async function DELETE(req: NextRequest) {
  const { error } = await requireAdminSession()
  if (error) return error

  if (!isGalleryStorageConfigured()) return storageNotConfiguredResponse()

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ message: 'Datos inválidos' }, { status: 400 })
  }

  const parsed = discardGalleryUploadSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { message: parsed.error.issues[0]?.message ?? 'Datos inválidos' },
      { status: 400 }
    )
  }

  const { pathname } = parsed.data
  if (!isPathnameInPrefix(pathname, getGalleryPathPrefix())) {
    return NextResponse.json({ message: 'Ruta de archivo no permitida' }, { status: 400 })
  }

  try {
    const published = await prisma.galleryImage.findUnique({
      where: { pathname },
      select: { id: true },
    })
    if (published) {
      return NextResponse.json(
        { message: 'No se puede descartar una imagen que está en la galería' },
        { status: 409 }
      )
    }

    await deleteGalleryBlobs([pathname])
    return new NextResponse(null, { status: 204 })
  } catch {
    return NextResponse.json({ message: 'No se pudo descartar la imagen' }, { status: 500 })
  }
}
