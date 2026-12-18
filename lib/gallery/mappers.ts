import type { GalleryImage } from '@/app/generated/prisma/client'
import type { GalleryImageDto, PublicGalleryImage } from '@/types/gallery'
import { getGalleryImagePublicUrl } from './blob-paths'

export function mapGalleryImage(image: GalleryImage): GalleryImageDto {
  return {
    id: image.id,
    url: getGalleryImagePublicUrl(image.pathname),
    blobUrl: image.url,
    pathname: image.pathname,
    altText: image.altText,
    isActive: image.isActive,
    sortOrder: image.sortOrder,
  }
}

export function mapPublicGalleryImage(image: Pick<GalleryImage, 'pathname' | 'altText'>): PublicGalleryImage {
  return {
    url: getGalleryImagePublicUrl(image.pathname),
    altText: image.altText,
  }
}
