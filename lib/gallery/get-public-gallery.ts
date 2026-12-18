import { prisma } from '@/lib/prisma'
import type { PublicGalleryImage } from '@/types/gallery'
import { mapPublicGalleryImage } from './mappers'

/** Solo imágenes activas, en el orden publicado desde el CMS. */
export async function getPublicGallery(): Promise<PublicGalleryImage[]> {
  const images = await prisma.galleryImage.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: 'asc' },
    select: { pathname: true, altText: true },
  })
  return images.map(mapPublicGalleryImage)
}
