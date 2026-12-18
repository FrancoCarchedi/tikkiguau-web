import { requireAdminSession } from '@/lib/catalog/require-admin'
import { getGalleryPathPrefix, deleteGalleryBlobs, isOwnedGalleryBlob } from '@/lib/gallery/blob-storage'
import { mapGalleryImage } from '@/lib/gallery/mappers'
import { planGallerySave } from '@/lib/gallery/plan-gallery-save'
import { saveGallerySchema } from '@/lib/gallery/schemas'
import { prisma } from '@/lib/prisma'
import type { GalleryAdminResponse } from '@/types/gallery'
import { NextRequest, NextResponse } from 'next/server'

const TRANSACTION_TIMEOUT_MS = 15_000

async function loadGalleryResponse(): Promise<GalleryAdminResponse> {
  const images = await prisma.galleryImage.findMany({ orderBy: { sortOrder: 'asc' } })
  return { images: images.map(mapGalleryImage), uploadPathPrefix: getGalleryPathPrefix() }
}

export async function GET() {
  const { error } = await requireAdminSession()
  if (error) return error

  try {
    return NextResponse.json(await loadGalleryResponse())
  } catch {
    return NextResponse.json({ message: 'No se pudo cargar la galería' }, { status: 500 })
  }
}

export async function PUT(req: NextRequest) {
  const { error } = await requireAdminSession()
  if (error) return error

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ message: 'Datos inválidos' }, { status: 400 })
  }

  const parsed = saveGallerySchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { message: parsed.error.issues[0]?.message ?? 'Datos inválidos' },
      { status: 400 }
    )
  }

  try {
    const currentRows = await prisma.galleryImage.findMany({ select: { id: true, pathname: true } })

    const planResult = planGallerySave(currentRows, parsed.data.images)
    if (!planResult.ok) {
      return NextResponse.json({ message: planResult.message }, { status: 400 })
    }
    const { plan } = planResult

    const hasForeignBlob = plan.blobsToVerify.some(
      ({ blobUrl, pathname }) => !isOwnedGalleryBlob(blobUrl, pathname)
    )
    if (hasForeignBlob) {
      return NextResponse.json({ message: 'Una de las imágenes no es válida' }, { status: 400 })
    }

    await prisma.$transaction(
      async (tx) => {
        if (plan.toDeleteIds.length > 0) {
          await tx.galleryImage.deleteMany({ where: { id: { in: plan.toDeleteIds } } })
        }

        for (const update of plan.toUpdate) {
          await tx.galleryImage.update({
            where: { id: update.id },
            data: {
              altText: update.altText,
              isActive: update.isActive,
              sortOrder: update.sortOrder,
              ...(update.replacement && {
                url: update.replacement.blobUrl,
                pathname: update.replacement.pathname,
              }),
            },
          })
        }

        if (plan.toCreate.length > 0) {
          await tx.galleryImage.createMany({
            data: plan.toCreate.map((row) => ({
              url: row.blobUrl,
              pathname: row.pathname,
              altText: row.altText,
              isActive: row.isActive,
              sortOrder: row.sortOrder,
            })),
          })
        }
      },
      { timeout: TRANSACTION_TIMEOUT_MS }
    )

    await deleteGalleryBlobs(plan.blobPathnamesToDelete)

    return NextResponse.json(await loadGalleryResponse())
  } catch {
    return NextResponse.json({ message: 'No se pudo guardar la galería' }, { status: 500 })
  }
}
