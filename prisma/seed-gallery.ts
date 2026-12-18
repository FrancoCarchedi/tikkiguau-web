import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { put } from '@vercel/blob'
import type { PrismaClient } from '../app/generated/prisma/client'
import { deleteGalleryBlobs, getGalleryPathPrefix } from '../lib/gallery/blob-storage'
import { STATIC_GALLERY_SOURCES } from '../lib/gallery/static-fallback'

const STATIC_IMAGES_DIRECTORY = path.join(process.cwd(), 'public', 'images')

type UploadedGalleryFile = {
  url: string
  pathname: string
  altText: string
}

async function uploadStaticImages(prefix: string): Promise<UploadedGalleryFile[]> {
  const uploaded: UploadedGalleryFile[] = []

  try {
    for (const { fileName, altText } of STATIC_GALLERY_SOURCES) {
      const body = await readFile(path.join(STATIC_IMAGES_DIRECTORY, fileName))
      const blob = await put(`${prefix}${fileName}`, body, {
        access: 'private',
        addRandomSuffix: true,
        contentType: 'image/webp',
      })
      uploaded.push({ url: blob.url, pathname: blob.pathname, altText })
      console.log(`  ↑ ${blob.pathname}`)
    }
  } catch (error) {
    await deleteGalleryBlobs(uploaded.map((file) => file.pathname))
    throw error
  }

  return uploaded
}

/** Idempotente: si la galería ya tiene filas no hace nada, para no pisar lo editado desde el CMS. */
export async function seedGallery(prisma: PrismaClient) {
  console.log('Sembrando galería...')

  const existingCount = await prisma.galleryImage.count()
  if (existingCount > 0) {
    console.log(`✓ La galería ya tiene ${existingCount} imágenes: no se modifica`)
    return
  }

  const prefix = getGalleryPathPrefix()
  const uploaded = await uploadStaticImages(prefix)

  try {
    await prisma.galleryImage.createMany({
      data: uploaded.map((file, sortOrder) => ({
        url: file.url,
        pathname: file.pathname,
        altText: file.altText,
        isActive: true,
        sortOrder,
      })),
    })
  } catch (error) {
    await deleteGalleryBlobs(uploaded.map((file) => file.pathname))
    throw error
  }

  console.log(`✓ Galería sembrada: ${uploaded.length} imágenes en ${prefix}`)
}
