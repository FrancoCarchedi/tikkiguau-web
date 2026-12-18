import type { PublicGalleryImage } from '@/types/gallery'

/** Las seis imágenes originales de `public/images/`: respaldo de la home y origen del seed inicial. */
export const STATIC_GALLERY_SOURCES = [
  { fileName: 'vamos_argentina.webp', altText: 'Collar personalizado' },
  { fileName: 'lola.webp', altText: 'Collares personalizados con emojis' },
  { fileName: 'oreo.webp', altText: 'Correa personalizada con letras' },
  {
    fileName: 'pet_livery.webp',
    altText: '¡Vamos Argentina! Collar personalizado de Argentina',
  },
  { fileName: 'collares.webp', altText: 'Empaque personalizado de productos de TikkiGuau' },
  { fileName: 'mora.webp', altText: 'Empaque personalizado de productos de TikkiGuau' },
] as const

export function getStaticGalleryFallback(): PublicGalleryImage[] {
  return STATIC_GALLERY_SOURCES.map(({ fileName, altText }) => ({
    url: `/images/${fileName}`,
    altText,
  }))
}
